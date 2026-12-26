'use strict';
// Lettering Geometry
const test=require('node:test');
const assert=require('node:assert/strict');
const Vector=require('../lib/vector-font');
const Tools=require('../lib/glyph-tools');
const opts={x:180,y:480,radius:200,strength:1,mirror:true};
const ellipse=Vector.ellipse(380,480,200,320);
const anchor=([x,y])=>Vector.anchor(x,y);
test('mirrored sculpting reflects each operation without moving the center off axis',()=>{
  for(const mode of ['push','grab','flatten','relax','smooth','pinch','twist','thicken','thin','lattice']){
    const options={...opts,mode,grid:5,x:210,refine:true};
    const prepared=Tools.prepareSculpt(ellipse,options);
    const result=Tools.sculpt(prepared,options,35,65);
    assert.ok(Vector.valid(result));
    const other=Vector.flip(result)[0];
    for(const p of result[0])assert.ok(other.some(q=>p.every((v,i)=>Math.abs(v-q[i])<.31)),mode);
  }
  const center={...opts,x:380,y:160,mode:'grab'};
  assert.deepEqual(Tools.sculpt(ellipse,center,25,30)[0][0].slice(0,2),[380,190]);
});
test('weight brushes move the outer edge and the counter oppositely',()=>{
  const glyph=ellipse.concat(Vector.reverse(Vector.ellipse(380,480,140,260),0));
  const thick=Tools.sculpt(glyph,{...opts,mode:'thicken'},0,90);
  const thin=Tools.sculpt(glyph,{...opts,mode:'thin'},0,90);
  assert.ok(Tools.bounds([thick[0]]).left<180);
  assert.ok(Tools.bounds([thick[1]]).left>240);
  assert.ok(Tools.bounds([thin[0]]).left>180);
  assert.ok(Tools.bounds([thin[1]]).left<240);
});
test('relax evens a straight run and flatten pulls an uneven edge toward the drag line',()=>{
  const ring=[[80,480],[180,480],[380,480],[380,720],[80,720]].map(anchor);
  const result=Tools.sculpt([ring],{...opts,mode:'relax',mirror:false},200,0);
  assert.deepEqual(result[0][1].slice(0,2),[230,480]);
  assert.deepEqual(result[0][0],ring[0]);
  ring[1]=anchor([180,510]);
  const flat=Tools.sculpt([ring],{...opts,mode:'flatten',mirror:false},200,0);
  assert.ok(flat[0][1][1]<485);
});
test('push acts along a sweep beyond the initial radius',()=>{
  const opts={x:80,y:160,radius:100,strength:.5,mirror:false};
  const pushed=Tools.sculpt(ellipse,{...opts,mode:'push'},340,0);
  assert.ok(pushed[0][0][0]>380);
  assert.deepEqual(Tools.sculpt(ellipse,{...opts,mode:'grab'},340,0),ellipse);
});
test('lattice moves a handle, interpolates between handles and preserves every contour outside scope',()=>{
  for(const grid of [3,4,5]){
    const [x,y]=Tools.gridPoint(40,40,grid);
    const w=680/(grid-1);
    const ring=[[x,y],[x+w/2,y],[x+w,y],[x,y+200]].map(anchor);
    const glyph=[ring,...ellipse];
    const next=Tools.sculpt(glyph,{...opts,grid,x,y,mode:'lattice',scope:0,mirror:false},30,40);
    assert.deepEqual(next[0][0].slice(0,2),[70,80]);
    assert.equal(next[0][1][1],60);
    assert.deepEqual(next[0][2],ring[2]);
    assert.deepEqual(next[1],ellipse[0]);
    assert.ok(Vector.buildTTF({A:next},'Grid Test').length>1000);
  }
  assert.throws(()=>Tools.gridPoint(10,20,8),/Invalid lattice/);
});
