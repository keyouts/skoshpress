'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
const features=['typography','ribbon','parents','revisions','exports','preflight','print','genealogy'];
test('feature modules register once before the entry point and defer DOM access',()=>{
  const html=read('src/index.html'),app=read('src/app.js');
  const window={};
  for(const name of features){
    const file='lib/editor-'+name+'.js',script='src="../'+file+'"';
    assert.equal(html.split(script).length,2);
    assert.ok(html.indexOf(script)<html.indexOf('src="app.js"'));
    const api='SkoshEditor'+name[0].toUpperCase()+name.slice(1);
    vm.runInNewContext(read(file),{window},{filename:file,timeout:1000});
    assert.deepEqual(Object.keys(window[api]),['create']);
    assert.ok(Object.isFrozen(window[api]));
    const first=window[api].create({}),second=window[api].create({});
    assert.ok(Object.isFrozen(first));
    for(const key of Object.keys(first)){
      assert.equal(typeof first[key],'function');
      assert.notEqual(first[key],second[key]);
      assert.ok(!app.includes('function '+key+'('));
    }
    assert.ok(app.includes('window.'+api+'.create('));
  }
});
