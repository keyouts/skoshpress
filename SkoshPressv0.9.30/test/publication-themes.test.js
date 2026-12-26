'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const model=require('../lib/publication-themes');
const {validateProject}=require('../lib/projects');
const {create}=require('../lib/editor-history');
const {book,swiss,gray}=model.presets;
test('native project validation rejects unsafe or malformed publication themes',()=>{
  const doc=JSON.parse(fs.readFileSync(path.join(__dirname,'fixtures/theme-story.json'),'utf8'));
  for(const publicationTheme of Object.values(model.presets))validateProject({...doc,publicationTheme});
  for(const patch of [{name:' '},{name:'a'.repeat(61)},{body:'constructor'},{heading:'url(file:///x)'},{paper:'#abcdff;background:red'},{lines:6},{scale:NaN},{leading:94},{space:1.3},{images:'url(x)'},{custom:true}]){
    assert.throws(()=>validateProject({...doc,publicationTheme:{...book,...patch}}),/Invalid publication theme/);
  }
});
test('theme collections reject duplicates and enforce size limits',()=>{
  assert.deepEqual(model.library(null),[]);
  assert.deepEqual(model.library(JSON.stringify([book,swiss])),[book,swiss]);
  assert.throws(()=>model.library(JSON.stringify([book,{...book,name:'LITERARY'}])));
  assert.throws(()=>model.library(JSON.stringify(Array.from({length:51},(_,i)=>({...book,name:String(i)})))));
  assert.throws(()=>model.library(' '.repeat(64001)));
});
test('theme styles leave the underlying size and photo initial intact',()=>{
  const style=Object.freeze({fontSize:12,font:'Example',leading:1.4,align:'right'});
  const opening=Object.freeze({initial:'photo',images:['one'],lines:3});
  const story={flow:{opening}};
  assert.equal(model.type(style,{...book,scale:125}).fontSize,15);
  assert.deepEqual(model.type(style,gray),style);
  assert.equal(model.opening(story,swiss).initial,'none');
  assert.equal(model.opening(story,{...book,initial:'keep'}).images,opening.images);
  assert.equal(model.opening(story,null),opening);
});
test('each linked story reflows once and failed changes restore the full publication',()=>{
  const doc={pages:[{frames:[{storyId:'a'},{}]},{frames:[{storyId:'a'},{storyId:'b'}]}]};
  const ids=[];
  model.apply(doc,book,id=>ids.push(id));
  assert.deepEqual(ids,['a','b']);
  const before=structuredClone(doc),history=create(),state={doc,undo:[],redo:[],index:1,selected:null,dirty:false};
  assert.equal(history.canRecord(doc),true);
  assert.equal(create({maxBytes:10}).canRecord(doc),false);
  assert.throws(()=>history.transaction(state,()=>model.apply(doc,swiss,()=>{doc.pages.pop();throw Error('Reflow failed');}),()=>{}),/Reflow failed/);
  assert.deepEqual(state.doc,before);
  assert.equal(state.undo.length,0);
  assert.equal(state.dirty,false);
});
