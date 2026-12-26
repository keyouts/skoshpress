'use strict';
(function(root){
  const model=root.SkoshThemes,key='skoshpress-publication-themes-v1';
  const $=id=>document.getElementById('theme-'+id);
  const numbers=['scale','leading','space','lines'];
  // Design controls
  function bind({getDocument,getIndex,renderPage,previewTheme,tryTheme,apply,canUndoTheme}){
    const dialog=$('dialog'),stage=$('stage'),preset=$('preset');
    let saved=[],choices=[],page=0,compare=false,job=0,reading=false;
    const message=text=>{$('feedback').textContent=text;};
    for(const id of ['body','heading']){
      $(id).add(new Option('Keep existing','keep'));
      for(const [code,font] of Object.entries(model.fonts))$(id).add(new Option(font.split(',')[0].replaceAll("'",''),code));
    }
    function options(selected){
      choices=[];preset.replaceChildren();
      function add(theme,label,stored=false){
        if(!theme)return;
        const option=new Option(label,String(choices.length));
        choices.push({theme,stored});preset.add(option);
        if(selected===theme)option.selected=true;
      }
      for(const theme of Object.values(model.presets))add(theme,theme.name);
      const current=getDocument().publicationTheme;
      add(current,current?'Applied · '+current.name:'');
      const draft=previewTheme();
      if(draft&&draft!==current&&!Object.values(model.presets).includes(draft))add(draft,'Draft · '+draft.name);
      for(const theme of saved)add(theme,'Saved · '+theme.name,true);
      $('delete').disabled=!choices[preset.selectedIndex]?.stored;
    }
    function read(){
      const theme={};
      for(const field of Object.keys(model.presets.book)){
        const input=$(field);
        if(numbers.includes(field)){
          if(!input.validity.valid)throw Error('Check the number ranges in the theme settings.');
          theme[field]=field==='leading'&&!input.value?0:input.valueAsNumber;
        }else theme[field]=input.value.trim();
      }
      return model.validate(theme);
    }
    function load(){
      const {theme,stored}=choices[preset.selectedIndex];
      for(const field of Object.keys(model.presets.book))$(field).value=field==='leading'&&!theme.leading?'':theme[field];
      $('delete').disabled=!stored;compare=false;paint();
    }
    function paint(){
      if(!dialog.open)return;
      const doc=getDocument(),p=doc.paper;
      $('space').disabled=$('treatment').value==='keep';
      $('lines').disabled=['none','keep'].includes($('initial').value);
      $('prev').disabled=page===0;$('next').disabled=page===doc.pages.length-1;
      $('page').textContent='Page '+(page+1)+' of '+doc.pages.length;
      $('compare').setAttribute('aria-pressed',String(compare));
      $('compare').textContent=compare?'Show proposed theme':'Show current design';
      try{
        const proposal=read(),theme=compare?doc.publicationTheme:proposal;
        const scale=Math.min((stage.clientWidth-36)/p.width,(stage.clientHeight-36)/p.height);
        const box=document.createElement('div');
        box.style.width=p.width*scale+'px';box.style.height=p.height*scale+'px';
        box.setAttribute('aria-hidden','true');
        const sheet=root.SkoshEditorProof.pageSheet(doc,page,scale*25.4/96,i=>renderPage(i,theme));
        box.append(sheet);stage.replaceChildren(box);
        const clipped=Array.from(sheet.querySelectorAll('.print-text')).some(el=>el.scrollHeight>el.clientHeight+2||el.scrollWidth>el.clientWidth+2);
        const info=(compare?'Current design':'Preview · '+proposal.name)+' · Page '+(page+1);
        stage.setAttribute('aria-label',info);
        message(info+(clipped?' · Text exceeds a frame on this preview.':'')+(proposal.ink===proposal.paper?' · Ink matches paper.':''));
      }catch(e){message(e.message);}
    }
    function queue(){cancelAnimationFrame(job);job=requestAnimationFrame(paint);}
    // Local collection
    function readSaved(){return model.library(root.localStorage.getItem(key));}
    function persist(next){
      const data=JSON.stringify(next);
      model.library(data);
      if(JSON.stringify(readSaved())!==JSON.stringify(saved))throw Error('Saved themes changed. Reopen the theme editor.');
      root.localStorage.setItem(key,data);saved=next;
    }
    $('save').addEventListener('click',()=>{
      try{
        const t=read(),i=saved.findIndex(item=>item.name.toLowerCase()===t.name.toLowerCase());
        if(i>=0&&!root.confirm('Replace the saved theme “'+saved[i].name+'”?'))return;
        if(i<0&&saved.length>=50)throw Error('Remove a saved theme before adding another.');
        const next=saved.slice();next[i<0?next.length:i]=t;
        persist(next);options(t);message('Saved “'+t.name+'” for other publications on this device.');
      }catch(e){message(e.message);}
    });
    $('delete').addEventListener('click',()=>{
      const selected=choices[preset.selectedIndex];
      if(!selected?.stored||!root.confirm('Delete “'+selected.theme.name+'” from saved themes? Applied designs will stay in their projects.'))return;
      try{
        persist(saved.filter(t=>t!==selected.theme));options(previewTheme());load();message('Saved theme removed.');
      }catch(e){message(e.message);}
    });
    // Publication changes
    function commit(remove){
      if(reading)return;
      reading=true;
      try{
        const t=remove?null:read();
        if(!canUndoTheme()&&!root.confirm('This publication exceeds undo capacity. Apply this change without undo?'))return;
        apply(t);dialog.close();
      }catch(e){message(e.message);}
      finally{reading=false;}
    }
    $('apply').addEventListener('click',()=>commit(false));
    $('remove').addEventListener('click',()=>commit(true));
    $('try').addEventListener('click',()=>{
      try{const t=read();dialog.close();tryTheme(t);}catch(e){message(e.message);}
    });
    $('compare').addEventListener('click',()=>{compare=!compare;paint();});
    $('prev').addEventListener('click',()=>{if(page>0){page--;paint();}});
    $('next').addEventListener('click',()=>{if(page+1<getDocument().pages.length){page++;paint();}});
    preset.addEventListener('change',load);
    dialog.addEventListener('input',e=>{if(e.target!==preset){compare=false;queue();}});
    root.addEventListener('resize',()=>{if(dialog.open)queue();});
    $('open').addEventListener('click',()=>{
      let unavailable=false;
      try{saved=readSaved();}catch{saved=[];unavailable=true;}
      $('save').disabled=unavailable;$('remove').disabled=!getDocument().publicationTheme;
      page=getIndex();options(previewTheme()||model.presets.book);
      dialog.showModal();load();preset.focus();
      if(unavailable)message('Local theme storage unavailable. Applied themes can still be saved in the project.');
    });
    for(const id of ['close','cancel'])$(id).addEventListener('click',()=>dialog.close());
    dialog.addEventListener('close',()=>{if(!dialog.open){cancelAnimationFrame(job);stage.replaceChildren();}});
  }
  root.SkoshEditorThemes=Object.freeze({bind});
})(window);
