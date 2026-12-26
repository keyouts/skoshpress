'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const Wall=require('../lib/publication-wall'),Book=require('../lib/book-design');
const make=n=>({pages:Array.from({length:n},(_,id)=>({id,frames:[]}))});
test('wall groups retain a single first page and never invent a facing page',()=>{
  for(const n of [1,2,3,10,11,699,700]){
    const list=Wall.groups(n,true);
    assert.equal(list[0].size,1);
    assert.equal(list.at(-1).size,n===1||n%2===0?1:2);
    assert.equal(list.reduce((sum,r)=>sum+r.size,0),n);
    assert.equal(Wall.groups(n,false).length,n);
  }
});
test('wall moves preserve pairs and reject boundaries, covers and linked pages',()=>{
  const doc=make(10);
  assert.deepEqual(Wall.movePlan(doc,true,1,3),{from:1,to:5,size:2});
  assert.deepEqual(Wall.movePlan(doc,true,3,1),{from:5,to:1,size:2});
  assert.ok(Wall.movePlan(doc,true,0,2).error);
  assert.ok(Wall.movePlan(doc,true,2,5).error);
  assert.ok(Wall.movePlan(doc,false,0,-1).error);
  assert.deepEqual(Wall.movePlan(doc,false,0,9),{from:0,to:9,size:1});
  doc.pages[4].frames.push({storyId:'linked'});
  for(const [a,b] of [[1,2],[2,3],[3,1],[1,4]])assert.match(Wall.movePlan(doc,true,a,b).error,/Linked/);
  assert.ok(Wall.movePlan(doc,false,5,2).error);
  assert.equal(Wall.movePlan(doc,true,3,4).size,2);
});
test('coverage clips at trim and counts overlapping frames once',()=>{
  const paper={width:100,height:100},frames=[{type:'text',x:-10,y:0,w:60,h:100},{type:'image',x:25,y:0,w:50,h:100},{type:'shape',x:105,y:60,w:10,h:15}];
  const stats=Wall.coverage(paper,frames);
  assert.deepEqual([stats.total,stats.text,stats.image,stats.rects.length],[75,50,50,2]);
  assert.equal(Wall.coverage(paper,[]).total,0);
  assert.equal(Wall.coverage(paper,[...frames,...frames]).total,75);
});
test('wall colors follow section boundaries and reject non-color values',()=>{
  const doc=make(6);
  doc.pages[1].section={title:'First',start:1,color:'#3311aa'};
  doc.pages[4].section={title:'Second',start:10};
  Book.validate(doc);
  const rows=Wall.sections(doc);
  assert.equal(rows[0].title,'Unsectioned');
  assert.equal(rows[3].color,'#3311aa');
  assert.equal(rows[5].index,4);
  assert.deepEqual(Book.sectionAt(doc,5),{title:'Second',folio:11});
  doc.pages[4].section.color='url(embedded)';
  assert.throws(()=>Book.validate(doc),/Invalid book section/);
});
