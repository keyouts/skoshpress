'use strict';
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.SkoshRisograph=api;
})(typeof window==='undefined'?null:window,()=>{
  // Ink palette
  const inks=Object.freeze({
    'Cobalt blue':'#23418d','Fluorescent pink':'#ff498b','Sunflower':'#ffbf17',
    'Black':'#222128','Teal':'#008c85','Vermilion':'#f34728','Orchid':'#8851bd',
    'Grass':'#489443','Sky':'#009cda','Plum':'#862d60'
  });
  const paper=Object.freeze({White:'#ffffff',Ivory:'#fff3d9',Newsprint:'#ded8c8'});
  const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255);
  const valid=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max;
  const clamp=v=>Math.min(1,Math.max(0,v));
  function check(w,h,o){
    if(!valid(w,1,4096)||!valid(h,1,4096)||w*h>8000000||
       !Array.isArray(o?.layers)||!valid(o.layers.length,2,4)||
       !o.layers.every(l=>l&&typeof l.ink==='string'&&Object.hasOwn(inks,l.ink)&&
         valid(l.x,-30,30)&&valid(l.y,-30,30)&&typeof l.visible==='boolean')||
       !o.layers.some(l=>l.visible)||!Object.hasOwn(paper,o.stock)||
       !valid(o.grain,0,50)||!valid(o.gain,0,60)||!valid(o.cell,2,32)||
       !['tone','dots','lines'].includes(o.screen))throw Error('Check ink settings and enable at least one ink.');
  }
  // Color separation
  function separate(src,w,h,o){
    check(w,h,o);
    if(!(src instanceof Uint8ClampedArray)||src.length!==4*w*h)throw Error('Invalid pixel buffer.');
    const plates=o.layers.map(()=>new Uint8ClampedArray(w*h));
    const colors=o.layers.map(l=>rgb(inks[l.ink]).map(c=>1-c));
    const norms=colors.map(c=>c[0]**2+c[1]**2+c[2]**2);
    const mix=new Float64Array(colors.length);
    for(let i=0,j=0;i<w*h;i++,j+=4){
      const a=src[j+3]/255;
      if(!a)continue;
      let r=1-src[j]/255,g=1-src[j+1]/255,b=1-src[j+2]/255;
      mix.fill(0);
      for(let pass=0;pass<3;pass++)for(let k=0;k<colors.length;k++){
        const c=colors[k],old=mix[k],next=clamp(old+(c[0]*r+c[1]*g+c[2]*b)/norms[k]);
        mix[k]=next;
        r-=c[0]*(next-old);g-=c[1]*(next-old);b-=c[2]*(next-old);
      }
      for(let k=0;k<colors.length;k++)plates[k][i]=255*a*mix[k];
    }
    return plates;
  }
  // Screen printing
  function render(src,w,h,o,scale=1,plate=-1){
    const plates=separate(src,w,h,o);
    if(!Number.isFinite(scale)||scale<=0||scale>1||!valid(plate,-1,plates.length-1))throw Error('Invalid preview.');
    const out=new Uint8ClampedArray(w*h*(plate<0?4:1)),stock=rgb(paper[o.stock]);
    const layers=o.layers.map((l,k)=>{
      const angle=[15,75,0,45][k]*Math.PI/180,cell=Math.max(2,o.cell*scale);
      return {x:Math.round(l.x*scale),y:Math.round(l.y*scale),cos:Math.cos(angle)/cell,sin:Math.sin(angle)/cell,
        c:rgb(inks[l.ink]),data:plates[k],active:plate<0?l.visible:plate===k};
    });
    let seed=7331;
    for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i++){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      const noise=(seed/4294967296-.5)*o.grain/100;
      let r=stock[0],g=stock[1],b=stock[2];
      for(const l of layers){
        if(!l.active)continue;
        const u=x-l.x,v=y-l.y;
        let t=u<0||u>=w||v<0||v>=h?0:l.data[v*w+u]/255;
        if(t>0&&t<1){
          t=clamp(t+t*(1-t)*(o.gain/50+noise*3));
          if(o.screen!=='tone'){
            const a=u*l.cos+v*l.sin,d=v*l.cos-u*l.sin;
            const dx=a-Math.round(a),dy=d-Math.round(d);
            const threshold=o.screen==='lines'?2*Math.abs(dx):t<.5?
              Math.PI*(dx*dx+dy*dy):1-Math.PI*((.5-Math.abs(dx))**2+(.5-Math.abs(dy))**2);
            t=t>=threshold?1:0;
          }
        }
        if(plate>=0){out[i]=255*(1-t);break;}
        r*=1-t*(1-l.c[0]);g*=1-t*(1-l.c[1]);b*=1-t*(1-l.c[2]);
      }
      if(plate<0){
        const light=255*(1+noise*.24);
        out[4*i]=r*light;out[4*i+1]=g*light;out[4*i+2]=b*light;out[4*i+3]=255;
      }
    }
    return out;
  }
  return Object.freeze({inks,paper,render});
});
