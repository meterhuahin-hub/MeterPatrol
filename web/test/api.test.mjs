import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
process.env.SESSION_SECRET='test-session-secret-0123456789abcd';
process.env.BRIDGE_SECRET='test-bridge-secret-0123456789abcd';
process.env.APPS_SCRIPT_BRIDGE_URL='https://script.google.com/macros/s/X/exec';
process.env.GOOGLE_CLIENT_ID='client.apps.googleusercontent.com';
const {signSession,readSession}=await import('../api/lib/session.js');
const {signBridge}=await import('../api/lib/bridge.js');
const {makeGoogleHandler}=await import('../api/auth/google.js');
const {makeRpcHandler}=await import('../api/rpc.js');
const config=(await import('../api/config.js')).default;
function res(){const r={statusCode:200,headers:{},body:undefined,status(c){this.statusCode=c;return this;},setHeader(k,v){this.headers[k.toLowerCase()]=v;},json(b){this.body=b;return this;}};return r;}
const req=(body,cookie='',len)=>({method:'POST',headers:{cookie,'content-length':String(len??JSON.stringify(body).length)},body});

test('the Node signer matches the Apps Script signer fixture',()=>{
  assert.equal(signBridge({ts:1765267200000,email:'a@x.com',method:'listPatrol',args:['tok',{a:'ก'}]}),'2fe6383887b3148a297ab6cfba74cafd7d58bee7c17bc4f4d23741ac6743ff1c');
});
test('a bridge secret pasted with spaces or a line break signs the same',()=>{
  const b={ts:1765267200000,email:'a@x.com',method:'listPatrol',args:['tok',{a:'ก'}]},clean=signBridge(b),saved=process.env.BRIDGE_SECRET;process.env.BRIDGE_SECRET=' '+saved+'\r\n';
  try{assert.equal(signBridge(b),clean);}finally{process.env.BRIDGE_SECRET=saved;}
});
test('sessions round-trip, expire and reject tampering',()=>{
  const now=Date.now(),t=signSession('a@x.com',now);
  assert.deepEqual(readSession('x=1; mp_google='+t,now),{email:'a@x.com'});
  assert.equal(readSession('mp_google='+t,now+31*864e5),null);
  assert.equal(readSession('mp_google='+t.replace(/.$/,c=>c==='a'?'b':'a'),now),null);
  assert.equal(readSession('',now),null);
});
test('Google sign-in sets a 30-day secure cookie only for verified emails',async()=>{
  const ok=makeGoogleHandler({verify:async(t)=>t==='good'?{email:'A@x.com',email_verified:true}:t==='unverified'?{email:'a@x.com',email_verified:false}:Promise.reject(new Error('bad'))});
  let r=res();await ok(req({credential:'good'}),r);
  assert.equal(r.statusCode,200);assert.deepEqual(r.body,{email:'a@x.com'});
  for(const part of ['mp_google=','HttpOnly','Secure','SameSite=Lax','Max-Age=2592000','Path=/'])assert.ok(r.headers['set-cookie'].includes(part),part);
  for(const c of ['unverified','bad',undefined]){r=res();await ok(req({credential:c}),r);assert.equal(r.statusCode,401);assert.equal(r.headers['set-cookie'],undefined);}
});
test('rpc needs a valid Google session',async()=>{
  const h=makeRpcHandler({fetch:async()=>{throw new Error('should not call');}});
  let r=res();await h(req({method:'getLoginInfo',args:[]}),r);assert.equal(r.statusCode,401);assert.deepEqual(r.body,{ok:false,error:'GOOGLE_SIGNIN_REQUIRED'});
  r=res();await h(req({method:'getLoginInfo',args:[]},'mp_google='+signSession('a@x.com').slice(0,-2)+'00'),r);assert.equal(r.statusCode,401);
});
test('rpc forwards a signed call and renews the cookie',async()=>{
  let sent;const h=makeRpcHandler({fetch:async(url,init)=>{sent={url,init};return new Response(JSON.stringify({ok:true,result:{email:'a@x.com'}}),{headers:{'content-type':'application/json; charset=utf-8'}});}});
  const r=res();await h(req({method:'listPatrol',args:['tok']},'mp_google='+signSession('a@x.com')),r);
  assert.equal(r.statusCode,200);assert.deepEqual(r.body,{ok:true,result:{email:'a@x.com'}});
  assert.equal(sent.url,process.env.APPS_SCRIPT_BRIDGE_URL);assert.equal(sent.init.method,'POST');
  const b=JSON.parse(sent.init.body);assert.equal(b.email,'a@x.com');assert.equal(b.method,'listPatrol');assert.deepEqual(b.args,['tok']);assert.equal(b.sig,signBridge(b));assert.ok(Math.abs(Date.now()-b.ts)<5000);
  assert.ok(r.headers['set-cookie'].includes('Max-Age=2592000'));
});
test('rpc refuses oversized bodies with a Thai message',async()=>{
  const h=makeRpcHandler({fetch:async()=>{throw new Error('should not call');}});
  const r=res();await h(req({method:'saveInspection',args:[]},'mp_google='+signSession('a@x.com'),4000001),r);
  assert.equal(r.statusCode,413);assert.deepEqual(r.body,{ok:false,error:'ข้อมูลที่ส่งใหญ่เกิน 4 MB กรุณาลดจำนวนรูปแล้วลองใหม่'});
});
test('rpc distinguishes an HTML error from a network failure without exposing the response',async()=>{
  for(const [fetch,code] of [[async()=>new Response('<html>private error detail</html>',{headers:{'content-type':'text/html'}}),'BRIDGE_HTML'],[async()=>{throw new Error('private network detail');},'BRIDGE_NETWORK']]){
    const r=res();await makeRpcHandler({fetch})(req({method:'getLoginInfo',args:[]},'mp_google='+signSession('a@x.com')),r);
    assert.equal(r.statusCode,200);assert.equal(r.body.ok,false);assert.ok(r.body.error.startsWith('['+code+']'));assert.ok(!r.body.error.includes('private'));
  }
});
test('a signature refusal names both key tags so mismatched secrets are visible',async()=>{
  const h=makeRpcHandler({fetch:async()=>new Response(JSON.stringify({ok:false,error:'ลายเซ็นคำขอไม่ถูกต้อง (กุญแจ Apps Script 00000000 ยาว 64)'}),{headers:{'content-type':'application/json'}})});
  const r=res();await h(req({method:'getLoginInfo',args:[]},'mp_google='+signSession('a@x.com')),r);
  const tag=crypto.createHash('sha256').update('meterpatrol-bridge:'+process.env.BRIDGE_SECRET).digest('hex').slice(0,8);
  assert.equal(r.body.error,'ลายเซ็นคำขอไม่ถูกต้อง (กุญแจ Apps Script 00000000 ยาว 64) (กุญแจ Vercel '+tag+' ยาว '+process.env.BRIDGE_SECRET.length+')');
  assert.ok(!r.body.error.includes(process.env.BRIDGE_SECRET));
});
test('rpc rejects a malformed body',async()=>{
  const r=res();await makeRpcHandler({fetch:async()=>{throw new Error('x');}})(req({method:5,args:'x'},'mp_google='+signSession('a@x.com')),r);
  assert.equal(r.statusCode,400);
});
test('config exposes only the public client id',async()=>{
  const r=res();await config({method:'GET',headers:{}},r);assert.deepEqual(r.body,{googleClientId:'client.apps.googleusercontent.com'});
});
test('Google sign-in fails closed when GOOGLE_CLIENT_ID is missing',async()=>{
  const saved=process.env.GOOGLE_CLIENT_ID;delete process.env.GOOGLE_CLIENT_ID;
  try{const r=res();await makeGoogleHandler({verify:async()=>({email:'a@x.com',email_verified:true})})(req({credential:'good'}),r);
    assert.equal(r.statusCode,500);assert.equal(r.headers['set-cookie'],undefined);}finally{process.env.GOOGLE_CLIENT_ID=saved;}
});
test('a Google account outside ALLOWED_EMAILS is signed out so another account can be chosen',async()=>{
  const h=makeRpcHandler({fetch:async()=>new Response(JSON.stringify({ok:false,error:'บัญชีนี้ไม่ได้รับอนุญาต กรุณาตรวจ ALLOWED_EMAILS และตั้ง Execute as: User accessing the web app'}),{headers:{'content-type':'application/json'}})});
  const r=res();await h(req({method:'getLoginInfo',args:[]},'mp_google='+signSession('p@gmail.com')),r);
  assert.equal(r.statusCode,401);assert.equal(r.body.error,'GOOGLE_ACCOUNT_NOT_ALLOWED');assert.match(r.body.message,/p@gmail.com/);
  assert.ok(r.headers['set-cookie'].includes('Max-Age=0'),'cookie cleared');
});
test('replies too large for Vercel come back as a named error instead of failing',async()=>{
  const big='x'.repeat(4500000);
  const r=res();await makeRpcHandler({fetch:async()=>new Response(JSON.stringify({ok:true,result:[big]}),{headers:{'content-type':'application/json'}})})(req({method:'getWorkPhotos',args:['r','before','t']},'mp_google='+signSession('a@x.com')),r);
  assert.equal(r.statusCode,200);assert.deepEqual(r.body,{ok:false,error:'RESPONSE_TOO_LARGE'});
});
test('the bridge request declares UTF-8 so Thai arguments keep their signature',async()=>{
  let sent;await makeRpcHandler({fetch:async(u,i)=>{sent=i;return new Response('{"ok":true,"result":1}',{headers:{'content-type':'application/json'}});}})(req({method:'listPatrol',args:['ก']},'mp_google='+signSession('a@x.com')),res());
  assert.equal(sent.headers['content-type'],'application/json; charset=utf-8');
});

