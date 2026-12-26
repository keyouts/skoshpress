'use strict';
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.SkoshThemes=api;
})(typeof window==='undefined'?null:window,()=>{
  // Theme definitions
  const fonts=Object.freeze({georgia:'Georgia, serif',times:"'Times New Roman', serif",arial:'Arial, sans-serif',trebuchet:"'Trebuchet MS', sans-serif",courier:"'Courier New', monospace"});
  const base={body:'georgia',heading:'georgia',scale:100,leading:145,align:'left',ink:'#30271f',accent:'#92364a',paper:'#fff8e7',treatment:'classic',initial:'ink',lines:3,space:1,images:'color'};
  const presets=Object.freeze({
    book:Object.freeze({...base,name:'Literary'}),
    swiss:Object.freeze({...base,name:'Swiss',body:'arial',heading:'arial',leading:130,ink:'#101112',accent:'#c83221',paper:'#ffffff',treatment:'modern',initial:'none',space:0}),
    press:Object.freeze({...base,name:'Newsprint',body:'times',heading:'times',leading:125,align:'justify',ink:'#181818',accent:'#26221c',paper:'#e9e4d4',treatment:'press',initial:'box',space:0,images:'press'}),
    gray:Object.freeze({...base,name:'Monochrome',body:'keep',heading:'keep',leading:0,align:'keep',ink:'#181818',accent:'#262626',paper:'#ffffff',treatment:'keep',initial:'keep',space:0,images:'gray'})
  });
  const validFont=v=>typeof v==='string'&&(v==='keep'||Object.hasOwn(fonts,v));
  const integer=(v,a,b)=>Number.isInteger(v)&&v>=a&&v<=b;
  function validate(t){
    if(!t||typeof t!=='object'||Array.isArray(t)||Object.keys(t).some(k=>!Object.hasOwn(presets.book,k))||
      typeof t.name!=='string'||!t.name.trim()||t.name.length>60||/[\u0000-\u001f\u007f]/.test(t.name)||
      !validFont(t.body)||!validFont(t.heading)||!integer(t.scale,75,150)||!(t.leading===0||integer(t.leading,95,220))||
      !['keep','left','justify','center','right'].includes(t.align)||!['color','press','gray'].includes(t.images)||
      !['keep','plain','classic','modern','banner','press'].includes(t.treatment)||!['keep','none','ink','reverse','box'].includes(t.initial)||
      !integer(t.lines,2,5)||!integer(t.space,0,5)||!['ink','accent','paper'].every(k=>typeof t[k]==='string'&&/^#[0-9a-f]{6}$/i.test(t[k])))
      throw Error('Invalid publication theme. Check the name, type settings and colors.');
    return t;
  }
  function library(raw){
    if(raw===null)return [];
    if(typeof raw!=='string'||raw.length>64000)throw Error('Invalid theme collection.');
    const items=JSON.parse(raw);
    if(!Array.isArray(items)||items.length>50||new Set(items.map(t=>validate(t).name.toLowerCase())).size!==items.length)throw Error('Invalid theme collection.');
    return items;
  }
  // Style resolution
  function type(style,t){
    if(!t)return style;
    return {...style,font:fonts[t.body]||style.font,fontSize:Math.min(150,Math.max(6,(style.fontSize??11)*t.scale/100)),
      align:t.align==='keep'?style.align:t.align,leading:t.leading?t.leading/100:style.leading};
  }
  function opening(story,t){
    const own=story?.flow?.opening;
    if(!story||!t||t.initial==='keep'&&t.treatment==='keep')return own;
    const keep=t.initial==='keep',heading=t.treatment==='keep';
    return {heading:heading?own?.heading||'plain':t.treatment==='press'?'plain':t.treatment,
      space:heading?own?.space||0:t.space,initial:keep?own?.initial||'none':t.initial,
      lines:keep?own?.lines||3:t.lines,color:t.accent,images:keep?own?.images||[]:[]};
  }
  function filter(t){return t?.images==='gray'?'grayscale(1)':t?.images==='press'?'grayscale(1) contrast(1.25)':'';}
  function apply(doc,theme,reflow){
    if(theme)doc.publicationTheme={...validate(theme)};else delete doc.publicationTheme;
    const stories=new Set();
    for(const page of doc.pages)for(const f of page.frames)if(f.storyId)stories.add(f.storyId);
    for(const id of stories)reflow(id);
  }
  return Object.freeze({presets,fonts,validate,library,type,opening,filter,apply});
});
