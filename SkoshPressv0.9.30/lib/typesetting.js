'use strict';
// Type Settings
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;if(root)root.SkoshTypesetting=api;})(typeof window==='undefined'?null:window,()=>{
  const choices=Object.freeze({caps:['normal','small-caps','all-small-caps'],figures:['normal','lining-nums','oldstyle-nums'],figureWidth:['normal','tabular-nums','proportional-nums'],ligatures:['normal','none','common-ligatures discretionary-ligatures'],lastLine:['auto','left','center','right','justify'],weight:['normal','bold'],slant:['normal','italic']});
  const defaults=()=>Object.fromEntries(Object.entries(choices).map(([k,v])=>[k,v[0]]));
  function valid(style){return Object.entries(choices).every(([k,v])=>style[k]===undefined||v.includes(style[k]));}
  function settings(style={}){return Object.fromEntries(Object.entries(choices).map(([k,v])=>[k,v.includes(style[k])?style[k]:v[0]]));}
  function properties(style){const s=settings(style);return {fontVariantCaps:s.caps,fontVariantNumeric:[s.figures,s.figureWidth].filter(v=>v!=='normal').join(' ')||'normal',fontVariantLigatures:s.ligatures,textAlignLast:s.lastLine,fontWeight:s.weight,fontStyle:s.slant};}
  function css(style){return Object.entries(properties(style)).map(([k,v])=>k.replace(/[A-Z]/g,c=>'-'+c.toLowerCase())+':'+v+';').join('');}
  return Object.freeze({choices,defaults,valid,settings,properties,css});
});
