import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import {buildSite} from '../build.mjs';

const out=fs.mkdtempSync(path.join(os.tmpdir(),'mp-build-'));
buildSite(out);
const html=fs.readFileSync(path.join(out,'index.html'),'utf8');
const inlineScripts=[...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
const srcScripts=[...html.matchAll(/<script\s+src="([^"]+)"([^>]*)><\/script>/g)].map(m=>({src:m[1],attrs:m[2]}));
const sha=text=>crypto.createHash('sha256').update(text).digest('hex').slice(0,10);

test('no large inline script is left in the page', ()=>{
  assert.ok(inlineScripts.every(s=>s.length<20000),'inline sizes: '+inlineScripts.map(s=>s.length).join(','));
  assert.ok(Buffer.byteLength(html)<400000,'index.html is '+Buffer.byteLength(html)+' bytes');
});

test('Leaflet, MarkerCluster and the app load as ordered deferred files with content hashes', ()=>{
  const assets=srcScripts.filter(s=>s.src.startsWith('/assets/'));
  assert.deepEqual(assets.map(s=>s.src.replace(/\.[0-9a-f]{10}\.js$/,'')),['/assets/leaflet','/assets/markercluster','/assets/app']);
  for(const s of assets){
    assert.match(s.attrs,/\bdefer\b/);
    const body=fs.readFileSync(path.join(out,s.src),'utf8');
    assert.equal(s.src.match(/\.([0-9a-f]{10})\.js$/)[1],sha(body));
  }
  assert.match(fs.readFileSync(path.join(out,assets[0].src),'utf8'),/Leaflet 1\.9\.4/);
  assert.match(fs.readFileSync(path.join(out,assets[2].src),'utf8'),/function loadPeaBarcodeLibrary/);
});

test('the barcode decoder is not loaded at start, only offered as a file', ()=>{
  assert.ok(!srcScripts.some(s=>/zxing/.test(s.src)));
  assert.ok(!inlineScripts.some(s=>s.includes('BrowserMultiFormatReader')&&s.length>20000));
  const m=html.match(/window\.MP_ZXING_SRC="(\/assets\/zxing\.[0-9a-f]{10}\.js)"/);
  assert.ok(m,'MP_ZXING_SRC is set');
  assert.match(fs.readFileSync(path.join(out,m[1]),'utf8'),/BrowserMultiFormatReader/);
});

test('the gate script still comes first in <head>', ()=>{
  const head=html.slice(0,html.indexOf('</head>'));
  assert.ok(head.indexOf('window.MP_WEB=true')<head.indexOf('/google-gate.js'));
  assert.ok(head.indexOf('/google-gate.js')<head.indexOf('<script src="/assets/'));
  assert.match(head,/<script src="\/google-gate.js" defer><\/script>/,'gate does not block first paint and still runs before the deferred app');
});

test('hashed assets are cached for a year, the page is not', ()=>{
  const config=JSON.parse(fs.readFileSync(new URL('../vercel.json',import.meta.url),'utf8'));
  const rule=(config.headers||[]).find(h=>h.source==='/assets/(.*)');
  assert.ok(rule,'has /assets header rule');
  assert.equal(rule.headers.find(h=>h.key.toLowerCase()==='cache-control').value,'public, max-age=31536000, immutable');
  assert.ok(!(config.headers||[]).some(h=>h.source==='/(.*)'||h.source==='/index.html'));
});
