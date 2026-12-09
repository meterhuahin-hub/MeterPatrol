import {readSession,signSession,sessionCookie,clearedSessionCookie} from './lib/session.js';
import {callBridge} from './lib/bridge.js';
export const MAX_BODY_BYTES=4000000;
export const MAX_REPLY_BYTES=4400000;
export function makeRpcHandler({fetch:fetchImpl=fetch}={}){
  return async function handler(req,res){
    if(req.method!=='POST')return res.status(405).json({ok:false,error:'POST only'});
    const session=readSession(req.headers.cookie);
    if(!session)return res.status(401).json({ok:false,error:'GOOGLE_SIGNIN_REQUIRED'});
    if(Number(req.headers['content-length']||0)>MAX_BODY_BYTES)return res.status(413).json({ok:false,error:'ข้อมูลที่ส่งใหญ่เกิน 4 MB กรุณาลดจำนวนรูปแล้วลองใหม่'});
    const {method,args}=req.body||{};
    if(typeof method!=='string'||!/^[a-zA-Z][A-Za-z0-9]*$/.test(method)||!Array.isArray(args))return res.status(400).json({ok:false,error:'คำขอไม่ถูกต้อง'});
    const reply=await callBridge({email:session.email,method,args},fetchImpl);
    if(!reply.ok&&String(reply.error||'').includes('บัญชีนี้ไม่ได้รับอนุญาต')){
      res.setHeader('Set-Cookie',clearedSessionCookie);
      return res.status(401).json({ok:false,error:'GOOGLE_ACCOUNT_NOT_ALLOWED',message:'บัญชี Google '+session.email+' ไม่ได้รับอนุญาตให้ใช้ระบบ กรุณาเลือกบัญชีอื่น'});
    }
    res.setHeader('Set-Cookie',sessionCookie(signSession(session.email)));
    if(Buffer.byteLength(JSON.stringify(reply))>MAX_REPLY_BYTES)return res.status(200).json({ok:false,error:'RESPONSE_TOO_LARGE'});
    return res.status(200).json(reply);
  };
}
export default makeRpcHandler();
