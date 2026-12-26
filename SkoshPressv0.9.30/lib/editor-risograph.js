'use strict';
(function(root){
  // Studio controls
  function bind({getSelection,copy,replace,notify}){
    const $=id=>document.getElementById('riso-'+id),dialog=$('dialog'),model=root.SkoshRisograph;
    const rows=[1,2,3,4].map(i=>{
      const el=key=>document.getElementById('ink-'+key+'-'+i);
      for(const name of Object.keys(model.inks))el('name').add(new Option(name,name));
      el('name').selectedIndex=i-1;
      $('view').add(new Option('Plate '+i,String(i-1)));
      return {row:el('row'),show:el('show'),chip:el('chip'),name:el('name'),x:el('x'),y:el('y')};
    });
    for(const name of Object.keys(model.paper))$('stock').add(new Option(name,name));
    $('stock').value='Ivory';
    let source,target,size,epoch=0,frame=0,busy=false;
    function settings(){
      const count=Number($('count').value);
      if(Number($('view').value)>=count)$('view').value='-1';
      rows.forEach(({row,name,chip},i)=>{
        row.hidden=i>=count;
        chip.style.backgroundColor=model.inks[name.value];
        const option=$('view').options[i+1];
        option.hidden=option.disabled=i>=count;
        const text=(i+1)+' · '+name.value;
        if(option.text!==text)option.text=text;
      });
      $('cell').disabled=$('screen').value==='tone';
      return {stock:$('stock').value,screen:$('screen').value,cell:$('cell').disabled?8:$('cell').valueAsNumber,
        gain:$('gain').valueAsNumber,grain:$('grain').valueAsNumber,
        layers:rows.slice(0,count).map(r=>({ink:r.name.value,x:r.x.valueAsNumber,y:r.y.valueAsNumber,visible:r.show.checked}))};
    }
    function buttons(ok){
      $('apply').disabled=$('copy').disabled=!ok||busy;
      $('save').disabled=!ok||busy||$('view').value==='-1';
    }
    function draw(canvas,scale,plate,options,exporting=false){
      const w=canvas.width=Math.max(1,Math.round(size.width*scale)),h=canvas.height=Math.max(1,Math.round(size.height*scale));
      const ctx=canvas.getContext('2d',{willReadFrequently:true});
      ctx.drawImage(source,0,0,w,h);
      const image=ctx.getImageData(0,0,w,h),pixels=model.render(image.data,w,h,options,scale,plate);
      if(exporting)return new Uint8Array(pixels.buffer);
      if(plate<0)image.data.set(pixels);
      else for(let i=0,j=0;i<pixels.length;i++,j+=4){
        image.data[j]=image.data[j+1]=image.data[j+2]=pixels[i];image.data[j+3]=255;
      }
      ctx.putImageData(image,0,0);
    }
    function refresh(){
      buttons(false);
      if(!source)return;
      try{
        const options=settings(),plate=Number($('view').value);
        draw($('preview'),Math.min(1,560/Math.max(size.width,size.height)),plate,options);
        const label=plate<0?'Composite on '+options.stock+' · '+options.layers.filter(l=>l.visible).map(l=>l.ink).join(', '):'Plate '+(plate+1)+' · '+options.layers[plate].ink;
        $('preview').setAttribute('aria-label',label);
        $('status').textContent=label+' · '+size.width+' × '+size.height+' px'+(size.width!==source.naturalWidth||size.height!==source.naturalHeight?' (reduced)':'')+' · Preview screening is approximate.';
        buttons(true);
      }catch(e){$('status').textContent=e.message;}
    }
    dialog.addEventListener('input',()=>{
      buttons(false);cancelAnimationFrame(frame);frame=requestAnimationFrame(refresh);
    });
    $('open').addEventListener('click',async()=>{
      target=getSelection();
      if(!target)return notify('Select an unlocked image.');
      const token=++epoch;
      buttons(false);settings();$('status').textContent='Loading image…';dialog.showModal();
      try{
        const img=new Image();img.src=target.src;await img.decode();
        if(token!==epoch||!dialog.open)return;
        size=root.SkoshArtworkEffects.dimensions(img.naturalWidth,img.naturalHeight);
        source=img;refresh();
      }catch{if(token===epoch)$('status').textContent='Could not load this image.';}
    });
    $('close').addEventListener('click',()=>dialog.close());
    dialog.addEventListener('close',()=>{
      epoch++;cancelAnimationFrame(frame);source=target=null;busy=false;
      $('preview').width=$('preview').height=1;
    });
    // Output actions
    async function output(action){
      if(!source||busy)return;
      const token=epoch;
      busy=true;buttons(false);
      try{
        const current=getSelection();
        if(current?.id!==target.id||current.src!==target.src)throw Error('Selection changed. Reopen the studio.');
        const canvas=document.createElement('canvas'),options=settings();
        if(action==='save'){
          const plate=Number($('view').value);
          if(plate<0)throw Error('Select an ink plate.');
          const pixels=draw(canvas,1,plate,options,true);
          const result=await root.skoshPressAPI.exportPlate(size.width,size.height,pixels,plate+1);
          if(token===epoch)$('status').textContent=result?'Plate '+(plate+1)+' exported.':'Export canceled.';
        }else{
          draw(canvas,1,-1,options);
          const url=canvas.toDataURL('image/png');
          if(!url.startsWith('data:image/png;base64,')||url.length>16*1024*1024)throw Error('Reduce the image dimensions and try again.');
          (action==='copy'?copy:replace)(url);
          dialog.close();notify(action==='copy'?'Composite copy placed.':'Artwork updated.');
        }
      }catch(e){if(token===epoch)$('status').textContent=e.message;}
      finally{if(token===epoch){busy=false;buttons(true);}}
    }
    for(const action of ['copy','apply','save'])$(action).addEventListener('click',()=>output(action));
  }
  root.SkoshEditorRisograph=Object.freeze({bind});
})(window);
