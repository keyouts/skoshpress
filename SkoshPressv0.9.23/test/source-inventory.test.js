'use strict';
// Inventory Regression
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {sourceFiles}=require('./source-files');
test('source inventory excludes installed dependencies and generated output but includes authored files',()=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'skosh-source-'));
  try{
    const included=['main.js','src/app.js','lib/module.js','build/installer.nsh','test/fixture.md'];
    const excluded=['node_modules/pkg/README.md','dist/win-unpacked/LICENSES.chromium.html','.git/hooks/sample.js','lib/node_modules/pkg/index.js'];
    for(const name of [...included,...excluded]){
      const file=path.join(root,name);
      fs.mkdirSync(path.dirname(file),{recursive:true});
      fs.writeFileSync(file,'fixture');
    }
    assert.deepEqual(sourceFiles(root).map(file=>path.relative(root,file).split(path.sep).join('/')).sort(),included.sort());
  }finally{fs.rmSync(root,{recursive:true,force:true});}
});
