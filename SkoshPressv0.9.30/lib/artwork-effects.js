'use strict';
// Artwork Effects
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;if(root)root.SkoshArtworkEffects=api;})(typeof window==='undefined'?null:window,()=>{
  const modes=['grayscale','threshold','halftone','invert'];
  function dimensions(w,h){if(!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1)throw Error('Invalid artwork dimensions.');const scale=Math.min(1,4096/Math.max(w,h),Math.sqrt(8_000_000/(w*h)));return {width:Math.max(1,Math.floor(w*scale)),height:Math.max(1,Math.floor(h*scale))};}
  function process(data,w,h,{mode='threshold',threshold=128,contrast=100,cell=8}={}){
    if(!modes.includes(mode)||!Number.isInteger(threshold)||threshold<0||threshold>255||!Number.isInteger(contrast)||contrast<25||contrast>300||!Number.isInteger(cell)||cell<3||cell>32||!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||w*h>8_000_000||data.length!==w*h*4)throw Error('Invalid artwork settings.');
    const tone=i=>Math.max(0,Math.min(255,(.2126*data[i]+.7152*data[i+1]+.0722*data[i+2]-128)*contrast/100+128));
    if(mode==='halftone'){
      for(let y=0;y<h;y+=cell)for(let x=0;x<w;x+=cell){const bw=Math.min(cell,w-x),bh=Math.min(cell,h-y);let sum=0,alpha=0;for(let j=0;j<bh;j++)for(let k=0;k<bw;k++){const i=((y+j)*w+x+k)*4;sum+=tone(i)*data[i+3];alpha+=data[i+3];}const ink=alpha?1-sum/alpha/255:0;const radius=Math.sqrt(ink*bw*bh/Math.PI);for(let j=0;j<bh;j++)for(let k=0;k<bw;k++){const i=((y+j)*w+x+k)*4;const v=ink>=.95||ink>0&&Math.hypot(k+.5-bw/2,j+.5-bh/2)<=radius?0:255;data[i]=data[i+1]=data[i+2]=v;}}
    }else for(let i=0;i<data.length;i+=4){let v=tone(i);if(mode==='threshold')v=v>=threshold?255:0;else if(mode==='invert')v=255-v;data[i]=data[i+1]=data[i+2]=Math.round(v);}
    return data;
  }
  function validPosition(frame){return ['cropX','cropY'].every(k=>frame[k]===undefined||(Number.isFinite(frame[k])&&frame[k]>=0&&frame[k]<=100));}
  function position(frame){return ['cropX','cropY'].map(k=>Number.isFinite(frame[k])?Math.max(0,Math.min(100,frame[k])):50).map(v=>v+'%').join(' ');}
  return Object.freeze({modes,dimensions,process,validPosition,position});
});
