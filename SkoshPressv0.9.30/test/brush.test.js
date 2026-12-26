'use strict';
// Lettering Tests
const test=require('node:test');
const assert=require('node:assert/strict');
const Vector=require('../lib/vector-font');
function trace(mask,detail=2.5){
  return Vector.traceBitmap(mask,960,1160,{detail});
}
function maskFor(predicate){
  const mask=new Uint8Array(960*1160);
  for(let i=0;i<mask.length;i++)mask[i]=Number(predicate(i%960-100,Math.floor(i/960)-100));
  return mask;
}
test('painted loop keeps its counter, coordinates and editable curves through export',()=>{
  const mask=maskFor((x,y)=>Math.abs(Math.hypot(x-380,y-480)-260)<40);
  const loop=trace(mask);
  assert.equal(loop.length,2);
  const area=c=>c.reduce((a,[x,y],i)=>{const [u,v]=c[(i+1)%c.length];return a+x*v-u*y;},0);
  assert.ok(area(loop[0])*area(loop[1])<0);
  assert.ok(Math.abs(Math.min(...loop[0].map(p=>p[0]))-80)<4);
  assert.ok(Vector.valid(Vector.split(loop,0,0)));
  assert.ok(trace(mask,4).flat().length<trace(mask,1.5).flat().length);
  assert.equal(Buffer.from(Vector.buildTTF({O:loop},'Brush Loop')).readUInt32BE(0),65536);
});
test('dots near board edges keep their full width and are editable',()=>{
  const dot=trace(maskFor((x,y)=>x*x+y*y<36*36));
  assert.equal(dot.length,1);
  assert.ok(dot[0].some(p=>p[0]<-30));
  assert.ok(dot[0].some(p=>p[1]<-30));
  assert.ok(dot[0].some(p=>p[2]!==p[0]));
});
test('blank erasures are allowed and excess contours fail without truncation',()=>{
  assert.deepEqual(trace(new Uint8Array(960*1160)),[]);
  const dots=maskFor((x,y)=>x>=0&&x<500&&y>=0&&y<500&&x%100<20&&y%100<20);
  assert.throws(()=>trace(dots),/Too many/);
  assert.throws(()=>trace(dots,0),/Invalid brush/);
});
