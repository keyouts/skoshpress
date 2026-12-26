'use strict';
(function(root){
  function create({MM,Publication,Objects,$,effectiveStyle,state,applyInsets,frameComposition,selectPage,selectFrame,styleProperties,applyParagraphGap,toggleFocusMode}){
    // Document Checks
    let preflightResult=null;
    function measureTextOverflow(){
      const overflowing=[];
      const scale=MM*state.zoom;
      const host=document.createElement('div');host.className='frame';host.setAttribute('aria-hidden','true');
      Object.assign(host.style,{position:'fixed',top:'0',left:'-20000px',visibility:'hidden',pointerEvents:'none'});
      const content=document.createElement('div');content.className='frame-content frame-text';host.append(content);document.body.append(host);
      try{
        for(const page of state.doc.pages)for(const frame of page.frames){
          if(!['text','table'].includes(frame.type)||!Publication.visible(state.doc,frame))continue;
          Object.assign(host.style,{width:frame.w*scale+'px',height:frame.h*scale+'px'});
          if(frame.type==='table'){content.className='frame-content frame-table';content.style.cssText='';Objects.render(content,state.doc,frame,scale);}else{content.className='frame-content frame-text';Object.assign(content.style,styleProperties(effectiveStyle(frame),state.zoom));applyParagraphGap(content,effectiveStyle(frame));frameComposition(content,state.doc,page,frame,scale);applyInsets(content,state.doc,page,frame,scale);}
          if(content.clientHeight&&content.scrollHeight>content.clientHeight+3)overflowing.push(frame.id);
        }
      }finally{host.remove();}
      return overflowing;
    }
    function checkPublication(){
      preflightResult=window.SkoshPreflight.audit(Publication.outputDocument(state.doc),{overflowIds:measureTextOverflow(),profile:$('#preflight-profile').value});
      const result=preflightResult;
      const summary=$('#preflight-summary');summary.replaceChildren();
      for(const [value,label] of [[result.errors,'Must fix'],[result.warnings,'Suggestions'],[result.pages,'Pages'],[result.words,'Words'],[result.images,'Images']]){
        const stat=document.createElement('div');stat.className='preflight-stat';
        const strong=document.createElement('strong');strong.textContent=String(value);
        const small=document.createElement('span');small.textContent=label;stat.append(strong,small);summary.append(stat);
      }
      renderPreflightIssues();
    }
    function renderPreflightIssues(){
      const host=$('#preflight-issues');host.replaceChildren();
      if(!preflightResult)return;
      const filter=$('#preflight-filter').value;
      const issues=preflightResult.issues.filter(issue=>filter==='all'||issue.severity===filter);
      if(!issues.length){const p=document.createElement('p');p.className='preflight-empty';p.textContent='No issues in this category. Review exported pages visually before publishing.';host.append(p);return;}
      issues.forEach(issue=>{
        const row=document.createElement('div');row.setAttribute('role','listitem');
        const control=document.createElement(issue.page!==null?'button':'div');control.className='preflight-issue';
        if(issue.page!==null){control.type='button';control.setAttribute('aria-label',`Go to page ${issue.page+1}: ${issue.title}`);control.onclick=()=>{
          $('#preflight-dialog').close();if(document.documentElement.dataset.focusMode==='true')toggleFocusMode(false);
          selectPage(issue.page,true);
          if(issue.frameId){selectFrame(issue.frameId,issue.page);document.querySelector(`.frame[data-frame="${CSS.escape(issue.frameId)}"]`)?.focus({preventScroll:true});}
          else $('#page-list .page-list-item.active')?.focus({preventScroll:true});
        };}
        const badge=document.createElement('span');badge.className=`preflight-severity ${issue.severity}`;badge.textContent=issue.severity==='error'?'Must fix':'Suggestion';
        const body=document.createElement('span');const title=document.createElement('strong');title.textContent=issue.title;
        const detail=document.createElement('small');detail.textContent=(issue.page!==null?`Page ${issue.page+1} · `:'')+issue.detail;
        body.append(title,detail);control.append(badge,body);row.append(control);host.append(row);
      });
      if(preflightResult.errors+preflightResult.warnings>preflightResult.issues.length){
        const limit=document.createElement('p');limit.className='preflight-empty';limit.textContent='Showing the first 400 issues. Fix these and run the checks again.';host.append(limit);
      }
    }
    async function copyPreflight(){
      if(!preflightResult)checkPublication();
      const result=preflightResult;
      const report=[`${state.doc.name} — Document checks`,`${result.errors} must fix · ${result.warnings} suggestions · ${result.pages} pages`,...result.issues.map(issue=>`${issue.severity.toUpperCase()} ${issue.page!==null?'Page '+(issue.page+1)+': ':''}${issue.title} — ${issue.detail}`)].join('\n');
      try{await navigator.clipboard.writeText(report);$('#preflight-copy-status').textContent='Report copied to clipboard.';}
      catch{$('#preflight-copy-status').textContent='Clipboard unavailable. You can review the issues in this window.';}
    }
    function openPreflight(){
      checkPublication();$('#preflight-dialog').showModal();$('#preflight-filter').focus();
    }
    return Object.freeze({measureTextOverflow,checkPublication,renderPreflightIssues,copyPreflight,openPreflight});
  }
  root.SkoshEditorPreflight=Object.freeze({create});
})(window);
