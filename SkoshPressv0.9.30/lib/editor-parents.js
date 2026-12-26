'use strict';
(function(root){
  function create({MM,Layout,$,uid,clone,clamp,number,state,toast,mutate,attempt,currentPage}){
    // Parent Studio
    function bindMasterStudio(){
      const dialog=$('#master-dialog'),picker=$('#master-list');
      let workingId=null,blocks=[],decorations=[];
      function preview(){
        const host=$('#parent-layout-preview'),paper=state.doc.paper,scale=Math.min(220/paper.width,220/paper.height),id='master-preview';
        host.replaceChildren();host.style.width=paper.width*scale+'px';host.style.height=paper.height*scale+'px';
        const draft={...state.doc,masters:[{id,header:$('#master-header').value,footer:$('#master-footer').value,pageNumber:$('#master-numbers').checked,numberOffset:clamp(Math.round(number($('#master-offset').value,0)),-10000,10000),blocks,decorations}],pages:state.doc.pages.map((p,i)=>i===state.index?{...p,masterId:id}:p)};
        for(const part of Layout.masterParts(draft,state.index)){
          const el=document.createElement('div');el.className='thumbnail-parent';el.textContent=part.text;
          Object.assign(el.style,{left:part.x*scale+'px',top:part.y*scale+'px',width:part.w*scale+'px',height:part.h*scale+'px',textAlign:part.align,fontSize:(part.size||9)*96/72*scale/MM+'px'});if(part.type==='decoration'){el.textContent='';el.setAttribute('aria-hidden','true');Object.assign(el.style,Layout.decorationStyle(part,scale));}host.append(el);
        }
      }
      for(const id of ['master-header','master-footer','master-numbers','master-offset'])$('#'+id).addEventListener('input',preview);
      function renderBlocks(){
        const host=$('#parent-blocks');host.replaceChildren();
        for(const [i,b] of blocks.entries()){
          const row=document.createElement('div');row.className='parent-block-row';
          const label=document.createElement('label');label.textContent='TEXT OBJECT '+(i+1);label.htmlFor='parent-text-'+i;
          const input=document.createElement('textarea');input.id=label.htmlFor;input.maxLength=2000;input.rows=2;input.value=b.text;input.oninput=()=>{b.text=input.value;preview();};row.append(label,input);
          const grid=document.createElement('div');grid.className='input-grid';
          for(const [key,title,min,max] of [['x','X / MM',0,1000],['y','Y / MM',0,1000],['w','WIDTH / MM',1,1000],['h','HEIGHT / MM',1,1000],['size','SIZE / PT',6,150]]){
            const cell=document.createElement('div'),label=document.createElement('label'),field=document.createElement('input');field.id=`parent-${key}-${i}`;label.htmlFor=field.id;label.textContent=title;field.type='number';field.min=min;field.max=max;field.step='0.5';field.value=b[key];field.onchange=()=>{b[key]=clamp(number(field.value,b[key]),min,max);field.value=b[key];preview();};cell.append(label,field);grid.append(cell);
          }
          const align=document.createElement('select');align.setAttribute('aria-label','Text object '+(i+1)+' alignment');for(const a of ['left','center','right'])align.add(new Option(a,a));align.value=b.align;align.onchange=()=>{b.align=align.value;preview();};
          const remove=document.createElement('button');remove.type='button';remove.textContent='Remove text object '+(i+1);remove.onclick=()=>{blocks.splice(i,1);renderBlocks();};row.append(grid,align,remove);host.append(row);
        }
        $('#parent-add-block').disabled=blocks.length>=30;preview();
      }
      $('#parent-add-block').onclick=()=>{const p=state.doc.paper;blocks.push({text:'{title}',x:p.margin,y:p.margin,w:p.width-2*p.margin,h:15,size:11,align:'left'});renderBlocks();$('#parent-text-'+(blocks.length-1)).focus();};
      function renderDecorations(){
        const host=$('#parent-decorations');host.replaceChildren();
        for(const [i,d] of decorations.entries()){
          const row=document.createElement('div');row.className='parent-block-row';const title=document.createElement('p');title.textContent='Decoration '+(i+1);row.append(title);
          const grid=document.createElement('div');grid.className='input-grid';
          function field(key,title,type,min,max){const cell=document.createElement('div'),label=document.createElement('label'),input=document.createElement('input');input.id=`parent-decoration-${key}-${i}`;label.htmlFor=input.id;label.textContent=title;input.type=type;input.value=d[key];if(type==='number'){input.min=min;input.max=max;input.step='.1';}input.onchange=()=>{d[key]=type==='number'?clamp(number(input.value,d[key]),min,max):input.value;input.value=d[key];preview();};cell.append(label,input);grid.append(cell);}
          for(const [key,title,min,max] of [['x','X / MM',0,1000],['y','Y / MM',0,1000],['w','WIDTH / MM',.1,1000],['h','HEIGHT / MM',.1,1000],['strokeWidth','BORDER / MM',0,20]])field(key,title,'number',min,max);
          field('color','COLOR','color');const select=document.createElement('select');select.setAttribute('aria-label',`Decoration ${i+1} shape`);for(const [label,value] of [['Filled rectangle','rectangle'],['Outline rectangle','outline'],['Ellipse','ellipse']])select.add(new Option(label,value));select.value=d.shape;select.onchange=()=>{d.shape=select.value;preview();};const remove=document.createElement('button');remove.type='button';remove.textContent='Remove decoration '+(i+1);remove.onclick=()=>{decorations.splice(i,1);renderDecorations();};row.append(grid,select,remove);host.append(row);
        }
        $('#parent-add-decoration').disabled=decorations.length>=30;preview();
      }
      $('#parent-add-decoration').onclick=()=>{const p=state.doc.paper;decorations.push({shape:'rectangle',x:p.margin,y:Math.max(0,p.margin-2),w:p.width-2*p.margin,h:1,strokeWidth:.5,color:'#333333'});renderDecorations();$('#parent-decoration-x-'+(decorations.length-1)).focus();};
      function populate(){
        picker.replaceChildren(new Option('＋ New parent page',''));
        for(const item of state.doc.masters||[])picker.add(new Option(item.name,item.id));
        picker.value=workingId||'';
      }
      function load(id){
        workingId=id||null;const master=(state.doc.masters||[]).find(m=>m.id===id);
        $('#master-name').value=master?.name||'Standard';
        $('#master-header').value=master?.header||'';
        $('#master-footer').value=master?.footer||'';
        $('#master-numbers').checked=master?.pageNumber??true;
        $('#master-offset').value=master?.numberOffset||0;blocks=clone(master?.blocks||[]);decorations=clone(master?.decorations||[]);renderBlocks();renderDecorations();
        populate();
      }
      const open=()=>{load(currentPage().masterId||state.doc.masters?.[0]?.id||null);dialog.showModal();};
      $('#master-manage').addEventListener('click',open);
      $('#master-close').addEventListener('click',()=>dialog.close());
      $('#master-new').addEventListener('click',()=>load(null));
      $('#master-copy').addEventListener('click',()=>{workingId=null;$('#master-name').value=($('#master-name').value+' copy').slice(0,64);populate();toast('Parent draft duplicated. Save to create the new parent.');});
      $('#parent-scope').addEventListener('change',e=>{$('#parent-range').hidden=e.target.value!=='range';});
      $('#parent-bulk-apply').addEventListener('click',()=>attempt(()=>{const id=$('#parent-bulk-select').value,targets=Layout.parentTargets(state.doc.pages.length,$('#parent-scope').value,state.index,Number($('#parent-range-start').value),Number($('#parent-range-end').value));if(!targets.length)return toast('No pages match this selection.');if(!confirm(`Apply ${id?'the selected parent':'no parent'} to ${targets.length} page(s)? Existing parent assignments will be replaced.`))return;mutate(()=>{for(const i of targets){if(id)state.doc.pages[i].masterId=id;else delete state.doc.pages[i].masterId;}});toast(`Updated ${targets.length} parent page assignment(s).`);}));
      picker.addEventListener('change',()=>load(picker.value));
      $('#master-save').addEventListener('click',()=>{
        if(!workingId&&(state.doc.masters||[]).length>=30)return toast('Maximum 30 parent pages per document.');
        const entry={id:workingId||'master-'+uid().toLowerCase(),name:$('#master-name').value.trim().slice(0,64)||'Standard',
          header:$('#master-header').value.slice(0,200),footer:$('#master-footer').value.slice(0,200),
          blocks:clone(blocks),decorations:clone(decorations),pageNumber:$('#master-numbers').checked,numberOffset:clamp(Math.round(number($('#master-offset').value,0)),-10000,10000)};
        mutate(()=>{state.doc.masters ||= [];const i=state.doc.masters.findIndex(m=>m.id===entry.id);
          if(i>=0)state.doc.masters[i]=entry;else state.doc.masters.push(entry);
          currentPage().masterId=entry.id;});
        workingId=entry.id;populate();toast('Parent page saved and applied to the selected page.');
      });
      $('#master-remove').addEventListener('click',()=>{
        if(!workingId)return;
        const id=workingId;
        mutate(()=>{state.doc.masters=state.doc.masters.filter(m=>m.id!==id);for(const page of state.doc.pages)if(page.masterId===id)delete page.masterId;});
        load(null);toast('Parent page deleted; other page contents were not changed.');
      });
    }
    return Object.freeze({bindMasterStudio});
  }
  root.SkoshEditorParents=Object.freeze({create});
})(window);
