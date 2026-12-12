const fs=require('fs'),path=require('path'),assert=require('assert/strict'),{chromium,devices}=require('playwright');
(async()=>{const {buildSite}=await import(path.join(__dirname,'../web/build.mjs'));const out=fs.mkdtempSync(path.join(require('os').tmpdir(),'mp-web-')),{html,assets}=buildSite(out),gate=fs.readFileSync(path.join(__dirname,'../web/src/google-gate.js'),'utf8');
assert.ok(html.indexOf('window.MP_WEB=true')<html.indexOf('<script src="/assets/app.'),'web flag is set before the app script');
const browser=await chromium.launch({headless:true,executablePath:'/usr/bin/chromium'});try{
 const context=await browser.newContext(devices['iPhone 13']),page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 const state={signedIn:false,calls:[],authPosts:[],next:{},configFails:0};
 const user={di:'a1',name:'Test',position:'Admin',role:'admin',active:true,workTypes:['wbs','patrol'],electricityOffice:'กฟส.หห.'};
 await context.route('https://web.test/',r=>r.fulfill({contentType:'text/html',body:html}));
 await context.route(/^https:\/\/web\.test\/assets\//,r=>{const file=path.join(out,new URL(r.request().url()).pathname);fs.existsSync(file)?r.fulfill({contentType:'text/javascript',body:fs.readFileSync(file,'utf8')}):r.fulfill({status:404,body:''});});
 await context.route('https://web.test/google-gate.js',r=>r.fulfill({contentType:'text/javascript',body:gate}));
 await context.route(/tile\.openstreetmap/,r=>r.abort());
 await context.route('https://web.test/api/config',r=>state.configFails-->0?r.fulfill({status:500,body:'x'}):r.fulfill({contentType:'application/json',body:JSON.stringify({googleClientId:'cid'})}));
 await context.route('https://accounts.google.com/gsi/client',r=>r.fulfill({contentType:'text/javascript',body:"window.google=window.google||{};google.accounts={id:{initialize(o){window.gisOptions=o;},renderButton(el){const b=document.createElement('button');b.id='fakeGoogleButton';b.textContent='Google';b.onclick=()=>gisOptions.callback({credential:'cred'});el.append(b);},prompt(){}}};"}));
 await context.route('https://web.test/api/auth/google',async r=>{state.authPosts.push(r.request().postDataJSON());state.signedIn=true;await r.fulfill({contentType:'application/json',body:'{"email":"a@x.com"}'});});
 await context.route('https://web.test/api/rpc',async r=>{const body=r.request().postDataJSON();state.calls.push(body);
  if(!state.signedIn)return r.fulfill({status:401,contentType:'application/json',body:'{"ok":false,"error":"GOOGLE_SIGNIN_REQUIRED"}'});
  const forced=state.next[body.method];if(forced){delete state.next[body.method];return r.fulfill(forced);}
  let result=[];if(body.method==='getWorkPhoto')result={data:'p'+body.args[2]};if(body.method==='getLoginInfo')result={email:'a@x.com',canBootstrap:false};if(body.method==='getAccountSession')result=user;if(body.method==='listElectricityOffices')result=['กฟส.หห.'];
  return r.fulfill({contentType:'application/json',body:JSON.stringify({ok:true,result})});});
 await page.addInitScript(()=>sessionStorage.setItem('patrol-di-session','t'));
 await page.goto('https://web.test/');
 // First contact without a Google session shows the Google gate, then the app starts after sign-in.
 await page.waitForSelector('#fakeGoogleButton',{timeout:10000});assert.equal(await page.isVisible('#mpGoogleGate'),true);
 assert.deepEqual(state.calls[0],{method:'getLoginInfo',args:[]},'public methods carry no token');
 await page.click('#fakeGoogleButton');await page.waitForFunction(()=>!document.getElementById('appShell').hidden,null,{timeout:10000});
 assert.deepEqual(state.authPosts,[{credential:'cred'}]);assert.equal(await page.isVisible('#mpGoogleGate'),false);
 const withToken=state.calls.find(c=>c.method==='getAccountSession');assert.equal(withToken.args.at(-1),'t','token stays the last argument');
 // Google session expires mid-work: the gate covers the page, typed data survives, and the call completes after sign-in.
 await page.evaluate(()=>{navigate('survey');window.marker=42;});await page.evaluate(()=>{document.getElementById('pea').value='0012345678';});state.signedIn=false;
 const pending=page.evaluate(()=>rpc('listElectricityOffices').then(v=>v.join()));await page.waitForSelector('#fakeGoogleButton');
 assert.equal(await page.evaluate(()=>document.getElementById('pea').value),'0012345678');await page.click('#fakeGoogleButton');assert.equal(await pending,'กฟส.หห.');
 assert.equal(await page.evaluate(()=>window.marker),42,'no page reload');assert.equal(await page.evaluate(()=>document.getElementById('pea').value),'0012345678');
 // App-login expiry still opens the DI login, as with google.script.run.
 state.next.listElectricityOffices={contentType:'application/json',body:JSON.stringify({ok:false,error:'AUTH_REQUIRED: กรุณาเข้าสู่ระบบใหม่'})};
 assert.match(await page.evaluate(()=>rpc('listElectricityOffices').then(()=>'ok',e=>e.message)),/AUTH_REQUIRED/);await page.waitForFunction(()=>!document.getElementById('loginGate').hidden);
 // Oversized uploads (ours or Vercel's 413) explain themselves in Thai.
 state.next.listElectricityOffices={status:413,contentType:'text/plain',body:'Request Entity Too Large'};
 assert.equal(await page.evaluate(()=>rpc('listElectricityOffices').then(()=>'ok',e=>e.message)),'ข้อมูลที่ส่งใหญ่เกิน 4 MB กรุณาลดจำนวนรูปแล้วลองใหม่');

 // Wrong Google account: the gate reopens with the reason, another account can be chosen, the call completes.
 state.next.listElectricityOffices={status:401,contentType:'application/json',body:JSON.stringify({ok:false,error:'GOOGLE_ACCOUNT_NOT_ALLOWED',message:'บัญชี Google p@gmail.com ไม่ได้รับอนุญาตให้ใช้ระบบ กรุณาเลือกบัญชีอื่น'})};
 let call=page.evaluate(()=>rpc('listElectricityOffices').then(v=>v.join()));await page.waitForSelector('#fakeGoogleButton');assert.match(await page.textContent('#mpGoogleStatus'),/p@gmail.com/);await page.click('#fakeGoogleButton');assert.equal(await call,'กฟส.หห.');
 // A Vercel timeout says the save may already have worked.
 state.next.listElectricityOffices={status:504,contentType:'text/plain',body:'FUNCTION_INVOCATION_TIMEOUT'};
 assert.match(await page.evaluate(()=>rpc('listElectricityOffices').then(()=>'ok',e=>e.message)),/อาจบันทึกสำเร็จแล้ว/);
 // A photo pair too large for one reply is fetched one photo at a time.
 state.next.getWorkPhotos={contentType:'application/json',body:'{"ok":false,"error":"RESPONSE_TOO_LARGE"}'};
 assert.deepEqual(await page.evaluate(()=>rpc('getWorkPhotos','r1','before')),[{data:'p1'},{data:'p2'}]);
 const photoToken=state.calls.filter(c=>c.method==='getWorkPhotos').at(-1).args[2];assert.deepEqual(state.calls.filter(c=>c.method==='getWorkPhoto').map(c=>c.args),[['r1','before',1,photoToken],['r1','before',2,photoToken]]);
 state.next.listElectricityOffices={contentType:'application/json',body:'{"ok":false,"error":"RESPONSE_TOO_LARGE"}'};
 assert.match(await page.evaluate(()=>rpc('listElectricityOffices').then(()=>'ok',e=>e.message)),/ใหญ่เกิน/);
 // A failed gate load (bad signal) offers a retry instead of hanging.
 state.signedIn=false;state.configFails=1;call=page.evaluate(()=>rpc('listElectricityOffices').then(v=>v.join()));
 await page.waitForSelector('#mpGoogleRetry');await page.click('#mpGoogleRetry');await page.waitForSelector('#fakeGoogleButton');await page.click('#fakeGoogleButton');assert.equal(await call,'กฟส.หห.');
 assert.deepEqual(errors,[]);await context.close();
 console.log('PASS web: app talks to /api/rpc, Google gate signs in without reloading or losing typed data, AUTH_REQUIRED and 413 behave');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
