'use strict';
// Artwork Controls
(function(root){
  function bind({getSelection,replace,copy,notify}){
    root.SkoshEditorRisograph.bind({getSelection,copy,replace,notify});
    const $=id=>document.getElementById(id),dialog=$('artwork-dialog'),model=root.SkoshArtworkEffects;
    let source=null,target=null,epoch=0,busy=false;
    const settings=()=>({mode:$('artwork-mode').value,threshold:Number($('artwork-threshold').value),contrast:Number($('artwork-contrast').value),cell:Number($('artwork-cell').value)});
    function draw(canvas,w,h,options){canvas.width=w;canvas.height=h;const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(source,0,0,w,h);const image=ctx.getImageData(0,0,w,h);model.process(image.data,w,h,options);ctx.putImageData(image,0,0);}
    function refresh(){if(!source)return;const s=settings(),d=model.dimensions(source.naturalWidth,source.naturalHeight);const ratio=Math.min(1,420/Math.max(d.width,d.height));$('artwork-threshold').disabled=s.mode!=='threshold';$('artwork-cell').disabled=s.mode!=='halftone';draw($('artwork-preview'),Math.max(1,Math.round(d.width*ratio)),Math.max(1,Math.round(d.height*ratio)),{...s,cell:Math.max(3,Math.round(s.cell*ratio))});$('artwork-status').textContent=`Output: ${d.width} × ${d.height} pixels. ${d.width!==source.naturalWidth||d.height!==source.naturalHeight?'Large artwork will be reduced. ':''}Create a copy to preserve the original. Halftone preview is approximate.`;$('artwork-apply').disabled=$('artwork-copy').disabled=busy;}
    $('artwork-open').addEventListener('click',async()=>{target=getSelection();if(!target)return notify('Select an unlocked image.');const token=++epoch;source=null;$('artwork-apply').disabled=$('artwork-copy').disabled=true;$('artwork-status').textContent='Loading artwork…';$('artwork-preview').width=1;$('artwork-preview').height=1;dialog.showModal();try{const img=new Image();img.src=target.src;await img.decode();if(token!==epoch||!dialog.open)return;source=img;refresh();}catch(error){if(token===epoch)$('artwork-status').textContent='Unable to read artwork.';}});
    for(const id of ['mode','threshold','contrast','cell'])$('artwork-'+id).addEventListener('change',()=>{try{refresh();}catch(error){$('artwork-status').textContent=error.message;$('artwork-apply').disabled=$('artwork-copy').disabled=true;}});
    $('artwork-close').addEventListener('click',()=>dialog.close());
    dialog.addEventListener('close',()=>{epoch++;source=null;target=null;});
    function apply(asCopy){if(!source||busy)return;busy=true;$('artwork-apply').disabled=$('artwork-copy').disabled=true;try{if(getSelection()?.id!==target.id||getSelection()?.src!==target.src)throw Error('The selected image changed. Reopen Artwork Lab.');const d=model.dimensions(source.naturalWidth,source.naturalHeight),canvas=document.createElement('canvas');draw(canvas,d.width,d.height,settings());const result=canvas.toDataURL('image/png');if(result.length>16*1024*1024)throw Error('Processed image is too large. Reduce the original image dimensions first.');if(asCopy)copy(result);else replace(result);dialog.close();notify(asCopy?'Treated copy placed. Original retained.':'Artwork updated.');}catch(error){$('artwork-status').textContent=error.message;}finally{busy=false;if(dialog.open)$('artwork-apply').disabled=$('artwork-copy').disabled=false;}}
    $('artwork-apply').addEventListener('click',()=>apply(false));$('artwork-copy').addEventListener('click',()=>apply(true));
  }
  root.SkoshEditorArtwork=Object.freeze({bind});
})(window);
