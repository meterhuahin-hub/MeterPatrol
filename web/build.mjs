// Builds web/public from the Apps Script sources: the same Index.html the Apps Script app serves,
// plus a flag that routes rpc() through /api/rpc and the Google sign-in gate.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {fileURLToPath} from 'node:url';
const here=path.dirname(fileURLToPath(import.meta.url)),gas=path.join(here,'../patrol-google');
export function buildHtml(){
  const ctx=vm.createContext({HtmlService:{createTemplateFromFile:name=>({getRawContent:()=>fs.readFileSync(path.join(gas,name+'.html'),'utf8')})}});
  vm.runInContext(fs.readFileSync(path.join(gas,'Code.gs'),'utf8'),ctx);
  const html=ctx.appHtml_(),at=html.indexOf('<head>');if(at<0)throw new Error('Index.html has no <head>');
  const inject='<script>window.MP_WEB=true</script><script src="/google-gate.js"></script>';
  return html.slice(0,at+6)+inject+html.slice(at+6);
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const out=path.join(here,'public');fs.mkdirSync(out,{recursive:true});
  fs.writeFileSync(path.join(out,'index.html'),buildHtml());
  fs.copyFileSync(path.join(here,'src/google-gate.js'),path.join(out,'google-gate.js'));
  console.log('built',path.join(out,'index.html'));
}
