'use strict';
// Layout Helpers
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.SkoshLayout=api;
})(typeof window!=='undefined'?window:null,()=>{
  function defaults(){return [
    {id:'style-body',name:'Body',style:{font:'Georgia, serif',fontSize:11,leading:1.45,align:'left',tracking:0,indent:0,hyphenate:false}},
    {id:'style-title',name:'Title',style:{font:'Georgia, serif',fontSize:21,leading:1.2,align:'center',tracking:0,indent:0,hyphenate:false}}
  ];}
  function effective(doc,frame){
    const style=(doc.textStyles||[]).find(item=>item.id===frame.styleId);
    return {...(frame.style||{}),...(style?.style||{})};
  }
  function expand(text,doc,index){
    return String(text||'').replace(/\{(page|pages|title|section|folio)\}/gi,(_,token)=>{
      if(token.toLowerCase()==='page')return String(index+1);
      if(token.toLowerCase()==='pages')return String(doc.pages.length);
      if(['section','folio'].includes(token.toLowerCase())){
        let start=index;while(start>=0&&!doc.pages[start]?.section)start--;
        const section=doc.pages[start]?.section;
        return token.toLowerCase()==='section'?(section?.title||''):String(section?section.start+index-start:index+1);
      }
      return doc.name||'';
    });
  }
  function masterParts(doc,index){
    const page=doc.pages[index];if(!page?.masterId)return [];
    const master=(doc.masters||[]).find(m=>m.id===page.masterId);if(!master)return [];
    const p=doc.paper,margin=Math.max(4,p.margin),parts=[];
    for(const decoration of master.decorations||[])parts.push({...decoration,type:'decoration'});
    if(master.header)parts.push({text:expand(master.header,doc,index),x:margin,y:Math.max(2,margin*.3),w:p.width-2*margin,h:6,align:'center',type:'header'});
    if(master.footer)parts.push({text:expand(master.footer,doc,index),x:margin,y:p.height-Math.max(5,margin*.55),w:p.width-2*margin,h:6,align:'center',type:'footer'});
    if(master.pageNumber){
      const isOdd=(index+1)%2===1;
      parts.push({text:String(Number(expand('{folio}',doc,index))+(master.numberOffset||0)),x:isOdd?p.width-margin-18:margin,y:p.height-Math.max(5,margin*.55),w:18,h:6,align:isOdd?'right':'left',type:'number'});
    }
    for(const block of master.blocks||[])parts.push({...block,text:expand(block.text,doc,index),type:'layout'});
    return parts;
  }
  function decorationStyle(part,scale){return {boxSizing:'border-box',backgroundColor:part.shape==='outline'?'transparent':part.color,border:part.shape==='outline'?`${part.strokeWidth*scale}px solid ${part.color}`:'none',borderRadius:part.shape==='ellipse'?'50%':'0'};}
  function parentTargets(count,scope,current,start=1,end=count){
    if(!Number.isInteger(count)||count<1||count>700)throw Error('Invalid publication page count.');
    if(scope==='current'){if(!Number.isInteger(current)||current<0||current>=count)throw Error('Invalid current page.');return [current];}
    if(scope==='range'&&(!Number.isInteger(start)||!Number.isInteger(end)||start<1||end>count||start>end))throw Error('Enter a valid physical page range.');
    if(!['all','odd','even','range'].includes(scope))throw Error('Invalid parent page scope.');
    return Array.from({length:count},(_,i)=>i).filter(i=>scope==='all'||scope==='odd'&&i%2===0||scope==='even'&&i%2===1||scope==='range'&&i+1>=start&&i+1<=end);
  }
  function blockBreaks(container){
    const offsets=[];let offset=0;
    for(const node of container.childNodes){offset+=node.textContent.length;
      if(node.nodeType===1 && /^(P|H1|H2|H3|DIV|UL|OL|BLOCKQUOTE)$/.test(node.tagName))offsets.push(offset);
    }
    return offsets;
  }
  function preferredBreak(start,maxFit,blockOffsets,plain){
    // Paragraph Preference
    const blocks=blockOffsets.filter(n=>n>start && n<=maxFit);
    const end=blocks.at(-1);
    if(end && end-start>=Math.max(12,(maxFit-start)*.6))return end;
    let candidate=maxFit;
    while(candidate>Math.max(start+1,maxFit-110) && !/\s|[-\u00ad\u2010\u2013]/.test(plain[candidate-1]||''))candidate--;
    return candidate>start+Math.min(8,Math.floor((maxFit-start)/3))?candidate:maxFit;
  }
  return Object.freeze({defaults,effective,expand,masterParts,decorationStyle,parentTargets,blockBreaks,preferredBreak});
});
