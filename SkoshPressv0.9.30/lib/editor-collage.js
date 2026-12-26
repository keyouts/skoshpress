'use strict';
// Collage Controls
(function(root){
  function bind({getSelection,commit,notify}){
    const $=id=>document.getElementById(id),model=root.SkoshCollage,visual=root.SkoshEditorMask.bind();
    function refresh(f){if(f?.type!=='image')return;for(const el of $('collage-panel').querySelectorAll('input,select,textarea,button'))el.disabled=!getSelection();$('collage-rotation').value=f.artRotation??0;$('collage-flip-x').checked=f.artFlipX===true;$('collage-flip-y').checked=f.artFlipY===true;$('collage-mask').value=f.artMask||'rectangle';$('collage-polygon').value=(f.artPolygon||[[50,0],[100,100],[0,100]]).map(p=>p.join(',')).join('; ');$('collage-custom').hidden=f.artMask!=='custom';$('collage-opacity').value=f.artOpacity??100;$('collage-border').value=f.artBorder??0;$('collage-border-color').value=f.artBorderColor||'#000000';$('collage-border').disabled=$('collage-border-color').disabled=!getSelection()||!!f.artMask&&f.artMask!=='rectangle';visual.refresh(f,!!getSelection());}
    function change(read){const f=getSelection();if(!f)return;try{const patch=read();if(!model.valid({...f,...patch}))throw Error('Invalid collage settings.');commit(f,patch);$('collage-status').textContent='Artwork appearance updated.';}catch(error){refresh(f);$('collage-status').textContent=error.message;notify(error.message,true);}}
    $('collage-rotation').addEventListener('change',()=>change(()=>({artRotation:Number($('collage-rotation').value)})));
    for(const [id,key] of [['collage-flip-x','artFlipX'],['collage-flip-y','artFlipY']])$(id).addEventListener('change',()=>change(()=>({[key]:$(id).checked})));
    $('collage-mask').addEventListener('change',()=>change(()=>({artMask:$('collage-mask').value,...($('collage-mask').value==='custom'?{artPolygon:model.parsePolygon($('collage-polygon').value)}:{})})));
    $('collage-polygon-apply').addEventListener('click',()=>change(()=>({artMask:'custom',artPolygon:model.parsePolygon($('collage-polygon').value)})));
    for(const [id,key] of [['collage-opacity','artOpacity'],['collage-border','artBorder']])$(id).addEventListener('change',()=>change(()=>{if($(id).value==='')throw Error('Enter a number.');return {[key]:Number($(id).value)};}));
    $('collage-border-color').addEventListener('change',()=>change(()=>({artBorderColor:$('collage-border-color').value})));
    $('collage-reset').addEventListener('click',()=>change(()=>({artRotation:0,artFlipX:false,artFlipY:false,artMask:'rectangle',artOpacity:100,artBorder:0,artBorderColor:'#000000'})));
    return {refresh};
  }
  root.SkoshEditorCollage=Object.freeze({bind});
})(window);
