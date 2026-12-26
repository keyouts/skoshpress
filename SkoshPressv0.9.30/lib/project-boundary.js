'use strict';
// Project Boundaries
function boundProject(value,maxBytes){
  let bytes=0,nodes=0;
  const ancestors=new Set();
  const invalid=()=>{throw Error('Project contains unsupported or excessively complex data.');};
  const add=n=>{bytes+=n;if(bytes>maxBytes)throw Error('Project exceeds the 65 MB size limit.');};
  function visit(item,depth){
    if(++nodes>3_000_000||depth>64)invalid();
    if(item===null){add(4);return;}
    switch(typeof item){
      case 'string':add(Buffer.byteLength(item)+2);return;
      case 'number':add(String(item).length);return;
      case 'boolean':add(item?4:5);return;
      case 'undefined':return;
      case 'object':break;
      default:invalid();
    }
    if(ancestors.has(item)||(!Array.isArray(item)&&Object.prototype.toString.call(item)!=='[object Object]'))invalid();
    ancestors.add(item);add(2);
    if(Array.isArray(item)){
      if(item.length>3_000_000)invalid();
      for(let i=0;i<item.length;i++){if(i)add(1);visit(item[i]===undefined?null:item[i],depth+1);}
    }else{
      for(const key of Object.keys(item)){
        if(item[key]===undefined)continue;
        add(Buffer.byteLength(key)+4);visit(item[key],depth+1);
      }
    }
    ancestors.delete(item);
  }
  visit(value,0);
  if(Buffer.byteLength(JSON.stringify(value)??'')>maxBytes)throw Error('Project exceeds the 65 MB size limit.');
}
module.exports={boundProject};
