'use strict';
(function(root){
  const model=root.SkoshDisplayType;
  // Image preparation
  async function decode(src){
    const image=new Image();
    image.src=src;await image.decode();
    return image;
  }
  async function texture(src){
    const image=await decode(src),canvas=document.createElement('canvas');
    const ratio=Math.min(1,2400/Math.max(image.naturalWidth,image.naturalHeight),Math.sqrt(3200000/(image.naturalWidth*image.naturalHeight)));
    canvas.width=Math.max(1,Math.round(image.naturalWidth*ratio));
    canvas.height=Math.max(1,Math.round(image.naturalHeight*ratio));
    const ctx=canvas.getContext('2d');
    ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.drawImage(image,0,0,canvas.width,canvas.height);
    const data=canvas.toDataURL('image/jpeg',.94);
    if(!data.startsWith('data:image/jpeg;base64,')||data.length>8*1024*1024)throw Error('Choose a smaller fill image.');
    return decode(data);
  }
  function bind({getDocument,currentPage,selectedFrame,selectionLocked,framePlacement,mutate,uid,toast,fonts,loadFont,select}){
    const $=id=>document.getElementById('display-'+id),dialog=$('dialog'),preview=$('preview');
    const radios=Array.from(dialog.querySelectorAll('input[name="display-path"]'));
    const ranges=['bend','tracking','outline','zoom','x','y'];
    let session=null,ticket=0,job=0;
    const curve=root.SkoshDisplayCurve.bind(schedule);
    function status(message){$('status').textContent=message;}
    function current(s){return dialog.open&&session===s;}
    function icons(){
      for(const radio of radios){
        const canvas=radio.nextElementSibling.querySelector('canvas'),ctx=canvas.getContext('2d');
        ctx.clearRect(0,0,140,44);ctx.strokeStyle=getComputedStyle(radio.nextElementSibling).color;ctx.lineWidth=3;
        ctx.beginPath();
        const metric={width:10,actualBoundingBoxLeft:0,actualBoundingBoxRight:0,actualBoundingBoxAscent:0,actualBoundingBoxDescent:0};
        const box=model.layout({...model.defaults,path:radio.value,bend:radio.value==='circle'?100:65},Array(80).fill(metric));
        const scale=Math.min(118/box.width,34/box.height);
        for(const {x,y} of box.glyphs)ctx.lineTo(70+(x-box.left-box.width/2)*scale,22+(y-box.top-box.height/2)*scale);
        ctx.stroke();
      }
    }
    function controls(d){
      for(const key of ['font','text','stroke','color',...ranges])$(key).value=d[key];
      curve.set(d.curve);
      $('bold').checked=d.bold;
      for(const radio of radios)radio.checked=radio.value===d.path;
    }
    function settings(){
      const path=radios.find(r=>r.checked).value;
      const d={curve:curve.values(),text:$('text').value,font:$('font').value,bold:$('bold').checked,path,
        color:$('color').value,stroke:$('stroke').value,texture:session.image?.src??null};
      for(const key of ranges){
        d[key]=$(key).valueAsNumber;
        $(key+'-value').textContent=String(d[key]);
        $(key).setAttribute('aria-valuetext',d[key]+' percent');
      }
      $('bend').disabled=path==='straight'||path==='custom';
      $('curve').hidden=path!=='custom';
      $('crop').hidden=!session.image;$('clear').disabled=!session.image||session.loading;
      $('color').disabled=!!session.image;
      return d;
    }
    // Preview lifecycle
    async function refresh(s,token){
      if(!current(s)||s.loading||token!==ticket)return;
      try{
        const d=settings();
        if(!model.valid(d))throw Error('Enter a headline and select an available typeface.');
        let family=fonts[Number(d.font)];
        if(!family){
          const face=await loadFont(d.font);
          if(!current(s)||token!==ticket)return;
          if(!face||face.status!=='loaded')throw Error('Choose an available project typeface.');
          family='"'+d.font+'"';
        }
        model.paint(preview,d,family,s.image,1000);
        preview.setAttribute('aria-label',d.path+' headline, '+(s.image?'image fill':'solid ink')+': '+d.text);
        s.ready={d,family};$('place').disabled=false;
        status((s.image?'Image fill':'Solid ink')+' · '+d.path+' · '+d.text.length+' / 120 characters. '+(d.path==='straight'?'':'Curved paths position characters individually. Check joining scripts and tight curves.'));
      }catch(e){
        if(!current(s)||token!==ticket)return;
        preview.width=1;preview.height=1;preview.setAttribute('aria-label','No preview');status(e.message);
      }
    }
    function schedule(){
      const s=session,token=++ticket;
      if(!s)return;
      s.ready=null;$('place').disabled=true;cancelAnimationFrame(job);
      job=requestAnimationFrame(()=>refresh(s,token));
    }
    function loading(s,value){
      s.loading=value;$('image').disabled=value;$('place').disabled=true;$('clear').disabled=true;
      preview.setAttribute('aria-busy',String(value));
      if(value){s.ready=null;status('Preparing image…');}
    }
    async function open(edit){
      if(dialog.open)return;
      const doc=getDocument(),page=currentPage(),target=edit?selectedFrame():null;
      if(edit&&(!target?.displayType||selectionLocked()))return toast('Select unlocked display type.');
      if(!target&&page.frames.length>=300)return toast('A page can hold at most 300 objects.');
      const design=target?.displayType||model.defaults;
      if(!model.valid(design))return toast('Cannot open this design.');
      const s=session={doc,page,target,design,image:null,loading:false,ready:null};
      $('font').replaceChildren();
      ['Georgia','Times New Roman','Arial','Trebuchet MS','Courier New'].forEach((name,i)=>$('font').add(new Option(name,String(i))));
      for(const font of doc.fonts||[])$('font').add(new Option(font.name+' (project)',font.id));
      controls(design);$('place').textContent=edit?'Update headline':'Place headline';
      $('crop').hidden=true;$('dark').checked=false;preview.parentElement.classList.remove('dark-proof');
      dialog.showModal();icons();$('text').focus();$('text').select();
      loading(s,!!design.texture);
      if(design.texture){
        try{
          const image=await decode(design.texture);
          if(!current(s))return;
          s.image=image;loading(s,false);
        }catch{
          if(current(s)){loading(s,false);status('Fill unavailable. Choose another image or cancel.');}
          return;
        }
      }
      schedule();
    }
    // Document changes
    function place(){
      const s=session;
      if(!s?.ready||s.loading||!current(s))return;
      try{
        const {doc,page,target,ready:{d,family}}=s;
        if(doc!==getDocument()||page!==currentPage()||(target&&(selectedFrame()!==target||selectionLocked()||target.displayType!==s.design)))
          throw Error('Selection changed. Close and reopen Display type.');
        if(!target&&page.frames.length>=300)throw Error('This page is full.');
        const canvas=document.createElement('canvas');
        model.paint(canvas,d,family,s.image,2400);
        const src=canvas.toDataURL('image/png');
        if(!src.startsWith('data:image/png;base64,')||src.length>16*1024*1024)throw Error('Artwork is too large. Try a simpler image.');
        const label='Display type · '+d.text;
        mutate(()=>{
          if(target){
            if(target.alt===s.design.text&&!target.decorative)target.alt=d.text;
            if(target.label==='Display type · '+s.design.text)target.label=label;
            target.src=src;target.displayType=d;
          }else{
            const p=doc.paper,ratio=canvas.height/canvas.width;
            const w=Math.min(p.width-2*p.margin,200,(p.height-2*p.margin)/ratio);
            const box=framePlacement(Math.max(8,w),Math.max(8,w*ratio));
            const frame={...box,id:uid(),type:'image',src,alt:d.text,label,fit:'contain',displayType:d};
            page.frames.push(frame);select(frame.id);
          }
        });
        dialog.close();toast(target?'Headline updated.':'Headline placed. Use Edit display type in the image inspector to revise it.');
      }catch(e){status(e.message);}
    }
    $('image').addEventListener('click',async()=>{
      const s=session;
      if(!s||s.loading)return;
      loading(s,true);
      try{
        const file=await root.skoshPressAPI.importImage();
        if(!current(s))return;
        if(file){
          const image=await texture(file.src);
          if(!current(s))return;
          s.image=image;
          for(const key of ['x','y','zoom'])$(key).value=model.defaults[key];
        }
        loading(s,false);schedule();
      }catch{
        if(current(s)){loading(s,false);await refresh(s,++ticket);if(current(s))status('Could not use that image. Choose another local image.');}
      }
    });
    $('clear').addEventListener('click',()=>{session.image=null;schedule();});
    dialog.addEventListener('input',event=>{
      if($('curve').contains(event.target))return;
      if(event.target===$('dark')){preview.parentElement.classList.toggle('dark-proof',$('dark').checked);return;}
      if(event.target.name==='display-path')icons();
      schedule();
    });
    $('open').addEventListener('click',()=>open(false));
    $('edit').addEventListener('click',()=>open(true));
    $('place').addEventListener('click',place);
    for(const id of ['close','cancel'])$(id).addEventListener('click',()=>dialog.close());
    dialog.addEventListener('close',()=>{
      if(dialog.open)return;
      cancelAnimationFrame(job);ticket++;session=null;preview.width=preview.height=1;
    });
  }
  root.SkoshEditorDisplayType=Object.freeze({bind});
})(window);
