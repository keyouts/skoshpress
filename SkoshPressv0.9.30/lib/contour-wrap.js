'use strict';
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.SkoshContourWrap=api;
})(typeof window==='undefined'?null:window,()=>{
  // Mask geometry
  const paths={
    rectangle:[[0,0],[100,0],[100,100],[0,100]],
    diamond:[[50,0],[100,50],[50,100],[0,50]],
    triangle:[[50,0],[100,100],[0,100]],
    hexagon:[[25,0],[75,0],[100,50],[75,100],[25,100],[0,50]],
    ellipse:Array.from({length:48},(_,i)=>{
      const angle=(2*i+1)*Math.PI/48,r=50/Math.cos(Math.PI/48);
      return [50+r*Math.cos(angle),50+r*Math.sin(angle)];
    })
  };
  function outline(image,frame){
    const mask=image.artMask||'rectangle';
    const points=mask==='custom'?image.artPolygon:Object.hasOwn(paths,mask)?paths[mask]:null;
    if(!Array.isArray(points)||points.length<3||points.length>48)throw Error('Invalid wrap contour.');
    const angle=(image.artRotation??0)*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle);
    const cx=image.x-frame.x+image.w/2,cy=image.y-frame.y+image.h/2;
    return points.map(pair=>{
      if(!Array.isArray(pair)||pair.length!==2||!pair.every(Number.isFinite))throw Error('Invalid wrap point.');
      const x=(pair[0]/100-.5)*image.w*(image.artFlipX?-1:1);
      const y=(pair[1]/100-.5)*image.h*(image.artFlipY?-1:1);
      return [cx+c*x-s*y,cy+s*x+c*y];
    });
  }
  // Band intersections
  function add(bands,frame,image,gap){
    const points=outline(image,frame);
    const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);
    const left=Math.max(0,Math.min(...xs)),right=Math.min(frame.w,Math.max(...xs));
    const top=Math.min(...ys),bottom=Math.max(...ys);
    if(right<=left||bottom<=0||top>=frame.h)return;
    const side=(left+right)<=frame.w?'left':'right';
    for(const band of bands){
      const lo=band.top-gap,hi=band.bottom+gap;
      if(hi<=top||lo>=bottom)continue;
      let min=Infinity,max=-Infinity;
      for(let i=0,j=points.length-1;i<points.length;j=i++){
        const [x,y]=points[j],[u,v]=points[i];
        if(Math.min(y,v)>hi||Math.max(y,v)<lo)continue;
        const at=t=>x+(u-x)*Math.max(0,Math.min(1,(t-y)/(v-y)));
        const a=y===v?x:at(lo),b=y===v?u:at(hi);
        min=Math.min(min,a,b);max=Math.max(max,a,b);
      }
      if(max<=0||min>=frame.w)continue;
      const width=(side==='left'?max:frame.w-min)+gap;
      band[side]=Math.max(band[side],Math.min(frame.w,width));
    }
  }
  function bands(frame,images,gap){
    const count=Math.min(128,Math.max(1,Math.ceil(frame.h)));
    const rows=Array.from({length:count},(_,i)=>({top:i*frame.h/count,bottom:(i+1)*frame.h/count,left:0,right:0}));
    for(const image of images)if(image.type==='image')add(rows,frame,image,gap);
    const result=[];
    for(const row of rows){
      const prior=result.at(-1);
      if(prior&&prior.left===row.left&&prior.right===row.right)prior.bottom=row.bottom;
      else result.push(row);
    }
    return result;
  }
  return Object.freeze({bands});
});
