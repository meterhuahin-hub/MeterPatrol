import crypto from 'node:crypto';
// Must match bridgeSignature_ in patrol-google/Bridge.gs.
export function signBridge({ts,email,method,args}){
  const s=String(process.env.BRIDGE_SECRET||'').trim();if(s.length<16)throw new Error('BRIDGE_SECRET is not set');
  return crypto.createHmac('sha256',s).update(ts+'\n'+email+'\n'+method+'\n'+JSON.stringify(args)).digest('hex');
}
export const BAD_REPLY='เซิร์ฟเวอร์ Apps Script ตอบผิดรูปแบบ กรุณาลองใหม่';
export async function callBridge({email,method,args},fetchImpl=fetch){
  const body={ts:Date.now(),email,method,args};body.sig=signBridge(body);
  try{
    const reply=await fetchImpl(process.env.APPS_SCRIPT_BRIDGE_URL,{method:'POST',headers:{'content-type':'application/json; charset=utf-8'},body:JSON.stringify(body),redirect:'follow'});
    if(!String(reply.headers.get('content-type')||'').includes('json'))return {ok:false,error:BAD_REPLY};
    const value=await reply.json();return value&&typeof value.ok==='boolean'?value:{ok:false,error:BAD_REPLY};
  }catch{return {ok:false,error:BAD_REPLY};}
}
