'use strict';
// Brush Engine
(function(root,factory){
  const vector=typeof module==='object'&&module.exports?require('./vector-font'):root.SkoshVectorFont;
  const api=factory(vector);
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.SkoshLetteringInk=api;
})(typeof window!=='undefined'?window:null,Vector=>{
  const MAX_SAMPLES=16384,MAX_TRAVEL=32000;
  function create(ctx,settings){
    const {radius,ratio,angle,start,end,smooth,detail}=settings;
    if(!ctx||![radius,ratio,angle,start,end,smooth].every(Number.isFinite)||
      radius<8||radius>90||ratio<.15||ratio>1||Math.abs(angle)>90||
      start<0||start>.5||end<0||end>.5||smooth<0||smooth>.9||![1.5,2.5,4].includes(detail))
      throw new Error('Invalid brush settings.');
    return {...settings,ctx,count:0,travel:0,distance:0,samples:[]};
  }
  function sample(s,[x,y],pressure,finish=false){
    if(!Number.isFinite(x)||!Number.isFinite(y)||x<0||x>760||y<0||y>960)throw new Error('Pointer outside drawing area.');
    if(++s.count>MAX_SAMPLES)throw new Error('Stroke too long. Split it into shorter strokes.');
    pressure=Number.isFinite(pressure)?Math.max(0,Math.min(1,pressure)):0;
    const r=s.pressure?(pressure>0?s.radius*(.32+.68*pressure):s.last?.r??s.radius):s.radius;
    const a=s.last||{x,y,r};
    const weight=finish?1:1-s.smooth;
    const b={x:a.x+(x-a.x)*weight,y:a.y+(y-a.y)*weight,r:a.r+(r-a.r)*weight};
    const steps=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)/Math.max(.75,Math.min(a.r,b.r)*s.ratio*.4)));
    const travel=Math.hypot(b.x-a.x,b.y-a.y);
    s.travel+=travel;
    if(s.travel>MAX_TRAVEL)throw new Error('Stroke too long. Split it into shorter strokes.');
    if(s.start||s.end){
      s.distance+=travel;
      s.samples.push(b);
    }
    stampSegment(s,a,b,steps);
    s.last=b;
  }
  // Stamp Interpolation
  function stampSegment(s,a,b,steps,offset=0,total=0){
    const ctx=s.ctx;
    const length=Math.hypot(b.x-a.x,b.y-a.y);
    ctx.beginPath();
    for(let i=1;i<=steps;i++){
      const t=i/steps,cx=a.x+(b.x-a.x)*t,cy=a.y+(b.y-a.y)*t;
      let size=a.r+(b.r-a.r)*t;
      if(total){
        const progress=(offset+length*t)/total;
        const fade=Math.min(1,s.start?progress/s.start:1,s.end?(1-progress)/s.end:1);
        size=Math.min(size,Math.max(2,size*(.08+.92*fade)));
      }
      ctx.moveTo(cx,cy);
      ctx.ellipse(cx,cy,size,size*s.ratio,s.angle*Math.PI/180,0,2*Math.PI);
      ctx.closePath();
      if(s.mirror){
        ctx.moveTo(760-cx,cy);
        ctx.ellipse(760-cx,cy,size,size*s.ratio,-s.angle*Math.PI/180,0,2*Math.PI);
        ctx.closePath();
      }
    }
    ctx.fill();
  }
  // Stroke Taper
  function finishTaper(s){
    if(!s.distance)return;
    const ctx=s.ctx;
    ctx.save();ctx.resetTransform();ctx.clearRect(0,0,ctx.canvas.width,ctx.canvas.height);ctx.restore();
    let previous=s.samples[0],offset=0;
    for(const sample of s.samples){
      const length=Math.hypot(sample.x-previous.x,sample.y-previous.y);
      stampSegment(s,previous,sample,Math.max(1,Math.ceil(length/.65)),offset,s.distance);
      offset+=length;previous=sample;
    }
  }

  // Outline Symmetry
  function symmetric(glyph){
    if(!Vector.valid(glyph))return false;
    const remaining=glyph.slice();
    for(const ring of Vector.flip(glyph)){
      const match=remaining.findIndex(candidate=>candidate.length===ring.length&&candidate.some((node,start)=>
        node[0]===ring[0][0]&&node[1]===ring[0][1]&&ring.every((point,i)=>
          point.every((v,k)=>v===candidate[(start+i)%ring.length][k]))));
      if(match<0)return false;
      remaining.splice(match,1);
    }
    return true;
  }
  // Mask Conversion
  function finish(s,glyph){
    finishTaper(s);
    const {width,height}=s.ctx.canvas;
    const rgba=s.ctx.getImageData(0,0,width,height).data,bits=new Uint8Array(width*height);
    let changed=false;
    for(let i=0;i<bits.length;i++){
      const j=i*4+3;
      bits[i]=rgba[j]>=128?1:0;
      if(s.before&&s.before[j]>=128&&!bits[i])changed=true;
    }
    if(s.before&&!changed)return null;
    const mirror=s.mirror&&(!s.before||symmetric(glyph));
    const contours=Vector.traceBitmap(bits,width,height,{detail:s.detail,mirror});
    if(!contours.length&&(!s.before||bits.includes(1)))throw new Error('Stroke too small. Try a wider nib.');
    return contours;
  }
  return Object.freeze({create,sample,finish,symmetric});
});
