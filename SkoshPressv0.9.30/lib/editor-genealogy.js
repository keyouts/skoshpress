'use strict';
(function(root){
  function create({$,uid,clone,safe,newPage,defaultStyle,textFrame,starterProject,sanitizeHtml,state,toast,mutate,savePathName,splitRichHtml,reflowStory,showError}){
    let genealogyTree=null;
    let genealogyPreview=null,genealogyPreviewEpoch=0;
    let genealogyBatchBusy=false;
    let genealogyBatchStop=false;
    function genealogyReportOptions(){return {
      title:$('#genealogy-report-title').value,mode:$('#genealogy-mode').value,
      density:$('#genealogy-density').value,limit:Number($('#genealogy-limit').value),
      surname:$('#genealogy-surname').value,protectLiving:$('#genealogy-private').checked,
      includeSources:$('#genealogy-citations').checked,surnameIndex:$('#genealogy-surname-index').checked,
      placeIndex:$('#genealogy-place-index').checked,includeNotes:$('#genealogy-notes').checked,footnotes:$('#genealogy-footnotes').checked,personIndex:$('#genealogy-person-index').checked
    };}
    function genealogyBatchControls(busy){
      genealogyBatchBusy=busy;
      for(const selector of ['#genealogy-import','#genealogy-generate','#genealogy-csv','#genealogy-batch','#genealogy-close'])
        $(selector).disabled=busy || !genealogyTree && selector!=='#genealogy-import' && selector!=='#genealogy-close';
      $('#genealogy-batch-cancel').disabled=!busy;$('#genealogy-batch-cancel').hidden=!busy;
      $('#genealogy-batch-progress').setAttribute('aria-busy',String(busy));
      $('#genealogy-chart-refresh').disabled=busy||!genealogyTree;
      $('#genealogy-chart-insert').disabled=busy||!genealogyPreview?.root;$('#genealogy-photo-add').disabled=busy||!genealogyPreview?.root;
    }
    async function importGenealogy() {
      if(!window.skoshPressAPI?.importGedcom) {toast('Genealogy import requires the installed desktop application.');return;}
      const summary=$('#genealogy-summary');summary.textContent='Opening local GEDCOM file…';
      try {
        const result=await window.skoshPressAPI.importGedcom();
        if(!result){summary.textContent=genealogyTree?'Previous GEDCOM remains loaded.':'No tree imported.';return;}
        genealogyTree={name:result.name};
        invalidateGenealogyView();$('#genealogy-chart-root').replaceChildren(new Option('Choose a person',''));$('#genealogy-chart-refresh').disabled=false;
        $('#genealogy-report-title').value=result.name.slice(0,130)+' — Family History';
        summary.textContent=`${result.name}: ${result.stats.people.toLocaleString()} people · ${result.stats.families.toLocaleString()} families · ${result.stats.sources.toLocaleString()} source records · GEDCOM ${result.version}.`;
        $('#genealogy-warning').textContent=result.warnings.length?result.warnings.slice(0,3).join(' '):'Ready. Review privacy filtering and source details before publication.';
        $('#genealogy-generate').disabled=false;
        $('#genealogy-csv').disabled=false;
        $('#genealogy-batch').disabled=false;
      } catch(error) {summary.textContent='Import failed: '+error.message;showError(error);}
    }
    function invalidateGenealogyView(){
      genealogyPreview=null;genealogyPreviewEpoch++;
      $('#genealogy-chart-preview').replaceChildren();$('#genealogy-review').replaceChildren();
      $('#genealogy-chart-status').textContent='Refresh to review the selected settings.';
      $('#genealogy-chart-insert').disabled=true;$('#genealogy-photo-add').disabled=true;
    }
    async function refreshGenealogyView(resetRoot=false){
      if(!genealogyTree||genealogyBatchBusy)return;
      invalidateGenealogyView();const epoch=genealogyPreviewEpoch,root=$('#genealogy-chart-root');
      try{
        const data=await window.skoshPressAPI.previewGenealogy({surname:$('#genealogy-chart-search').value,protectLiving:$('#genealogy-private').checked,rootId:resetRoot?'':root.value,chartMode:$('#genealogy-chart-mode').value,depth:Number($('#genealogy-chart-depth').value)});
        if(epoch!==genealogyPreviewEpoch)return;
        genealogyPreview=data;root.replaceChildren(...data.people.map(p=>new Option(`${p.name} (${p.id})`,p.id)));
        if(data.root&&!data.people.some(p=>p.id===data.root.id))root.add(new Option(`${data.root.name} (${data.root.id})`,data.root.id));
        root.value=data.root?.id||'';
        const preview=$('#genealogy-chart-preview');
        const branches=[];for(const row of data.rows){const branch=document.createElement('div');branch.className='genealogy-branch';const card=document.createElement('div');card.className='genealogy-chart-card';card.dataset.generation=String(row.generation);card.textContent=`${row.name} (${row.id})${row.dates?' · '+row.dates:''}${row.cycle?' · relationship loop':''}`;const descendants=document.createElement('div');descendants.className='genealogy-branches';branch.append(card,descendants);(branches[row.parent]||preview).append(branch);branches.push(descendants);}
        for(const event of data.events){const card=document.createElement('div');card.className='genealogy-timeline-card';const date=document.createElement('strong');date.textContent=event.date||'Undated';const desc=document.createElement('span');desc.textContent=[event.label,event.subject,event.place,event.detail].filter(Boolean).join(' · ');card.append(date,desc);preview.append(card);}
        $('#genealogy-chart-status').textContent=`${data.totalPeople} matching people${data.totalPeople>200?' (first 200 listed; refine search)':''}. ${data.truncated?'Chart limited to 63 nodes. ':''}${data.root?data.root.name:'No visible root.'}`;
        const review=$('#genealogy-review');const summary=document.createElement('p');summary.textContent=Object.entries(data.review.counts).map(([k,v])=>`${k}: ${v}`).join(' · ')||'No issues found by these checks.';review.append(summary);
        const list=document.createElement('ul');for(const item of data.review.findings){const li=document.createElement('li');li.textContent=`${item.kind}: ${item.detail}`;list.append(li);}review.append(list);
        $('#genealogy-chart-insert').disabled=!data.root;$('#genealogy-photo-add').disabled=!data.root;
      }catch(error){if(epoch===genealogyPreviewEpoch)$('#genealogy-chart-status').textContent=error.message;}
    }
    function appendGenealogyChart(){
      const data=genealogyPreview;if(!data?.root||genealogyBatchBusy)return;
      try{mutate(()=>{
        const p=state.doc.paper,w=p.width-2*p.margin,h=p.height-2*p.margin,style=defaultStyle();style.fontSize=10;
        const heading=data.mode==='ancestors'?'Ancestor tree':data.mode==='descendants'?'Descendant tree':'Chronological timeline';
        const html=`<h1>${heading}: ${safe(data.root.name)}</h1><p>GEDCOM ${safe(data.root.id)} · ${data.truncated?'Partial chart (63-node limit)':'Selected research view'}</p>`+(data.rows.length?data.rows.map(r=>`<p>${'&nbsp;'.repeat(r.generation*3)}${r.generation?'↳ ':''}<strong>${safe(r.name)}</strong> [${safe(r.id)}]${r.dates?' · '+safe(r.dates):''}${r.cycle?' · relationship loop':''}</p>`).join(''):data.events.map(e=>`<p><strong>${safe(e.date||'Undated')} · ${safe(e.label)}</strong> ${safe([e.subject,e.place,e.detail].filter(Boolean).join(' · '))}</p>`).join(''));
        const parts=splitRichHtml(html,style,w,h);if(state.doc.pages.length+parts.length>700)throw Error('Publication page limit exceeded.');
        state.index=state.doc.pages.length;for(const part of parts){const page=newPage();page.label=heading;const frame=textFrame(part,p.margin,p.margin,w,h,heading);frame.style=clone(style);page.frames.push(frame);state.doc.pages.push(page);}state.selected=null;
      });$('#genealogy-dialog').close();toast('Editable research pages appended.');}catch(error){showError(error);}
    }
    async function appendGenealogyPhoto(){
      const data=genealogyPreview;if(!data?.root||genealogyBatchBusy)return;const epoch=genealogyPreviewEpoch;
      const caption=$('#genealogy-photo-caption').value.trim();
      try{const image=await window.skoshPressAPI.importImage();if(!image||epoch!==genealogyPreviewEpoch||genealogyBatchBusy)return;
        mutate(()=>{if(state.doc.pages.length>=700)throw Error('Publication page limit exceeded.');
          const p=state.doc.paper,w=p.width-2*p.margin,h=p.height-2*p.margin,page=newPage();if(h<80||w<30)throw Error('Choose a larger printable page for a photograph and caption.');page.label='Family photograph';
          const title=textFrame(`<h2>${safe(data.root.name)}</h2><p>${safe(data.root.id)} · Family photograph</p>`,p.margin,p.margin,w,24,'Photograph subject');title.style.fontSize=10;
          const photo={id:uid(),type:'image',label:'Family photograph',src:image.src,fit:'contain',alt:`Photograph of ${data.root.name}`.slice(0,200),decorative:false,note:caption,x:p.margin,y:p.margin+26,w,h:Math.max(8,h-64)};
          const note=textFrame(`<p>${safe(caption||'Photograph source not yet recorded.')}</p>`,p.margin,p.margin+h-34,w,34,'Photograph caption');note.style.fontSize=9;
          page.frames.push(title,photo,note);state.doc.pages.push(page);state.index=state.doc.pages.length-1;state.selected=photo.id;
        });$('#genealogy-photo-caption').value='';$('#genealogy-dialog').close();toast('Local photograph and caption embedded in the publication.');
      }catch(error){showError(error);}
    }
    async function generateGenealogy() {
      if(!genealogyTree)return;
      try {
        if(!window.skoshPressAPI?.generateGenealogyPublication)throw Error('This installation is missing the genealogy interface. Reinstall or rebuild Skosh Press.');
        const result=await window.skoshPressAPI.generateGenealogyPublication(genealogyReportOptions());
        if(state.dirty && !confirm('Replace your unsaved publication with the generated research manuscript? Save the current project first if you want to keep it.'))return;
        // Project Isolation
        mutate(()=>{
          state.doc=starterProject();$('#book-index-terms').value='';state.doc.name=result.title.slice(0,100);
          state.doc.pages[0].label='Research manuscript';state.doc.pages[0].frames=[];
          state.path=null;state.index=0;state.selected=null;
          const p=state.doc.paper,storyId=uid();
          const first=textFrame('',p.margin,p.margin,p.width-p.margin*2,p.height-p.margin*2,'Genealogy research');
          first.storyId=storyId;first.style.fontSize=10;
          state.doc.pages[0].frames.push(first);
          state.doc.stories[storyId]={id:storyId,name:result.title,html:result.html,notes:result.notes||[],style:clone(first.style),geometry:{x:first.x,y:first.y,w:first.w,h:first.h}};
          reflowStory(storyId);
          state.selected=state.doc.pages[0].frames[0]?.id||null;
        });
        if(window.skoshPressAPI?.resetProjectPath)await window.skoshPressAPI.resetProjectPath();
        $('#doc-name').value=state.doc.name;
        $('#genealogy-dialog').close();
        toast(`Created ${result.count} ${result.mode} records with ${result.citations} citation references. Save as .skoshpress.`);
      }catch(error){$('#genealogy-warning').textContent='Could not generate manuscript: '+error.message;showError(error);}
    }

    async function exportGenealogyCsv(){
      if(!genealogyTree||!window.skoshPressAPI?.exportGenealogyCsv)return;
      const status=$('#genealogy-csv-status');status.textContent='Preparing local CSV export…';
      const button=$('#genealogy-csv');button.disabled=true;
      try{
        const result=await window.skoshPressAPI.exportGenealogyCsv({
          type:$('#genealogy-csv-type').value,
          surname:$('#genealogy-surname').value,
          protectLiving:$('#genealogy-private').checked
        });
        if(result){status.textContent=`Saved ${result.count} ${result.type} rows.`;toast(`Saved ${result.count} ${result.type} rows to ${savePathName(result.path)}.`);}
        else status.textContent='CSV export cancelled.';
      }catch(error){status.textContent='CSV export failed: '+error.message;$('#genealogy-warning').textContent='CSV export failed: '+error.message;showError(error);}
      finally{button.disabled=genealogyBatchBusy||!genealogyTree;}
    }

    // Batch Layout
    function makeGenealogyVolume(result){
      const p={preset:'a5',width:148,height:210,margin:16,columns:1,gutter:5};
      const style=defaultStyle();style.fontSize=10;
      const geometry={x:p.margin,y:p.margin,w:p.width-p.margin*2,h:p.height-p.margin*2};
      if(typeof result.html!=='string'||result.html.length>5_000_000)throw Error('Volume text exceeds the 5 MB story limit. Choose fewer entries per volume.');
      const html=sanitizeHtml(result.html);
      const parts=splitRichHtml(html,style,geometry.w,geometry.h,{notes:result.notes||[]});
      if(parts.length>450)throw Error('Volume exceeds the 450-page flow limit. Try fewer records per volume.');
      const storyId=uid();
      const pages=parts.map((part,i)=>{
        const page=newPage();page.label=`Volume ${result.number} · page ${i+1}`;
        if(i)page.autoStory=storyId;
        const frame=textFrame(part,geometry.x,geometry.y,geometry.w,geometry.h,'Genealogy records');
        frame.storyId=storyId;frame.style=clone(style);page.frames.push(frame);
        return page;
      });
      return {format:'skosh-press-1',version:5,name:result.title.slice(0,100),paper:p,pages,
        stories:{[storyId]:{id:storyId,name:result.title.slice(0,200),html,notes:result.notes||[],style,geometry}},fonts:[]};
    }
    async function generateGenealogyBatch(){
      if(!genealogyTree || genealogyBatchBusy)return;
      if(!window.skoshPressAPI?.startGenealogyBatch){toast('Reinstall or rebuild Skosh Press for batch publication.');return;}
      let id=null;
      const status=$('#genealogy-batch-status'),progress=$('#genealogy-batch-progress');
      genealogyBatchStop=false;
      genealogyBatchControls(true);
      status.textContent='Choose a destination folder for the volumes…';
      try{
        const size=Number($('#genealogy-volume-size').value);
        const started=await window.skoshPressAPI.startGenealogyBatch({...genealogyReportOptions(),volumeSize:size});
        if(!started){status.textContent='Batch cancelled before creating files.';return;}
        id=started.id;
        progress.hidden=false;progress.max=started.volumeCount;progress.value=0;
        progress.setAttribute('aria-valuetext',`0 of ${started.volumeCount} volumes complete`);
        for(let i=0;i<started.volumeCount;i++){
          if(genealogyBatchStop){status.textContent='Cancelling batch publication…';break;}
          await new Promise(resolve=>setTimeout(resolve,0));
          const part=await window.skoshPressAPI.nextGenealogyVolume(id);
          status.textContent=`Laying out volume ${part.number} of ${started.volumeCount} · entries ${part.start+1}–${part.end} of ${started.total}…`;
          await new Promise(resolve=>setTimeout(resolve,0));
          const document=makeGenealogyVolume(part);
          const saved=await window.skoshPressAPI.saveGenealogyVolume(id,part.number,document);
          progress.value=i+1;
          progress.setAttribute('aria-valuetext',`${i+1} of ${started.volumeCount} volumes complete`);
          if(saved.complete){
            id=null;
            status.textContent=`Saved ${started.total} entries in ${started.volumeCount} editable volumes to ${saved.folder}. Open any .skoshpress volume from File → Open; review and export PDFs individually.`;
            toast(`Batch complete: ${started.volumeCount} editable volumes created.`);
          }else status.textContent=`Saved ${i+1} of ${started.volumeCount} volumes (${saved.pages} pages in the latest volume).`;
        }
        if(id){await window.skoshPressAPI.cancelGenealogyBatch(id);id=null;status.textContent='Batch cancelled. Incomplete output removed; the current project was unchanged.';}
      }catch(error){
        status.textContent='Batch publication failed: '+error.message;
        if(id)try{await window.skoshPressAPI.cancelGenealogyBatch(id);}catch(_error){}
        showError(error);
      }finally{
        genealogyBatchControls(false);
        progress.hidden=true;
      }
    }
    function cancelGenealogyBatch(){genealogyBatchStop=true;}
    return Object.freeze({cancelGenealogyBatch,importGenealogy,invalidateGenealogyView,refreshGenealogyView,appendGenealogyChart,appendGenealogyPhoto,generateGenealogy,exportGenealogyCsv,generateGenealogyBatch});
  }
  root.SkoshEditorGenealogy=Object.freeze({create});
})(window);
