const fs=require('fs'),vm=require('vm'),assert=require('assert/strict'),crypto=require('crypto');
const sheets=new Map(),files=[];let email='contractor@example.test',failStatus=false,failWrite=false;
function makeSheet(name){const rows=[],notes={};const s={rows,getMaxColumns:()=>48,insertColumnsAfter:()=>{},getLastRow:()=>rows.length,setFrozenRows:()=>{},getRange:(r,c,n=1,w=1)=>({getValues:()=>rows.slice(r-1,r-1+n).map(row=>Array.from({length:w},(_,i)=>row[c-1+i]===undefined?'':row[c-1+i])),setValues:vs=>{if(name==='ContractorWork'&&failWrite)throw Error('write failed');vs.forEach((row,i)=>{rows[r-1+i] ||= [];row.forEach((v,j)=>rows[r-1+i][c-1+j]=typeof v==='string'&&v.startsWith("'")?v.slice(1):v)});},setValue:v=>{if(failStatus)throw Error('status failed');rows[r-1][c-1]=v;},setNumberFormat:()=>{},getNote:()=>notes[r]||'',setNote:v=>notes[r]=v})};sheets.set(name,s);return s;}
const props={ALLOWED_EMAILS:email,PHOTO_FOLDER_ID:'shared-folder'};
const folder={createFile:blob=>{const f={name:blob.name,trashed:false,getUrl:()=>`https://drive.google.com/file/d/photo-${files.length}/view`,setTrashed:b=>f.trashed=b};files.push(f);return f;}};
const book={getSheetByName:name=>sheets.get(name)||null,insertSheet:makeSheet};
const c=vm.createContext({Session:{getActiveUser:()=>({getEmail:()=>email})},PropertiesService:{getScriptProperties:()=>({getProperty:k=>props[k]})},SpreadsheetApp:{openById:()=>book,flush:()=>{}},LockService:{getScriptLock:()=>({waitLock:()=>{},releaseLock:()=>{}})},DriveApp:{getFolderById:id=>{assert.equal(id,'shared-folder');return folder;}},Utilities:{DigestAlgorithm:{SHA_256:'sha256'},computeDigest:(a,t)=>crypto.createHash(a).update(t).digest(),base64Encode:b=>Buffer.from(b).toString('base64'),base64Decode:s=>Buffer.from(s,'base64'),newBlob:(bytes,mime,name)=>({bytes,mime,name})}});
vm.runInContext(fs.readFileSync(__dirname+'/Code.gs','utf8'),c);
c.canAccessWork_=()=>true;c.accountSession_=()=>({role:"user"});c.maintenanceUser_=()=>c.googleUser_();
c.accountSession_=()=>({role:'admin'});
const source={wbs:'WBS-A',tr:'TR-X',year:'2027'},ref={source,pageId:'map-page-12345',pointId:'point-d-12345'};
let mapLabel='D';c.mapWorkPages_=()=>[{pageId:ref.pageId,groups:[{name:'TR-X',color:'#60218a',points:[{id:ref.pointId,label:mapLabel,jobAliases:mapLabel==='D'?[]:['D'],x:.2,y:.3},{id:'point-e-12345',label:'E',x:.3,y:.3}]}]}];
const base={budgetYear:'2027',wbs:'WBS-A',transformer:'TR-X',pole:'D',pea:'00001',jobType:'ปรับปรุง',machine:'เครื่องที่ 1',surveyDate:'2026-10-08',latlong:'12.5,99.8',wbsPoleRef:ref};
const first=c.savePatrol(base,'wbs-meter-first-12345');assert.ok(first.wbsPoleGroup.startsWith('wbs:'));assert.equal(first.wbsPoleRef.pointId,ref.pointId);
const retry=c.savePatrol(base,'wbs-meter-first-12345');assert.equal(retry.wbsPoleGroup,first.wbsPoleGroup);assert.equal(sheets.get('DATA').rows.length,2);
assert.throws(()=>c.savePatrol({...base,pea:'00002'},'wbs-meter-duplicate-12345'),/บันทึกในเสานี้แล้ว/);
assert.throws(()=>c.savePatrol({...base,machine:'เครื่องที่ 9'},'wbs-meter-invalid-12345'),/1–8/);
assert.throws(()=>c.savePatrol({...base,machine:'เครื่องที่ 2',wbsPoleRef:{...ref,pointId:'missing'}},'wbs-point-missing-12345'),/ไม่พบจุดเสา/);
assert.throws(()=>c.savePatrol({...base,machine:'เครื่องที่ 2',wbsPoleRef:{...ref,source:{...source,wbs:'OTHER'}}},'wbs-scope-wrong-12345'),/ไม่ตรง/);
const second=c.savePatrol({...base,pea:'00002',machine:'เครื่องที่ 5'},'wbs-meter-second-12345');assert.equal(second.wbsPoleGroup,first.wbsPoleGroup);
const other=c.savePatrol({...base,pole:'E',pea:'00003',wbsPoleRef:{...ref,pointId:'point-e-12345'}},'wbs-meter-other-12345');assert.notEqual(other.wbsPoleGroup,first.wbsPoleGroup,'same GPS does not join different map points');
let jobs=c.listPatrol(),one=jobs.find(r=>r.id===first.id),two=jobs.find(r=>r.id===second.id);assert.equal(one.wbsPoleGroup,two.wbsPoleGroup);assert.equal(one.patrolPoleGroup,'');assert.equal(two.machine,'เครื่องที่ 5');
assert.throws(()=>c.updatePatrol(two.id,{...two,machine:'เครื่องที่ 1'},two),/บันทึกในเสานี้แล้ว/);
c.updatePatrol(two.id,{...two,machine:'เครื่องที่ 2'},two);jobs=c.listPatrol();two=jobs.find(r=>r.id===second.id);assert.equal(two.machine,'เครื่องที่ 2');
assert.throws(()=>c.updatePatrol(two.id,{...two,wbsPoleRef:{...ref,pointId:'point-e-12345'},pole:'E'},two),/ผูกกับเสาอื่น/);
const moves=[one,two].map(r=>({recordId:r.id,expectedGroup:r.wbsPoleGroup,expectedLatitude:Number(r.latitude),expectedLongitude:Number(r.longitude),latitude:12.6,longitude:99.9}));assert.throws(()=>c.saveWorkCoordinates({requestId:'move-wbs-partial-12345',moves:[moves[0]]}),/ทั้งกลุ่ม|ครบ/);c.saveWorkCoordinates({requestId:'move-wbs-whole-12345',moves});jobs=c.listPatrol();assert.ok(jobs.filter(r=>r.wbsPoleGroup===first.wbsPoleGroup).every(r=>Number(r.latitude)===12.6));
// Pre-existing ungrouped WBS meters on the same saved point are adopted, never duplicated.
c.savePatrol({...base,wbsPoleRef:undefined,pole:'E',pea:'00004',machine:'เครื่องที่ 5'},'legacy-wbs-meter-12345');
const adopted=c.savePatrol({...base,pole:'E',pea:'00005',machine:'เครื่องที่ 2',wbsPoleRef:{...ref,pointId:'point-e-12345'}},'wbs-adopt-legacy-12345');assert.equal(c.listPatrol().find(r=>r.id==='legacy-wbs-meter-12345').wbsPoleGroup,adopted.wbsPoleGroup);
// A stable point ID remains linked if a map editor renames the point and retains its alias.
mapLabel='D1';one=c.listPatrol().find(r=>r.id===first.id);c.updatePatrol(one.id,{...one,note:'ตรวจเสาเดิม'},one);assert.equal(c.listPatrol().find(r=>r.id===first.id).wbsPoleGroup,first.wbsPoleGroup);
c.accountSession_=()=>({role:'contractor'});assert.throws(()=>c.savePatrol(base,'contractor-wbs-denied-12345'),/สิทธิ์ผู้รับจ้าง/);
console.log('PASS WBS map-point persistence, retry, duplicate-machine validation, skipped machine numbers, edit conflicts, same-GPS separation, full-group coordinate moves, legacy adoption, stable renaming and permissions');
