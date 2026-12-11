const fs=require('fs'),vm=require('vm'),crypto=require('crypto'),assert=require('assert/strict');
const files=['Code.gs','Auth.gs','Bridge.gs'].map(f=>fs.readFileSync(__dirname+'/'+f,'utf8'));
const SECRET='test-bridge-secret-0123456789abcd';
const sign=(ts,email,method,args)=>crypto.createHmac('sha256',SECRET).update(ts+'\n'+email+'\n'+method+'\n'+JSON.stringify(args)).digest('hex');
function setup(secret=SECRET){const props={BRIDGE_SECRET:secret,ALLOWED_EMAILS:'a@x.com,b@x.com',LOGIN_BOOTSTRAP_EMAIL:'a@x.com'};const c=vm.createContext({console,JSON,
 PropertiesService:{getScriptProperties:()=>({getProperty:k=>props[k]??null,getProperties:()=>({...props})})},
 Session:{getActiveUser:()=>({getEmail:()=>'owner@x.com'})},
 Utilities:{Charset:{UTF_8:'utf8'},DigestAlgorithm:{SHA_256:'sha256'},computeDigest:(a,v)=>[...crypto.createHash('sha256').update(v).digest()].map(b=>b>127?b-256:b),computeHmacSha256Signature:(v,k)=>[...crypto.createHmac('sha256',k).update(v).digest()].map(b=>b>127?b-256:b)},
 ContentService:{MimeType:{JSON:'json'},createTextOutput:t=>({text:t,setMimeType(){return this;}})}});
 for(const f of files)vm.runInContext(f,c);return c;}
const call=(c,body)=>JSON.parse(c.doPost({postData:{contents:JSON.stringify(body)}}).text);
const req=(method,args,email='a@x.com',ts=Date.now())=>({method,args,email,ts,sig:sign(ts,email,method,args)});
let c=setup();
// A correctly signed call runs the named function as that Google user.
let r=call(c,req('getLoginInfo',[]));assert.equal(r.ok,true,JSON.stringify(r));assert.equal(r.result.email,'a@x.com');
assert.equal(c.BRIDGE_EMAIL_,null,'the bridge email is cleared after the call');
// A secret saved with stray spaces or a line break still matches.
r=call(setup(' '+SECRET+'\n'),req('getLoginInfo',[]));assert.equal(r.ok,true,JSON.stringify(r));
// Tampered args, an old timestamp, missing secret fields.
const t=req('getLoginInfo',[]);t.args=['x'];r=call(c,t);assert.equal(r.ok,false);assert.match(r.error,/ลายเซ็น/);
const tag=crypto.createHash('sha256').update('meterpatrol-bridge:'+SECRET).digest('hex').slice(0,8);assert.ok(r.error.includes('กุญแจ Apps Script '+tag+' ยาว '+SECRET.length),r.error);assert.ok(!r.error.includes(SECRET),'the secret itself is never shown');
r=call(c,req('getLoginInfo',[],'a@x.com',Date.now()-121000));assert.equal(r.ok,false);assert.match(r.error,/หมดอายุ/);
r=call(c,{method:'getLoginInfo',args:[]});assert.equal(r.ok,false);assert.match(r.error,/ลายเซ็น/);
// Only app RPC functions may be called.
for(const m of ['doGet','bootStore','googleUser_','constructor','eval','toString'])assert.match(call(c,req(m,[])).error,/ไม่อนุญาต/,m);
// The Google allow list still applies.
r=call(c,req('getLoginInfo',[],'z@x.com'));assert.equal(r.ok,false);assert.match(r.error,/ไม่ได้รับอนุญาต/);
// Errors from the function come back unchanged so the app can react to AUTH_REQUIRED.
c.listPatrol=()=>{throw new Error('AUTH_REQUIRED: x');};r=call(c,req('listPatrol',['tok']));assert.deepEqual(r,{ok:false,error:'AUTH_REQUIRED: x'});assert.equal(c.BRIDGE_EMAIL_,null);
// Every public function in Code.gs/Auth.gs is either reachable or deliberately denied, so new RPCs are not silently missed.
const deny=new Set(['doGet','doPost','bootOpenApp','bootReadDocument','bootSaveDocument','bootStore','getAppDocument']);
const pub=[...new Set([...(files[0]+files[1]).matchAll(/^function ([a-zA-Z][A-Za-z0-9]*)\(/gm)].map(m=>m[1]).filter(n=>!n.endsWith('_')&&!deny.has(n)))];
assert.deepEqual([...vm.runInContext('BRIDGE_METHODS_',c)].sort(),pub.sort(),'bridge allow list matches the app RPC functions');
// The Node signer and the Apps Script signer agree on a fixed fixture (shared with web/test).
assert.equal(c.bridgeSignature_(1765267200000,'a@x.com','listPatrol',['tok',{a:'ก'}]),sign(1765267200000,'a@x.com','listPatrol',['tok',{a:'ก'}]));
console.log('PASS bridge: signed, fresh, allow-listed calls run as the verified Google user; tampering, replays, unknown methods and outsiders are refused');
console.log('FIXTURE',sign(1765267200000,'a@x.com','listPatrol',['tok',{a:'ก'}]));
