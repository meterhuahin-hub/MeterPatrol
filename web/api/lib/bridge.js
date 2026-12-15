import crypto from 'node:crypto';
// Must match bridgeSignature_ in patrol-google/Bridge.gs.
export function signBridge({ts,email,method,args}){
  const s=String(process.env.BRIDGE_SECRET||'').trim();if(s.length<16)throw new Error('BRIDGE_SECRET is not set');
  return crypto.createHmac('sha256',s).update(ts+'\n'+email+'\n'+method+'\n'+JSON.stringify(args)).digest('hex');
}
// Same tag as bridgeKeyTag_ in Bridge.gs.
export function bridgeKeyTag(){const s=String(process.env.BRIDGE_SECRET||'').trim();return crypto.createHash('sha256').update('meterpatrol-bridge:'+s).digest('hex').slice(0,8)+' ยาว '+s.length;}
export const BAD_REPLY='เซิร์ฟเวอร์ Apps Script ตอบผิดรูปแบบ กรุณาลองใหม่';
const failure=(code,message)=>({ok:false,error:'['+code+'] '+message});
function bridgeUrl(){
  const raw=String(process.env.APPS_SCRIPT_BRIDGE_URL||'').trim();
  let url;try{url=new URL(raw);}catch{return null;}
  if(url.protocol!=='https:'||url.hostname!=='script.google.com'||url.username||url.password||!url.pathname.includes('/macros/')||!/\/s\/[^/]+\/exec$/.test(url.pathname))return null;
  return url.href;
}
function badBridgePage(reply,text=''){
  if(reply.status===401||reply.status===403)return failure('BRIDGE_ACCESS','Apps Script ไม่อนุญาตให้สะพานเข้าถึง ตรวจ Deployment ว่าดำเนินการในฐานะ “ฉัน” และเปิดให้ “ทุกคน”');
  if(reply.status===404||reply.status===410)return failure('BRIDGE_URL','ไม่พบ Deployment ของ Apps Script ตรวจ APPS_SCRIPT_BRIDGE_URL ให้ตรงกับรายการที่ใช้งานและลงท้าย /exec แล้ว Redeploy Vercel');
  if(reply.status===429)return failure('BRIDGE_BUSY','Apps Script จำกัดจำนวนคำขอชั่วคราว กรุณารอสักครู่แล้วลองใหม่');
  if(reply.status>=500)return failure('BRIDGE_UPSTREAM','Apps Script ตอบ HTTP '+reply.status+' กรุณาตรวจหน้า Executions ของโปรเจกต์สะพาน');
  const sample=text.slice(0,20000);
  if(/(?:function not found|ไม่พบฟังก์ชัน|ฟังก์ชันสคริปต์ไม่พบ)[\s\S]{0,100}doPost/i.test(sample))return failure('BRIDGE_NO_DOPOST','Apps Script หา doPost ไม่พบ ตรวจว่าโปรเจกต์มี Bridge.gs และอัปเดต Deployment สะพานเป็นเวอร์ชันใหม่');
  let host='';try{host=new URL(reply.url).hostname;}catch{}
  if(host==='accounts.google.com'||/identifierId|<form[^>]+(?:ServiceLogin|accounts\.google\.com)|<title>\s*Sign in[\s\S]{0,50}Google/i.test(sample))return failure('BRIDGE_GOOGLE_LOGIN','สะพานถูกส่งไปหน้าเข้าสู่ระบบ Google ตรวจว่าใช้ URL /exec ของ Deployment ที่ตั้ง “ฉัน” และ “ทุกคน”');
  if(/Authorization is required|You do not have permission|คุณไม่มีสิทธิ์/i.test(sample))return failure('BRIDGE_AUTHORIZATION','Apps Script ต้องได้รับอนุญาตหรือไม่มีสิทธิ์ ให้เจ้าของโปรเจกต์ตรวจการอนุญาตและหน้า Executions');
  return failure('BRIDGE_HTML','Apps Script ส่งหน้าข้อผิดพลาดแทนข้อมูล ตรวจหน้า Executions ของโปรเจกต์สะพาน และตรวจว่าบันทึก Code.gs ครบทั้งไฟล์แล้ว');
}
export async function callBridge({email,method,args},fetchImpl=fetch){
  const url=bridgeUrl();
  if(!url)return failure('BRIDGE_CONFIG_URL','APPS_SCRIPT_BRIDGE_URL ไม่ถูกต้อง ต้องเป็น URL เว็บแอป Apps Script ที่ลงท้าย /exec แล้ว Redeploy Vercel');
  const body={ts:Date.now(),email,method,args};
  try{body.sig=signBridge(body);}catch{return failure('BRIDGE_CONFIG_SECRET','ยังไม่ได้ตั้ง BRIDGE_SECRET ที่ถูกต้องใน Vercel กรุณาตรวจ Environment Variables แล้ว Redeploy');}
  let reply;
  try{reply=await fetchImpl(url,{method:'POST',headers:{'content-type':'application/json; charset=utf-8'},body:JSON.stringify(body),redirect:'follow'});}
  catch{return failure('BRIDGE_NETWORK','Vercel ติดต่อ Apps Script ไม่สำเร็จหรือการเชื่อมต่อขาด กรุณาตรวจ URL และลองใหม่');}
  if(reply.status>=400)return badBridgePage(reply);
  let value;
  try{
    if(String(reply.headers.get('content-type')||'').toLowerCase().includes('json'))value=await reply.json();
    else{const text=await reply.text();try{value=JSON.parse(text);}catch{return badBridgePage(reply,text);}}
  }catch{return failure('BRIDGE_JSON','Apps Script ส่งข้อมูล JSON ไม่สมบูรณ์ กรุณาตรวจหน้า Executions ของโปรเจกต์สะพาน');}
  if(!value||typeof value.ok!=='boolean')return failure('BRIDGE_FORMAT','คำตอบไม่ได้มาจากสะพาน MeterPatrol ตรวจ URL ของ Vercel bridge และไฟล์ Bridge.gs');
  if(value.ok===false&&String(value.error||'').startsWith('ลายเซ็นคำขอไม่ถูกต้อง'))value.error+=' (กุญแจ Vercel '+bridgeKeyTag()+')';
  return value;
}
