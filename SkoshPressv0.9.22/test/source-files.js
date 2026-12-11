'use strict';
// Source Inventory
const fs=require('node:fs');
const path=require('node:path');
const excluded=new Set(['node_modules','dist','.git']);
function sourceFiles(root){
  const files=[];
  function visit(directory){
    for(const entry of fs.readdirSync(directory,{withFileTypes:true})){
      if(excluded.has(entry.name.toLowerCase()))continue;
      const target=path.join(directory,entry.name);
      if(entry.isDirectory())visit(target);
      else if(entry.isFile())files.push(target);
    }
  }
  visit(root);
  return files;
}
module.exports={sourceFiles};
