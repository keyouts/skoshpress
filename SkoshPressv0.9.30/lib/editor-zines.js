'use strict';
// Zine Controls
(function(root){
  function bind({document:doc,getDocument,createProject,appendPages,openPrint,exportMini,notify}){
    const $=id=>doc.getElementById(id),layout=root.SkoshZineLayout;
    const dialog=$('zine-dialog'),mode=$('zine-mode'),stock=$('zine-stock'),count=$('zine-pages'),margin=$('zine-margin'),copies=$('zine-copies');
    const config=()=>layout.setup(stock.value,mode.value,Number(count.value),margin.value.trim()===''?NaN:Number(margin.value));
    const getCopies=()=>copies.value.trim()===''?NaN:Number(copies.value);
    const status=$('zine-status');
    let creating=false,exporting=false;
    function refresh(){
      const single=mode.value!=='saddle',folded=single&&mode.value!=='mini';
      count.disabled=single;
      $('zine-folded').hidden=!folded;
      $('zine-folded-title').textContent=mode.value==='accordion'?'ACCORDION / FOUR PANELS':'GATEFOLD / FOUR PANELS';
      $('zine-folded-desc').textContent=mode.value==='accordion'?'Fold the three vertical creases alternately forward and backward.':'Fold the two outside panels inward so their edges meet at the center. The center seam is not a fold.';
      $('zine-center-fold').style.display=mode.value==='accordion'?'':'none';
      $('zine-folding').hidden=mode.value!=='mini';
      $('zine-print').hidden=single;$('zine-export').hidden=!single;
      $('zine-guides-label').hidden=!single;
      const current=getDocument();
      try{
        const c=config();$('zine-new-summary').textContent=`${c.count} pages · ${c.paper.width} × ${c.paper.height} mm each · ${c.paper.margin} mm layout margin.`;
        $('zine-create').disabled=creating;
      }catch(error){$('zine-new-summary').textContent=error.message;$('zine-create').disabled=true;}
      const n=current.pages.length,blanks=layout.padding(n);
      $('zine-current-summary').textContent=`${n} pages · ${current.paper.width} × ${current.paper.height} mm each.`;
      $('zine-pad').hidden=single;$('zine-pad').disabled=blanks===0;
      $('zine-pad').textContent=blanks?`Append ${blanks} blank page${blanks===1?'':'s'}`:'Page count is a multiple of four';
      $('zine-export').disabled=true;$('zine-print').disabled=true;
      try{
        const c=config(),r=layout.run(n,getCopies(),mode.value);
        $('zine-run').textContent=`${r.sheetsPerCopy} sheet${r.sheetsPerCopy===1?'':'s'} per copy · ${r.totalSheets.toLocaleString()} sheets · ${r.printedSides.toLocaleString()} printed sides${r.blanks?` · ${r.blanks} blank pages per copy`:''}.`;
        if(mode.value==='mini')layout.miniPlan(current,stock.value);
        else if(folded)layout.foldedPlan(current,stock.value,mode.value);
        else {
          const plan=root.SkoshPrintLab.plan(current,{...c.profile,copies:getCopies()});
          if(!plan.physicalFit){$('zine-run').textContent+=' Does not fit the selected sheet at actual size. Adjust paper or printer margin in Print Studio.';}
        }
        $('zine-export').disabled=exporting;$('zine-print').disabled=false;
        status.textContent=single?'Ready to export a single-sided folded sheet.':'Ready to review the sheet plan in Print Studio.';
      }catch(error){$('zine-run').textContent=error.message;status.textContent='';}
    }
    $('zine-studio-btn').addEventListener('click',()=>{refresh();dialog.showModal();});
    $('zine-close').addEventListener('click',()=>dialog.close());
    for(const field of [mode,stock,count,margin,copies])field.addEventListener('input',refresh);
    $('zine-create').addEventListener('click',async()=>{
      if(creating)return;creating=true;$('zine-create').disabled=true;
      try{if(await createProject(config()))dialog.close();}catch(error){notify(error.message,true);}finally{creating=false;refresh();}
    });
    $('zine-pad').addEventListener('click',()=>{try{appendPages(layout.padding(getDocument().pages.length));refresh();status.textContent='Blank pages appended. Undo is available after closing Zine Studio.';}catch(error){notify(error.message,true);}});
    $('zine-print').addEventListener('click',async()=>{try{const c=config(),quantity=getCopies();layout.run(getDocument().pages.length,quantity,'saddle');dialog.close();await openPrint({...c.profile,copies:quantity});}catch(error){notify(error.message,true);}});
    $('zine-export').addEventListener('click',async()=>{if(exporting)return;exporting=true;$('zine-export').disabled=true;try{const plan=mode.value==='mini'?layout.miniPlan(getDocument(),stock.value):layout.foldedPlan(getDocument(),stock.value,mode.value);await exportMini(plan,$('zine-guides').checked);}catch(error){notify(error.message,true);}finally{exporting=false;refresh();}});
  }
  root.SkoshEditorZines=Object.freeze({bind});
})(window);
