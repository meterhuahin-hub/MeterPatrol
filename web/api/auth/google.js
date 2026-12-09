import {OAuth2Client} from 'google-auth-library';
import {signSession,sessionCookie} from '../lib/session.js';
const client=new OAuth2Client();
const verifyWithGoogle=async(idToken)=>(await client.verifyIdToken({idToken,audience:process.env.GOOGLE_CLIENT_ID})).getPayload();
export function makeGoogleHandler({verify=verifyWithGoogle}={}){
  return async function handler(req,res){
    if(req.method!=='POST')return res.status(405).json({error:'POST only'});
    if(!process.env.GOOGLE_CLIENT_ID)return res.status(500).json({error:'ยังไม่ได้ตั้ง GOOGLE_CLIENT_ID ใน Vercel'});
    const credential=req.body&&req.body.credential;
    try{
      if(typeof credential!=='string'||!credential)throw new Error('missing');
      const p=await verify(credential);if(!p||!p.email||p.email_verified!==true)throw new Error('unverified');
      const email=String(p.email).trim().toLowerCase();
      res.setHeader('Set-Cookie',sessionCookie(signSession(email)));return res.status(200).json({email});
    }catch{return res.status(401).json({error:'เข้าสู่ระบบด้วย Google ไม่สำเร็จ กรุณาลองใหม่'});}
  };
}
export default makeGoogleHandler();
