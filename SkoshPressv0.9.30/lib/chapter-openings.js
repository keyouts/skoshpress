'use strict';
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.SkoshChapters=api;
})(typeof window==='undefined'?null:window,()=>{
  // Opening settings
  const defaults=Object.freeze({heading:'classic',initial:'ink',lines:3,color:'#853249',space:1,images:Object.freeze([])});
  const between=(v,a,b)=>Number.isInteger(v)&&v>=a&&v<=b;
  function validate(d,checkImage){
    if(d===undefined)return;
    const fail=()=>{throw Error('Invalid chapter opening design.');};
    if(!d||typeof d!=='object'||Array.isArray(d)||Object.keys(d).some(k=>!Object.hasOwn(defaults,k))||
      !['plain','classic','modern','banner'].includes(d.heading)||!['none','ink','box','reverse','photo'].includes(d.initial)||
      !between(d.lines,2,5)||!between(d.space,0,5)||typeof d.color!=='string'||!/^#[0-9a-f]{6}$/i.test(d.color)||
      !Array.isArray(d.images)||d.images.length>64||(d.initial!=='photo'&&d.images.length))fail();
    const seen=new Set();let total=0;
    for(const pair of d.images){
      if(!Array.isArray(pair)||pair.length!==2)fail();
      const [ch,data]=pair;
      if(typeof ch!=='string'||!ch||ch.length>32||seen.has(ch)||typeof data!=='string'||data.length>400000||
        (total+=data.length)>6000000||!/^data:image\/png;base64,iVBORw0KGgoAAAANSUhEUgAAAPAAAADw[A-Za-z0-9+/]+={0,2}$/.test(data)||checkImage&&!checkImage(data))fail();
      seen.add(ch);
    }
  }
  // Chapter discovery
  function entries(host,first){
    const result=[];
    let heading=null,ready=first;
    for(const el of host.children){
      if(el.tagName==='H1'){heading=el;ready=true;continue;}
      if(!ready||!['P','DIV'].includes(el.tagName)||el.classList.contains('wrap-exclusion')||!el.textContent.trim()||el.firstElementChild?.tagName==='SMALL'&&el.childElementCount===1&&el.textContent===el.firstElementChild.textContent)continue;
      result.push({heading,body:el});ready=false;
    }
    return result;
  }
  const segmenter=new Intl.Segmenter(undefined,{granularity:'grapheme'});
  function letter(body){
    const walk=document.createTreeWalker(body,NodeFilter.SHOW_TEXT);
    while(walk.nextNode()){
      const node=walk.currentNode;
      if(node.parentElement.closest('small,sup,sub'))continue;
      const at=node.data.search(/[\p{L}\p{N}]/u);
      if(at<0)continue;
      const ch=segmenter.segment(node.data.slice(at,at+64))[Symbol.iterator]().next().value.segment;
      if(ch.length<=32)return {node,at,ch};
    }
    return null;
  }
  function protect(source,blocks,design){
    if(!design)return [];
    const offsets=new Map(Array.from(source.childNodes,(node,i)=>[node,blocks[i]])),ranges=[];
    for(const {heading,body} of entries(source,true)){
      const b=offsets.get(body),h=offsets.get(heading);
      if(!b||(!h&&design.initial==='none'))continue;
      const start=h?h.start:b.start;
      const lead=body.textContent.match(/^\s*\S+(?:\s+\S+)?/u)?.[0]||'';
      ranges.push({start,end:b.start+Math.min(lead.length,48)});
    }
    return ranges;
  }
  function keep(ranges,start,end){
    const hit=ranges.find(r=>r.start>=start&&r.start<end&&end<r.end);
    if(!hit)return end;
    if(hit.start>start)return hit.start;
    throw Error('The chapter opening needs more room. Reduce the opening space or initial size, or enlarge the frame.');
  }
  return Object.freeze({defaults,validate,entries,letter,protect,keep});
});
