'use strict';
(function(root){
  function create({Publication,Objects,$,clamp,safe,number,printFont,effectiveStyle,state,toast,frameInsets,printComposition,styleProperties,masterMarkup,savePathName,showError}){
    function printFramesFor(page, offsetX = 0, theme=state.doc.publicationTheme) {
        if(!page) return '';
        const paper=state.doc.paper;
        const background=theme?`<div aria-hidden="true" class="theme-paper" style="position:absolute;left:${offsetX}mm;top:0;width:${paper.width}mm;height:${paper.height}mm;background-color:${theme.paper};print-color-adjust:exact"></div>`:'';
        const parent=masterMarkup(state.doc.pages.indexOf(page),offsetX);
        const mono=theme?.images==='gray';
        return background+(mono&&parent?`<div style="position:absolute;inset:0;filter:grayscale(1)">${parent}</div>`:parent)+Publication.visibleFrames(state.doc,page).map(f=>{
          const filter=f.type==='image'||mono?root.SkoshThemes.filter(theme):'';
          const coords=`${filter?'filter:'+filter+';':''}left:${Math.round((f.x+offsetX)*1000)/1000}mm;top:${f.y}mm;width:${f.w}mm;height:${f.h}mm;`;
          if(f.type==='shape'||f.type==='table')return `<div class="print-frame" style="${coords}${f.type==='shape'?'overflow:visible;':''}">${Objects.markup(state.doc,f)}</div>`;
          if(f.type==='image') return `<div class="print-frame" style="${coords}${SkoshCollage.css(f)}"><img alt="${safe(f.decorative?'':(f.alt||''))}"${f.decorative?' role="presentation"':''} src="${safe(f.src)}" style="width:100%;height:100%;object-fit:${f.fit==='contain'?'contain':'cover'};object-position:${SkoshArtworkEffects.position(f)}"></div>`;
          const style=effectiveStyle(f);
          const props=styleProperties(style,1,theme),insets=frameInsets(state.doc,page,f),composition=printComposition(state.doc,page,f,theme);
          const resolved=root.SkoshThemes.type(style,theme);
          return `<div class="print-frame print-text${composition.cls}" style="${coords}${theme?'color:'+theme.ink+';':''}padding-left:${insets.left}mm;padding-right:${insets.right}mm;font-family:${safe(printFont(resolved.font))};font-size:${clamp(number(resolved.fontSize,11),6,150)}pt;line-height:${clamp(number(resolved.leading,1.45),.8,3)};text-align:${props.textAlign};letter-spacing:${clamp(number(style.tracking,0),-3,12)}px;text-indent:${clamp(number(style.indent,0),0,40)}mm;hyphens:${props.hyphens};word-spacing:${props.wordSpacing};font-kerning:${props.fontKerning};text-wrap:${props.textWrap};${SkoshTypesetting.css(style)}--paragraph-gap:${clamp(number(style.paragraphGap,.55),0,2)}em">${composition.html}</div>`;
        }).join('');
      }
    function productionSideMarkup(geometry,side){
      const precise=n=>Math.round(n*1000)/1000;
      const rect=(x,y,w,h)=>`left:${precise(x)}mm;top:${precise(y)}mm;width:${precise(w)}mm;height:${precise(h)}mm;`;
      const content=geometry.cells.map((cell,i)=>{
        const {x,y,w,h,leftBleed:l,rightBleed:r,topBleed:t,bottomBleed:b}=cell;
        const index=side.pages[i];
        return `<div class="production-clip" style="${rect(x-l,y-t,w+l+r,h+t+b)}"><div class="production-trim" style="${rect(l+(side.creep||0)*(i===0?1:-1),t,w,h)}">${index===null?'':printFramesFor(state.doc.pages[index-1])}</div></div>`;
      }).join('');
      return content+geometry.marks.map(mark=>`<div class="production-mark" style="${rect(mark.x,mark.y,mark.w,mark.h)}"></div>`).join('');
    }
    const PRODUCTION_CSS='.production-clip{position:absolute;overflow:hidden}.production-trim{position:absolute;overflow:visible}.production-mark{position:absolute;background:#000}';
    function printHtml(booklet = false,production=null,sideIndex=null,mini=null) {
      const p=state.doc.paper;
      const width=mini?mini.plan.width:production?production.geometry.width:booklet?p.width*2:p.width,height=mini?mini.plan.height:production?production.geometry.height:p.height;
      const layouts=[];
      if(!mini&&!production&&booklet){
        for(const [left,right] of window.SkoshPressBooklet.sheets(state.doc.pages.length))
          layouts.push([[left,0],[right,p.width]]);
      } else if(!mini&&!production)for(let i=0;i<state.doc.pages.length;i++)layouts.push([[i,0]]);
      const sheets=mini?`<div class="print-page">${SkoshZineLayout.miniMarkup(mini.plan,index=>printFramesFor(state.doc.pages[index]),mini.guides)}</div>`:production?(sideIndex===null?production.sides:[production.sides[sideIndex]]).map(side=>`<div class="print-page">${productionSideMarkup(production.geometry,side)}</div>`).join(''):layouts.map(layout=>`<div class="print-page">${layout.map(([index,x])=>booklet?`<div style="position:absolute;overflow:hidden;left:${x}mm;top:0;width:${p.width}mm;height:${p.height}mm">${printFramesFor(state.doc.pages[index])}</div>`:printFramesFor(state.doc.pages[index],x)).join('')}</div>`).join('');
      const css=`@page{size:${width}mm ${height}mm;margin:0}*{box-sizing:border-box}html,body{margin:0;padding:0;background:white;color:#161616}.print-page{width:${width}mm;height:${height}mm;position:relative;overflow:hidden;break-after:page;page-break-after:always}.print-page:last-child{break-after:auto;page-break-after:auto}.print-frame{position:absolute;overflow:hidden;overflow-wrap:anywhere}.print-text hr{border:0;border-top:1px solid #777;margin:.5em 0}.print-text small{font-size:.8em}.print-text p{margin:0 0 var(--paragraph-gap,.55em);orphans:2;widows:2}.print-text h1{letter-spacing:0;font-family:inherit;font-size:1.8em;line-height:1.15;margin:0 0 .45em}.print-text h2{font-family:inherit;font-size:1.4em;line-height:1.2;margin:0 0 .5em}.print-text h3{font-family:inherit;font-size:1.15em;margin:0 0 .55em}.print-text ul,.print-text ol{padding-left:1.3em;margin:0 0 .6em}.bottom-notes{display:flex;flex-direction:column}.composition-body{display:flow-root;flex:none}.composition-notes{display:flow-root;margin-top:auto;flex:none}`;
      const fonts=(state.doc.fonts||[]).filter(f=>/^font-[a-z0-9-]{1,70}$/i.test(f.id) && /^data:font\/(?:ttf|otf|woff2?);base64,[A-Za-z0-9+/]+={0,2}$/.test(f.data)).map(f=>`@font-face{font-family:"${f.id}";src:url("${f.data}");font-display:block}`).join('');
      const language=safe(state.doc.metadata?.language||'en');
      const title=safe(state.doc.name)+(production?' — Production '+production.geometry.width+' × '+production.geometry.height+' mm':'');
      const description=state.doc.metadata?.description?`<meta name="description" content="${safe(state.doc.metadata.description)}">`:'';
      const productionMeta=production?`<meta name="skosh-production" content="${safe(JSON.stringify({sheetWidth:width,sheetHeight:height,trimWidth:p.width,trimHeight:p.height,bleed:production.profile.bleed,binding:production.profile.binding,signaturePages:production.profile.signaturePages,caliper:production.profile.caliper,maxCreep:production.maxCreep,proofSide:sideIndex===null?null:sideIndex+1}))}">`:'';
      const author=state.doc.metadata?.author?`<meta name="author" content="${safe(state.doc.metadata.author)}">`:'';
      return `<!doctype html><html lang="${language}"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; base-uri 'none'; script-src 'none'"><title>${title}</title>${description}${author}${productionMeta}<style>${fonts}${css}${production?PRODUCTION_CSS:''}</style></head><body>${sheets}</body></html>`;
    }
    async function exportPdf(booklet=false) {
      if(!window.skoshPressAPI){toast('Open Skosh Press with Electron to export PDF.');return null;}
      try{
        if(booklet && state.doc.pages.length%4!==0)toast('Blank pages will be added to complete the booklet signature.');
        const width=state.doc.paper.width*(booklet?2:1),height=state.doc.paper.height;
        const result=await window.skoshPressAPI.exportPdf(printHtml(booklet),width,height,booklet);
        if(result)toast(`${booklet?'Booklet':'Document'} PDF saved: ${savePathName(result.path)}`);else toast('PDF export canceled.');
        return result;
      }catch(e){showError(e);return null;}
    }
    // Publishing Dialog
    const publicationDescriptions={
      pdf:'PDF: keeps the current page size and positions. This is a general PDF proof, not certified PDF/A or PDF/X.',
      docx:'DOCX: editable manuscript for Word, LibreOffice and editorial teams. Text and headings are kept; custom frames and images are not.',
      epub:'EPUB: reflowable text and embedded images with alternative descriptions. Page positioning and custom fonts are omitted; check reader compatibility.',
      html:'HTML: standalone offline page-layout proof, including permitted embedded images and fonts. Review it in a browser.',
      txt:'TXT: simple UTF-8 text for indexing, preservation and handoffs; no styling or images.',
      rtf:'RTF: editable manuscript text for InDesign placement or word processors; page positioning is not retained.',
      sla:'SLA: experimental editable text frames. Projects with images export as a ZIP containing the SLA and artwork; extract together. Shapes, tables and complex typography are not supported by this handoff.'
    };
    function describePublicationFormat(){
      const format=$('#publication-export-format').value;
      $('#publication-export-description').textContent=publicationDescriptions[format]||'';
    }
    async function exportSelectedPublication(){
      const format=$('#publication-export-format').value;
      const status=$('#publication-export-status'),button=$('#publication-export-submit');
      if(!window.skoshPressAPI){status.textContent='Use the Electron application to export files.';toast(status.textContent);return;}
      button.disabled=true;button.setAttribute('aria-busy','true');
      status.textContent=`Preparing ${format.toUpperCase()} export…`;
      try{
        let result;
        if(format==='pdf')result=await exportPdf(false);
        else if(['rtf','sla'].includes(format))result=await exportInterchange(format);
        else result=await window.skoshPressAPI.exportPublication(Publication.outputDocument(state.doc),format,format==='html'?printHtml(false):null);
        if(result){
          status.textContent=`${format.toUpperCase()} export saved. Review the output before submission.`;
          if(!['pdf','rtf','sla'].includes(format)){$('#interchange-dialog').close();toast(`Exported ${savePathName(result.path)}. Review before submission.`);}
        }else status.textContent='No file exported. The operation was cancelled or unsuccessful.';
      }catch(error){status.textContent='Publication export failed: '+error.message;showError(error);}
      finally{button.disabled=false;button.removeAttribute('aria-busy');}
    }
    async function exportInterchange(format){
      if(!window.skoshPressAPI?.exportInterchange){toast('Run with Electron to export interchange files.');return null;}
      try{
        const result=await window.skoshPressAPI.exportInterchange(Publication.outputDocument(state.doc),format);
        if(result){$('#interchange-dialog').close();toast(`Exported ${savePathName(result.path)}. Review the layout in the target application.`);}
        return result;
      }catch(error){showError(error);return null;}
    }
    return Object.freeze({printFramesFor,productionSideMarkup,printHtml,exportPdf,describePublicationFormat,exportSelectedPublication,exportInterchange});
  }
  root.SkoshEditorExports=Object.freeze({create});
})(window);
