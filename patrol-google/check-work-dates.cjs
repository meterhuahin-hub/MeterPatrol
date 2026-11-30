const fs=require('fs'),vm=require('vm'),assert=require('assert/strict'),{chromium}=require('playwright');
const server=vm.createContext({HtmlService:{createTemplateFromFile:n=>({getRawContent:()=>fs.readFileSync(__dirname+'/'+n+'.html','utf8')})}});vm.runInContext(fs.readFileSync(__dirname+'/Code.gs','utf8'),server);
(async()=>{const browser=await chromium.launch({headless:true,executablePath:'/usr/bin/chromium'});try{const page=await browser.newPage({viewport:{width:390,height:844}}),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.route('https://office.test/',r=>r.fulfill({contentType:'text/html',body:server.appHtml_()}));await page.route(/tile\.openstreetmap/,r=>r.abort());await page.addInitScript(()=>{sessionStorage.setItem('patrol-di-session','t');window.testUser={di:'admin',name:'Test',position:'Admin',role:'admin',active:true,electricityOffice:'กฟส.หห.',workTypes:['wbs','patrol']};window.google={script:{run:new Proxy({},{get:(t,k)=>{if(k==='withSuccessHandler')return f=>{t.ok=f;return google.script.run};if(k==='withFailureHandler')return f=>{t.bad=f;return google.script.run};return (...args)=>{const ok=t.ok;let result=[];if(k==='getAccountSession')result=testUser;if(k==='getLoginInfo')result={email:'test@example.test',canBootstrap:false};if(k==='listElectricityOffices')result=['กฟส.หห.','กฟส.หพล.'];if(k==='listAccounts')result=[testUser];if(k==='saveAccount'){window.savedAccount=args[0];result={...testUser,...args[0]};window.testUser=result;}queueMicrotask(()=>ok(result));};}})}};});await page.goto('https://office.test/');await page.waitForFunction(()=>!document.getElementById('appShell').hidden&&document.getElementById('accountOffice').options.length===3);
await page.waitForFunction(()=>connected);
await page.evaluate(()=>{records=[{id:'job-a',pea:'111',wbs:'WBS-A',pole:'A',budgetYear:'2027',surveyDate:'2026-11-11',latitude:12.5,longitude:99.8,delivery:{submittedAt:'2026-11-29T18:30:00Z'},inspection:{submittedAt:'2026-11-30T03:15:00Z',verdict:'ผ่าน'}},{id:'job-b',pea:'222',wbs:'WBS-A',pole:'B',budgetYear:'2027',surveyDate:'2026-11-12',latitude:12.6,longitude:99.9}];});
for(const [name,prefix] of [['contractor','contract'],['inspector','inspect']]){
await page.evaluate(name=>navigate(name),name);await page.locator('#'+prefix+'JobsPanel summary').click();
const rows=page.locator('#'+prefix+'Jobs .historyRow');assert.equal(await rows.count(),2);
const first=await rows.nth(0).locator('.workJobDates').textContent();assert.ok(first.startsWith('วันที่สำรวจ: 11/11/2569'));assert.match(first,/วันที่ส่งมอบงาน:.*30 พ.ย. 2569.*01:30/);assert.match(first,/วันที่ผลตรวจ:.*30 พ.ย. 2569.*10:15/);
assert.equal(await rows.nth(1).locator('.workJobDates').textContent(),'วันที่สำรวจ: 12/11/2569วันที่ส่งมอบงาน: —วันที่ผลตรวจ: —');
await page.evaluate(prefix=>{records[0].delivery.submittedAt='2026-11-29T20:30:00Z';prefix==='contract'?renderContractor():renderInspector();},prefix);assert.match(await rows.nth(0).locator('.workJobDates').textContent(),/03:30/);
await page.evaluate(prefix=>{records[0].surveyDate='2026-11-10';prefix==='contract'?renderContractor():renderInspector();},prefix);assert.match(await rows.nth(0).locator('.workJobDates').textContent(),/วันที่สำรวจ: 10\/11\/2569/);await page.evaluate(()=>records[0].surveyDate='2026-11-11');
// Calendar-driven inclusive date filtering affects list, summary and markers together.
await page.evaluate(prefix=>{const input=document.getElementById(prefix+'OrderFrom');input.click();chooseCalendarDate('2026-11-12');},prefix);
assert.equal(await rows.count(),1);assert.match(await rows.first().textContent(),/222/);
assert.match(await page.textContent('#'+prefix+'Summary'),/^1 งาน/);
await page.waitForFunction(prefix=>(prefix==='contract'?contractLayer:inspectLayer)?.getLayers().length===1,prefix);
await page.evaluate(prefix=>{document.getElementById(prefix+'OrderTo').click();chooseCalendarDate('2026-11-11');},prefix);assert.equal(await rows.count(),0);assert.match(await page.textContent('#'+prefix+'OrderDateStatus'),/ต้องไม่เกิน/);
await page.evaluate(prefix=>clearWorkOrderDates(prefix),prefix);assert.equal(await rows.count(),2);
await page.evaluate(prefix=>{document.getElementById(prefix+'OrderTo').click();chooseCalendarDate('2026-11-11');},prefix);assert.equal(await rows.count(),1);assert.match(await rows.first().textContent(),/111/);
await page.evaluate(prefix=>clearWorkOrderDates(prefix),prefix);
for(const width of [320,390,1280]){await page.setViewportSize({width,height:900});await page.waitForTimeout(350);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);}
await page.evaluate(prefix=>{records.push({id:'p1',pea:'333',patrolJob:'Patrol 05',surveyDate:'2026-11-12',latitude:12.7,longitude:99.9},{id:'p2',pea:'444',patrolJob:'Patrol 05',surveyDate:'2026-11-11',latitude:12.8,longitude:99.9});selectWorkType(prefix,'patrol');},prefix);
assert.equal(await rows.count(),2);assert.match(await rows.first().locator('.workJobDates').textContent(),/วันที่สำรวจ: 12\/11\/2569/);
await page.evaluate(prefix=>{document.getElementById(prefix+'OrderFrom').click();chooseCalendarDate('2026-11-12');document.getElementById(prefix+'OrderTo').click();chooseCalendarDate('2026-11-12');},prefix);
assert.equal(await rows.count(),1);assert.match(await rows.first().textContent(),/333/);
await page.evaluate(prefix=>{clearWorkOrderDates(prefix);selectWorkType(prefix,'wbs');records=records.filter(r=>r.wbs);},prefix);
await page.evaluate(()=>records[0].delivery.submittedAt='2026-11-29T18:30:00Z');
}
assert.equal(await page.evaluate(()=>workEventDate('bad-date')),'—');assert.deepEqual(errors,[]);console.log('PASS work list survey date and delivery/inspection timestamps in Thai/Bangkok, empty dates, cache invalidation, calendar date ranges, map/list counts and mobile layout');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
