// Signed entry point for the Vercel front end (phase 1 of the Supabase/Vercel move).
// Deploy separately as: Execute as Me, Who has access Anyone. The Vercel API signs every call with BRIDGE_SECRET.
const BRIDGE_METHODS_=Object.freeze(['addElectricityOffice','assignPatrolPoleGroup','bootstrapAdmin','completeContractorWork','deleteAccount','deletePatrol','deleteReportMapPage','getAccountSession','getDeliveryUploadHelp','getFieldSurveyMap','getLoginInfo','getMapPoleEditor','getMapTextAnnotations','getMapWorkAnnotations','getMiniSurveyMap','getNativePeaScan','getPeaBarcodeDecoder','getReportMap','getReportMapPageImage','getReportMapSet','getSurveyTransformerNavigation','getWorkPhoto','getWorkPhotoThumbnails','getWorkPhotos','linkPatrolPoleMembers','listAccounts','listElectricityOffices','listPatrol','listReportMapScopes','listTransformerLocations','listTransformerSurveyDone','loginAccount','logoutAccount','prepareNativePeaScan','saveAccount','saveInspection','saveMapArrowPosition','saveMapArrowPositions','saveMapMainPoint','saveMapNavigation','saveMapPagePoles','saveMapPoleBinding','saveMapStartNavigation','saveMapTextAnnotations','saveMiniSurveyMap','savePatrol','saveReportMap','saveWorkCoordinates','setTransformerSurveyDone','syncContractorPhotos','syncInspectionPhotos','transferPatrol','unlinkPatrolPoleMember','updatePatrol']);
const BRIDGE_MAX_AGE_MS_=120000;
var BRIDGE_EMAIL_=null;
function bridgeSignature_(ts,email,method,args){const secret=String(PropertiesService.getScriptProperties().getProperty('BRIDGE_SECRET')||'').trim();if(secret.length<16)throw new Error('ยังไม่ได้ตั้ง BRIDGE_SECRET ใน Script Properties');return Utilities.computeHmacSha256Signature(ts+'\n'+email+'\n'+method+'\n'+JSON.stringify(args),secret,Utilities.Charset.UTF_8).map(b=>((b+256)%256).toString(16).padStart(2,'0')).join('');}
// Short, non-reversible tag of the secret so both sides can be compared in an error message without showing it.
function bridgeKeyTag_(){const secret=String(PropertiesService.getScriptProperties().getProperty('BRIDGE_SECRET')||'').trim();return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,'meterpatrol-bridge:'+secret,Utilities.Charset.UTF_8).slice(0,4).map(b=>((b+256)%256).toString(16).padStart(2,'0')).join('')+' ยาว '+secret.length;}
function bridgeSameText_(a,b){if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false;let diff=0;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);return diff===0;}
function bridgeOutput_(value){return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON);}
function doPost(e){
 let body;try{body=JSON.parse(e&&e.postData&&e.postData.contents||'');}catch(error){return bridgeOutput_({ok:false,error:'คำขอไม่ถูกต้อง'});}
 const method=body&&body.method,args=body&&body.args,email=String(body&&body.email||'').trim().toLowerCase(),ts=Number(body&&body.ts);
 try{
  if(typeof method!=='string'||!BRIDGE_METHODS_.includes(method))throw new Error('ไม่อนุญาตให้เรียกฟังก์ชันนี้');
  if(!Array.isArray(args)||!email||!Number.isFinite(ts))throw new Error('ลายเซ็นคำขอไม่ถูกต้อง');
  if(!bridgeSameText_(String(body.sig||''),bridgeSignature_(body.ts,body.email,method,args)))throw new Error('ลายเซ็นคำขอไม่ถูกต้อง (กุญแจ Apps Script '+bridgeKeyTag_()+')');
  if(Math.abs(Date.now()-ts)>BRIDGE_MAX_AGE_MS_)throw new Error('คำขอหมดอายุ กรุณาลองใหม่');
  BRIDGE_EMAIL_=email;
  return bridgeOutput_({ok:true,result:globalThis[method].apply(null,args)});
 }catch(error){return bridgeOutput_({ok:false,error:String(error&&error.message||error)});}
 finally{BRIDGE_EMAIL_=null;}
}
