'use strict';
(function(root){
  function create({$,localGet,localSet}){
    // Toolbar Personalization
    function bindToolbarCustomization(){
      const model=window.SkoshToolbar,KEY='skoshpress-quick-tools-v1';
      const strip=$('#pinned-tool-list'),list=$('#toolbar-customize-list'),dialog=$('#toolbar-customize-dialog');
      let pins;
      try{pins=model.normalize(JSON.parse(localGet(KEY)));}catch(_error){pins=[...model.DEFAULT];}
      let dragging=null;
      const itemFor=id=>model.CATALOG.find(item=>item.id===id);
      function store(next){pins=model.normalize(next);localSet(KEY,JSON.stringify(pins));render();}
      function render(){
        strip.replaceChildren();list.replaceChildren();
        for(const id of pins){
          const item=itemFor(id);if(!item)continue;
          const button=document.createElement('button');
          button.type='button';button.className='pinned-command';button.draggable=true;
          button.dataset.pinId=id;button.title=`${item.label}. Drag to reorder; Alt+Left / Alt+Right also moves.`;
          button.textContent=`${item.icon} ${item.label}`;
          button.setAttribute('aria-label',`Quick tool: ${item.label}`);
          button.onclick=()=>document.getElementById(id)?.click();
          button.addEventListener('keydown',event=>{
            if(!event.altKey||!['ArrowLeft','ArrowRight'].includes(event.key))return;
            event.preventDefault();const at=pins.indexOf(id),to=at+(event.key==='ArrowLeft'?-1:1);
            if(to<0||to>=pins.length)return;
            store(model.move(pins,id,to));strip.querySelector(`[data-pin-id="${id}"]`)?.focus();
          });
          button.addEventListener('dragstart',event=>{
            dragging=id;event.dataTransfer.effectAllowed='move';
            event.dataTransfer.setData('text/plain',id);
          });
          button.addEventListener('dragover',event=>{if(dragging!==null){event.preventDefault();button.classList.add('drag-over');}});
          button.addEventListener('dragleave',()=>button.classList.remove('drag-over'));
          button.addEventListener('drop',event=>{
            event.preventDefault();button.classList.remove('drag-over');
            if(dragging&&dragging!==id)store(model.move(pins,dragging,pins.indexOf(id)));
            dragging=null;
          });
          button.addEventListener('dragend',()=>{dragging=null;strip.querySelectorAll('.drag-over').forEach(el=>el.classList.remove('drag-over'));});
          strip.append(button);
        }
        if(!pins.length){const note=document.createElement('span');note.className='favorite-empty';note.textContent='No quick tools pinned';strip.append(note);}
        for(const item of model.CATALOG){
          const at=pins.indexOf(item.id),row=document.createElement('div');row.className='toolbar-choice';
          const label=document.createElement('label'),box=document.createElement('input');box.type='checkbox';box.checked=at>=0;
          box.setAttribute('aria-label',`Pin ${item.label}`);
          box.addEventListener('change',()=>{
            try{store(model.toggle(pins,item.id));$('#toolbar-customize-status').textContent=`${pins.length} of ${model.MAX_PINS} quick tools pinned.`;}
            catch(error){$('#toolbar-customize-status').textContent=error.message;render();}
          });
          const name=document.createElement('span');name.textContent=item.label;
          const group=document.createElement('small');group.textContent=item.group;
          label.append(box,name,group);row.append(label);
          if(at>=0){
            for(const [direction,symbol,labelText] of [[-1,'↑','Move earlier'],[1,'↓','Move later']]){
              const move=document.createElement('button');move.type='button';move.textContent=symbol;
              move.title=`${labelText}: ${item.label}`;move.setAttribute('aria-label',`${labelText}: ${item.label}`);
              move.disabled=at+direction<0||at+direction>=pins.length;
              move.onclick=()=>{store(model.move(pins,item.id,at+direction));$('#toolbar-customize-status').textContent=`Moved ${item.label}.`;};
              row.append(move);
            }
          }
          list.append(row);
        }
        if(!dialog.open)$('#toolbar-customize-status').textContent=`${pins.length} of ${model.MAX_PINS} quick tools pinned.`;
      }
      $('#toolbar-customize-btn').addEventListener('click',()=>{render();dialog.showModal();});
      $('#toolbar-customize-close').addEventListener('click',()=>dialog.close());
      $('#toolbar-customize-done').addEventListener('click',()=>dialog.close());
      $('#toolbar-defaults').addEventListener('click',()=>{store(model.DEFAULT);$('#toolbar-customize-status').textContent='Default quick tools restored.';});
      render();
    }

    // Toolbar Navigation
    function bindRibbonNavigation(){
      const tabs=[...document.querySelectorAll('[data-ribbon-tab]')];
      const panels=[...document.querySelectorAll('[data-ribbon-panel]')];
      function activate(name,focus=false){
        for(const tab of tabs){
          const active=tab.dataset.ribbonTab===name;
          tab.setAttribute('aria-selected',String(active));tab.tabIndex=active?0:-1;
          if(active&&focus)tab.focus();
        }
        for(const panel of panels)panel.hidden=panel.dataset.ribbonPanel!==name;
      }
      for(const tab of tabs){
        tab.addEventListener('click',()=>activate(tab.dataset.ribbonTab));
        tab.addEventListener('keydown',event=>{
          const index=tabs.indexOf(tab);
          const next=event.key==='ArrowRight'?tabs[(index+1)%tabs.length]:event.key==='ArrowLeft'?tabs[(index+tabs.length-1)%tabs.length]:event.key==='Home'?tabs[0]:event.key==='End'?tabs.at(-1):null;
          if(!next)return;
          event.preventDefault();activate(next.dataset.ribbonTab,true);
        });
      }
      SkoshEditorInterface.bindMore(document);
    }
    return Object.freeze({bindToolbarCustomization,bindRibbonNavigation});
  }
  root.SkoshEditorRibbon=Object.freeze({create});
})(window);
