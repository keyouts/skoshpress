'use strict';
(function(root){
  function bind({getDocument,getIndex,renderPage}){
    const $=id=>document.getElementById(id),dialog=$('publication-proof-dialog'),host=$('publication-proof-page'),spread=$('publication-proof-spread'),full=$('publication-proof-full');let index=0;
    function first(i){return !spread.checked||i===0?i:i-(i%2===0?1:0);}
    function render(){
      if(!dialog.open)return;const doc=getDocument(),p=doc.paper,count=doc.pages.length;
      index=first(Math.max(0,Math.min(index,count-1)));
      const pages=spread.checked?(index===0?[null,0]:[index,index+1<count?index+1:null]):[index];
      const scale=Math.min(1.5,Math.max(40,host.clientWidth-24)/(p.width*96/25.4*pages.length),Math.max(80,host.clientHeight-24)/(p.height*96/25.4));
      const wrappers=pages.map(page=>{
        const wrapper=document.createElement('div');wrapper.className='lab-proof-sheet';Object.assign(wrapper.style,{width:p.width*96/25.4*scale+'px',height:p.height*96/25.4*scale+'px'});
        if(page===null){wrapper.classList.add('publication-proof-blank');wrapper.setAttribute('aria-hidden','true');return wrapper;}
        const sheet=document.createElement('div');sheet.className='lab-proof-paper';sheet.lang=doc.metadata?.language||'en';sheet.setAttribute('role','group');sheet.setAttribute('aria-label',`Page ${page+1}`);Object.assign(sheet.style,{width:p.width+'mm',height:p.height+'mm',transform:`scale(${scale})`});
        const template=document.createElement('template');template.innerHTML=renderPage(page);for(const el of template.content.querySelectorAll('[style]')){const style=el.getAttribute('style');el.removeAttribute('style');el.style.cssText=style;}sheet.append(template.content);sheet.classList.toggle('publication-proof-gray',$('publication-proof-gray').checked);
        if($('publication-proof-guides').checked&&p.margin>0){const guide=document.createElement('div');guide.className='lab-guide lab-trim-guide';guide.setAttribute('aria-hidden','true');Object.assign(guide.style,{left:p.margin+'mm',top:p.margin+'mm',width:(p.width-2*p.margin)+'mm',height:(p.height-2*p.margin)+'mm'});sheet.append(guide);}wrapper.append(sheet);return wrapper;
      });
      host.replaceChildren(...wrappers);const last=pages.filter(p=>p!==null).at(-1);const label=last!==index?`Pages ${index+1}–${last+1} of ${count}`:`Page ${index+1} of ${count}`;
      $('publication-proof-status').textContent=`${label} · ${p.width} × ${p.height} mm · ${Math.round(scale*100)}% preview`; $('publication-proof-prev').disabled=index===0;$('publication-proof-next').disabled=last===count-1;
    }
    function step(direction){if((direction<0&&$('publication-proof-prev').disabled)||(direction>0&&$('publication-proof-next').disabled))return;index+=spread.checked?(index===0&&direction>0||index===1&&direction<0?direction:2*direction):direction;render();}
    $('publication-proof-open').addEventListener('click',()=>{index=getIndex();dialog.showModal();render();$('publication-proof-close').focus();});$('publication-proof-close').addEventListener('click',()=>dialog.close());$('publication-proof-prev').addEventListener('click',()=>step(-1));$('publication-proof-next').addEventListener('click',()=>step(1));for(const id of ['publication-proof-gray','publication-proof-guides','publication-proof-spread'])$(id).addEventListener('change',render);
    full.addEventListener('click',()=>{const expanded=dialog.classList.toggle('proof-expanded');full.setAttribute('aria-pressed',String(expanded));full.textContent=expanded?'Restore preview':'Expand preview';render();});
    dialog.addEventListener('keydown',event=>{if(event.altKey||event.ctrlKey||event.metaKey||!['ArrowLeft','ArrowRight'].includes(event.key)||event.target.matches('input,textarea,select'))return;event.preventDefault();step(event.key==='ArrowLeft'?-1:1);});dialog.addEventListener('close',()=>{host.replaceChildren();});window.addEventListener('resize',render);
  }
  root.SkoshEditorProof=Object.freeze({bind});
})(window);
