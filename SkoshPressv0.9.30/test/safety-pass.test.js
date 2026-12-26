'use strict';
// Boundary Verification
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {resourcePath,RESOURCE_TYPES,safePrintMarkup,safeStandaloneHtml,STANDALONE_CSP}=require('../lib/security');
const {boundProject}=require('../lib/project-boundary');
const {normalizeProject}=require('../lib/projects');
const {exclusiveOperation}=require('../lib/native-operation');
const root=path.resolve(__dirname,'..');
test('every referenced editor resource is explicitly approved and exists',()=>{
 const html=fs.readFileSync(path.join(root,'src/index.html'),'utf8');
 for(const m of html.matchAll(/<(script|link|img)\b[^>]*?\b(?:src|href)="([^"]+)"/g)){
  const url=new URL(m[2],'skosh://app/src/index.html');
  if(url.protocol==='data:')continue;
  const resource=resourcePath(root,url.href);
  assert.ok(resource,m[2]);assert.ok(fs.statSync(resource.target).isFile());
  if(m[1]==='link'&&m[0].includes('rel="stylesheet"'))assert.match(resource.mime,/^text\/css/);
  if(m[1]==='script')assert.match(resource.mime,/javascript/);
 }
 assert.equal(RESOURCE_TYPES['/src/interface.css'],'text/css; charset=utf-8');
});
test('portable publication policy must be active before publication content',()=>{
 const meta=`<meta http-equiv="Content-Security-Policy" content="${STANDALONE_CSP}">`;
 const prefix='<!doctype html><html lang="en"><head><meta charset="utf-8">';
 assert.ok(safeStandaloneHtml(prefix+meta+'<title>Paper &amp; ink</title></head><body><p>Proof</p></body></html>'));
 for(const bad of ['<title>'+meta+'</title>','<!--'+meta+'-->','<style>'+meta+'</style>','</head><body>'+meta,'<meta name="description" content="Earlier content">'+meta])assert.equal(safeStandaloneHtml(prefix+bad+'</head><body></body></html>'),false);
});
test('print validator rejects unexpected elements, request attributes and obscured CSS',()=>{
 for(const bad of ['<picture></picture>','<a href="#p" ping="https://example.invalid/">Proof</a>','<p style="background:&#117;rl(x)">','<style>p{background:url(relative.png)}</style>','<style>p{background:image-set("relative.png" 1x)}</style>','<style>p{background:u/**/rl(x)}</style>','<p>unclosed <','<p\u0000>'])assert.equal(safePrintMarkup(bad),false,bad);
 assert.ok(safePrintMarkup('<style>@font-face{font-family:local;src:url("data:font/ttf;base64,AAAA")}</style><p style="font-family:&quot;local&quot;">Paper &amp; ink</p>'));
});
test('project structure rejects cycles, nesting, unsupported objects and oversized unknown data',()=>{
 const cyclic={};cyclic.self=cyclic;assert.throws(()=>boundProject(cyclic,1000),/complex/);
 let nested={};for(let i=0;i<70;i++)nested={child:nested};assert.throws(()=>boundProject(nested,10000),/complex/);
 assert.throws(()=>boundProject({date:new Date()},1000),/complex/);
 assert.throws(()=>boundProject({extra:'x'.repeat(2000)},1000),/size limit/);
 assert.throws(()=>boundProject({extra:'\u0000'.repeat(100)},300),/size limit/);
 assert.doesNotThrow(()=>boundProject({pages:[{html:'<p>Paper</p>'}],note:undefined},1000));
 assert.throws(()=>normalizeProject({extra:nested}),/complex/);
});
test('native operations reject overlap and release their guard after errors',async()=>{
 const exclusive=exclusiveOperation('Already busy');let release;
 const first=exclusive(()=>new Promise(resolve=>{release=resolve;}));const second=exclusive(()=>42);
 const pending=first();await assert.rejects(second(),/Already busy/);release('done');assert.equal(await pending,'done');
 assert.equal(await second(),42);await assert.rejects(exclusive(()=>{throw Error('Write failed');})(),/Write failed/);assert.equal(await second(),42);
});
