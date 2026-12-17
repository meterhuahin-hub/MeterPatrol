const fs=require('fs'),vm=require('vm'),assert=require('assert/strict'),crypto=require('crypto');
const sheets=new Map(),files=[];let email='contractor@example.test',failStatus=false,failWrite=false;
function makeSheet(name){const rows=[],notes={};const s={rows,getMaxColumns:()=>48,insertColumnsAfter:()=>{},getLastRow:()=>rows.length,setFrozenRows:()=>{},getRange:(r,c,n=1,w=1)=>({getValues:()=>rows.slice(r-1,r-1+n).map(row=>Array.from({length:w},(_,i)=>row[c-1+i]===undefined?'':row[c-1+i])),setValues:vs=>{if(name==='ContractorWork'&&failWrite)throw Error('write failed');vs.forEach((row,i)=>{rows[r-1+i] ||= [];row.forEach((v,j)=>rows[r-1+i][c-1+j]=typeof v==='string'&&v.startsWith("'")?v.slice(1):v)});},setValue:v=>{if(failStatus)throw Error('status failed');rows[r-1][c-1]=v;},setNumberFormat:()=>{},getNote:()=>notes[r]||'',setNote:v=>notes[r]=v})};sheets.set(name,s);return s;}
const props={ALLOWED_EMAILS:email,PHOTO_FOLDER_ID:'shared-folder'};
const folder={createFile:blob=>{const f={name:blob.name,trashed:false,getUrl:()=>`https://drive.google.com/file/d/photo-${files.length}/view`,setTrashed:b=>f.trashed=b};files.push(f);return f;}};
const book={getSheetByName:name=>sheets.get(name)||null,insertSheet:makeSheet};
const c=vm.createContext({Session:{getActiveUser:()=>({getEmail:()=>email})},PropertiesService:{getScriptProperties:()=>({getProperty:k=>props[k]})},SpreadsheetApp:{openById:()=>book,flush:()=>{}},LockService:{getScriptLock:()=>({waitLock:()=>{},releaseLock:()=>{}})},DriveApp:{getFolderById:id=>{assert.equal(id,'shared-folder');return folder;}},Utilities:{DigestAlgorithm:{SHA_256:'sha256'},computeDigest:(a,t)=>crypto.createHash(a).update(t).digest(),base64Encode:b=>Buffer.from(b).toString('base64'),base64Decode:s=>Buffer.from(s,'base64'),newBlob:(bytes,mime,name)=>({bytes,mime,name})}});
vm.runInContext(fs.readFileSync(__dirname+'/Code.gs','utf8'),c);
c.canAccessWork_=()=>true;c.accountSession_=()=>({role:"user"});c.maintenanceUser_=()=>c.googleUser_();

