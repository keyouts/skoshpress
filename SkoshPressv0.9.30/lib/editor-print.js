'use strict';
(function(root){
  function create({MM,Publication,$,clamp,round,state,toast,savePathName,productionSideMarkup,printHtml,exportPdf,showError,onClick,measureTextOverflow}){
    // Printing Interface
    const LAB_FIELDS={name:'lab-name',sheetWidth:'lab-width',sheetHeight:'lab-height',margin:'lab-margin',binding:'lab-binding',duplex:'lab-duplex',color:'lab-color',copies:'lab-copies',bleed:'lab-bleed',cropMarks:'lab-marks',bindingGutter:'lab-gutter',signaturePages:'lab-signature',paperWeight:'lab-weight',paperFinish:'lab-finish',grain:'lab-grain',targetDpi:'lab-dpi',orientation:'lab-orientation',caliper:'lab-caliper'};
    const LAB_NUMBERS=new Set(['sheetWidth','sheetHeight','margin','copies','bleed','bindingGutter','signaturePages','paperWeight','targetDpi','caliper']);
    let printerProfiles=[];
    let selectedPrinterId=null;
    let labEstimate=null,labProfile=null,labSide=0;
    const LAB_COST_FIELDS=['lab-paper-cost','lab-ink-cost','lab-staple-cost','lab-other-cost'];
    function renderLabCosts(){
      const output=$('#lab-cost-total');
      try{const fields=LAB_COST_FIELDS.map(id=>$('#'+id));if(fields.some(field=>field.validity.badInput))throw new Error('Enter a valid amount.');const total=window.SkoshPrintLab.enteredCostTotal(fields.map(field=>field.value));output.textContent=total===null?'No amounts entered':costString(total);}
      catch(error){output.textContent=error.message;}
    }
    function clearLabCosts(){for(const id of LAB_COST_FIELDS)$('#'+id).value='';renderLabCosts();}
    function labForm(){return Object.fromEntries(Object.entries(LAB_FIELDS).map(([key,id])=>[key,key==='cropMarks'?$('#'+id).checked:LAB_NUMBERS.has(key)?($('#'+id).validity.badInput?NaN:$('#'+id).value.trim()===''?NaN:Number($('#'+id).value)):$('#'+id).value]));}
    function setLabForm(profile){const p=window.SkoshPrintLab.restoreProfile(profile);for(const [key,id] of Object.entries(LAB_FIELDS)){if(key==='cropMarks')$('#'+id).checked=p[key];else $('#'+id).value=p[key]??'';}}
    function labRenderProof(){
      const host=$('#lab-proof'),select=$('#lab-side');host.replaceChildren();
      if(!labEstimate){select.replaceChildren();$('#lab-proof-label').textContent='No valid sheet settings.';for(const id of ['lab-prev-side','lab-next-side','lab-export-proof','lab-export-production','lab-preflight'])$('#'+id).disabled=true;return;}
      const {geometry:g,sides}=labEstimate;labSide=clamp(labSide,0,sides.length-1);
      if(select.options.length!==sides.length||select.dataset.plan!==sides.map(s=>s.pages.join(',')+s.face).join(';')){
        select.replaceChildren(...sides.map((s,i)=>new Option(`Sheet ${s.sheet} · ${s.face}`,String(i))));select.dataset.plan=sides.map(s=>s.pages.join(',')+s.face).join(';');
      }
      select.value=String(labSide);const side=sides[labSide];
      $('#lab-prev-side').disabled=labSide===0;$('#lab-next-side').disabled=labSide===sides.length-1;
      $('#lab-export-proof').disabled=$('#lab-export-production').disabled=!labEstimate.physicalFit;$('#lab-preflight').disabled=false;
      const scale=Math.min(Math.max(100,host.clientWidth-8)/(g.width*MM),300/(g.height*MM),1);
      const wrapper=document.createElement('div');wrapper.className='lab-proof-sheet';Object.assign(wrapper.style,{width:g.width*MM*scale+'px',height:g.height*MM*scale+'px'});
      const sheet=document.createElement('div');sheet.className='lab-proof-paper';sheet.lang=state.doc.metadata?.language||'en';Object.assign(sheet.style,{width:g.width+'mm',height:g.height+'mm',transform:`scale(${scale})`});
      const template=document.createElement('template');template.innerHTML=productionSideMarkup(g,side);
      for(const el of template.content.querySelectorAll('[style]')){const style=el.getAttribute('style');el.removeAttribute('style');el.style.cssText=style;}
      sheet.append(template.content);sheet.classList.toggle('lab-gray-proof',$('#lab-gray').checked);
      if($('#lab-guides').checked){
        const guide=(kind,x,y,w,h)=>{const el=document.createElement('div');el.className='lab-guide '+kind;Object.assign(el.style,{left:x+'mm',top:y+'mm',width:w+'mm',height:h+'mm'});sheet.append(el);};
        const p=labProfile;guide('lab-printable-guide',p.margin,p.margin,g.width-2*p.margin,g.height-2*p.margin);
        g.cells.forEach((c,i)=>{guide('lab-bleed-guide',c.x-c.leftBleed,c.y-c.topBleed,c.w+c.leftBleed+c.rightBleed,c.h+c.topBleed+c.bottomBleed);guide('lab-trim-guide',c.x,c.y,c.w,c.h);const n=side.pages[i],gut=Math.min(p.bindingGutter,c.w);if(n!==null&&gut>0)guide('lab-gutter-guide',c.x+(n%2===0?c.w-gut:0),c.y,gut,c.h);});
      }
      wrapper.append(sheet);host.append(wrapper);
      const description=`${g.width} × ${g.height} mm · Sheet ${side.sheet} ${side.face}${side.signature?' · Signature '+side.signature:''} · Pages ${side.pages.map(n=>n??'blank').join(' | ')}${side.creep?' · Creep '+side.creep.toFixed(2)+' mm':''}${labEstimate.physicalFit?'':' · Does not fit at 100%'}`;
      $('#lab-proof-label').textContent=description;host.setAttribute('aria-label',description);
    }
    async function exportProduction(proof){
      try{const p=window.SkoshPrintLab.valid(labForm()),estimate=window.SkoshPrintLab.plan(state.doc,p);if(!estimate.physicalFit)throw new Error('Production does not fit the selected sheet at 100%.');if(!window.skoshPressAPI?.exportPdf)throw new Error('Open Skosh Press with Electron to export PDF.');const result=await window.skoshPressAPI.exportPdf(printHtml(false,estimate,proof?labSide:null),estimate.geometry.width,estimate.geometry.height,p.binding==='saddle',{trimWidth:estimate.geometry.trimWidth,trimHeight:estimate.geometry.trimHeight,bleed:p.bleed,caliper:p.caliper,maxCreep:estimate.maxCreep,signaturePages:p.signaturePages,sideCount:proof?1:estimate.sides.length,binding:p.binding});if(result)toast(`Production PDF saved: ${savePathName(result.path)}`);else toast('PDF export canceled.');}catch(error){showError(error);}
    }
    function labCheckProduction(){
      if(!labEstimate)return;
      const host=$('#lab-preflight-output');host.replaceChildren();
      const doc=Publication.outputDocument(state.doc),issues=window.SkoshPrintLab.productionIssues(doc,labProfile,window.SkoshPreflight.imageDimensions);
      const overflow=new Set(measureTextOverflow());doc.pages.forEach((page,index)=>{for(const f of page.frames)if(overflow.has(f.id))issues.push({severity:'error',page:index,frameId:f.id,title:'Text overflows frame'});});
      if(!labEstimate.physicalFit)issues.unshift({severity:'error',page:null,title:'Production exceeds printable sheet'});
      const summary=document.createElement('p');summary.textContent=issues.length?`${issues.filter(i=>i.severity==='error').length} errors · ${issues.filter(i=>i.severity==='warning').length} suggestions (up to 400 geometry and image findings).`:'No production issues found. Review the proof and print a test sheet.';host.append(summary);
      for(const issue of issues.slice(0,400)){const row=document.createElement('button');row.type='button';row.className='lab-issue';row.textContent=`${issue.severity==='error'?'Error':'Review'}${issue.page===null?'':' · Page '+(issue.page+1)}: ${issue.title}`;row.disabled=issue.page===null;row.onclick=()=>{const side=labEstimate.sides.findIndex(s=>s.pages.includes(issue.page+1));if(side>=0){labSide=side;labRenderProof();$('#lab-side').focus();}};host.append(row);}
    }
    const costString=n=>n===null?'Not entered':n.toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2});
    function makeLabStats(parent,value,label){const box=document.createElement('div');box.className='lab-stat';const big=document.createElement('strong');big.textContent=String(value);const small=document.createElement('span');small.textContent=label;box.append(big,small);parent.append(box);}
    function labRender(){
      const output=$('#lab-output'),warning=$('#lab-warning'),pairs=$('#lab-pairings');
      output.replaceChildren();warning.replaceChildren();pairs.replaceChildren();$('#lab-preflight-output').textContent='Run a check against the current production settings.';
      let p,estimate;
      try{p=window.SkoshPrintLab.valid(labForm());estimate=window.SkoshPrintLab.plan(state.doc,p);}
      catch(error){labEstimate=null;labProfile=null;labRenderProof();output.textContent='Check the printing settings: '+error.message;$('#lab-export-pdf').disabled=true;$('#lab-export-booklet').disabled=true;return;}
      labEstimate=estimate;labProfile=p;labRenderProof();
      const stats=document.createElement('div');stats.className='lab-statgrid';
      makeLabStats(stats,estimate.sheetsPerCopy,'SHEETS PER COPY');
      makeLabStats(stats,estimate.totalSheets,'TOTAL SHEETS');
      output.append(stats);
      for(const [label,value] of [['Pages in document',estimate.pages],['Signatures',estimate.signatures],['Blank pages',estimate.blankPages],['Required area (mm)',`${round(estimate.requiredPrintableWidth)} × ${round(estimate.requiredPrintableHeight)}`],['Paper stock',`${p.paperWeight} gsm · ${p.paperFinish}`],['Total paper (kg)',costString(estimate.paperMassKg)],['Printed sides (all copies)',estimate.totalPrintedSides]]){
        const row=document.createElement('div');row.className='lab-row';const one=document.createElement('span');one.textContent=label;const two=document.createElement('strong');two.textContent=String(value);row.append(one,two);output.append(row);
      }
      for(const msg of estimate.warnings){const p=document.createElement('p');p.className='lab-alert';p.textContent='⚠ '+msg;warning.append(p);}
      if(!estimate.warnings.length){const p=document.createElement('p');p.className='panel-hint';p.textContent='Page size fits the declared sheet dimensions. Make a one-sheet proof to verify printer margins and flip direction.';warning.append(p);}
      if(estimate.mode==='saddle'){
        for(const row of estimate.pairings){
          const element=document.createElement('div');element.className='lab-pair';
          const label=document.createElement('strong');label.textContent='S'+row.signature+' · '+row.sheet;
          const front=document.createElement('span');front.textContent='Front: '+row.front.map(n=>n??'blank').join(' | ');
          const back=document.createElement('span');back.textContent='Back: '+row.back.map(n=>n??'blank').join(' | ');
          element.append(label,front,back);pairs.append(element);
        }

      }else pairs.textContent='Loose-leaf publication: no booklet imposition necessary.';
      $('#lab-export-pdf').disabled=false;$('#lab-export-booklet').disabled=estimate.mode!=='saddle';
    }
    function labProfileSelect(){
      const selected=$('#lab-saved-profile');selected.replaceChildren();
      const first=document.createElement('option');first.value='';first.textContent='Unsaved / custom profile';selected.append(first);
      for(const profile of printerProfiles){const option=document.createElement('option');option.value=profile.id;option.textContent=profile.name;selected.append(option);}
      if(!printerProfiles.some(x=>x.id===selectedPrinterId))selectedPrinterId=null;
      selected.value=selectedPrinterId||'';
      $('#lab-delete-profile').disabled=!selectedPrinterId;
    }
    async function openPrintLab(profile=null){
      clearLabCosts();if(profile&&profile.sheetWidth){selectedPrinterId=null;setLabForm(profile);labSide=0;}$('#print-lab-dialog').showModal();
      try{printerProfiles=await (window.skoshPressAPI?.listPrinterProfiles?.()||Promise.resolve([]));labProfileSelect();if(selectedPrinterId)setLabForm(printerProfiles.find(x=>x.id===selectedPrinterId));}
      catch(error){$('#lab-profile-status').textContent='Could not load local profiles: '+error.message;}
      labRender();
    }
    // Printing Controls
    function bindPrintLab(){
      onClick('#print-lab-btn',openPrintLab);
      onClick('#lab-clear-costs',clearLabCosts);
      for(const id of LAB_COST_FIELDS)$('#'+id).addEventListener('input',renderLabCosts);
      onClick('#print-lab-close',()=>$('#print-lab-dialog').close());
      $('#lab-saved-profile').addEventListener('change',e=>{
        selectedPrinterId=e.target.value||null;
        if(selectedPrinterId){const p=printerProfiles.find(x=>x.id===selectedPrinterId);if(p)setLabForm(p);}
        $('#lab-delete-profile').disabled=!selectedPrinterId;labRender();
      });
      for(const id of Object.values(LAB_FIELDS)){
        $('#'+id).addEventListener('input',labRender);
        $('#'+id).addEventListener('change',labRender);
      }
      onClick('#lab-save-profile',async()=>{
        if(!window.skoshPressAPI?.savePrinterProfile){toast('Printer profile saving requires Electron.');return;}
        try{
          const profile=window.SkoshPrintLab.valid(labForm());
          const result=await window.skoshPressAPI.savePrinterProfile(profile,selectedPrinterId);
          selectedPrinterId=result.id;printerProfiles=await window.skoshPressAPI.listPrinterProfiles();labProfileSelect();
          $('#lab-profile-status').textContent=`Saved printer profile: ${result.name}`;toast('Printer profile saved.');
        }catch(error){$('#lab-profile-status').textContent=error.message;}
      });
      onClick('#lab-delete-profile',async()=>{
        if(!selectedPrinterId||!window.skoshPressAPI?.deletePrinterProfile)return;
        const name=printerProfiles.find(p=>p.id===selectedPrinterId)?.name||'printer';
        if(!confirm(`Delete saved printer profile “${name}”?`))return;
        try{await window.skoshPressAPI.deletePrinterProfile(selectedPrinterId);selectedPrinterId=null;printerProfiles=await window.skoshPressAPI.listPrinterProfiles();labProfileSelect();$('#lab-profile-status').textContent='Printer profile deleted.';}
        catch(error){showError(error);}
      });
      $('#lab-side').addEventListener('change',e=>{labSide=Number(e.target.value);labRenderProof();});
      onClick('#lab-prev-side',()=>{labSide--;labRenderProof();});onClick('#lab-next-side',()=>{labSide++;labRenderProof();});
      for(const id of ['lab-guides','lab-gray'])$('#'+id).addEventListener('change',labRenderProof);
      onClick('#lab-preflight',labCheckProduction);onClick('#lab-export-proof',()=>exportProduction(true));onClick('#lab-export-production',()=>exportProduction(false));
      onClick('#lab-export-pdf',()=>{$('#print-lab-dialog').close();exportPdf(false);});
      onClick('#lab-export-booklet',()=>{$('#print-lab-dialog').close();exportPdf(true);});
    }
    return Object.freeze({openPrintLab,bindPrintLab});
  }
  root.SkoshEditorPrint=Object.freeze({create});
})(window);
