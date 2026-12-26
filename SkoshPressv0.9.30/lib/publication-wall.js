'use strict';
(function(root,factory){
  const api=factory(root?root.SkoshPublicationLayout:require('./publication-layout'));
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.SkoshPublicationWall=api;
})(typeof window==='undefined'?null:window,layout=>{
  // Reading order
  const palette=['#4577dd','#e77c4a','#31ad95','#bb73da','#edb830','#df688d'];
  function groups(count,facing){
    const result=[];
    for(let i=0;i<count;){
      const size=facing&&i>0&&i+1<count?2:1;
      result.push({start:i,size});i+=size;
    }
    return result;
  }
  function nextColor(doc){return palette[doc.pages.filter(p=>p.section).length%palette.length];}
  function sections(doc){
    const result=[];let current,number=0;
    doc.pages.forEach((page,i)=>{
      if(page.section){
        current={index:i,title:page.section.title,color:page.section.color||palette[number++%palette.length]};
      }else if(!current)current={index:0,title:'Unsectioned',color:'#979da8'};
      result.push(current);
    });
    return result;
  }
  function movePlan(doc,facing,from,to){
    const slots=groups(doc.pages.length,facing),a=slots[from],b=slots[to];
    if(!Number.isInteger(from)||!Number.isInteger(to)||!a||!b||from===to)return {error:'Choose a different position.'};
    if(facing&&(a.size!==2||b.size!==2))return {error:'Switch to Pages to move single covers or end pages.'};
    const low=Math.min(a.start,b.start),high=Math.max(a.start,b.start)+a.size-1;
    if(!layout.canMovePage(doc,low,high))return {error:'Linked manuscript pages must stay in reading order. Choose a move that does not cross them.'};
    return {from:a.start,to:b.start,size:a.size};
  }
  // Frame coverage
  function union(rects){
    const edges=[];
    for(const r of rects){edges.push([r.left,1,r],[r.right,-1,r]);}
    edges.sort((a,b)=>a[0]-b[0]);
    const active=new Set();let area=0,x=0;
    for(const [at,kind,r] of edges){
      if(at>x&&active.size){
        let bottom=0,length=0;
        for(const span of [...active].sort((a,b)=>a.top-b.top)){
          length+=Math.max(0,span.bottom-Math.max(bottom,span.top));bottom=Math.max(bottom,span.bottom);
        }
        area+=length*(at-x);
      }
      if(kind===1)active.add(r);else active.delete(r);
      x=at;
    }
    return area;
  }
  function coverage(paper,frames){
    const rects=[];
    for(const f of frames){
      const left=Math.max(0,f.x),top=Math.max(0,f.y),right=Math.min(paper.width,f.x+f.w),bottom=Math.min(paper.height,f.y+f.h);
      if(right>left&&bottom>top)rects.push({left,top,right,bottom,type:f.type});
    }
    const percent=items=>Math.min(100,Math.round(100*union(items)/(paper.width*paper.height)));
    return {rects,total:percent(rects),text:percent(rects.filter(r=>r.type==='text')),image:percent(rects.filter(r=>r.type==='image'))};
  }
  return Object.freeze({groups,sections,movePlan,coverage,nextColor});
});
