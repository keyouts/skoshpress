'use strict';
(function(root){
  const model=root.SkoshChapters,composition=root.SkoshChapterComposition;
  function bind({markDirty}){
    const $=id=>document.getElementById('chapter-'+id),dialog=$('dialog'),preview=$('preview');
    let saved,sections=[],letters=[],images=[],index=0,epoch=0,busy=false;
    function reset(value){
      saved=value;
      $('open').textContent=value?'Edit chapter openings…':'Chapter openings…';
    }
    function read(){
      return {heading:$('heading').value,initial:$('initial').value,lines:Number($('lines').value),
        color:$('color').value,space:Number($('space').value),images:$('initial').value==='photo'?images:[]};
    }
    // Manuscript preview
    function refresh(){
      const d=read(),section=sections[index];
      const photo=d.initial==='photo',missing=new Set(letters.filter(ch=>!images.some(pair=>pair[0]===ch)));
      $('lines').disabled=d.initial==='none';
      $('previous').disabled=index===0;$('next').disabled=index>=sections.length-1;
      $('position').textContent=section?(index+1)+' / '+sections.length:'No openings';
      $('use').disabled=busy||photo&&!images.length;
      $('image').disabled=busy;
      preview.replaceChildren();
      if(section){
        if(section.heading){
          const h=document.createElement('h1');h.textContent=section.heading.textContent.slice(0,300);preview.append(h);
        }
        const p=document.createElement('p');p.textContent=section.body.textContent.slice(0,620);preview.append(p);
        composition.paint(preview,d,true);
      }
      const info=photo&&!images.length?'Choose a photograph to fill the initials.':
        photo&&missing.size?missing.size+' different initials will use ink. Choose a photo again to fill them.':
        !section?'Add a paragraph to the manuscript to preview an initial.':
        (section.heading?'Previewing '+section.heading.textContent.slice(0,80):'Manuscript opening')+' · '+sections.length+' opening'+(sections.length===1?'':'s')+' in this manuscript.';
      $('status').textContent=info;
    }
    function open(){
      const d=saved||model.defaults;
      for(const key of ['heading','initial','lines','space','color'])$(key).value=d[key];
      images=d.images;index=0;busy=false;epoch++;
      sections=model.entries(document.getElementById('story-editable'),true);
      letters=sections.map(item=>model.letter(item.body)?.ch).filter(Boolean);
      dialog.showModal();refresh();$('heading').focus();
    }
    function commit(value){
      if(value)model.validate(value);
      if(JSON.stringify(saved)!==JSON.stringify(value)){reset(value);markDirty();}
      dialog.close();
    }
    // Photo import
    $('image').addEventListener('click',async()=>{
      if(busy)return;
      const token=++epoch;
      busy=true;refresh();$('status').textContent='Preparing initials…';
      try{
        const file=await root.skoshPressAPI.importImage();
        if(token!==epoch||!dialog.open)return;
        if(file){
          const img=new Image();img.src=file.src;await img.decode();
          if(token!==epoch||!dialog.open)return;
          const next=composition.artwork(img,letters);
          if(!next.length)throw Error('No printable initials found.');
          images=next;$('initial').value='photo';
        }
        busy=false;refresh();
      }catch(e){
        if(token!==epoch||!dialog.open)return;
        busy=false;refresh();$('status').textContent=e.message;
      }
    });
    $('open').addEventListener('click',open);
    dialog.addEventListener('input',refresh);
    $('next').addEventListener('click',()=>{if(index+1<sections.length){index++;refresh();}});
    $('previous').addEventListener('click',()=>{if(index>0){index--;refresh();}});
    $('use').addEventListener('click',()=>{if(!busy)commit(read());});
    $('remove').addEventListener('click',()=>commit(undefined));
    for(const id of ['cancel','close'])$(id).addEventListener('click',()=>dialog.close());
    dialog.addEventListener('close',()=>{epoch++;images=[];sections=[];letters=[];preview.replaceChildren();});
    return Object.freeze({reset,value:()=>saved});
  }
  root.SkoshEditorChapters=Object.freeze({bind});
})(window);
