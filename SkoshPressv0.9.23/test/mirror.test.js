'use strict';
// Mirror Geometry
const test=require('node:test');
const assert=require('node:assert/strict');
const Vector=require('../lib/vector-font');
const Tools=require('../lib/glyph-tools');
function symmetric(glyph){
  const keys=g=>g.flat().map(p=>JSON.stringify(p)).sort();
  assert.deepEqual(keys(glyph),keys(Vector.flip(glyph)));
}
function paint(predicate){
  const mask=new Uint8Array(760*960);
  for(let y=0;y<960;y++)for(let x=0;x<760;x++)if(predicate(x,y))mask[y*760+x]=1;
  const glyph=Vector.traceBitmap(mask,760,960,{detail:2.5,mirror:true});
  symmetric(glyph);
  return glyph;
}
test('half a T joins at the center without redundant contours',()=>{
  const glyph=paint((x,y)=>x>=380&&y>=120&&y<800&&(x<420||(x<710&&y<200)));
  assert.equal(glyph.length,1);
  assert.equal(glyph[0].filter(p=>p[0]===380).length,2);
  assert.ok(Vector.buildTTF({T:glyph},'Mirror Test').length>1000);
});
test('a mirrored loop keeps the opening and reverses its winding',()=>{
  const glyph=paint((x,y)=>x<380&&Math.abs(Math.hypot(x-380,y-465)-235)<30);
  assert.equal(glyph.length,2);
  const area=c=>c.reduce((sum,[x,y],i)=>{const [u,v]=c[(i+1)%c.length];return sum+x*v-y*u;},0);
  assert.ok(area(glyph[0])*area(glyph[1])<0);
});
test('separate brush strokes reflect handles and retain both sides',()=>{
  const glyph=paint((x,y)=>Math.hypot(x-592,y-319)<40);
  assert.equal(glyph.length,2);
  assert.ok(glyph[0].some(p=>p[2]!==p[0]));
});
test('path reflection joins center endpoints or makes two independent outlines',()=>{
  const half=[[380,120],[120,120],[120,200],[340,200],[340,800],[380,800]];
  const t=Tools.drawingContours(half,true);
  symmetric(t);
  assert.equal(t.length,1);
  assert.equal(t[0].length,10);
  const side=half.slice(1,-1);
  const pair=Tools.drawingContours(side,true);
  assert.equal(pair.length,2);
  symmetric(pair);
  assert.deepEqual(Tools.drawingContours(side,false),[pair[0]]);
  assert.throws(()=>Tools.drawingContours([[380,10],[380,20],[380,30]],true),/guide/);
});