const path=require('path'),{chromium,devices}=require('playwright');
c.accountSession_=()=>({role:'admin'});
const scope={wbs:'WBS-A',tr:'TR-X',year:'2027'},pageId='map-page-wbs-12345';
c.mapWorkPages_=()=>[{pageId,url:'https://drive.google.com/file/d/mapfixture/view',groups:[{name:'TR-X',color:'#60218a',points:[{id:'point-d-12345',label:'D',x:.2,y:.3},{id:'point-e-12345',label:'E',x:.6,y:.3}]}]}];c.mapTextPages_=()=>[];
(async()=>{const {buildSite}=await import('../web/build.mjs'),out=fs.mkdtempSync('/tmp/wbs-vercel-'),{html}=buildSite(out),browser=await chromium.launch({headless:true,executablePath:'/usr/bin/chromium'});try{
const context=await browser.newContext(devices['iPhone 13']),page=await context.newPage(),errors=[],calls=[];let image='',failAfterSave=true,supportsWbs=true;page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
await context.route('https://web.test/',r=>r.fulfill({contentType:'text/html',body:html}));await context.route('https://web.test/google-gate.js',r=>r.fulfill({contentType:'text/javascript',body:fs.readFileSync(path.join(__dirname,'../web/src/google-gate.js'),'utf8')}));await context.route(/^https:\/\/web.test\/assets\//,r=>r.fulfill({contentType:'text/javascript',body:fs.readFileSync(path.join(out,new URL(r.request().url()).pathname),'utf8')}));await context.route(/tile\.openstreetmap/,r=>r.abort());
const user={di:'admin',name:'Test',position:'Admin',role:'admin',active:true,electricityOffice:'กฟส.หห.',workTypes:['wbs','patrol']};
await context.route('https://web.test/api/rpc',async route=>{const {method,args}=route.request().postDataJSON();calls.push({method,args});let result=[];try{if(method==='getLoginInfo')result={email,canBootstrap:false};else if(method==='getAccountSession')result=user;else if(method==='listElectricityOffices')result=['กฟส.หห.'];else if(method==='listReportMapScopes')result=[scope];else if(method==='listPatrol')result=c.listPatrol();else if(method==='getFieldSurveyMap'){result=c.getFieldSurveyMap(...args);if(!supportsWbs)delete result.wbsMetersVersion;}else if(method==='getReportMapPageImage')result=image;else if(method==='getSurveyTransformerNavigation')result={latlong:'',startLatlong:''};else if(method==='savePatrol'){result=c.savePatrol(...args);if(failAfterSave){failAfterSave=false;throw Error('จำลองส่งสำเร็จแต่ไม่ได้รับคำตอบ');}}else if(method==='updatePatrol')result=c.updatePatrol(...args);else if(method==='getWorkPhotoThumbnails')result={survey:[null,null],delivery:[null,null],inspection:[null,null]};await route.fulfill({contentType:'application/json',body:JSON.stringify({ok:true,result})});}catch(error){await route.fulfill({contentType:'application/json',body:JSON.stringify({ok:false,error:error.message})});}});
await page.addInitScript(()=>sessionStorage.setItem('patrol-di-session','t'));await page.goto('https://web.test/');await page.waitForFunction(()=>connected&&signedAccount);
image=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=1200;c.height=800;const x=c.getContext('2d');x.fillStyle='#f5f3ed';x.fillRect(0,0,1200,800);return c.toDataURL('image/jpeg');});
await page.evaluate(async()=>{navigate('survey');await loadSurveyMapChoices();restoreSurveyScope('2027','WBS-A','TR-X');await openFieldSurveyMap();});await page.getByRole('button',{name:'D • 0 งาน',exact:true}).tap();await page.waitForFunction(()=>document.getElementById('surveyEntryDialog').open);assert.equal(await page.locator('#patrolMachineChoices').isVisible(),true);assert.equal(await page.inputValue('#machine'),'เครื่องที่ 1');
await page.locator('#pea').fill('000111');await page.selectOption('#phase','15(45) 1 เฟส');await page.selectOption('#poleSize','เสา 8-9');await page.selectOption('#jobType','ปรับปรุง');await page.locator('#latlong').fill('12.5,99.8');await page.locator('#note').fill('เฉพาะเครื่อง 1');await page.evaluate(image=>{beforeData=image;document.querySelector('[data-key="new_wire_2x10"]').value='7';updateSurveySaveButton();},image);
await page.locator('#saveWbsNext').click();await page.waitForFunction(()=>!surveySaving);assert.equal(sheets.get('DATA').rows.length,2);assert.equal(await page.inputValue('#pea'),'000111');assert.ok(await page.evaluate(()=>Boolean(beforeData)));assert.equal(await page.locator('#surveyEntryDialog').evaluate(d=>d.open),true);
await page.locator('#saveWbsNext').click();await page.waitForFunction(()=>!surveySaving&&document.getElementById('machine').value==='เครื่องที่ 2');assert.equal(sheets.get('DATA').rows.length,2,'retry does not duplicate the first meter');assert.equal(await page.locator('#surveyEntryDialog').evaluate(d=>d.open),true);
for(const [id,value] of [['budgetYear','2570'],['wbs','WBS-A'],['transformer','TR-X'],['pole','D'],['latlong','12.5,99.8'],['poleSize','เสา 8-9'],['electricityOffice','กฟส.หห.']])assert.equal(await page.inputValue('#'+id),value,id+' is preserved');for(const id of ['pea','phase','jobType','note'])assert.equal(await page.inputValue('#'+id),'');assert.equal(await page.evaluate(()=>beforeData+afterData),'');assert.ok(await page.evaluate(()=>[...document.querySelectorAll('[data-key]')].every(e=>Number(e.value)===0)));assert.match(await page.locator('#patrolMachineChoices [data-machine="เครื่องที่ 1"]').textContent(),/✓/);
for(const width of [320,390,1000]){await page.setViewportSize({width,height:844});assert.equal(await page.locator('#surveyEntryDialog').evaluate(d=>d.scrollWidth<=d.clientWidth),true);assert.ok((await page.locator('#saveWbsNext').boundingBox()).height>=44);}await page.setViewportSize({width:390,height:844});await page.screenshot({path:'/tmp/wbs-pole-meters-mobile.png'});await page.locator('#patrolMachineChoices [data-machine="เครื่องที่ 5"]').click();assert.equal(await page.inputValue('#machine'),'เครื่องที่ 5');await page.locator('#pea').fill('000555');await page.selectOption('#phase','30(100) 3 เฟส');await page.selectOption('#jobType','สับเปลี่ยนมิเตอร์');await page.locator('#saveBtn').click();await page.waitForFunction(()=>!surveySaving&&!document.getElementById('surveyEntryDialog').open);await page.waitForFunction(()=>records.length===2&&document.querySelectorAll('#fieldMapImageHost svg').length===1);
let jobs=c.listPatrol();assert.equal(new Set(jobs.map(r=>r.wbsPoleGroup)).size,1);assert.ok(jobs.every(r=>r.wbsPoleRef.pointId==='point-d-12345'));assert.deepEqual(await page.evaluate(()=>orderedReport(records).map(r=>r.machine)),['เครื่องที่ 1','เครื่องที่ 5']);
await page.getByRole('button',{name:'D • 2 งาน',exact:true}).tap();await page.locator('#fieldMapSelectPole').click();await page.waitForFunction(()=>document.getElementById('surveyEntryDialog').open);assert.equal(await page.inputValue('#machine'),'เครื่องที่ 2');await page.locator('#patrolMachineChoices [data-machine="เครื่องที่ 1"]').click();await page.waitForFunction(()=>Boolean(editingRecord));assert.equal(await page.inputValue('#pea'),'000111');assert.equal(await page.inputValue('#machine'),'เครื่องที่ 1');
await page.evaluate(()=>{closeSurveyEntryPopup();closeFieldSurveyMap();navigate('contractor');openContractJob(records[0].id);});assert.equal(await page.locator('#contractPoleGroup .poleMember').count(),2);assert.match(await page.locator('#contractPoleGroup .poleMember').first().textContent(),/เครื่องที่ 1/);assert.equal(await page.evaluate(()=>contractLayer.getVisibleParent(contractLayer.getLayers()[0])===contractLayer.getVisibleParent(contractLayer.getLayers()[1])),true,'work map has a single explicit group');
await page.evaluate(()=>{navigate('inspector');openInspectJob(records[0].id);stageWorkCoordinates(records[0],{lat:12.6,lng:99.9},true);});assert.equal(await page.evaluate(()=>workCoordinateDrafts.size),2);assert.equal(await page.locator('#inspectPoleGroup .poleMember').count(),2);
await page.reload();await page.waitForFunction(()=>connected&&records.length===2);assert.deepEqual(await page.evaluate(()=>orderPatrolGroupRecords(records).map(r=>r.machine)),['เครื่องที่ 1','เครื่องที่ 5']);
await page.evaluate(async()=>{navigate('survey');await loadSurveyMapChoices();restoreSurveyScope('2027','WBS-A','TR-X');await openFieldSurveyMap();});
await page.getByRole('button',{name:'E • 0 งาน',exact:true}).tap();
await page.selectOption('#poleSize','เมนชายคา');
assert.equal(await page.locator('#roomGrid button').count(),5);
assert.equal(await page.locator('#patrolMachineChoices button:visible').count(),2);
await page.fill('#latlong','12.5,99.8');
for(let i=0;i<10;i++){
 assert.equal(await page.innerText('#roomGrid [aria-pressed=true]'),'0'+(1+Math.floor(i/2)));
 assert.equal(await page.inputValue('#machine'),'เครื่องที่ '+(1+i%2));
 await page.fill('#pea','300'+i);await page.selectOption('#phase','15(45) 1 เฟส');await page.selectOption('#jobType','ปรับปรุง');
 assert.equal(await page.inputValue(i%2?'[data-key=wood_60]':'[data-key=wood_20]'),'1');
 await page.click('#saveWbsNext');await page.waitForFunction(n=>!surveySaving&&records.length===n,i+3,{timeout:4000});
}
assert.equal(await page.locator('#roomGrid button').count(),10);
await page.locator('#wbsRooms .roomActions button').first().click();
assert.equal(await page.locator('#roomGrid button').count(),15);

await page.locator('#roomGrid button').filter({hasText:/^12$/}).click();
assert.equal(await page.innerText('#roomGrid [aria-pressed=true]'),'12');
await page.fill('#roomQuery','A1');await page.press('#roomQuery','Enter');
assert.equal(await page.innerText('#roomGrid [aria-pressed=true]'),'A1');
assert.equal(await page.evaluate(()=>nextRoomSlot([],'A1',2).room),'A2');
for(const width of [320,390]){await page.setViewportSize({width,height:844});assert.ok(await page.locator('#surveyEntryDialog').evaluate(d=>d.scrollWidth<=d.clientWidth));}
await page.fill('#pea','40001');await page.selectOption('#phase','15(45) 1 เฟส');await page.selectOption('#jobType','ปรับปรุง');
await page.click('#saveBtn');await page.waitForFunction(()=>!surveySaving&&!document.getElementById('surveyEntryDialog').open);
const rooms=c.listPatrol().filter(r=>r.room);
assert.equal(rooms.length,11);assert.equal(new Set(rooms.map(r=>r.wbsPoleGroup)).size,1);
assert.equal(rooms[0].room,'A1');
await page.reload();await page.waitForFunction(()=>connected&&records.length===13);
assert.deepEqual(await page.evaluate(()=>orderedReport(records.filter(r=>r.room)).map(r=>r.room)),['01','01','02','02','03','03','04','04','05','05','A1']);
await page.evaluate(async()=>{navigate('survey');await loadSurveyMapChoices();restoreSurveyScope('2027','WBS-A','TR-X');await openFieldSurveyMap();});
await page.getByRole('button',{name:'E • 11 งาน',exact:true}).tap();
await page.click('#fieldMapSelectPole');
assert.equal(await page.innerText('#roomGrid [aria-pressed=true]'),'06');
assert.equal(await page.inputValue('#latlong'),'12.5,99.8');
await page.locator('#roomGrid button').filter({hasText:/^01$/}).click();
assert.ok(await page.isDisabled('#saveBtn'));
await page.click('#patrolMachineChoices [data-machine="เครื่องที่ 2"]');
assert.equal(await page.inputValue('#pea'),'3001');
await page.evaluate(()=>{closeSurveyEntryPopup();closeFieldSurveyMap();navigate('contractor');openContractJob(records.find(r=>r.room).id);});
assert.match(await page.innerText('#contractPoleGroup'),/ห้อง A1 • เครื่องที่ 1/);
await page.evaluate(()=>{navigate('inspector');openInspectJob(records.find(r=>r.room).id);});
assert.match(await page.innerText('#inspectPoleGroup'),/ห้อง 02 • เครื่องที่ 2/);
supportsWbs=false;await page.evaluate(async()=>{navigate('survey');await loadSurveyMapChoices();restoreSurveyScope('2027','WBS-A','TR-X');await openFieldSurveyMap();});await page.getByRole('button',{name:'D • 2 งาน',exact:true}).tap();await page.locator('#fieldMapSelectPole').click();await page.waitForFunction(()=>document.getElementById('surveyEntryDialog').open);assert.equal(await page.locator('#saveWbsNext').isHidden(),true,'new UI is not enabled against an older backend');assert.deepEqual(errors,[]);assert.ok(calls.some(call=>call.method==='savePatrol'&&call.args[0].wbsPoleRef));console.log('PASS Vercel-built WBS multi-meter form, real server persistence, lost-response retry, shared fields, cleared meter fields/photos/materials, 1→5 selection, edit saved slot, ordered report, contractor/inspector groups, coordinate drafts, eaves room advancement, custom names, reload and editing');await context.close();
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
