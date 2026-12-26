'use strict';
// Brush Regression
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const Ink=require('../lib/lettering-ink');
const Vector=require('../lib/vector-font');
const Tools=require('../lib/glyph-tools');
const Editable=require('../lib/editable-font');
const {resourcePath}=require('../lib/security');
const root=path.resolve(__dirname,'..');
const settings={radius:36,ratio:.4,angle:-35,start:0,end:0,smooth:0,detail:2.5,mirror:true};
function recorder(){
  const marks=[];
  const noop=()=>{};
  return {marks,canvas:{width:760,height:960},ellipse:(...args)=>marks.push(args),
    clearRect:()=>{marks.length=0;},beginPath:noop,closePath:noop,moveTo:noop,fill:noop,
    save:noop,restore:noop,resetTransform:noop,getImageData:()=>({data:new Uint8Array(760*960*4)})};
}
test('the local brush module loads after vector support and before the editor',()=>{
  const html=fs.readFileSync(path.join(root,'src/index.html'),'utf8');
  const scripts=[...html.matchAll(/<script defer src="([^"]+)"/g)].map(m=>m[1]);
  const index=scripts.indexOf('../lib/lettering-ink.js');
  assert.ok(index>scripts.indexOf('../lib/vector-font.js')&&index<scripts.indexOf('app.js'));
  const url=new URL(scripts[index],'skosh://app/src/index.html');
  assert.equal(resourcePath(root,url.href).target,path.join(root,'lib','lettering-ink.js'));
});
test('mirrored pen samples reflect nib angle, position and pressure',()=>{
  const ctx=recorder(),s=Ink.create(ctx,{...settings,pressure:true});
  Ink.sample(s,[123,450],.3);
  const [left,right]=ctx.marks;
  assert.equal(left[0]+right[0],760);
  assert.equal(left[4],-right[4]);
  assert.equal(left[2],right[2]);
  assert.ok(left[2]<settings.radius);
  Ink.sample(s,[130,450],1,true);
  assert.equal(ctx.marks.at(-1)[2],settings.radius);
});
test('taper narrows both ends while an empty mask preserves the letter',()=>{
  const ctx=recorder(),s=Ink.create(ctx,{...settings,mirror:false,start:.25,end:.5});
  Ink.sample(s,[100,240],1);
  Ink.sample(s,[600,240],1,true);
  assert.throws(()=>Ink.finish(s,[]),/too small/);
  assert.ok(ctx.marks[0][2]<5);
  assert.ok(ctx.marks.at(-1)[2]<5);
  assert.equal(ctx.marks[Math.floor(ctx.marks.length*.4)][2],settings.radius);
  const erase=Ink.create(ctx,{...settings,before:new Uint8Array(760*960*4)});
  assert.equal(Ink.finish(erase,Vector.ellipse()),null);
});
test('brush budgets and invalid settings stop work before committing partial strokes',()=>{
  const ctx=recorder();
  assert.throws(()=>Ink.create(ctx,{...settings,ratio:0}),/settings/);
  const s=Ink.create(ctx,settings);
  assert.throws(()=>Ink.sample(s,[NaN,0],1),/outside/);
  assert.throws(()=>{for(let i=0;i<100;i++)Ink.sample(s,[i%2*760,200],1);},/too long/);
});
test('symmetry checks contour order while accepting different starting points',()=>{
  const ring=Vector.rectangle(130,120,500,680)[0];
  assert.ok(Ink.symmetric([ring.slice(1).concat([ring[0]])]));
  assert.equal(Ink.symmetric([[ring[0],ring[2],ring[1],ring[3]]]),false);
  assert.equal(Ink.symmetric(Vector.rectangle(40,120,100,400)),false);
});
test('handle previews never change their source and reflected handles stay aligned',()=>{
  const original=Vector.ellipse(),before=Vector.copy(original);
  const result=Tools.moveHandle(original,{ci:0,ni:0},'out',10,25,true);
  const [x,y,ix,iy,ox,oy]=result[0][0];
  assert.equal(ix+ox,2*x);
  assert.equal(iy+oy,2*y);
  assert.deepEqual(original,before);
  assert.throws(()=>Tools.moveHandle(original,{ci:0,ni:0},'out',900,0),/exceeds/);
  assert.deepEqual(original,before);
});
test('geometry rejects invalid view and lasso data',()=>{
  assert.throws(()=>Tools.viewport({x:0,y:0,z:1},NaN),/position/);
  assert.throws(()=>Tools.enclosed(Vector.rectangle(),Array(2049).fill([40,50])),/selection/);
});
test('edited and sculpted outlines round trip through editable and TrueType export',()=>{
  const base=Vector.ellipse(),opts={x:180,y:480,radius:180,refine:true,mirror:true,mode:'thicken',strength:.65};
  const shape=Tools.sculpt(Tools.prepareSculpt(base,opts),opts,45,0);
  const glyph=Tools.movePoints(shape,[{ci:0,ni:0}],0,-20);
  const design={kind:'vector',id:'font-review',name:'Lettering',glyphs:{O:glyph}};
  assert.deepEqual(Editable.fromNative(Editable.toNative(design)),design);
  const font=Vector.buildTTF(design.glyphs,design.name);
  assert.ok(Editable.fromTTF(Buffer.from(font),'Lettering').design.glyphs.O.length);
});
