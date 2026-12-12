// Web build: the barcode decoder is not downloaded at start; opening the scanner loads it from /assets once, without an RPC.
const fs=require('fs'),path=require('path'),os=require('os'),assert=require('assert/strict'),{chromium,devices}=require('playwright');
(async()=>{const {buildSite}=await import(path.join(__dirname,'../web/build.mjs'));const out=fs.mkdtempSync(path.join(os.tmpdir(),'mp-lazy-')),{html}=buildSite(out),gate=fs.readFileSync(path.join(__dirname,'../web/src/google-gate.js'),'utf8');
const browser=await chromium.launch({headless:true,executablePath:'/usr/bin/chromium'});try{
 const context=await browser.newContext(devices['iPhone 13']),page=await context.newPage(),errors=[],assetHits=[],rpcMethods=[];page.on('pageerror',e=>errors.push(e.message));
 await context.route(/^https:\/\/web\.test\//,async r=>{const u=new URL(r.request().url());
  if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:html});
  if(u.pathname==='/google-gate.js')return r.fulfill({contentType:'text/javascript',body:gate});
  if(u.pathname.startsWith('/assets/')){assetHits.push(u.pathname);const f=path.join(out,u.pathname);return fs.existsSync(f)?r.fulfill({contentType:'text/javascript',body:fs.readFileSync(f,'utf8')}):r.fulfill({status:404,body:''});}
  if(u.pathname==='/api/config')return r.fulfill({contentType:'application/json',body:'{"googleClientId":"t.apps.googleusercontent.com"}'});
  if(u.pathname==='/api/rpc'){const m=JSON.parse(r.request().postData()||'{}').method;rpcMethods.push(m);return r.fulfill({contentType:'application/json',body:JSON.stringify(m==='getLoginInfo'?{ok:true,result:{email:'a@x',canBootstrap:false}}:{ok:false,error:'unexpected '+m})});}
  return r.fulfill({status:404,body:''});});
 await context.route(/accounts\.google\.com|openstreetmap|googleapis|gstatic/,r=>r.abort());
 await page.goto('https://web.test/');await page.waitForLoadState('load');
 assert.equal(await page.evaluate(()=>typeof window.L),'object','Leaflet is ready after load');
 assert.equal(await page.evaluate(()=>typeof window.ZXing),'undefined','decoder is not loaded at start');
 assert.ok(!assetHits.some(p=>p.includes('zxing')),'decoder file not requested at start: '+assetHits.join(','));
 const loaded=await page.evaluate(async()=>{const a=await loadPeaBarcodeLibrary(),b=await loadPeaBarcodeLibrary();return typeof a.BrowserMultiFormatReader==='function'&&a===b;});
 assert.ok(loaded,'loadPeaBarcodeLibrary resolves with ZXing');
 assert.equal(assetHits.filter(p=>p.includes('zxing')).length,1,'decoder fetched once from /assets');
 assert.ok(!rpcMethods.includes('getPeaBarcodeDecoder'),'no RPC used for the decoder');
 assert.deepEqual(errors,[]);
 console.log('PASS web: barcode decoder loads on demand from /assets, once, no RPC; Leaflet ready after load');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exit(1);});
