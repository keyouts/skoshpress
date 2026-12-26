'use strict';
(function(root){
  function create({$,state,toast,selectPage,selectFrame,showError,onClick}){
    // Revision Interface
    let comparisonBaseline=null;
    function showRevisions(){
      $('#revisions-dialog').showModal();
      if(comparisonBaseline)refreshRevisions();
    }
    function refreshRevisions(){
      if(!comparisonBaseline)return;
      let report;
      try{report=window.SkoshRevisions.compare(comparisonBaseline.document,state.doc);}
      catch(error){showError(error);return;}
      $('#revision-baseline').textContent=`Before: ${comparisonBaseline.name} · After: ${state.doc.name}${state.dirty?' (unsaved changes included)':''}`;
      const breakdown=Object.entries(report.stats).map(([type,count])=>`${count} ${type==='pages'?(count===1?'page':'pages'):type}`).join(' · ');
      $('#revision-summary').textContent=report.total===0?'No differences detected.':`${report.total} change${report.total===1?'':'s'} found${breakdown?' · '+breakdown:''}`;
      const warns=$('#revision-warnings');warns.replaceChildren();
      for(const note of report.notices){const p=document.createElement('p');p.textContent='⚠ '+note;warns.append(p);}
      const list=$('#revision-results');list.replaceChildren();
      if(report.total===0){const row=document.createElement('p');row.className='empty-note';row.textContent='The two versions have no differences in the fields inspected.';list.append(row);return;}
      for(const entry of report.changes){
        const button=document.createElement('button');button.type='button';
        button.setAttribute('aria-label',`${entry.kind}: ${entry.title}. ${entry.detail}${entry.page!==null?`. Page ${entry.page+1}`:''}`);
        const title=document.createElement('strong'),chip=document.createElement('span'),detail=document.createElement('small');
        chip.className='revision-kind';chip.textContent=entry.kind;title.append(chip,document.createTextNode(entry.title));detail.textContent=entry.detail;
        button.append(title,detail);
        if(entry.page===null){button.disabled=true;button.title='This change does not identify a current object.';}
        else button.addEventListener('click',()=>{
          $('#revisions-dialog').close();
          if(entry.frameId&&state.doc.pages[entry.page]?.frames.some(f=>f.id===entry.frameId))selectFrame(entry.frameId,entry.page);
          else selectPage(entry.page,true);
          if(state.allPages)document.querySelector(`.paper[data-page="${entry.page}"]`)?.scrollIntoView({block:'nearest',inline:'center'});
        });
        list.append(button);
      }
    }
    // Revision Controls
    function bindRevisions(){
      onClick('#revisions-btn',showRevisions);
      onClick('#revisions-close',()=>$('#revisions-dialog').close());
      onClick('#revision-refresh',refreshRevisions);
      onClick('#revision-load',async()=>{
        if(!window.skoshPressAPI?.chooseRevisionBaseline){toast('Open Skosh Press in Electron to compare files.');return;}
        try{
          const file=await window.skoshPressAPI.chooseRevisionBaseline();if(!file)return;
          comparisonBaseline=file;$('#revision-refresh').disabled=false;refreshRevisions();
          toast(`Comparing with ${file.name}`);
        }catch(error){showError(error);}
      });
    }
    return Object.freeze({showRevisions,bindRevisions});
  }
  root.SkoshEditorRevisions=Object.freeze({create});
})(window);
