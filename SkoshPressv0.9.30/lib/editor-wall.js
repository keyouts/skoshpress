'use strict';
(function(root){
  const model=root.SkoshPublicationWall,layout=root.SkoshPublicationLayout;
  const $=key=>document.getElementById('wall-'+key);
  function element(tag,cls,text){
    const el=document.createElement(tag);el.className=cls;
    if(text!==undefined)el.textContent=text;
    return el;
  }
  // Page previews
  function density(page,stats,paper){
    const map=element('div','wall-map');
    for(const r of stats.rects){
      const box=element('span','wall-region wall-'+r.type);
      Object.assign(box.style,{left:100*r.left/paper.width+'%',top:100*r.top/paper.height+'%',
        width:100*(r.right-r.left)/paper.width+'%',height:100*(r.bottom-r.top)/paper.height+'%'});
      map.append(box);
    }
    map.append(element('b','wall-percent',stats.total+'%'));page.append(map);
  }
  function bind({getDocument,getIndex,renderPage,goTo,mutate,undo,lastUndo,selectIndex,applyTheme,overflow,canUndoTheme}){
    const dialog=$('dialog'),grid=$('grid'),sectionDialog=$('section-dialog');
    const facing=()=>$('group').value==='spreads';
    let index=0,groups=[],sections=[],buttons=[],observer=null,changes=new WeakMap(),width=0,drag=null,animation=0,resize=0;
    const metrics=new Map();
    let draft=null;
    const previewTheme=()=>$('view').value==='draft'?draft:root.SkoshThemes.presets[$('view').value]||getDocument().publicationTheme;
    function stats(i){
      const doc=getDocument();
      if(!metrics.has(i))metrics.set(i,model.coverage(doc.paper,layout.visibleFrames(doc,doc.pages[i])));
      return metrics.get(i);
    }
    function mount(host){
      if(!host.isConnected||host.childElementCount)return;
      const i=Number(host.dataset.index),doc=getDocument();
      if($('view').value==='density')return density(host,stats(i),doc.paper);
      const sheet=root.SkoshEditorProof.pageSheet(doc,i,width*25.4/(doc.paper.width*96),page=>renderPage(page,previewTheme()));
      for(const img of sheet.querySelectorAll('img'))img.draggable=false;
      host.append(sheet);
    }
    function say(text){$('status').textContent=text;}
    function update(){
      const doc=getDocument(),page=doc.pages[index],section=sections[index],slot=Number(buttons[index].dataset.slot);
      const stat=stats(index),title=page.label&&page.label!=='Default'?' · '+page.label:'';
      $('selection').textContent='Page '+(index+1)+title+' · '+section.title;
      $('details').textContent=stat.total+'% covered · Text '+stat.text+'% · Images '+stat.image+'%'+(page.frames.some(f=>f.storyId)?' · Linked manuscript':'');
      $('jump').value=String(section.index);$('number').value=index+1;
      $('undo').disabled=!changes.has(lastUndo());
      for(const [key,delta] of [['before',-1],['after',1]]){
        const plan=model.movePlan(doc,facing(),slot,slot+delta);
        $(key).disabled=!!plan.error;$(key).title=plan.error||'Move selected '+(facing()?'spread':'page');
      }
      const single=facing()&&groups[slot].size===1;
      say(single?'Switch to Pages to move this single page.':page.frames.some(f=>f.storyId)?'Linked pages cannot move.':'');
    }
    function select(i,focus=false){
      if(!Number.isInteger(i)||!buttons[i])return;
      const old=buttons[index];
      if(old){old.tabIndex=-1;old.setAttribute('aria-pressed','false');old.parentElement.classList.remove('wall-current');}
      index=i;const btn=buttons[i];
      btn.tabIndex=0;btn.setAttribute('aria-pressed','true');btn.parentElement.classList.add('wall-current');
      update();
      if(focus){btn.focus({preventScroll:true});btn.scrollIntoView({block:'nearest',inline:'nearest'});}
    }
    function note(){
      const mode=$('view').value;
      grid.dataset.view=mode;
      $('note').textContent=mode==='density'?'Blue = text · Orange = images · Green = tables and shapes. Percentages measure visible frame area, counting overlaps once. Masks, rotation and parent items are excluded.':
        mode==='original'?(getDocument().publicationTheme?'Applied theme · '+getDocument().publicationTheme.name+' · Use Themes to edit or remove it.':'Section bands follow the section start page. Double-click a page to open it.'): 
        'Preview only · '+previewTheme().name+' · Page breaks stay fixed. Open Themes to customize or apply.';
    }
    // Wall layout
    function draw(focus=false){
      if(!dialog.open)return;
      stopDrag();observer?.disconnect();grid.replaceChildren();buttons=[];
      const doc=getDocument(),paper=doc.paper,count=doc.pages.length;
      index=Math.min(index,count-1);groups=model.groups(count,facing());sections=model.sections(doc);
      $('count').textContent=count+' page'+(count===1?'':'s')+' · '+paper.width+' × '+paper.height+' mm';
      $('number').max=count;$('jump').replaceChildren();
      sections.forEach((section,i)=>{if(i===section.index)$('jump').add(new Option((i+1)+' · '+section.title,String(i)));});
      note();
      const cols=facing()?2:1;
      width=Math.max(28,Math.min(Number($('size').value),Math.floor((grid.clientWidth-64)/cols),Math.floor(Math.max(180,grid.clientHeight-88)*paper.width/paper.height)));
      grid.style.setProperty('--wall-width',width+'px');grid.style.setProperty('--wall-height',Math.round(width*paper.height/paper.width)+'px');
      grid.style.setProperty('--wall-tile',(cols*width+26)+'px');
      const view=new IntersectionObserver(entries=>{
        if(view!==observer)return;
        for(const item of entries)if(item.isIntersecting)mount(item.target);else item.target.replaceChildren();
      },{root:grid,rootMargin:'160px'});
      observer=view;
      const fragment=document.createDocumentFragment();
      groups.forEach(({start,size},slot)=>{
        const group=element('div','wall-tile');group.dataset.slot=slot;
        const linked=doc.pages.slice(start,start+size).some(p=>p.frames.some(f=>f.storyId));
        const fixed=linked||facing()&&size===1;
        const grip=element('div','wall-grip',linked?'LINKED':fixed?'SINGLE':'⠿  MOVE');
        grip.setAttribute('aria-hidden','true');
        if(!fixed){grip.classList.add('movable');grip.addEventListener('pointerdown',event=>startDrag(event,slot));}
        group.append(grip);
        for(let i=start;i<start+size;i++){
          const section=sections[i],label=doc.pages[i].label||'';
          const btn=element('button','wall-page');btn.type='button';btn.dataset.slot=slot;btn.dataset.index=i;
          btn.tabIndex=-1;btn.setAttribute('aria-pressed','false');
          btn.setAttribute('aria-label',['Page '+(i+1),label,section.title,linked?'Linked spread':''].filter(Boolean).join(', '));
          btn.title=btn.getAttribute('aria-label');btn.style.setProperty('--section-ink',section.color);
          const host=element('span','wall-sheet');host.dataset.index=i;host.setAttribute('aria-hidden','true');
          const caption=element('span','wall-caption');
          caption.append(element('b','wall-folio',i+1),element('span','wall-name',section.title));
          btn.append(host,caption);buttons.push(btn);group.append(btn);
          btn.addEventListener('click',()=>select(i));
          btn.addEventListener('dblclick',()=>edit(i));
          view.observe(host);
        }
        fragment.append(group);
      });
      grid.append(fragment);select(index,focus);
      if(!focus)buttons[index].scrollIntoView({block:'nearest',inline:'nearest'});
    }
    function edit(i){dialog.close();goTo(i);}
    function commit(action,next,message){
      const prior=index,previous=lastUndo();
      try{
        const changed=mutate(action);
        if(changed&&lastUndo()&&lastUndo()!==previous)changes.set(lastUndo(),prior);
        index=next;metrics.clear();draw(true);say(message);
      }catch(e){metrics.clear();draw(true);say(e.message);}
    }
    function move(from,to){
      const doc=getDocument(),plan=model.movePlan(doc,facing(),from,to);
      if(plan.error)return say(plan.error);
      const next=plan.to+(index===plan.from+1&&plan.size===2?1:0);
      commit(()=>{
        const pages=doc.pages.splice(plan.from,plan.size);
        doc.pages.splice(plan.to,0,...pages);selectIndex(next);
      },next,(plan.size===2?'Spread moved to pages '+(plan.to+1)+'–'+(plan.to+2):'Page moved to '+(next+1))+'.');
    }
    function step(delta){const from=Number(buttons[index].dataset.slot);move(from,from+delta);}
    function revert(){
      if($('undo').disabled)return;
      index=changes.get(lastUndo());undo();metrics.clear();draw(true);say('Wall edit undone.');
    }
    // Theme actions
    root.SkoshEditorThemes.bind({
      getDocument,renderPage,getIndex:()=>index,previewTheme,canUndoTheme,
      tryTheme(theme){
        draft=theme;
        let option=$('view').querySelector('[value="draft"]');
        if(!option){option=new Option('Custom','draft');$('view').add(option);}
        option.textContent='Draft · '+theme.name;$('view').value='draft';draw(true);
      },
      apply(theme){
        const prior=index,previous=lastUndo(),page=getDocument().pages[index];
        const changed=mutate(()=>applyTheme(theme));
        if(changed&&lastUndo()&&lastUndo()!==previous)changes.set(lastUndo(),prior);
        const next=getDocument().pages.indexOf(page);if(next>=0)index=next;
        $('view').value='original';metrics.clear();draw();
        const count=overflow();
        say((theme?'Theme applied.':'Theme removed.')+' '+(count?count+' frames may overflow. Run Check document.':'No frame overflow detected.')+(changed&&$('undo').disabled?' Beyond the undo budget.':''));
      }
    });
    // Pointer movement
    function stopDrag(){
      cancelAnimationFrame(animation);
      if(!drag)return;
      drag.source.classList.remove('wall-dragging');drag.target?.classList.remove('wall-target');
      drag=null;
    }
    function startDrag(event,slot){
      if(event.button!==0||drag)return;
      event.preventDefault();
      const grip=event.currentTarget;
      if(Number(buttons[index].dataset.slot)!==slot)select(groups[slot].start);
      grip.setPointerCapture(event.pointerId);
      drag={slot,id:event.pointerId,x:event.clientX,y:event.clientY,source:grip.parentElement,target:null};
      drag.source.classList.add('wall-dragging');
      function tick(){
        if(!drag)return;
        const r=grid.getBoundingClientRect();
        if(drag.y<r.top+30)grid.scrollTop-=12;
        if(drag.y>r.bottom-30)grid.scrollTop+=12;
        const hit=targetAt(drag.x,drag.y);
        if(drag.target!==hit){
          drag.target?.classList.remove('wall-target');drag.target=hit;hit?.classList.add('wall-target');
        }
        animation=requestAnimationFrame(tick);
      }
      tick();
    }
    function targetAt(x,y){
      const tile=document.elementFromPoint(x,y)?.closest('.wall-tile');
      return tile&&grid.contains(tile)?tile:null;
    }
    grid.addEventListener('pointermove',e=>{if(drag?.id===e.pointerId){drag.x=e.clientX;drag.y=e.clientY;}});
    grid.addEventListener('pointerup',e=>{
      if(drag?.id!==e.pointerId)return;
      const from=drag.slot,hit=targetAt(e.clientX,e.clientY);stopDrag();
      if(hit&&Number(hit.dataset.slot)!==from)move(from,Number(hit.dataset.slot));
    });
    grid.addEventListener('lostpointercapture',stopDrag);
    grid.addEventListener('pointercancel',stopDrag);
    // Section editing
    $('name').addEventListener('input',()=>$('name').setCustomValidity(''));
    $('section').addEventListener('click',()=>{
      const section=getDocument().pages[index].section;
      $('name').setCustomValidity('');$('name').value=section?.title||'';
      $('color').value=section?sections[index].color:root.SkoshPublicationWall.nextColor(getDocument());
      $('folio').value=section?.start||Math.min(10000,root.SkoshBookDesign.sectionAt(getDocument(),index).folio);
      $('section-help').textContent=(section?'Edit the section starting on page ':'Start a new section on page ')+(index+1)+'. The color continues up to the next section.';
      sectionDialog.showModal();$('name').focus();
    });
    $('apply').addEventListener('click',()=>{
      const title=$('name').value.trim(),start=$('folio').valueAsNumber,color=$('color').value;
      $('name').setCustomValidity(title?'':'Enter a section title.');
      if(!$('name').reportValidity()||!$('folio').reportValidity()||!/^#[0-9a-f]{6}$/i.test(color))return;
      sectionDialog.close();
      commit(()=>{getDocument().pages[index].section={title,start,color};},index,'Section saved.');
    });
    for(const key of ['section-close','section-cancel'])$(key).addEventListener('click',()=>sectionDialog.close());
    // Keyboard navigation
    grid.addEventListener('keydown',e=>{
      const target=e.target.closest('.wall-page');if(!target)return;
      const i=Number(target.dataset.index),key=e.key;
      if(key==='Enter'){e.preventDefault();return edit(i);}
      if(e.altKey&&['ArrowLeft','ArrowRight'].includes(key)){e.preventDefault();return step(key==='ArrowLeft'?-1:1);}
      if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(key))return;
      e.preventDefault();let next=i;
      if(key==='Home')next=0;
      else if(key==='End')next=buttons.length-1;
      else if(key==='ArrowLeft'||key==='ArrowRight')next+=key==='ArrowLeft'?-1:1;
      else{
        const rect=target.getBoundingClientRect(),dir=key==='ArrowUp'?-1:1;
        let distance=Infinity;
        buttons.forEach((b,j)=>{
          const r=b.getBoundingClientRect(),dy=(r.top-rect.top)*dir;
          const score=dy*10000+Math.abs(r.left-rect.left);
          if(dy>1&&score<distance){next=j;distance=score;}
        });
      }
      select(next,true);
    });
    dialog.addEventListener('keydown',e=>{
      if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'&&!e.shiftKey&&!e.target.matches('input,select')){e.preventDefault();revert();}
      if(e.key==='Escape'&&drag){e.preventDefault();stopDrag();}
    });
    $('before').addEventListener('click',()=>step(-1));$('after').addEventListener('click',()=>step(1));
    $('edit').addEventListener('click',()=>edit(index));$('undo').addEventListener('click',revert);
    $('jump').addEventListener('change',()=>select(Number($('jump').value),true));
    function jump(){if($('number').reportValidity())select($('number').valueAsNumber-1,true);}
    $('go').addEventListener('click',jump);
    $('number').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();jump();}});
    function resizeWall(){
      cancelAnimationFrame(resize);
      if(dialog.open)resize=requestAnimationFrame(()=>draw(grid.contains(document.activeElement)));
    }
    $('size').addEventListener('input',resizeWall);root.addEventListener('resize',resizeWall);
    for(const key of ['group','view'])$(key).addEventListener('change',()=>draw());
    $('open').addEventListener('click',()=>{index=getIndex();dialog.showModal();draw(true);});
    $('close').addEventListener('click',()=>dialog.close());
    dialog.addEventListener('close',()=>{
      if(dialog.open)return;
      stopDrag();cancelAnimationFrame(resize);observer?.disconnect();grid.replaceChildren();
      if($('view').value==='draft')$('view').value='original';
      $('view').querySelector('[value="draft"]')?.remove();draft=null;
      metrics.clear();buttons=[];sections=[];changes=new WeakMap();
    });
  }
  root.SkoshEditorWall=Object.freeze({bind});
})(window);
