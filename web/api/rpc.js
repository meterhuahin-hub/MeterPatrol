import {readSession,signSession,sessionCookie} from './lib/session.js';
import {callBridge} from './lib/bridge.js';
export const MAX_BODY_BYTES=4000000;
export function makeRpcHandler({fetch:fetchImpl=fetch}={}){
  return async function handler(req,res){
    if(req.method!=='POST')return res.status(405).json({ok:false,error:'POST only'});
    const session=readSession(req.headers.cookie);
    if(!session)return res.status(401).json({ok:false,error:'GOOGLE_SIGNIN_REQUIRED'});
    if(Number(req.headers['content-length']||0)>MAX_BODY_BYTES)return res.status(413).json({ok:false,error:'ข้อมูลที่ส่งใหญ่เกิน 4 MB กรุณาลดจำนวนรูปแล้วลองใหม่'});
    const {method,args}=req.body||{};
    if(typeof method!=='string'||!/^[a-zA-Z][A-Za-z0-9]*$/.test(method)||!Array.isArray(args))return res.status(400).json({ok:false,error:'คำขอไม่ถูกต้อง'});
    res.setHeader('Set-Cookie',sessionCookie(signSession(session.email)));
    return res.status(200).json(await callBridge({email:session.email,method,args},fetchImpl));
  };
}
export default makeRpcHandler();
