'use strict';
// Canvas Navigation
const test=require('node:test');
const assert=require('node:assert/strict');
const Vector=require('../lib/vector-font');
const Tools=require('../lib/glyph-tools');
test('zoom keeps a pointer location fixed and fit restores the full canvas',()=>{
  const full={x:0,y:0,z:1};
  const zoom=Tools.viewport(full,4,230,660);
  assert.equal((230-zoom.x)*zoom.z,230);
  assert.equal((660-zoom.y)*zoom.z,660);
  assert.deepEqual(Tools.viewport(zoom,1,100,200),full);
  assert.equal(Tools.viewport(full,24).z,8);
  assert.deepEqual(Tools.viewport({x:-80,y:5000,z:2},2),{x:0,y:480,z:2});
});
test('a lasso respects concave regions and can span contours',()=>{
  const glyph=[...Vector.rectangle(100,100,300,300),...Vector.rectangle(150,150,150,150)];
  const polygon=[[50,50],[500,50],[500,220],[200,220],[200,450],[50,450]];
  const hit=Tools.enclosed(glyph,polygon);
  assert.deepEqual(hit.map(p=>p.ci+'-'+p.ni),['0-0','0-1','0-3','1-0','1-1','1-3']);
  assert.deepEqual(Tools.enclosed(glyph,polygon.reverse()),hit);
  assert.deepEqual(Tools.enclosed(glyph,[[0,0],[50,50]]),[]);
});
test('only enclosed anchors and their handles move, including across contours',()=>{
  const g=[...Vector.ellipse(),...Vector.ellipse(380,465,90,170)];
  const before=Vector.copy(g);
  const selected=Tools.enclosed(g,[[0,0],[760,0],[760,350],[0,350]]);
  const moved=Tools.movePoints(g,selected,20,-10);
  assert.equal(selected.length,2);
  for(const [ci,ring] of moved.entries()){
    for(let k=0;k<6;k++)assert.equal(ring[0][k],g[ci][0][k]+(k%2?-10:20));
    assert.deepEqual(ring.slice(1),g[ci].slice(1));
  }
  assert.deepEqual(g,before);
  assert.throws(()=>Tools.movePoints(g,selected,1700,0),/exceeds/);
  assert.deepEqual(g,before);
  assert.ok(Vector.buildTTF({O:moved},'Lasso').length>1000);
});
