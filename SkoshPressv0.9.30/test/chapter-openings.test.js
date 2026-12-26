'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const Chapters=require('../lib/chapter-openings');
const Book=require('../lib/book-design');
const flow={widows:2,wrapImages:false,chapterBreaks:true};
test('opening designs are optional and round-trip in manuscript settings',()=>{
  assert.equal(Book.options({flow}).opening,undefined);
  for(const heading of ['classic','plain','modern','banner']){
    for(const initial of ['ink','none','reverse','box']){
      const opening={...Chapters.defaults,heading,initial};
      const story={flow:{...flow,opening}};
      Book.validate({stories:{s:story},pages:[]});
      assert.deepEqual(Book.options(story).opening,opening);
    }
  }
});
test('chapter settings reject unsupported treatments and untrusted artwork',()=>{
  for(const patch of [{heading:'other'},{initial:'external'},{lines:1},{space:6},{color:'inherit'},{lines:NaN},
    {initial:'photo',images:[['B','file:///image.png']]},{initial:'photo',images:[['A','data:image/png;base64,AAAA']]},
    {initial:'photo',images:Array(65).fill([])},{images:null},{style:'background:red'}]){
    const opening={...Chapters.defaults,...patch};
    assert.throws(()=>Book.validate({pages:[],stories:{s:{flow:{...flow,opening}}}}),/Invalid chapter/);
  }
});
test('headings move with their opening words when the frame runs out of room',()=>{
  const ranges=[{start:150,end:194}];
  assert.equal(Chapters.keep(ranges,0,174),150);
  assert.equal(Chapters.keep(ranges,0,200),200);
  assert.equal(Chapters.keep(ranges,0,150),150);
  assert.throws(()=>Chapters.keep(ranges,150,191),/more room/);
});
