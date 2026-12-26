'use strict';
// Mask Controls
(function(root){
  function bind(){
    const $=id=>document.getElementById(id),svg=$('mask-preview-svg'),group=$('mask-preview-points'),field=$('collage-polygon'),select=$('mask-point');
    const img=document.createElement('img');img.id='mask-preview-image';img.alt='';img.draggable=false;$('mask-preview').prepend(img);
    let points=[],index=0,editable=false,drag=null;
    const round=n=>Math.round(Math.max(0,Math.min(100,n))*10)/10;
    const serialize=()=>points.map(p=>p.join(',')).join('; ');
    function draw(){
      index=Math.max(0,Math.min(index,points.length-1));
      select.replaceChildren(...points.map((_,i)=>new Option(`Point ${i+1}`,String(i))));select.value=String(index);
      $('mask-preview-polygon').setAttribute('points',points.map(p=>p.join(',')).join(' '));
      group.replaceChildren(...points.map(([x,y],i)=>{const c=document.createElementNS('http://www.w3.org/2000/svg','circle');c.setAttribute('cx',x);c.setAttribute('cy',y);c.setAttribute('r',3);c.dataset.point=i;c.classList.toggle('active',i===index);return c;}));
      $('mask-x').value=points[index]?.[0]??'';$('mask-y').value=points[index]?.[1]??'';
      for(const el of [select,$('mask-x'),$('mask-y')])el.disabled=!editable||!points.length;
      $('mask-add').disabled=!editable||points.length<3||points.length>=12;$('mask-remove').disabled=!editable||points.length<=3;
    }
    function sync(){field.value=serialize();draw();$('mask-status').textContent=`${points.length} points. Apply polygon to save.`;}
    function parse(){try{points=root.SkoshCollage.parsePolygon(field.value);$('mask-status').textContent='';}catch(e){points=[];$('mask-status').textContent='Enter valid coordinates to use the visual editor.';}draw();}
    field.addEventListener('input',parse);select.addEventListener('change',()=>{index=Number(select.value);draw();});
    for(const [id,axis] of [['mask-x',0],['mask-y',1]])$(id).addEventListener('change',()=>{if(!editable||!points[index])return;const v=$(id).valueAsNumber;if(Number.isFinite(v))points[index][axis]=round(v);sync();});
    $('mask-add').addEventListener('click',()=>{if(!editable||points.length<3||points.length>=12)return;const a=points[index],b=points[(index+1)%points.length];points.splice(++index,0,[round((a[0]+b[0])/2),round((a[1]+b[1])/2)]);sync();});
    $('mask-remove').addEventListener('click',()=>{if(!editable||points.length<=3)return;points.splice(index,1);sync();});
    function move(e){const r=svg.getBoundingClientRect();if(r.width&&r.height){points[index]=[round((e.clientX-r.left)*100/r.width),round((e.clientY-r.top)*100/r.height)];sync();}}
    svg.addEventListener('pointerdown',e=>{if(!editable||e.button!==0||e.target.dataset.point===undefined)return;e.preventDefault();index=Number(e.target.dataset.point);drag=e.pointerId;svg.setPointerCapture(drag);draw();});
    svg.addEventListener('pointermove',e=>{if(drag===e.pointerId)move(e);});
    svg.addEventListener('pointerup',e=>{if(drag===e.pointerId){move(e);drag=null;}});
    for(const event of ['pointercancel','lostpointercapture'])svg.addEventListener(event,()=>{drag=null;});
    return {refresh(frame,enabled){editable=enabled;drag=null;index=0;if(frame.artMask==='custom'){if(img.getAttribute('src')!==frame.src)img.src=frame.src;}else img.removeAttribute('src');img.style.objectFit=frame.fit||'cover';img.style.objectPosition=root.SkoshArtworkEffects.position(frame);const ratio=frame.w/frame.h;const preview=$('mask-preview');preview.style.aspectRatio=String(ratio>0?ratio:1);preview.style.width=`${Math.min(1,ratio>0?ratio:1)*100}%`;parse();}};
  }
  root.SkoshEditorMask=Object.freeze({bind});
})(window);
