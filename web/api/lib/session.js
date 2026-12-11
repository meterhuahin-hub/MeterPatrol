import crypto from 'node:crypto';
export const SESSION_COOKIE='mp_google';
export const SESSION_MAX_AGE_S=30*24*60*60;
const secret=()=>{const s=String(process.env.SESSION_SECRET||'').trim();if(s.length<16)throw new Error('SESSION_SECRET is not set');return s;};
const mac=(data)=>crypto.createHmac('sha256',secret()).update(data).digest('base64url');
export function signSession(email,now=Date.now()){const data=Buffer.from(JSON.stringify({e:String(email).trim().toLowerCase(),x:now+SESSION_MAX_AGE_S*1000})).toString('base64url');return data+'.'+mac(data);}
export function readSession(cookieHeader,now=Date.now()){
  const raw=String(cookieHeader||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(SESSION_COOKIE+'='));if(!raw)return null;
  const [data,sig]=raw.slice(SESSION_COOKIE.length+1).split('.');if(!data||!sig)return null;
  const want=Buffer.from(mac(data)),got=Buffer.from(sig);if(want.length!==got.length||!crypto.timingSafeEqual(want,got))return null;
  try{const v=JSON.parse(Buffer.from(data,'base64url').toString('utf8'));return v.e&&v.x>now?{email:v.e}:null;}catch{return null;}
}
export const clearedSessionCookie=`${SESSION_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
export const sessionCookie=(token)=>`${SESSION_COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${SESSION_MAX_AGE_S}`;
