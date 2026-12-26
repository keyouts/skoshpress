'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {inflateSync}=require('node:zlib');
const {render}=require('../lib/risograph'),{platePng}=require('../lib/plate-png');
const {register}=require('../lib/proof-files');
const settings=()=>({stock:'White',layers:['Black','Teal'].map(ink=>({ink,x:0,y:0,visible:true})),cell:5,gain:0,grain:0,screen:'tone'});
const src=Uint8ClampedArray.of(0,0,0,255,0,0,0,0,255,255,255,255);
test('independent ink visibility, transparency and clipped registration',()=>{
  const o=settings();
  assert.deepEqual([...render(src,3,1,o,1,0)],[0,255,255]);
  o.layers[0].visible=false;
  assert.deepEqual([...render(src,3,1,o,1,0)],[0,255,255]);
  o.layers[0].x=1;
  assert.deepEqual([...render(src,3,1,o,1,0)],[255,0,255]);
  o.layers[0].x=-1;
  assert.deepEqual([...render(src,3,1,o,1,0)],[255,255,255]);
});
test('screens repeat exactly across plate exports and reject invalid input',()=>{
  const o=settings();o.layers.push({...o.layers[0],ink:'Sunflower'},{...o.layers[0],ink:'Vermilion'});
  const pixels=new Uint8ClampedArray(1024).fill(146);
  for(const screen of ['dots','lines','tone']){
    o.screen=screen;o.grain=42;
    assert.deepEqual(render(pixels,16,16,o),render(pixels,16,16,o));
    if(screen!=='tone')assert.deepEqual(new Set(render(pixels,16,16,o,1,0)),new Set([0,255]));
  }
  assert.throws(()=>render(src,3,1,o,1,4));
  assert.throws(()=>render(src,3,1,{...o,cell:NaN}));
  o.layers[0].ink='constructor';assert.throws(()=>render(src,3,1,o));
});
test('bounded grayscale PNG has unfiltered rows and exact pixel values',()=>{
  const png=platePng(2,2,Uint8Array.of(15,255,0,35));
  assert.equal(png[25],0);
  assert.deepEqual([...inflateSync(png.subarray(41,-16))],[0,15,255,0,0,35]);
  assert.throws(()=>platePng(4096,4096,new Uint8Array(0)));
  assert.throws(()=>platePng(2,2,'abcd'));
});
test('proof exports check the sender, constrain capture and respect cancellation',async()=>{
  const handlers={},ipcMain={handle:(name,fn)=>handlers[name]=fn};
  const sender={capturePage:async()=>({isEmpty:()=>false,toPNG:()=>Buffer.alloc(1)})};
  register({ipcMain,dialog:{showSaveDialog:async()=>({canceled:true})},getWindow:()=>({getContentBounds:()=>({width:20,height:20})}),assertSender:e=>assert.equal(e.sender,sender)});
  const rect={x:0,y:1,width:20,height:19};
  await assert.rejects(handlers['proof:view']({},rect));
  await assert.rejects(handlers['proof:view']({sender},{...rect,x:1}));
  assert.equal(await handlers['proof:view']({sender},rect),null);
  assert.equal(await handlers['proof:plate']({sender},{width:1,height:1,pixels:new Uint8Array(1),index:1}),null);
});
