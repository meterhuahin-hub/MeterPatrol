// Builds web/public from the Apps Script sources: the same Index.html the Apps Script app serves,
// plus a flag that routes rpc() through /api/rpc and the Google sign-in gate.
// For speed on phones the big inline scripts are moved to content-hashed files under /assets/
// (cached for a year by vercel.json), loaded with defer in their original order, and the barcode
// decoder is left out of the page so it only downloads when someone opens the scanner.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';
const here=path.dirname(fileURLToPath(import.meta.url)),gas=path.join(here,'../patrol-google');
const BIG_SCRIPT=20000;

export function buildHtml(){
  const ctx=vm.createContext({HtmlService:{createTemplateFromFile:name=>({getRawContent:()=>fs.readFileSync(path.join(gas,name+'.html'),'utf8')})}});
  vm.runInContext(fs.readFileSync(path.join(gas,'Code.gs'),'utf8'),ctx);
  const html=ctx.appHtml_(),at=html.indexOf('<head>');if(at<0)throw new Error('Index.html has no <head>');
  const inject='<script>window.MP_WEB=true</script><script src="/google-gate.js" defer></script>';
  return html.slice(0,at+6)+inject+html.slice(at+6);
}

function scriptName(body){
  if(/Leaflet \d+\.\d+\.\d+, a JS library for interactive maps/.test(body.slice(0,400)))return 'leaflet';
  if(/function loadPeaBarcodeLibrary/.test(body))return 'app';
  if(/^\/\* @zxing\/library/.test(body.trimStart())||/BrowserMultiFormatReader/.test(body))return 'zxing';
  if(/MarkerCluster/.test(body))return 'markercluster';
  throw new Error('Unknown large inline script: '+body.slice(0,80));
}

export function splitAssets(html){
  const assets=[];let zxing='';
  const page=html.replace(/<script>([\s\S]*?)<\/script>/g,(whole,body)=>{
    if(body.length<BIG_SCRIPT)return whole;
    const name=scriptName(body),file='/assets/'+name+'.'+crypto.createHash('sha256').update(body).digest('hex').slice(0,10)+'.js';
    assets.push({file,body});
    if(name==='zxing'){zxing=file;return '';}
    return '<script src="'+file+'" defer></script>';
  });
  if(!zxing)throw new Error('Barcode decoder was not found in the page');
  const flag='<script>window.MP_WEB=true</script>';
  return {html:page.replace(flag,'<script>window.MP_WEB=true;window.MP_ZXING_SRC="'+zxing+'"</script>'),assets};
}

export function buildSite(out){
  const {html,assets}=splitAssets(buildHtml());
  fs.rmSync(path.join(out,'assets'),{recursive:true,force:true});
  fs.mkdirSync(path.join(out,'assets'),{recursive:true});
  for(const a of assets)fs.writeFileSync(path.join(out,a.file),a.body);
  fs.writeFileSync(path.join(out,'index.html'),html);
  fs.copyFileSync(path.join(here,'src/google-gate.js'),path.join(out,'google-gate.js'));
  return {html,assets};
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
  const out=path.join(here,'public'),{html,assets}=buildSite(out);
  console.log('built',path.join(out,'index.html'),Buffer.byteLength(html),'bytes +',assets.map(a=>a.file).join(' '));
}
