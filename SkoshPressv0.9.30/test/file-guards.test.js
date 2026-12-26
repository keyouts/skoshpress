'use strict';
// File Verification
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {readBoundedRegularFile}=require('../lib/file-guards');
const {createFileSymlink}=require('./symlink-fixture');
test('bounded reader accepts ordinary files and preserves bytes',async()=>{
  const folder=await fs.mkdtemp(path.join(os.tmpdir(),'skosh-file-'));
  try{
    const file=path.join(folder,'source.bin'),data=Buffer.from([0,1,2,3,0xff]);
    await fs.writeFile(file,data);
    assert.deepEqual(await readBoundedRegularFile(file,10,5),data);
    await assert.rejects(readBoundedRegularFile(file,4),/regular file/);
    await assert.rejects(readBoundedRegularFile(file,10,6),/regular file/);
    await assert.rejects(readBoundedRegularFile(folder,10),/regular file/);
  }finally{await fs.rm(folder,{recursive:true,force:true});}
});
test('bounded reader rejects symlink sources',async t=>{
  const folder=await fs.mkdtemp(path.join(os.tmpdir(),'skosh-symlink-'));
  try{
    const file=path.join(folder,'source.bin'),link=path.join(folder,'link.bin');
    await fs.writeFile(file,Buffer.alloc(32,42));
    if(!await createFileSymlink(t,file,link))return;
    await assert.rejects(readBoundedRegularFile(link,64),/regular file/);
  }finally{await fs.rm(folder,{recursive:true,force:true});}
});

// Destination Verification
test('adjusted save names never replace an unselected file',async()=>{
  const {writeSelectedFile}=require('../lib/file-guards');
  const folder=await fs.mkdtemp(path.join(os.tmpdir(),'skosh-destination-'));
  try{
    const selected=path.join(folder,'publication'),target=selected+'.pdf';
    await fs.writeFile(target,'original');
    await assert.rejects(writeSelectedFile(selected,'pdf','replacement'),/already exists/);
    assert.equal(await fs.readFile(target,'utf8'),'original');
    assert.equal(await writeSelectedFile(target,'pdf','approved'),target);
    assert.equal(await fs.readFile(target,'utf8'),'approved');
    await assert.rejects(writeSelectedFile(selected+'.txt','pdf','replacement',true),/already exists/);
    const fresh=path.join(folder,'fresh');
    assert.equal(await writeSelectedFile(fresh,'pdf','new'),fresh+'.pdf');
    assert.equal(await fs.readFile(fresh+'.pdf','utf8'),'new');
    assert.deepEqual((await fs.readdir(folder)).sort(),['fresh.pdf','publication.pdf']);
  }finally{await fs.rm(folder,{recursive:true,force:true});}
});