test('bridge configuration is checked before sending signed data',async()=>{
 const saved=process.env.APPS_SCRIPT_BRIDGE_URL,secret=process.env.BRIDGE_SECRET;let requests=0;const fetch=async()=>{requests++;throw Error('must not call');};
 try{for(const url of ['', 'https://api.example.com','https://script.google.com/macros/s/X/dev','http://script.google.com/macros/s/X/exec','https://not-google.test/macros/s/X/exec']){process.env.APPS_SCRIPT_BRIDGE_URL=url;const r=res();await makeRpcHandler({fetch})(req({method:'getLoginInfo',args:[]},'mp_google='+signSession('a@x.com')),r);assert.match(r.body.error,/BRIDGE_CONFIG_URL/);}process.env.APPS_SCRIPT_BRIDGE_URL=saved;delete process.env.BRIDGE_SECRET;const r=res();await makeRpcHandler({fetch})(req({method:'getLoginInfo',args:[]},'mp_google='+signSession('a@x.com')),r);assert.match(r.body.error,/BRIDGE_CONFIG_SECRET/);assert.equal(requests,0);}finally{process.env.APPS_SCRIPT_BRIDGE_URL=saved;process.env.BRIDGE_SECRET=secret;}
});
test('bridge trims a pasted URL and accepts a valid JSON body with a plain-text MIME type',async()=>{
 const saved=process.env.APPS_SCRIPT_BRIDGE_URL;try{process.env.APPS_SCRIPT_BRIDGE_URL=' '+saved+'\r\n';const r=res();await makeRpcHandler({fetch:async url=>{assert.equal(url,saved);return new Response('{"ok":true,"result":{"email":"a@x.com"}}',{headers:{'content-type':'text/plain'}});}})(req({method:'getLoginInfo',args:[]},'mp_google='+signSession('a@x.com')),r);assert.deepEqual(r.body,{ok:true,result:{email:'a@x.com'}});}finally{process.env.APPS_SCRIPT_BRIDGE_URL=saved;}
});
test('bridge gives safe actionable diagnostics for upstream failures without retrying a write',async()=>{
 const cases=[['BRIDGE_ACCESS',()=>new Response('private',{status:403})],['BRIDGE_URL',()=>new Response('private',{status:404})],['BRIDGE_BUSY',()=>new Response('private',{status:429})],['BRIDGE_UPSTREAM',()=>new Response('private',{status:503})],['BRIDGE_NO_DOPOST',()=>new Response('<html>Script function not found: doPost SECRET</html>',{headers:{'content-type':'text/html'}})],['BRIDGE_GOOGLE_LOGIN',()=>{const r=new Response('<html>private</html>',{headers:{'content-type':'text/html'}});Object.defineProperty(r,'url',{value:'https://accounts.google.com/ServiceLogin'});return r;}],['BRIDGE_AUTHORIZATION',()=>new Response('<html>Authorization is required SECRET</html>',{headers:{'content-type':'text/html'}})],['BRIDGE_JSON',()=>new Response('{broken SECRET',{headers:{'content-type':'application/json'}})],['BRIDGE_FORMAT',()=>new Response('{"other":"SECRET"}',{headers:{'content-type':'application/json'}})]];
 for(const [code,response] of cases){let calls=0;const r=res();await makeRpcHandler({fetch:async()=>{calls++;return response();}})(req({method:'savePatrol',args:['private-job']},'mp_google='+signSession('a@x.com')),r);assert.equal(calls,1);assert.equal(r.body.ok,false);assert.ok(r.body.error.startsWith('['+code+']'),r.body.error);assert.ok(!r.body.error.includes('SECRET'));assert.ok(!r.body.error.includes('private'));assert.ok(!r.body.error.includes(process.env.BRIDGE_SECRET));}
});
