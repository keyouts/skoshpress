'use strict';
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.SkoshDisplayType=api;
})(typeof window==='undefined'?null:window,()=>{
  // Design settings
  const paths=Object.freeze(['straight','arch','bowl','wave','circle','slope','custom']);
  const defaults=Object.freeze({text:'SKOSH PRESS',font:'2',bold:true,path:'arch',bend:48,tracking:6,
    color:'#193c99',outline:0,stroke:'#141414',zoom:100,x:50,y:50,texture:null,curve:Object.freeze([0,78,28,0,68,85,100,15])});
  const bounded=(n,lo,hi)=>Number.isInteger(n)&&n>=lo&&n<=hi;
  const color=v=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v);
  function valid(d,checkImage){
    if(!d||typeof d!=='object'||Array.isArray(d)||Object.keys(d).some(k=>!Object.hasOwn(defaults,k)))return false;
    if(!Array.isArray(d.curve)||d.curve.length!==8||!d.curve.every(n=>bounded(n,0,100))||
      d.curve[0]!==0||d.curve[6]!==100||d.curve[2]<1||d.curve[4]>99||d.curve[2]>d.curve[4])return false;
    return typeof d.text==='string'&&d.text.length<=120&&!!d.text.trim()&&!/[\u0000-\u001f\u007f]/.test(d.text)&&
      typeof d.font==='string'&&/^(?:[0-4]|font-[a-z0-9-]{1,70})$/i.test(d.font)&&typeof d.bold==='boolean'&&
      paths.includes(d.path)&&bounded(d.bend,0,100)&&bounded(d.tracking,-5,50)&&color(d.color)&&color(d.stroke)&&
      bounded(d.outline,0,12)&&bounded(d.zoom,100,400)&&bounded(d.x,0,100)&&bounded(d.y,0,100)&&
      (d.texture===null||typeof d.texture==='string'&&d.texture.length<=8*1024*1024&&
       /^data:image\/(?:png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/.test(d.texture)&&(!checkImage||checkImage(d.texture)));
  }
  // Path sampling
  function point(path,bend,t,curve){
    const a=bend/100;
    switch(path){
      case 'custom':{
        const u=1-t;
        const axis=i=>(u**3*curve[i]+3*u*u*t*curve[i+2]+3*u*t*t*curve[i+4]+t**3*curve[i+6])/100;
        return [axis(0),axis(1)*.45];
      }
      case 'arch':return [t,a*1.8*(t-.5)**2];
      case 'bowl':return [t,-a*1.8*(t-.5)**2];
      case 'wave':return [t,-a*.18*Math.sin(2*Math.PI*t)];
      case 'slope':return [t,-a*.65*t];
      case 'circle':{
        const angle=(t-.5)*Math.PI*(.5+1.5*a);
        return [Math.sin(angle),-Math.cos(angle)];
      }
      default:return [t,0];
    }
  }
  function layout(d,metrics){
    const nodes=[];let length=0,total=0;
    for(let i=0;i<=512;i++){
      const [x,y]=point(d.path,d.bend,i/512,d.curve),last=nodes.at(-1);
      if(last)length+=Math.hypot(x-last.x,y-last.y);
      nodes.push({x,y,length});
    }
    const widths=metrics.map(m=>Math.max(1,m.width+d.tracking));
    for(const width of widths)total+=width;
    const scale=total/length;
    let distance=0,index=1,left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
    const glyphs=metrics.map((m,i)=>{
      const center=(distance+widths[i]/2)/scale;
      distance+=widths[i];
      while(index<512&&nodes[index].length<center)index++;
      const p=nodes[index-1],q=nodes[index],u=(center-p.length)/(q.length-p.length);
      const x=(p.x+u*(q.x-p.x))*scale,y=(p.y+u*(q.y-p.y))*scale;
      const angle=Math.atan2(q.y-p.y,q.x-p.x),c=Math.cos(angle),s=Math.sin(angle);
      for(const dx of [-m.actualBoundingBoxLeft,m.actualBoundingBoxRight]){
        for(const dy of [-m.actualBoundingBoxAscent,m.actualBoundingBoxDescent]){
          const px=x+dx*c-dy*s,py=y+dx*s+dy*c;
          left=Math.min(left,px);right=Math.max(right,px);top=Math.min(top,py);bottom=Math.max(bottom,py);
        }
      }
      return {x,y,angle};
    });
    const pad=4+d.outline;
    return {glyphs,left:left-pad,top:top-pad,width:right-left+2*pad,height:bottom-top+2*pad};
  }
  // Artwork rendering
  function paint(canvas,d,family,image,limit){
    const ctx=canvas.getContext('2d'),font=(d.bold?'bold ':'')+'100px '+family;
    ctx.font=font;ctx.textAlign='center';
    const straight=d.path==='straight';
    const letters=straight?[d.text]:Array.from(new Intl.Segmenter(undefined,{granularity:'grapheme'}).segment(d.text),s=>s.segment);
    ctx.letterSpacing=straight?d.tracking+'px':'0px';
    const box=layout(d,letters.map(ch=>ctx.measureText(ch)));
    const factor=Math.min(limit/Math.max(box.width,box.height),Math.sqrt(5000000/(box.width*box.height)));
    canvas.width=Math.ceil(box.width*factor);canvas.height=Math.ceil(box.height*factor);
    ctx.scale(factor,factor);ctx.translate(-box.left,-box.top);
    ctx.font=font;ctx.textAlign='center';ctx.letterSpacing=straight?d.tracking+'px':'0px';
    ctx.fillStyle=d.color;ctx.strokeStyle=d.stroke;ctx.lineJoin='round';ctx.lineWidth=2*d.outline;
    function draw(stroke){
      box.glyphs.forEach(({x,y,angle},i)=>{
        ctx.save();ctx.translate(x,y);ctx.rotate(angle);
        if(stroke)ctx.strokeText(letters[i],0,0);else ctx.fillText(letters[i],0,0);
        ctx.restore();
      });
    }
    draw(false);
    if(image){
      const ratio=Math.max(box.width/image.naturalWidth,box.height/image.naturalHeight)*d.zoom/100;
      const w=image.naturalWidth*ratio,h=image.naturalHeight*ratio;
      ctx.globalCompositeOperation='source-in';
      ctx.drawImage(image,box.left+(box.width-w)*d.x/100,box.top+(box.height-h)*d.y/100,w,h);
    }
    if(d.outline){ctx.globalCompositeOperation='destination-over';draw(true);}
    ctx.globalCompositeOperation='source-over';
  }
  return Object.freeze({paths,defaults,valid,layout,paint});
});
