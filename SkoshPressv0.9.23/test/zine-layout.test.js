'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const Z=require('../lib/zine-layout');
const {plan}=require('../lib/print-lab');
const {safePrintMarkup}=require('../lib/security');
const {validateProject}=require('../lib/projects');
const doc=(config,count=config.count)=>({format:'skosh-press-1',version:5,name:'Folded publication',paper:config.paper,pages:Array.from({length:count},(_,i)=>({id:'page-'+i,frames:[]})),stories:{},fonts:[]});
test('mini zine cells cover the sheet exactly and rotate only the upper row',()=>{
 for(const stock of Object.keys(Z.stocks)){
  const c=Z.setup(stock,'mini');const d=doc(c);validateProject(d);const p=Z.miniPlan(d,stock);
  assert.deepEqual(p.cells.map(c=>c.page),[5,4,3,2,6,7,8,1]);
  assert.deepEqual(p.cells.map(c=>c.rotation),[180,180,180,180,0,0,0,0]);
  assert.equal(p.cells[3].x+p.cells[3].width,p.width);
  assert.equal(p.cells[7].y+p.cells[7].height,p.height);
  assert.equal(p.cells.reduce((sum,c)=>sum+c.width*c.height,0).toFixed(6),(p.width*p.height).toFixed(6));
 }
});
test('mini zine export rejects wrong dimensions and page count',()=>{
 const d=doc(Z.setup('letter','mini'));assert.throws(()=>Z.miniPlan(d,'a4'),/Page sizes/);d.pages.pop();assert.throws(()=>Z.miniPlan(d,'letter'),/exactly eight/);
});
test('saddle setup reserves printer margins and fits the declared stock',()=>{
 for(const stock of Object.keys(Z.stocks))for(const margin of [0,5,25]){
  const c=Z.setup(stock,'saddle',12,margin);const d=doc(c);validateProject(d);const p=plan(d,c.profile);assert.equal(p.physicalFit,true);assert.equal(p.sheetsPerCopy,3);
 }
});
test('print run calculations and padding are bounded',()=>{
 assert.deepEqual(Z.run(9,25,'saddle'),{blanks:3,sheetsPerCopy:3,totalSheets:75,printedSides:150});
 assert.deepEqual(Z.run(8,25,'mini'),{blanks:0,sheetsPerCopy:1,totalSheets:25,printedSides:25});
 assert.equal(Z.padding(699),1);assert.equal(Z.padding(700),0);
 for(const n of [0,1.5,100001,NaN])assert.throws(()=>Z.run(8,n,'mini'));
 assert.throws(()=>Z.setup('letter','saddle',5));assert.throws(()=>Z.setup('letter','mini',8,NaN));assert.throws(()=>Z.setup('constructor','mini'));
});
test('sheet markup preserves content, clips panels, and makes fold guides optional',()=>{
 const p=Z.miniPlan(doc(Z.setup('letter','mini')),'letter'),markup=Z.miniMarkup(p,i=>`<p>Panel ${i+1}</p>`),proof=Z.miniMarkup(p,i=>`<p>Panel ${i+1}</p>`,true);
 assert.equal((markup.match(/class="zine-panel"/g)||[]).length,8);assert.equal((markup.match(/overflow:hidden/g)||[]).length,8);assert.equal((markup.match(/rotate\(180deg\)/g)||[]).length,4);assert.ok(!markup.includes('zine-fold-guide'));assert.equal((proof.match(/class="zine-fold-guide"/g)||[]).length,6);assert.ok(safePrintMarkup(proof));
});
test('four-panel sheet modes have exact stock dimensions, left-to-right order and distinct fold guides',()=>{
 for(const stock of Object.keys(Z.stocks))for(const mode of ['accordion','gatefold']){
  const c=Z.setup(stock,mode),d=doc(c);validateProject(d);const p=Z.foldedPlan(d,stock,mode);
  assert.equal(c.count,4);assert.deepEqual(p.cells.map(x=>x.page),[1,2,3,4]);assert.ok(p.cells.every(x=>x.rotation===0&&x.height===p.height));assert.equal(p.cells[3].x+p.cells[3].width,p.width);
  const proof=Z.miniMarkup(p,i=>`<p>Panel ${i+1}</p>`,true);assert.equal((proof.match(/zine-fold-guide/g)||[]).length,mode==='accordion'?3:2);assert.ok(safePrintMarkup(proof));
  assert.deepEqual(Z.run(4,50,mode),{blanks:0,sheetsPerCopy:1,totalSheets:50,printedSides:50});
  assert.throws(()=>Z.foldedPlan(doc(c,8),stock,mode),/four panels/);assert.throws(()=>Z.run(8,50,mode),/four panels/);
 }
});
