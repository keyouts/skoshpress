'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const model=require('../lib/display-type'),compact=require('../lib/compact-project');
const {validateProject}=require('../lib/projects');
const history=require('../lib/editor-history');
const src='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aV1sAAAAASUVORK5CYII=';
const frame={id:'title',label:'Title',type:'image',src,x:10,y:10,w:80,h:20,fit:'contain',displayType:{...model.defaults,path:'custom',texture:src}};
const project=()=>structuredClone({format:'skosh-press-1',name:'Example',paper:{width:120,height:160,margin:10},pages:[{id:'one',frames:[frame]}]});
test('each path fits all rotated glyph corners inside the transparent artwork',()=>{
  const metrics=Array.from({length:18},(_,i)=>({width:40+i,actualBoundingBoxLeft:22,actualBoundingBoxRight:26,actualBoundingBoxAscent:76,actualBoundingBoxDescent:17}));
  for(const path of model.paths)for(const bend of [0,50,100]){
    const box=model.layout({...model.defaults,path,bend,outline:10},metrics);
    assert.equal(box.glyphs.length,metrics.length);
    for(const {x,y,angle} of box.glyphs){
      const c=Math.cos(angle),s=Math.sin(angle);
      for(const dx of [-22,26])for(const dy of [-76,17]){
        const px=x+dx*c-dy*s-box.left,py=y+dx*s+dy*c-box.top;
        assert.ok(px>=10&&px<=box.width-10&&py>=10&&py<=box.height-10);
      }
    }
  }
});
test('display type settings reject malformed coordinates, resources and oversized input',()=>{
  assert.ok(model.valid(model.defaults));
  for(const patch of [{path:'other'},{font:'url(local)'},{color:'red'},{bend:NaN},{text:'x'.repeat(121)},{tracking:51},{curve:[0,10]},{curve:[0,0,99,0,1,100,100,100]},{texture:'file:///picture.jpg'},{texture:'data:image/png;base64,AAAA'},{zoom:0},{x:101},{extra:true}]){
    const doc=project();
    Object.assign(doc.pages[0].frames[0].displayType,patch);
    assert.throws(()=>validateProject(doc),/Invalid display type/);
  }
});
test('compact save deduplicates textures and rejects invalid references',()=>{
  const doc=project(),packed=JSON.parse(compact.encode(doc));
  assert.equal(packed.assets.length,1);
  const title=packed.project.pages[0].frames[0];
  assert.equal(title.displayType.texture,0);
  assert.deepEqual(compact.decode(packed).pages[0].frames[0],doc.pages[0].frames[0]);
  title.displayType.texture=3;
  assert.throws(()=>compact.decode(packed),/Invalid compact asset reference/);
});
test('history preserves the editable path independently of later changes',()=>{
  const doc=project(),before=history.capture(doc);
  doc.pages[0].frames[0].displayType.curve[3]=77;
  assert.deepEqual(history.restore(before),project());
});
