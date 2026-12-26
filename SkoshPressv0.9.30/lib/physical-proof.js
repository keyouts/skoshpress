'use strict';
(function(root){
  // Proof layout
  function bind({host,dialog,render,status}){
    const $=name=>document.getElementById('physical-'+name);
    const folded=()=>['accordion','gate','mini'].includes($('mode').value);
    let signature='',generation=0,animation=0;
    const reduced=()=>document.documentElement.dataset.reducedMotion==='true'||matchMedia('(prefers-reduced-motion: reduce)').matches;
    function stop(){
      cancelAnimationFrame(animation);animation=0;
      $('play').textContent='Play fold';$('play').setAttribute('aria-pressed','false');
    }
    function plan(count,pages){
      stop();
      const mode=$('mode');
      for(const option of mode.options)option.disabled=option.value==='mini'?count!==8:['gate','accordion'].includes(option.value)&&count!==4;
      if(mode.selectedOptions[0].disabled)mode.value='flat';
      const active=mode.value!=='flat',fold=folded();
      $('controls').hidden=!active;$('fold-label').hidden=!fold;
      $('weight').disabled=fold;
      document.getElementById('publication-proof-spread').disabled=fold;
      host.classList.toggle('physical-stage',active);
      $('play').hidden=!fold||reduced();
      if(fold)return mode.value==='mini'?root.SkoshZineLayout.order.map(n=>n-1):[0,1,2,3];
      return active?pages.filter(n=>n!==null):pages;
    }
    function geometry(paper,n){
      const flat=$('mode').value==='flat',cols=folded()?4:n,rows=$('mode').value==='mini'?2:1;
      const w=paper.width*96/25.4*cols,h=paper.height*96/25.4*rows;
      const angle=flat?0:Math.abs(Number($('angle').value))*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle);
      const padding=flat?24:70;
      return Math.min(1.5,Math.max(40,host.clientWidth-padding)/(w*c+h*s),
        Math.max(60,host.clientHeight-padding)/(h*c+w*s));
    }
    // Folding geometry
    function miniPose(book,w,fold){
      const half=Math.min(1,fold*3),open=Math.max(0,Math.min(1,fold*3-1)),close=Math.max(0,fold*3-2);
      const radians=Math.PI/180,angle=90*open,span=w*Math.cos(angle*radians);
      book.style.top=-parseFloat(book.style.height)*half/4+'px';
      for(let side=0;side<2;side++){
        const top=side===0;
        const turns=[-180*close,top?angle-90*close:-angle+90*close,top?-angle-90*close:angle+90*close,0];
        let x=2*w-span-w*close/2-w*Math.cos(turns[0]*radians),z=w*Math.sin(turns[0]*radians);
        for(let col=0;col<4;col++){
          const sheet=book.children[side*4+col],turn=turns[col];
          sheet.style.left=x+'px';sheet.style.top=top?'0':'50%';
          sheet.style.transformOrigin=top?'left bottom':'left top';
          sheet.style.transform='translateZ('+(z+(top?-.15:0)+col*.35*close)+'px) rotateY('+turn+'deg) rotateX('+(top?180*half:0)+'deg)';
          sheet.style.setProperty('--shade',String(Math.abs(Math.sin(turn*radians))*.21));
          x+=w*Math.cos(turn*radians);z-=w*Math.sin(turn*radians);
        }
      }
    }
    function pose(){
      const book=host.querySelector('.physical-book');
      if(!book)return;
      const mode=$('mode').value,light=Number($('light').value),fold=Number($('fold').value)/100;
      host.style.setProperty('--light-x',(50+light/2)+'%');
      book.style.setProperty('--cast',(-light*.15)+'px');
      book.style.setProperty('--stock',({white:'#fffefa',cream:'#fff0cc',kraft:'#dcb987'})[$('stock').value]);
      book.style.transform='rotateZ('+$('angle').value+'deg) rotateX(18deg)';
      if(!folded())return;
      const w=parseFloat(book.style.width)/4,mini=mode==='mini',gate=mode==='gate';
      if(mini)return miniPose(book,w,fold);
      const angle=fold*(gate?174:82),cos=Math.cos(angle*Math.PI/180);
      const depth=w*Math.sin(angle*Math.PI/180);
      Array.from(book.children).forEach((sheet,i)=>{
        const col=i%4,turn=gate?[angle,0,0,-angle][col]:(col%2?-angle:angle);
        const left=gate?[1-cos,1,2,3][col]*w:(2+(col-2)*cos)*w;
        const z=gate?(col===0?depth:0):(col%2?-depth:0);
        sheet.style.left=left+'px';
        sheet.style.top='0';
        sheet.style.transformOrigin='left bottom';
        sheet.style.transform='translateZ('+z+'px) rotateY('+turn+'deg)';
        sheet.style.setProperty('--shade',String(Math.abs(turn)/600*(col%2?1:.25)));
      });
    }
    function mount(wrappers,pages,count,scale,direction){
      const mode=$('mode').value;
      if(mode==='flat'){host.replaceChildren(...wrappers);signature='';return '';}
      const book=document.createElement('div'),fold=folded();
      book.className='physical-book binding-'+mode+(fold?' folded-sheet':'');
      const w=parseFloat(wrappers[0].style.width),h=parseFloat(wrappers[0].style.height);
      book.style.width=w*(fold?4:pages.length)+'px';book.style.height=h*(mode==='mini'?2:1)+'px';
      const weight=Number($('weight').value),thickness=Math.ceil(count/2)*weight;
      wrappers.forEach((sheet,i)=>{
        const left=!fold&&(pages.length===2?i===0:pages[i]%2===1);
        sheet.classList.add(left?'leaf-left':'leaf-right');
        const leaves=pages.length===1?Math.ceil(count/2):Math.ceil((left?pages[i]+1:count-pages[i])/2);
        sheet.style.setProperty('--stack',Math.min(24,1+leaves*weight*scale*96/25.4)+'px');
        if(mode==='mini'&&i<4)sheet.firstElementChild.style.rotate='180deg';
        if(mode==='mini'&&i<4)sheet.firstElementChild.style.translate='100% 100%';
        book.append(sheet);
      });
      host.replaceChildren(book);pose();
      if(direction&&!fold&&pages.length===2&&!reduced()){
        const leaf=wrappers[direction>0?0:1];
        leaf.style.transformOrigin=direction>0?'right center':'left center';
        leaf.animate([{transform:'rotateY('+(direction>0?88:-88)+'deg)',filter:'brightness(.65)'},{transform:'rotateY(0)',filter:'brightness(1)'}],{duration:360,easing:'ease-out'});
      }
      signature=mode+pages.join(',');
      return fold?(mode==='mini'?'Mini-zine · cut along the center two panels · illustrative fold sequence':mode==='gate'?'Gatefold · four panels':'Accordion · four panels'):
        ' · '+thickness.toFixed(1)+' mm estimated paper stack';
    }
    // Preview actions
    $('play').addEventListener('click',()=>{
      if(animation||reduced())return stop();
      const start=performance.now();
      $('play').textContent='Stop fold';$('play').setAttribute('aria-pressed','true');
      function tick(now){
        if(reduced()||!dialog.open)return stop();
        const progress=Math.min(1,Math.max(0,(now-start)/4800));
        $('fold').value=Math.round(progress*100);pose();
        if(progress===1)return stop();
        animation=requestAnimationFrame(tick);
      }
      animation=requestAnimationFrame(tick);
    });
    $('fold').addEventListener('input',stop);
    for(const id of ['stock','light','fold'])$(id).addEventListener('input',pose);
    for(const id of ['mode','weight','angle'])$(id).addEventListener('input',()=>render());
    $('save').addEventListener('click',async()=>{
      stop();
      const token=generation;
      $('save').disabled=true;
      try{
        const key=signature;
        await document.fonts.ready;
        await Promise.all(Array.from(host.querySelectorAll('img'),img=>img.decode()));
        await Promise.all(host.getAnimations({subtree:true}).filter(a=>a.effect.getTiming().iterations!==Infinity).map(a=>a.finished));
        if(!dialog.open||generation!==token||key!==signature||!key)return;
        const rect=host.getBoundingClientRect(),x=Math.ceil(rect.left)+2,y=Math.ceil(rect.top)+2;
        if(x<0||y<0||rect.right>innerWidth||rect.bottom>innerHeight)throw Error('Fit the preview fully in the window before saving.');
        const result=await root.skoshPressAPI.exportView({x,y,width:Math.floor(rect.right)-x-2,height:Math.floor(rect.bottom)-y-2});
        if(generation===token)status.textContent=result?'Preview saved at screen resolution.':'Export canceled.';
      }catch(e){if(generation===token)status.textContent=e.message;}
      finally{if(generation===token)$('save').disabled=false;}
    });
    dialog.addEventListener('close',()=>{stop();generation++;$('save').disabled=false;});
    return {plan,geometry,mount,folded};
  }
  root.SkoshPhysicalProof=Object.freeze({bind});
})(window);
