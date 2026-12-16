'use strict';
// Sculpt Geometry
const test=require('node:test');
const assert=require('node:assert/strict');
const Vector=require('../lib/vector-font');
const Tools=require('../lib/glyph-tools');
const settings={x:380,y:180,radius:150,mode:'grab',strength:1,refine:true};
test('grab subdivides long edges locally and leaves the source editable',()=>{
  const original=Vector.rectangle();
  const base=Tools.prepareSculpt(original,settings);
  const result=Tools.sculpt(base,settings,0,80);
  assert.deepEqual(original,Vector.rectangle());
  assert.deepEqual(result[0].find(p=>p[0]===380).slice(0,2),[380,260]);
  assert.deepEqual(result[0].slice(-2),original[0].slice(-2));
  assert.deepEqual(Tools.sculpt(base,settings,0,0),base);
  assert.deepEqual(Tools.prepareSculpt(original,{...settings,refine:false}),original);
  assert.ok(Vector.buildTTF({A:result},'Sculpted').length>1000);
});
test('sculpting isolates one contour and preserves point counts when refinement is off',()=>{
  const glyph=[...Vector.ellipse(),...Vector.reverse(Vector.ellipse(380,465,96,130),0)];
  for(const mode of ['grab','pinch','twist','smooth']){
    const options={x:380,y:465,radius:500,mode,strength:.9,scope:1};
    const base=Tools.prepareSculpt(glyph,options);
    const result=Tools.sculpt(base,options,180,-40);
    assert.deepEqual(result[0],glyph[0]);
    assert.notDeepEqual(result[1],glyph[1]);
    assert.equal(result[1].length,glyph[1].length);
    assert.deepEqual(base,glyph);
    assert.ok(Vector.valid(result));
  }
});
test('pinch decreases distance and twist preserves it in either direction',()=>{
  const glyph=Vector.ellipse(380,480,100,100);
  const point=(mode,dx=300)=>Tools.sculpt(glyph,{x:380,y:480,radius:300,strength:1,mode},dx,0)[0][0];
  assert.ok(point('pinch')[1]>380);
  assert.ok(point('twist')[0]>380);
  assert.ok(point('twist',-300)[0]<380);
  const [x,y]=point('twist');
  assert.ok(Math.abs(Math.hypot(x-380,y-480)-100)<.1);
});
test('sculpting rejects invalid offsets and excess points without replacing a glyph',()=>{
  const original=Vector.rectangle();
  assert.throws(()=>Tools.sculpt(original,{...settings,x:135},-1000,0),/exceeds/);
  assert.throws(()=>Tools.sculpt(original,settings,NaN,1),/Invalid/);
  assert.throws(()=>Tools.prepareSculpt(original,{...settings,scope:9}),/Invalid/);
  const full=[Array.from({length:Vector.MAX_NODES},(_,i)=>Vector.anchor(i%2?625:135,180))];
  assert.throws(()=>Tools.prepareSculpt(full,settings),/Point limit/);
  assert.equal(full[0].length,Vector.MAX_NODES);
  assert.deepEqual(original,Vector.rectangle());
});
test('every original anchor survives closing segment subdivision',()=>{
  const original=Vector.ellipse();
  const expanded=Tools.prepareSculpt(original,{...settings,x:210,y:300});
  for(const [x,y] of original[0])assert.ok(expanded[0].some(p=>p[0]===x&&p[1]===y));
  assert.ok(expanded[0].length>4);
});
