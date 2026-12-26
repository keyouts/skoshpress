'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const Book=require('../lib/book-design');
const {bands}=require('../lib/contour-wrap');
const frame={x:0,y:0,w:120,h:100};
const image={type:'image',x:0,y:15,w:40,h:40,artMask:'diamond'};
test('mask wrap is optional and preserves rectangular layouts by default',()=>{
  assert.equal(Book.options({}).contourWrap,false);
  assert.deepEqual(Book.wrapShapes(frame,[image]),Book.wrapShapes(frame,[{...image,artMask:'rectangle'}],3,true));
  const rows=bands(frame,[image],3);
  assert.ok(rows.find(b=>b.top===12).left<30);
  assert.equal(Math.max(...rows.map(b=>b.left)),43);
  assert.equal(rows.at(-1).left,0);
  assert.equal(Book.wrapShapes(frame,[{...image,x:80}],3,true)[0].side,'right');
});
test('rotated and mirrored contours follow the rendered image center',()=>{
  const poly={...image,artMask:'custom',artPolygon:[[0,0],[50,50],[0,100]]};
  const width=f=>Math.max(...bands(frame,[f],3).map(b=>b.left));
  assert.equal(width(poly),23);assert.equal(width({...poly,artFlipX:true}),43);
  assert.equal(width({...image,artMask:'rectangle',artRotation:90,h:20}),33);
  for(const artMask of ['ellipse','triangle','hexagon','diamond']){
    const result=Book.wrapShapes(frame,[{...image,artMask,artRotation:23}],3,true);
    assert.equal(result.length,1);assert.doesNotMatch(result[0].shape,/Infinity|NaN/);
  }
});
test('overlaps merge conservatively and reject blocked or malformed layouts',()=>{
  const rows=bands(frame,[image,{...image,x:5}],3);
  assert.equal(Math.max(...rows.map(b=>b.left)),48);
  assert.throws(()=>Book.wrapShapes(frame,[{...image,w:120}],3,true),/too little room/);
  assert.throws(()=>Book.validate({pages:[],stories:{s:{flow:{widows:2,chapterBreaks:false,wrapImages:true,contourWrap:1}}}}),/flow options/);
  assert.throws(()=>bands(frame,[{...image,artMask:'custom',artPolygon:[[1,0]]}],3));
});
