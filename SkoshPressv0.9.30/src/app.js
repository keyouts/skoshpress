'use strict';
(() => {
  const MM = 96 / 25.4;
  const Units = window.SkoshUnits;
  const measurement = {unit:'mm',perInch:10,nudge:'pixel'};
  const displayed = mm => Units.display(mm,measurement.unit,measurement.perInch);
  const measured = val => Units.toMm(val,measurement.unit,measurement.perInch);
  const unitSuffix = () => measurement.unit==='custom'?'CU':measurement.unit.toUpperCase();
  function rangeForUnit(selector,minMm,maxMm){const el=$(selector);el.min=String(displayed(minMm));el.max=String(displayed(maxMm));el.step='any';}
  function fitColumns(){const p=state.doc.paper;p.margin=clamp(number(p.margin,16),0,Math.min(100,Math.min(p.width,p.height)/2-1));p.columns=clamp(Math.round(number(p.columns,1)),1,12);p.gutter=clamp(number(p.gutter,5),0,Math.min(25,Math.max(0,(p.width-2*p.margin)/p.columns)));}

  const PRESETS = { a5: [148, 210], a4: [210, 297], letter: [215.9, 279.4], 'half-letter': [139.7, 215.9], square: [200, 200] };
  const Layout=window.SkoshLayout;
  const Publication=window.SkoshPublicationLayout;
  const Objects=window.SkoshPageObjects;
  const Book=window.SkoshBookDesign;
  let extraSelection=[];
  let thumbnailObserver=null;
  const FONTS = ['Georgia, serif', "'Times New Roman', serif", 'Arial, sans-serif', "'Trebuchet MS', sans-serif", "'Courier New', monospace"];
  const $ = selector => document.querySelector(selector);
  const uid = () => (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(36).slice(2));
  const clone = value => JSON.parse(JSON.stringify(value));
  const clamp = (value, lo, hi) => Math.max(lo, Math.min(hi, value));
  const round = n => Math.round(n * 10) / 10;
  const safe = text => String(text ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const number = (value, fallback) => Number.isFinite(+value) && value !== '' ? +value : fallback;
  const printFont = f => FONTS.includes(f) ? f : (state.doc.fonts || []).some(font => font.id === f) ? `"${f}"` : FONTS[0];
  const newPage = () => ({ id: uid(), frames: [] });
  const defaultStyle = () => ({ font: FONTS[0], fontSize: 11, leading: 1.45 });
  const effectiveStyle = frame => Layout.effective(state.doc,frame);
  const textFrame = (html, x, y, w, h, label = 'Text frame') => ({ id: uid(), type: 'text', label, x, y, w, h, html: sanitizeHtml(html), style: defaultStyle() });
                                                                            
  // Project Defaults
  function starterProject() {
    const doc={format:'skosh-press-1',version:5,name:'A Skosh Press Project',metadata:{author:'',language:'en',description:'',publisher:'',rights:''},paper:{preset:'a5',width:148,height:210,margin:16,columns:1,gutter:5},pages:[{...newPage(),label:'Default'}],stories:{},fonts:[],textStyles:Layout.defaults(),masters:[],fontDesigns:[]};
    const title=textFrame('<h1>A Skosh Press Project</h1>',16,19,116,38,'Publication title');
    title.style={font:FONTS[0],fontSize:21,leading:1.2};title.styleId='style-title';
    const body=textFrame('<p>Start here. Import your manuscript, place images, or replace this text with your own.</p><p>Use Templates to explore book, zine, and pamphlet layouts.</p>',16,65,116,90,'Body text');
    body.styleId='style-body';doc.pages[0].frames.push(title,body);
    return doc;
  }
  function builtInTemplate(name) {
    if(name==='Default')return starterProject();
    const d={format:'skosh-press-1',version:5,name:'A Skosh Press Project',metadata:{author:'',language:'en',description:'',publisher:'',rights:''},paper:{preset:'a5',width:148,height:210,margin:16,columns:1,gutter:5},pages:[newPage()],stories:{},fonts:[],textStyles:Layout.defaults(),masters:[],fontDesigns:[]};
    const frame=(html,x,y,w,h,label,size=11)=>{const f=textFrame(html,x,y,w,h,label);f.style.fontSize=size;return f;};
    if(name==='Book'){
      d.pages=[newPage(),newPage()];d.pages[0].label='Cover';d.pages[0].frames.push(frame('<h1>YOUR BOOK TITLE</h1>',20,58,108,50,'Book title',24),frame('<p>Author Name</p>',20,140,108,18,'Author',12));
      d.pages[1].label='Chapter';d.pages[1].frames.push(frame('<h1>CHAPTER ONE</h1>',19,24,110,25,'Chapter heading',18),frame('<p>Write here or import a manuscript to flow across pages.</p>',19,63,110,124,'Chapter body',11));
    } else if(name==='Zine'){
      d.paper={preset:'half-letter',width:139.7,height:215.9,margin:12,columns:1,gutter:5};d.pages=[newPage(),newPage(),newPage(),newPage()];d.pages[0].label='Cover';
      d.pages[0].frames.push(frame('<h1>MAKE SOMETHING SMALL.</h1>',13,25,113,90,'Cover headline',27),frame('<p>A zine by you</p>',13,160,111,25,'Byline',14));
      for(let i=1;i<4;i++)d.pages[i].frames.push(frame(`<h2>PAGE ${i+1}</h2><p>Type, paste, or place your next idea here.</p>`,12,18,114,130,'Zine copy',13));
    } else if(name==='Pamphlet'){
      d.paper={preset:'letter',width:215.9,height:279.4,margin:13,columns:3,gutter:5};d.pages[0].label='Pamphlet';d.pages[0].frames.push(frame('<h1>YOUR PAMPHLET</h1>',15,16,183,30,'Pamphlet title',24));
      for(let i=0;i<3;i++)d.pages[0].frames.push(frame(`<h2>PANEL ${i+1}</h2><p>Arrange this panel for your fold. Guides are for layout reference only.</p>`,13+i*67,65,59,160,'Panel '+(i+1),10));
    }
    return d;
  }
  const {sanitizeHtml,createTextStats}=window.SkoshEditorText;
  const textStats=createTextStats();

  const state = { doc: starterProject(), path: null, dirty: false, index: 0, selected: null, zoom: 0.8, spread: false, allPages:false, tab: 'object', guides: true, showColumns:true, snapColumns:true, nudgeHistoryOpen:false, undo: [], redo: [], editing: false, moving: false };
  let notices;
  let hudTimer;
  function hideCoordinates(){ clearTimeout(hudTimer); $('#coordinate-hud').hidden=true; }
  function showCoordinates(frame){
    if(!frame)return;const hud=$('#coordinate-hud');hud.hidden=false;
    $('#coordinate-hud-title').textContent=frame.label.slice(0,36).toUpperCase();
    $('#coordinate-hud-value').textContent=`X ${displayed(frame.x)} · Y ${displayed(frame.y)} ${unitSuffix()}  |  W ${displayed(frame.w)} · H ${displayed(frame.h)}`;
    clearTimeout(hudTimer);hudTimer=setTimeout(()=>hud.hidden=true,1700);
  }
  let lastTextSelection = null;
  document.addEventListener('selectionchange', () => {
    const selection = window.getSelection();
    if(selection?.rangeCount && selection.anchorNode?.parentElement?.closest('.frame-text')) lastTextSelection = selection.getRangeAt(0).cloneRange();
  });
  function applyFormatting(command, value) {
    if(!lastTextSelection || !lastTextSelection.startContainer.isConnected) { toast('Select text on the page first.'); return; }
    const selection=window.getSelection();selection.removeAllRanges();selection.addRange(lastTextSelection);
    const editor=lastTextSelection.startContainer.parentElement?.closest('.frame-text');
    if(!editor) return;
    editor.focus(); document.execCommand(command,false,value);
  }
  function toast(message) {notices.show(message);}

  const history=window.SkoshEditorHistory.create();
  function syncHistoryControls(){$('#undo-btn').disabled=!state.undo.length;$('#redo-btn').disabled=!state.redo.length;}
  function checkpoint(){history.record(state,history.capture(state.doc));syncHistoryControls();}
  function mutate(fn,opts={}){
    const selectionBefore=[...extraSelection];
    try{return history.transaction(state,()=>{
      const before=wrapSignatures(state.doc);fn();
      for(const [id,signature] of wrapSignatures(state.doc))if(before.has(id)&&before.get(id)!==signature)reflowStory(id);
    },()=>render(opts));}catch(error){extraSelection=selectionBefore;try{render(opts);}catch(_error){}throw error;}finally{syncHistoryControls();}
  }
  function attempt(action){try{return action();}catch(error){showError(error);return false;}}
  function wrapSignatures(doc){
    const result=new Map();
    for(const [id,story] of Object.entries(doc.stories||{}))if(Book.options(story).wrapImages){
      result.set(id,JSON.stringify(SkoshStoryFlow.frameChain(doc,id).filter(item=>item.page.frames.some(f=>f.type==='image')).map(({page,frame})=>[page.id,frame.x,frame.y,frame.w,frame.h,Publication.visibleFrames(doc,page).filter(f=>f.type==='image').map(f=>story.flow?.contourWrap?[f.id,f.x,f.y,f.w,f.h,f.artMask,f.artPolygon,f.artRotation,f.artFlipX,f.artFlipY]:[f.id,f.x,f.y,f.w,f.h])])));
    }
    return result;
  }
  function frameInsets(doc,page,frame){
    const opts=Book.options(doc.stories?.[frame.storyId]);
    if(!frame.storyId||!opts.wrapImages||(opts.localWrap&&!opts.bottomNotes))return {left:0,right:0};
    return Book.wrapInsets(frame,Publication.visibleFrames(doc,page));
  }
  function applyInsets(element,doc,page,frame,scale){
    const inset=frameInsets(doc,page,frame);element.style.paddingLeft=inset.left*scale+'px';element.style.paddingRight=inset.right*scale+'px';
  }
  function storyShapes(doc,page,frame){
    const opts=Book.options(doc.stories?.[frame.storyId]);
    return opts.wrapImages&&opts.localWrap&&!opts.bottomNotes?Book.wrapShapes(frame,Publication.visibleFrames(doc,page),3,opts.contourWrap):[];
  }
  function composeMarkup(html,opts,notes,shapes){
    const parts=opts.bottomNotes?Book.splitNotes(html,notes,sanitizeHtml):{body:html,notes:''};
    return {body:sanitizeHtml(parts.body),notes:sanitizeHtml(parts.notes),shapes};
  }
  function setComposition(el,parts,scale){
    el.classList.toggle('bottom-notes',Boolean(parts.notes));
    if(!parts.notes&&!parts.shapes.length){el.innerHTML=parts.body;return;}
    el.replaceChildren();const body=document.createElement('div');body.className='composition-body';
    for(const shape of parts.shapes){const float=document.createElement('div');float.className='wrap-exclusion';float.setAttribute('aria-hidden','true');Object.assign(float.style,{cssFloat:shape.side,width:shape.width*scale+'px',height:shape.height*scale+'px',shapeOutside:shape.shape});body.append(float);}
    const template=document.createElement('template');template.innerHTML=parts.body;body.append(template.content);el.append(body);
    if(parts.notes){const note=document.createElement('div');note.className='composition-notes';note.innerHTML=parts.notes;el.append(note);}
  }
  const chapters=window.SkoshChapterComposition,Themes=window.SkoshThemes;
  function firstChapterFrame(doc,frame,opening){
    return !!opening&&SkoshStoryFlow.frameChain(doc,frame.storyId)[0]?.frame===frame;
  }
  function frameComposition(el,doc,page,frame,scale){
    const story=doc.stories?.[frame.storyId];el.lang=doc.metadata?.language||'en';
    setComposition(el,composeMarkup(frame.html,Book.options(story),story?.notes,storyShapes(doc,page,frame)),scale);SkoshEditorCompositionStyles.paint(el,doc.compositionStyles,scale/MM);
    const opening=Themes.opening(story,doc.publicationTheme);
    chapters.paint(el,opening,firstChapterFrame(doc,frame,opening),doc.publicationTheme);
  }
  function printComposition(doc,page,frame,theme=doc.publicationTheme){
    const story=doc.stories?.[frame.storyId],parts=composeMarkup(frame.html,Book.options(story),story?.notes,storyShapes(doc,page,frame));
    parts.body=SkoshEditorCompositionStyles.markup(parts.body,doc.compositionStyles);parts.notes=SkoshEditorCompositionStyles.markup(parts.notes,doc.compositionStyles);
    const opening=Themes.opening(story,theme);
    parts.body=chapters.markup(parts.body,opening,firstChapterFrame(doc,frame,opening),theme);
    if(!parts.notes&&!parts.shapes.length)return {cls:'',html:parts.body};
    const floats=parts.shapes.map(s=>`<div class="wrap-exclusion" aria-hidden="true" style="float:${s.side};width:${s.width}mm;height:${s.height}mm;shape-outside:${s.shape}"></div>`).join('');
    return {cls:parts.notes?' bottom-notes':'',html:`<div class="composition-body">${floats}${parts.body}</div>${parts.notes?`<div class="composition-notes">${parts.notes}</div>`:''}`};
  }
  let recoveryReady=false;
  let recoveryPaused=false;
  let saving=false;
  function recoveryDocument(){
    const doc=structuredClone(state.doc);
    const editors=document.querySelectorAll('.frame-text[contenteditable="true"]');
    for(const editor of editors){
      const host=editor.closest('.frame');
      const page=editor.closest('.paper');
      const index=Number(page?.dataset.page);
      if(!host || !Number.isInteger(index) || index<0 || index>=doc.pages.length)continue;
      const frame=doc.pages[index].frames.find(f=>f.id===host.dataset.frame && f.type==='text');
      if(frame)frame.html=sanitizeHtml(editor.innerHTML);
    }
    // Recovery Capture
    if(editingStoryId && doc.stories[editingStoryId]){
      const story=doc.stories[editingStoryId];
      story.html=sanitizeHtml($('#story-editable').innerHTML);
      story.flow=readFlowOptions();try{story.notes=Book.parseNotes($('#story-notes').value);}catch(_error){}
      const chain=SkoshStoryFlow.frameChain(doc,editingStoryId);
      if(chain.length){
        SkoshStoryFlow.reflow(doc,editingStoryId,
          paginateStory(doc,editingStoryId),uid);
      }
    }
    return doc;
  }
  const recovery=window.SkoshEditorRecovery.create({
    enabled:()=>state.dirty&&!state.moving&&!recoveryPaused&&recoveryReady&&Boolean(window.skoshPressAPI?.snapshotRecovery),
    capture:recoveryDocument,
    write:doc=>window.skoshPressAPI.snapshotRecovery(doc),
    clear:()=>window.skoshPressAPI?.clearRecovery?.(),
    onError:error=>{$('#status-text').textContent='Recovery copy could not be saved: '+error.message;}
  });
  const snapshotRecovery=()=>recovery.snapshot();
  const scheduleRecovery=()=>recovery.schedule();
  const clearRecovery=()=>recovery.reset();
  async function restoreRecovery(){
    if(!window.skoshPressAPI?.checkRecovery)return;
    recoveryPaused=true;
    try{
      const result=await window.skoshPressAPI.checkRecovery();
      if(result?.document){
        validateProject(result.document);
        state.doc=result.document;$('#book-index-terms').value=(state.doc.indexTerms||[]).join('\n');state.path=null;state.dirty=true;
        state.undo=[];state.redo=[];state.index=0;state.selected=null;
        $('#doc-name').value=state.doc.name;
        render();toast('Recovered unsaved publication. Use Save to keep it as a new .skoshpress file.');
      }
    }catch(error){showError(error);}
    finally{recoveryPaused=false;recoveryReady=true;if(state.dirty)scheduleRecovery();}
  }
  function markDirty() { state.dirty = true; updateHeader(); }

  function updateHeader() {
    $('#dirty-indicator').style.visibility = state.dirty ? 'visible' : 'hidden';
    const saveState=state.dirty?'Unsaved changes.':'All changes saved.';
    if($('#save-state').textContent!==saveState)$('#save-state').textContent=saveState;
    document.title = `${state.dirty ? '● ' : ''}${state.doc.name} — Skosh Press`;
    window.skoshPressAPI?.reportDirty?.(Boolean(state.dirty));
    if(state.dirty)scheduleRecovery();
  }
  const currentPage = () => state.doc.pages[state.index];
  const selectedFrame = () => currentPage()?.frames.find(f => f.id === state.selected) || null;
  function selectedObjects(){return state.selected?Publication.selectedObjects(state.doc,currentPage(),[state.selected,...extraSelection]):[];}
  function selectionLocked(){return selectedObjects().some(f=>Publication.locked(state.doc,f));}
  function selectedIds(){return new Set(selectedObjects().map(f=>f.id));}
  function pageLabel(i) { return (state.doc.pages[i]?.label === 'Default' ? 'DEFAULT · ' : 'PAGE ') + String(i + 1).padStart(2,'0'); }
  function selectPage(index,goTo=false) {
    const restoreFocus=Boolean(document.activeElement?.closest('#page-list .page-list-item'));
    state.index = clamp(index, 0, state.doc.pages.length - 1);state.selected=null;extraSelection=[];render();
    if(restoreFocus)$('#page-list .page-list-item.active')?.focus({preventScroll:true});
    announceSelection(`Page ${state.index+1} of ${state.doc.pages.length}: ${state.doc.pages[state.index].label||'untitled page'}`);
    if(goTo && state.allPages) document.querySelector(`.paper[data-page="${state.index}"]`)?.scrollIntoView({block:'nearest',inline:'center'});
  }
  function selectFrame(id, pageIndex, extend=false) {
    const target=state.doc.pages[pageIndex??state.index]?.frames.find(f=>f.id===id);
    if(!target||!Publication.visible(state.doc,target)){toast('Show the object layer before selecting this object.');return;}
    const restoreFocus=Boolean(document.activeElement?.closest('#layers-list .layer-item'));
    const restoreCanvasFocus=Boolean(document.activeElement?.classList?.contains('frame') && document.activeElement.dataset.frame===id);
    const switched = pageIndex !== undefined && pageIndex !== state.index;
    if (pageIndex !== undefined) state.index = pageIndex;
    if(extend&&!switched&&state.selected&&id!==state.selected){extraSelection=[...new Set([state.selected,...extraSelection])];extraSelection=extraSelection.filter(item=>item!==id);}
    else if(!extend)extraSelection=[];
    state.selected = id;
    if(state.allPages){ensureMounted(state.index);document.querySelectorAll('.paper').forEach(el=>el.classList.toggle('active',Number(el.dataset.page)===state.index));$('#stage-page-meta').textContent=`PAGE ${state.index+1} OF ${state.doc.pages.length}`;}
    if(switched && !state.allPages) {
      renderStage();$('#stage-page-meta').textContent=`PAGE ${state.index+1} OF ${state.doc.pages.length}`;
      if(restoreCanvasFocus)[...document.querySelectorAll('.frame')].find(el=>el.dataset.frame===id && el.closest('.paper')?.dataset.page===String(state.index))?.focus({preventScroll:true});
    }
    const chosen=selectedIds();document.querySelectorAll('.frame').forEach(el => {const active=chosen.has(el.dataset.frame)&&Number(el.closest('.paper')?.dataset.page)===state.index;el.classList.toggle('selected',active);el.setAttribute('aria-current',String(active));});
    updateHeader(); renderSidebar(); renderInspector(); updateFocusTools();
    if(restoreFocus)[...document.querySelectorAll('#layers-list .layer-item')].find(button=>button.dataset.frame===id)?.focus({preventScroll:true});
    showCoordinates(selectedFrame());
    if(selectedFrame())announceSelection(`${selectedFrame().type} frame ${selectedFrame().label}, page ${state.index+1}`);
  }
  function render(opts = {}) {
    if(!state.selected)extraSelection=[];
    syncHistoryControls();updateHeader(); syncFontFaces(); renderSidebar(); renderStage(); renderInspector();
    $('#page-count').textContent = String(state.doc.pages.length).padStart(2, '0');
    $('#zoom-label').textContent = Math.round(state.zoom * 100) + '%';
    $('#spread-btn').setAttribute('aria-pressed',String(state.spread && !state.allPages));
    $('#single-view-btn').setAttribute('aria-pressed',String(!state.spread && !state.allPages));
    $('#all-pages-btn').setAttribute('aria-pressed',String(state.allPages));
    $('#rulers-btn').setAttribute('aria-pressed',String(preferences.showRulers));
    $('#rulers-btn').setAttribute('aria-label',preferences.showRulers?'Hide page rulers':'Show page rulers');
    $('#stage-mode').textContent=state.allPages?'ALL PAGES · HORIZONTAL':state.spread?'FACING PAGES':'EDITING VIEW';
    $('#canvas-scroll').classList.toggle('all-pages',state.allPages);
    $('#stage-page-meta').textContent = `PAGE ${state.index + 1} OF ${state.doc.pages.length}`;
    updateFocusTools();
    $('#word-count-status').textContent = `${documentTextStats().words} WORDS` ;
    $('#page-dims').textContent = `${displayed(state.doc.paper.width)} × ${displayed(state.doc.paper.height)} ${unitSuffix().toLowerCase()}`;
    $('#unit-footer').textContent=unitSuffix();
    document.querySelectorAll('.unit-label').forEach(el=>el.textContent=unitSuffix());
    $('#stage-title').textContent = `${state.doc.paper.preset === 'custom' ? 'CUSTOM' : state.doc.paper.preset.toUpperCase()} / ${state.doc.paper.width > state.doc.paper.height ? 'LANDSCAPE' : 'PORTRAIT'}`;
    if (!opts.keepStatus) $('#status-text').textContent = state.selected ? `${selectedFrame()?.label || 'Frame'} selected` : 'Ready to create something.';
  }
  function announceSelection(message){
    const status=$('#selection-announcement');
    if(!status)return;
    status.textContent=preferences.announceSelection!==false?message:'';
  }
  function renderThumbnail(thumb,index){
    const paper=state.doc.paper,scale=Math.min(44/paper.width,88/paper.height),zoom=scale/MM;
    thumb.style.backgroundColor=state.doc.publicationTheme?.paper||'';
    thumb.replaceChildren();thumb.style.height=Math.round(paper.height*scale)+'px';thumb.style.width=Math.round(paper.width*scale)+'px';
    function position(el,f){Object.assign(el.style,{left:f.x*scale+'px',top:f.y*scale+'px',width:f.w*scale+'px',height:f.h*scale+'px'});thumb.append(el);}
    for(const part of Layout.masterParts(state.doc,index)){
      const el=document.createElement('div');el.className='thumbnail-parent';el.textContent=part.text;el.style.fontSize=(part.size||9)*96/72*zoom+'px';el.style.textAlign=part.align;if(part.type==='decoration'){el.textContent='';el.setAttribute('aria-hidden','true');Object.assign(el.style,Layout.decorationStyle(part,scale));}position(el,part);
    }
    for(const f of Publication.visibleFrames(state.doc,state.doc.pages[index])){
      const el=document.createElement('div');el.className='thumbnail-object';
      if(f.type==='text'){el.classList.add('thumbnail-text');Object.assign(el.style,styleProperties(effectiveStyle(f),zoom));applyParagraphGap(el,effectiveStyle(f));frameComposition(el,state.doc,state.doc.pages[index],f,scale);applyInsets(el,state.doc,state.doc.pages[index],f,scale);}
      else if(f.type==='shape'||f.type==='table'){if(f.type==='shape')el.style.overflow='visible';Objects.render(el,state.doc,f,scale);}
      else{const img=document.createElement('img');img.alt='';img.loading='lazy';window.SkoshImageCache.preview(img,f.src);img.style.objectFit=f.fit||'cover';img.style.objectPosition=SkoshArtworkEffects.position(f);Object.assign(el.style,SkoshCollage.properties(f,scale));el.append(img);}
      if(f.type==='image'||state.doc.publicationTheme?.images==='gray')el.style.filter=Themes.filter(state.doc.publicationTheme);
      position(el,f);
    }
  }
  function beginPageDrag(event,source,grip,list){
    if(event.button!==0)return;event.preventDefault();event.stopPropagation();
    const startY=event.clientY,startX=event.clientX;let target=source,moved=false,point={x:startX,y:startY},animation=0;
    grip.setPointerCapture(event.pointerId);
    function updateTarget(){
      const rect=list.getBoundingClientRect();
      if(point.x<rect.left||point.x>rect.right||point.y<rect.top-24||point.y>rect.bottom+24){target=source;return;}
      if(point.y<rect.top+25)list.scrollTop-=10;else if(point.y>rect.bottom-25)list.scrollTop+=10;
      const el=document.elementFromPoint(point.x,Math.max(rect.top+1,Math.min(rect.bottom-1,point.y)))?.closest('.page-list-item');
      if(el&&list.contains(el))target=Number(el.dataset.pageIndex);
      list.querySelectorAll('.page-drop-target').forEach(b=>b.classList.remove('page-drop-target'));
      list.querySelector(`[data-page-index="${target}"]`)?.classList.add('page-drop-target');
    }
    function tick(){if(!moved||!grip.isConnected)return;updateTarget();animation=requestAnimationFrame(tick);}
    function move(e){point={x:e.clientX,y:e.clientY};if(!moved&&Math.hypot(point.x-startX,point.y-startY)>5){moved=true;grip.classList.add('dragging');tick();}}
    function finish(e){cancelAnimationFrame(animation);for(const type of ['pointermove','pointerup','pointercancel','lostpointercapture'])grip.removeEventListener(type,type==='pointermove'?move:finish);grip.classList.remove('dragging');list.querySelectorAll('.page-drop-target').forEach(b=>b.classList.remove('page-drop-target'));if(moved&&e.type==='pointerup'&&target!==source)reorderPage(source,target);}
    grip.addEventListener('pointermove',move);for(const type of ['pointerup','pointercancel','lostpointercapture'])grip.addEventListener(type,finish);
  }
  function renderSidebar() {
    const list=$('#page-list'),scroll=list.scrollTop;thumbnailObserver?.disconnect();
    thumbnailObserver=typeof IntersectionObserver==='undefined'?null:new IntersectionObserver(entries=>{for(const e of entries){if(!e.target.isConnected)continue;const index=Number(e.target.dataset.index);if(e.isIntersecting||index===state.index){if(!e.target.dataset.mounted){renderThumbnail(e.target,index);e.target.dataset.mounted='true';}}else{e.target.replaceChildren();delete e.target.dataset.mounted;}}}, {root:list,rootMargin:'100px'});
    list.replaceChildren();
    for (let i = 0; i < state.doc.pages.length; i++) {
      const button = document.createElement('button'); button.type='button'; button.className='page-list-item'+(i===state.index?' active':'');
      button.setAttribute('aria-label',`Select page ${i + 1}: ${state.doc.pages[i].label||pageLabel(i)}, ${state.doc.pages[i].frames.length} objects`);if(i===state.index)button.setAttribute('aria-current','page'); button.onclick=()=>selectPage(i,true);
      button.dataset.pageIndex=String(i);button.setAttribute('aria-keyshortcuts','Alt+ArrowUp Alt+ArrowDown');
      const grip=document.createElement('span');grip.className='page-reorder-grip';grip.textContent='⋮⋮';grip.title='Drag to reorder page';grip.setAttribute('aria-hidden','true');
      grip.onpointerdown=e=>beginPageDrag(e,i,grip,list);
      grip.onclick=e=>{e.stopPropagation();e.preventDefault();};
      button.onkeydown=e=>{if(e.altKey&&['ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();reorderPage(i,i+(e.key==='ArrowUp'?-1:1));$('#page-list .active')?.focus();}};
      const thumb = document.createElement('div'); thumb.className='page-thumb';thumb.setAttribute('aria-hidden','true');thumb.dataset.index=i;const scale=Math.min(44/state.doc.paper.width,88/state.doc.paper.height);thumb.style.height=Math.round(scale*state.doc.paper.height)+'px';thumb.style.width=Math.round(scale*state.doc.paper.width)+'px';
      const frames = state.doc.pages[i].frames;
      const info = document.createElement('div'); const title = document.createElement('div'); title.className='page-row-name'; title.textContent=state.doc.pages[i].section?`${i+1}. ${state.doc.pages[i].section.title}`:state.doc.pages[i].label && state.doc.pages[i].label!=='Default'?`${i+1}. ${state.doc.pages[i].label}`:pageLabel(i); const detail=document.createElement('div');detail.className='page-row-details';detail.textContent=`${frames.length} object${frames.length===1?'':'s'}`;info.append(title,detail);
      button.append(grip,thumb,info); list.append(button);if(thumbnailObserver)thumbnailObserver.observe(thumb);if(!thumbnailObserver||i===state.index){renderThumbnail(thumb,i);thumb.dataset.mounted='true';}
    }
    list.scrollTop=scroll;
    const objectList=$('#layers-list'),objectScroll=objectList.scrollTop;objectList.replaceChildren();
    const frames = [...currentPage().frames].reverse(),chosen=selectedIds();
    if (!frames.length) { const el = document.createElement('span'); el.className='empty-note'; el.textContent='No objects on this page';objectList.append(el); }
    frames.forEach(f => { const b=document.createElement('button');b.className='layer-item'+(chosen.has(f.id)?' selected':'');b.title=f.label;b.dataset.frame=f.id;b.setAttribute('aria-label',`${({text:'Text',image:'Image',shape:'Shape',table:'Table'})[f.type]||'Publication'} object: ${f.label}${f.locked?', locked':''}${f.groupId?', grouped':''}`);b.setAttribute('aria-pressed',String(chosen.has(f.id)));if(f.locked)b.setAttribute('aria-describedby','frame-locked-help');else b.setAttribute('aria-keyshortcuts','ArrowUp ArrowDown ArrowLeft ArrowRight Delete Backspace');b.innerHTML=`<span class="layer-glyph">${f.type==='text'?'T':'▧'}</span><span class="layer-name">${safe(f.label)}</span>`;if(f.locked||f.groupId){const mark=document.createElement('span');mark.textContent=(f.locked?'🔒':'')+(f.groupId?'▣':'');b.append(mark);}b.disabled=!Publication.visible(state.doc,f);b.onclick=e=>selectFrame(f.id,undefined,e.shiftKey);objectList.append(b);});
    objectList.scrollTop=objectScroll;renderLayerTools();
  }
  function renderLayerTools(){
    const picked=selectedObjects(),blocked=selectionLocked(),linked=picked.some(f=>f.storyId),host=$('#publication-layers');host.replaceChildren();
    $('#object-group').disabled=picked.length<2||blocked||linked||new Set(picked.map(f=>f.layerId||'')).size>1;
    $('#object-ungroup').disabled=blocked||!picked.some(f=>f.groupId);
    $('#object-lock').disabled=!picked.length||linked;$('#object-lock').textContent=blocked?'Unlock':'Lock';
    const select=$('#object-layer');select.replaceChildren();
    for(const [i,l] of [...Publication.layers(state.doc).entries()].reverse()){
      select.add(new Option(l.name,l.id));
      const row=document.createElement('div');row.className='publication-layer-row';const name=document.createElement('span');name.textContent=l.name;name.title=l.name;row.append(name);
      if(l.id){
        const control=(label,text,action,disabled=false)=>{const b=document.createElement('button');b.type='button';b.textContent=text;b.title=label;b.setAttribute('aria-label',label);b.disabled=disabled;b.onclick=()=>attempt(action);row.append(b);};
        control((l.visible?'Hide ':'Show ')+l.name,l.visible?'◉':'○',()=>mutate(()=>{l.visible=!l.visible;state.selected=null;extraSelection=[];}));
        control('Rename '+l.name,'✎',()=>openLayerDialog(l));
        control('Move '+l.name+' down','↓',()=>mutate(()=>{const a=state.doc.layers;[a[i-1],a[i-2]]=[a[i-2],a[i-1]];}),i<2);
        control('Move '+l.name+' up','↑',()=>mutate(()=>{const a=state.doc.layers;[a[i-1],a[i]]=[a[i],a[i-1]];}),i===state.doc.layers.length);
        control('Delete '+l.name,'×',()=>{if(state.doc.pages.some(p=>p.frames.some(f=>f.layerId===l.id&&f.locked)))return toast('Unlock objects on this layer before deleting it.');if(!confirm('Delete this layer? Its objects will move to Default.'))return;mutate(()=>{for(const p of state.doc.pages)for(const f of p.frames)if(f.layerId===l.id)delete f.layerId;state.doc.layers=state.doc.layers.filter(x=>x.id!==l.id);});});
      }
      host.append(row);
    }
    select.disabled=!picked.length||blocked||linked;select.value=picked[0]?.layerId||'';
  }
  function openLayerDialog(layer){
    const dialog=$('#layer-dialog');$('#layer-name').value=layer?.name||'';
    $('#layer-confirm').onclick=()=>{const name=$('#layer-name').value.trim().slice(0,64);if(!name)return;if(!layer&&(state.doc.layers||[]).length>=32)return toast('Maximum 32 custom layers.');mutate(()=>{if(layer)layer.name=name;else{state.doc.layers||=[];state.doc.layers.push({id:'layer-'+uid(),name,visible:true});}});dialog.close();};dialog.showModal();$('#layer-name').focus();
  }
  function bindLayoutTools(){
    $('#layer-add').onclick=()=>openLayerDialog(null);$('#layer-cancel').onclick=()=>$('#layer-dialog').close();
    $('#object-group').onclick=()=>{const picked=selectedObjects();if(picked.length<2||selectionLocked()||picked.some(f=>f.storyId)||new Set(picked.map(f=>f.layerId||'')).size>1)return;mutate(()=>{const id='group-'+uid();for(const f of picked)f.groupId=id;extraSelection=[];});};
    $('#object-ungroup').onclick=()=>{if(selectionLocked())return;const picked=selectedObjects();mutate(()=>{for(const f of picked)delete f.groupId;extraSelection=picked.filter(f=>f.id!==state.selected).map(f=>f.id);});};
    $('#object-lock').onclick=()=>{const picked=selectedObjects(),lock=!selectionLocked();if(picked.some(f=>f.storyId))return;mutate(()=>{for(const f of picked)f.locked=lock;});};
    $('#object-layer').onchange=e=>attempt(()=>{const picked=selectedObjects(),id=e.target.value;if(selectionLocked()||picked.some(f=>f.storyId))return;mutate(()=>{for(const f of picked){if(id)f.layerId=id;else delete f.layerId;}if(picked.some(f=>!Publication.visible(state.doc,f)))state.selected=null;});});
    for(const axis of ['x','y'])$('#distribute-'+axis).onclick=()=>{const picked=selectedObjects();if(picked.length<3||selectionLocked()||picked.some(f=>f.groupId))return;mutate(()=>Publication.distribute(picked,axis));};
  }
  function styleProperties(style,zoom=1,theme=state.doc.publicationTheme){
    style=Themes.type(style,theme);
    return {...SkoshTypesetting.properties(style),color:theme?.ink||'', fontFamily:printFont(style.font),fontSize:clamp(number(style.fontSize,11),6,150)*96/72*zoom+'px',
      lineHeight:String(clamp(number(style.leading,1.45),.8,3)),
      textAlign:['left','right','center','justify'].includes(style.align)?style.align:'left',
      letterSpacing:clamp(number(style.tracking,0),-3,12)*zoom+'px',
      textIndent:clamp(number(style.indent,0),0,40)*MM*zoom+'px',
      hyphens:style.hyphenate?'auto':'manual',wordSpacing:clamp(number(style.wordSpacing,0),-2,8)*zoom+'px',fontKerning:style.kerning?'normal':'auto',textWrap:style.pretty?'pretty':'wrap'};
  }
  function applyParagraphGap(el,style){el.style.setProperty('--paragraph-gap',clamp(number(style.paragraphGap,.55),0,2)+'em');
  }
  function masterMarkup(index,offsetX=0){
    const parts=Layout.masterParts(state.doc,index);
    return parts.map(item=>item.type==='decoration'?`<div class="print-parent-decoration" aria-hidden="true" style="position:absolute;left:${round(item.x+offsetX)}mm;top:${round(item.y)}mm;width:${round(item.w)}mm;height:${round(item.h)}mm;box-sizing:border-box;background-color:${item.shape==='outline'?'transparent':item.color};border:${item.shape==='outline'?`${item.strokeWidth}mm solid ${item.color}`:'none'};border-radius:${item.shape==='ellipse'?'50%':'0'}"></div>`:`<div class="print-master" style="position:absolute;left:${round(item.x+offsetX)}mm;top:${round(item.y)}mm;width:${round(item.w)}mm;height:${round(item.h)}mm;text-align:${item.align};font-size:${item.size||9}pt;font-family:Georgia,serif;white-space:${item.type==='layout'?'pre-wrap':'nowrap'};overflow:hidden">${safe(item.text)}</div>`).join('');
  }
  // Canvas Rendering
  const {renderStage,ensureMounted}=window.SkoshEditorStage.create({state,MM,Units,Layout,measurement,unitSuffix,pageLabel,selectPage,renderFrame,getPreferences:()=>preferences,$});
  function renderFrame(frame, index, scale) {
    const el=document.createElement('div');el.className='frame'+(index===state.index && selectedIds().has(frame.id)?' selected':'')+(frame.locked?' object-locked':'');el.dataset.frame=frame.id;if(frame.groupId)el.classList.add('object-grouped');
    el.tabIndex=0;el.setAttribute('role','group');el.setAttribute('aria-label',`${frame.type} frame: ${frame.label}, page ${index+1}${frame.type==='shape'?', '+frame.shape:frame.type==='table'?`, ${frame.rows.length} rows, ${frame.rows[0].length} columns`:''}`);const frameHelp=frame.locked?'frame-locked-help':frame.type==='text'?'frame-editor-help':frame.type==='table'?'frame-table-help':'frame-image-help';el.setAttribute('aria-describedby',frameHelp);el.setAttribute('aria-current',String(index===state.index && selectedIds().has(frame.id)));
    el.setAttribute('aria-keyshortcuts',frame.type==='text'?'Enter F2 Delete Backspace':'Delete Backspace');
    el.addEventListener('focus',()=>{if(state.selected!==frame.id || state.index!==index)selectFrame(frame.id,index);});
    Object.assign(el.style,{left:frame.x*scale+'px',top:frame.y*scale+'px',width:frame.w*scale+'px',height:frame.h*scale+'px'});
    const content=document.createElement('div');content.className='frame-content';
    if(frame.type==='image'||state.doc.publicationTheme?.images==='gray')content.style.filter=Themes.filter(state.doc.publicationTheme);
    if(frame.type==='text') {
      content.classList.add('frame-text'); content.contentEditable='false';content.spellcheck=preferences.spellcheck!==false;content.lang=preferences.spellLanguage||'en-US';content.setAttribute('role','textbox');content.setAttribute('aria-multiline','true');content.setAttribute('aria-label',`Text in ${frame.label} on page ${index + 1}`);content.setAttribute('aria-readonly','true');
      Object.assign(content.style,styleProperties(effectiveStyle(frame),state.zoom));
      applyParagraphGap(content,effectiveStyle(frame));frameComposition(content,state.doc,state.doc.pages[index],frame,scale);
      applyInsets(content,state.doc,state.doc.pages[index],frame,scale);
      let before;
      function beginTextEdit(){
        if(frame.locked)return toast('Unlock this object before editing.');
        if(frame.storyId){openStoryEditor(frame.storyId);return;}
        content.contentEditable='true';content.setAttribute('aria-readonly','false');content.focus();
      }
      content.addEventListener('dblclick',event=>{event.stopPropagation();beginTextEdit();});
      el.addEventListener('keydown',event=>{
        if(event.target!==el || event.altKey || event.ctrlKey || event.metaKey || !['Enter','F2'].includes(event.key))return;
        event.preventDefault();event.stopPropagation();beginTextEdit();
      });
      content.addEventListener('focus',()=>{if(!content.isContentEditable)return;before=history.capture(state.doc);state.editing=true;});

      content.addEventListener('input',()=>{if(content.isContentEditable)markDirty();});
      content.addEventListener('pointerdown',e=>{ e.stopPropagation(); if(e.shiftKey||state.selected!==frame.id || state.index!==index) selectFrame(frame.id,index,e.shiftKey);if(!content.isContentEditable)el.focus({preventScroll:true}); });
      content.addEventListener('blur',()=>{
        state.editing=false;content.contentEditable='false';content.setAttribute('aria-readonly','true');if(frame.storyId)return;
        const next=sanitizeHtml(content.innerHTML);
        if(next===frame.html) return;
        if(before)history.record(state,before);
        frame.html=next; state.dirty=true;
        render();
      });

      content.addEventListener('paste', event => {event.preventDefault();const plain=event.clipboardData.getData('text/plain'); document.execCommand('insertText',false,plain);});
    } else if(frame.type==='shape'||frame.type==='table'){
      content.classList.add(frame.type==='shape'?'frame-vector':'frame-table');Objects.render(content,state.doc,frame,scale);
      if(frame.type==='table'){const edit=()=>{if(!frame.locked){selectFrame(frame.id,index);openTable();}};content.addEventListener('dblclick',e=>{e.stopPropagation();edit();});el.setAttribute('aria-keyshortcuts','Enter F2 Delete Backspace');el.addEventListener('keydown',e=>{if(e.target===el&&['Enter','F2'].includes(e.key)){e.preventDefault();e.stopPropagation();edit();}});}
    } else {
      content.classList.add('frame-image'); const image=document.createElement('img');image.decoding='async';image.src=frame.src;image.alt=frame.decorative?'':(frame.alt||'');if(frame.decorative)image.setAttribute('role','presentation');image.draggable=false;image.style.objectFit=frame.fit||'cover';image.style.objectPosition=SkoshArtworkEffects.position(frame);Object.assign(content.style,SkoshCollage.properties(frame,scale));content.append(image);
      content.addEventListener('pointerdown', e=>{e.stopPropagation();selectFrame(frame.id,index,e.shiftKey);el.focus({preventScroll:true});});
    }
    if(frame.locked)el.removeAttribute('aria-keyshortcuts');else el.setAttribute('aria-keyshortcuts',el.getAttribute('aria-keyshortcuts')+' ArrowUp ArrowDown ArrowLeft ArrowRight');
    el.addEventListener('pointerdown',e=>{e.stopPropagation();if(e.shiftKey||index!==state.index || frame.id!==state.selected)selectFrame(frame.id,index,e.shiftKey);if(!e.target.isContentEditable)el.focus({preventScroll:true});});
    const handle=document.createElement('div');handle.className='frame-handle';handle.textContent='✥ '+frame.label;handle.title='Drag frame';handle.setAttribute('aria-hidden','true');handle.addEventListener('pointerdown',e=>startDrag(e,frame,index,'move'));
    const resize=document.createElement('div');resize.className='resize-handle';resize.title='Resize frame';resize.setAttribute('aria-hidden','true');resize.addEventListener('pointerdown',e=>startDrag(e,frame,index,'resize'));
    el.append(content,handle,resize);
    if(frame.type==='text'||frame.type==='table') requestAnimationFrame(()=> {if(el.isConnected && content.scrollHeight > content.clientHeight + 3 && content.clientHeight){el.classList.add('frame-overflow');el.setAttribute('aria-describedby',frameHelp+' frame-overflow-help');}});
    return el;
  }
  // Frame Positioning
  function startDrag(event,frame,index,mode) {
    event.preventDefault();event.stopPropagation();
    if(frame.locked)return;
    if(state.index!==index||!selectedIds().has(frame.id))selectFrame(frame.id,index);
    const picked=mode==='move'?selectedObjects():[frame];
    if(picked.some(f=>f.locked)||mode==='resize'&&(frame.groupId||selectedObjects().length>1))return;
    const origins=picked.map(f=>({frame:f,x:f.x,y:f.y,w:f.w,h:f.h}));
    const origin=origins.find(o=>o.frame===frame)||origins[0],scale=MM*state.zoom,startX=event.clientX,startY=event.clientY,target=event.target;
    let moved=false;target.setPointerCapture(event.pointerId);
    function move(e){
      let dx=(e.clientX-startX)/scale,dy=(e.clientY-startY)/scale;if(Math.abs(dx)+Math.abs(dy)>.3)moved=true;
      if(mode==='move'){
        if(state.snapColumns&&picked.length===1)dx=Units.snapX(origin.x+dx,frame.w,state.doc.paper,5/scale)-origin.x;
        const delta=Publication.translation(origins,state.doc.paper,dx,dy);
        for(const o of origins){o.frame.x=round(o.x+delta.dx);o.frame.y=round(o.y+delta.dy);}
      }else{frame.w=round(clamp(origin.w+dx,8,state.doc.paper.width-frame.x));frame.h=round(clamp(origin.h+dy,8,state.doc.paper.height-frame.y));}
      for(const f of picked){const host=[...document.querySelectorAll('.frame')].find(el=>el.dataset.frame===f.id);if(host)Object.assign(host.style,{left:f.x*scale+'px',top:f.y*scale+'px',width:f.w*scale+'px',height:f.h*scale+'px'});}showCoordinates(frame);
    }
    function end(e){
      for(const type of ['pointermove','pointerup','pointercancel','lostpointercapture'])target.removeEventListener(type,type==='pointermove'?move:end);
      state.moving=false;
      const next=picked.map(f=>({x:f.x,y:f.y,w:f.w,h:f.h}));
      origins.forEach(({frame:f,x,y,w,h})=>Object.assign(f,{x,y,w,h}));
      if(e.type!=='pointerup'||!moved){render();return;}
      try{mutate(()=>{picked.forEach((f,i)=>Object.assign(f,next[i]));if(frame.storyId){if(frameChain(frame.storyId)[0]?.frame.id!==frame.id)frame.manualFlow=true;reflowStory(frame.storyId);}});}catch(error){showError(error);}
    }
    state.moving=true;target.addEventListener('pointermove',move);for(const type of ['pointerup','pointercancel','lostpointercapture'])target.addEventListener(type,end);
  }

  const fontChoice = name => FONTS.includes(name) || (state.doc.fonts||[]).some(f=>f.id===name) ? name : FONTS[0];
  function populateFontPicker() {
    const picker=$('#frame-font');const old=picker.value;
    picker.replaceChildren();
    for(const [index,css] of FONTS.entries()){
      const opt=document.createElement('option');opt.value=css;opt.textContent=['Georgia','Times New Roman','Arial','Trebuchet MS','Courier New'][index];picker.append(opt);
    }
    for(const font of state.doc.fonts||[]){const opt=document.createElement('option');opt.value=font.id;opt.textContent=font.name+' (project)';picker.append(opt);}
    picker.value=fontChoice(old);
  }
  const installedFonts=new Map();
  function syncFontFaces() {
    const allowed=new Set();
    for(const font of (state.doc.fonts||[])){
      if(!/^font-[a-z0-9-]{1,70}$/i.test(font.id) || !/^data:font\/(?:ttf|otf|woff2?);base64,[A-Za-z0-9+/]+={0,2}$/.test(font.data))continue;
      allowed.add(font.id);
      const cached=installedFonts.get(font.id);
      if(cached?.data===font.data)continue;
      if(cached)document.fonts.delete(cached.face);
      const face=new FontFace(font.id,`url(\"${font.data}\")`);
      installedFonts.set(font.id,{data:font.data,face});
      face.load().then(()=>{
        if(installedFonts.get(font.id)?.face===face)document.fonts.add(face);
      }).catch(()=>{
        if(installedFonts.get(font.id)?.face===face)installedFonts.delete(font.id);
      });
    }
    for(const [id,cached] of installedFonts){
      if(!allowed.has(id)){document.fonts.delete(cached.face);installedFonts.delete(id);}
    }
  }
  function renderFontList() {
    const host=$('#project-font-list');host.replaceChildren();
    if(!(state.doc.fonts||[]).length){const empty=document.createElement('p');empty.className='empty-note';empty.textContent='No imported fonts in this project.';host.append(empty);return;}
    for(const font of state.doc.fonts){
      const row=document.createElement('div');row.className='project-font-row';row.setAttribute('role','listitem');
      const title=document.createElement('span');title.textContent=font.name;title.title=font.name;title.style.fontFamily=`"${font.id}"`;
      const remove=document.createElement('button');remove.type='button';remove.textContent='✕';remove.title='Remove '+font.name;remove.setAttribute('aria-label','Remove font '+font.name);
      remove.onclick=()=>mutate(()=>{
        state.doc.fonts=state.doc.fonts.filter(f=>f.id!==font.id);
        state.doc.pages.forEach(page=>page.frames.forEach(frame=>{if(frame.type==='text'&&frame.style?.font===font.id)frame.style.font=FONTS[0];}));
        for(const story of Object.values(state.doc.stories||{}))if(story.style?.font===font.id)story.style.font=FONTS[0];
        for(const style of state.doc.textStyles||[])if(style.style.font===font.id)style.style.font=FONTS[0];
      });
      row.append(title,remove);host.append(row);
    }
  }
  async function importFont() {
    if(!window.skoshPressAPI)return toast('Run Skosh Press in Electron to import fonts.');
    try {
      const file=await window.skoshPressAPI.importFont();if(!file)return;
      embedFont(file);
    } catch(error){showError(error);}
  }
  function embedFont(file){
      if((state.doc.fonts||[]).some(font=>font.data===file.data)){toast('This font is already embedded in the publication.');return;}
      if(!/^data:font\/(?:ttf|otf|woff2?);base64,[A-Za-z0-9+/]+={0,2}$/.test(file.data))throw Error('Unsupported font data.');
      const total=(state.doc.fonts||[]).reduce((sum,f)=>sum+Math.floor(f.data.length*3/4),0)+Math.floor(file.data.length*3/4);
      if(total>16*1024*1024)throw Error('Your project font library has reached its 16 MB limit.');
      if((state.doc.fonts||[]).length>=30)throw Error('A project can embed at most 30 fonts.');
      const id='font-'+uid().toLowerCase();
      mutate(()=>{if(!state.doc.fonts)state.doc.fonts=[];state.doc.fonts.push({id,name:file.name.slice(0,64),data:file.data});state.tab='fonts';});
      toast('Embedded font: '+file.name);
  }

  let quickStyles,collage;
  function renderInspector() {
    const docTab=state.tab==='document',fontTab=state.tab==='fonts';
    for(const name of ['object','document','fonts']){const tab=$('#tab-'+name);tab.classList.toggle('active',state.tab===name);tab.setAttribute('aria-selected',String(state.tab===name));tab.tabIndex=state.tab===name?0:-1;}
    $('#inspector-object').hidden=docTab||fontTab;$('#inspector-document').hidden=!docTab;$('#inspector-fonts').hidden=!fontTab;
    $('#inspector-context').textContent=fontTab?'LIBRARY':docTab?'PAPER':selectedFrame()?.type.toUpperCase()||'PAGE';
    if(fontTab){renderFontList();return;}
    if(docTab) {
      const p=state.doc.paper;$('#page-preset').value=p.preset;
      $('#page-width').value=displayed(p.width);$('#page-height').value=displayed(p.height);$('#page-margin').value=displayed(p.margin);
      $('#baseline-spacing').value=p.baseline||0;$('#page-columns').value=p.columns||1;$('#page-gutter').value=displayed(p.gutter??5);
      $('#measurement-units').value=measurement.unit;$('#custom-units-per-inch').value=measurement.perInch;$('#custom-unit-controls').hidden=measurement.unit!=='custom';
      populateMasterPicker();$('#page-label').value=currentPage().label||'';$('#section-title').value=currentPage().section?.title||'';$('#section-start').value=currentPage().section?.start||1;$('#page-move-before').disabled=state.index===0;$('#page-move-after').disabled=state.index===state.doc.pages.length-1;
      const meta=state.doc.metadata||{};
      for(const key of ['author','description','publisher','rights'])$('#metadata-'+key).value=meta[key]||'';
      const language=meta.language||'en';
      const languageSelect=$('#metadata-language');
      languageSelect.value=[...languageSelect.options].some(option=>option.value===language)?language:'other';
      $('#metadata-language-custom').hidden=languageSelect.value!=='other';$('#metadata-language-tag').value=language;
      $('#nudge-step').value=measurement.nudge;$('#show-guides').checked=state.guides;$('#show-columns').checked=state.showColumns;$('#snap-columns').checked=state.snapColumns;$('#show-rulers').checked=preferences.showRulers;
      for(const key of ['width','height'])rangeForUnit('#page-'+key,50,1000);
      rangeForUnit('#page-margin',0,Math.min(100,Math.min(p.width,p.height)/2-1));rangeForUnit('#page-gutter',0,25);
      return;
    }
    const f=selectedFrame();$('#no-selection').hidden=!!f;$('#frame-inspector').hidden=!f;if(!f)return;
    $('#frame-inspector').disabled=selectionLocked();
    $('#display-edit').hidden=!f.displayType||selectedObjects().length!==1;
    const picked=selectedObjects();$('#distribute-x').disabled=$('#distribute-y').disabled=picked.length<3||picked.some(f=>f.groupId);
    $('#alignment-target').disabled=picked.length<2||picked.some(f=>f.groupId);
    $('#frame-kind').textContent=f.type.toUpperCase()+' FRAME';
    renderObjectTools(f);
    $('#frame-label').value=f.label;$('#frame-note').value=f.note||'';for(const key of ['x','y','w','h'])$('#frame-'+key).value=displayed(f[key]);
    for(const key of ['x','y','w','h'])rangeForUnit('#frame-'+key,key==='w'||key==='h'?8:f.type==='image'?-25:0,1000);
    $('#add-continuation').disabled=!f.storyId;$('#text-inspector').hidden=f.type!=='text';$('#image-inspector').hidden=f.type!=='image';
    if(f.type==='text') {
      quickStyles?.refresh();const style=effectiveStyle(f);populateFontPicker();populateTextStylePicker();
      $('#text-style-select').value=f.styleId||'';
      $('#text-style-name').value=(state.doc.textStyles||[]).find(item=>item.id===f.styleId)?.name||'';
      $('#text-style-update').disabled=!f.styleId;$('#text-style-remove').disabled=!f.styleId;
      $('#frame-font').value=fontChoice(style.font);$('#frame-size').value=style.fontSize||11;$('#frame-leading').value=style.leading||1.45;
      $('#frame-align').value=style.align||'left';$('#frame-tracking').value=style.tracking??0;
      $('#frame-indent').value=style.indent??0;$('#frame-hyphenate').checked=style.hyphenate===true;$('#frame-word-spacing').value=style.wordSpacing??0;$('#frame-paragraph-gap').value=style.paragraphGap??.55;$('#frame-kerning').checked=style.kerning===true;$('#frame-pretty').checked=style.pretty===true;
    }
    else if(f.type==='image'){collage?.refresh(f);const d=window.SkoshPreflight.imageDimensions(f.src);$('#image-resolution').textContent=d?`${d.width} × ${d.height} px · ${Math.round((f.fit==='contain'?Math.max:Math.min)(d.width*25.4/f.w,d.height*25.4/f.h))} effective dpi`:'Image resolution unavailable';$('#image-fit').value=f.fit||'cover';$('#image-crop-x').value=f.cropX??50;$('#image-crop-y').value=f.cropY??50;$('#image-alt').value=f.alt||'';$('#image-decorative').checked=f.decorative===true;$('#image-alt').disabled=f.decorative===true;}
  }
  // Publishing Tools
  function renderObjectTools(f){
    $('#shape-inspector').hidden=f.type!=='shape';$('#table-inspector').hidden=f.type!=='table';$('#thread-inspector').hidden=f.type!=='text';$('#object-reading-order').value=f.readingOrder??'';
    if(f.type==='shape'){
      const a=Objects.appearance(state.doc,f);$('#shape-kind').value=f.shape;$('#shape-fill').value=a.fill;$('#shape-stroke').value=a.stroke;$('#shape-stroke-width').value=a.strokeWidth;$('#shape-opacity').value=a.opacity*100;$('#shape-rotation').value=a.rotation;$('#swatch-edit-color').value=a.fill;$('#style-edit-fill').value=a.fill;$('#style-edit-stroke').value=a.stroke;
      for(const key of ['fill','stroke']){const select=$('#shape-'+key+'-swatch');select.replaceChildren(new Option('Custom color',''));for(const c of state.doc.swatches||[])select.add(new Option(c.name,c.id));select.value=f[key+'Swatch']||'';}
      const select=$('#object-style-select');select.replaceChildren(new Option('Custom appearance',''));for(const style of state.doc.objectStyles||[])select.add(new Option(style.name,style.id));select.value=f.objectStyleId||'';$('#swatch-update').disabled=!f.fillSwatch;$('#object-style-update').disabled=!f.objectStyleId;
    }
    if(f.type==='table'){$('#table-size').value=f.tableSize;$('#table-header').checked=f.header;const a=Objects.tableAppearance(f);for(const key of ['text','header','body','alternate','border'])$('#table-'+key+'-color').value=a[key];$('#table-banded').checked=a.banded;$('#table-border-width').value=a.borderWidth;$('#table-padding').value=a.padding;$('#table-align').value=a.align;}
    if(f.type==='text'){
      const chain=f.storyId?frameChain(f.storyId):[],i=chain.findIndex(item=>item.frame.id===f.id),select=$('#thread-target');select.replaceChildren(new Option('Choose manuscript',''));for(const [id,story] of Object.entries(state.doc.stories||{}))if(id!==f.storyId)select.add(new Option(story.name,id));
      $('#thread-attach').disabled=!!f.storyId||!!f.groupId;$('#thread-detach').disabled=i<0;$('#thread-earlier').disabled=i<=0;$('#thread-later').disabled=i<0||i===chain.length-1;$('#thread-status').textContent=i<0?'Not connected to a manuscript.':`Frame ${i+1} of ${chain.length}. ${i>0?'Previous: page '+(chain[i-1].index+1)+'. ':''}${i<chain.length-1?'Next: page '+(chain[i+1].index+1)+'.':'End of thread.'}`;
    }
  }
  function editObject(fn,type){const f=selectedFrame();if(!f||selectionLocked()||(type&&f.type!==type))return;attempt(()=>mutate(()=>fn(f)));}
  let tableEditor;
  function openTable(){const f=selectedFrame();if(f?.type!=='table'||selectionLocked())return;tableEditor.open(f);}
  function bindPageObjectTools(){
    const change=(id,fn)=>$('#'+id).addEventListener('change',e=>fn(e.target));const click=(id,fn)=>$('#'+id).addEventListener('click',fn);
    tableEditor=window.SkoshTableEditor.create($('#table-dialog'),(target,draft)=>{
      if(target===null){if(currentPage().frames.length>=300)throw Error('A page can hold at most 300 objects.');addFrame('table',draft);return;}
      const f=selectedFrame();if(f?.type!=='table'||f.id!==target||selectionLocked())throw Error('The selected table is no longer editable.');
      if(JSON.stringify(f.rows)===JSON.stringify(draft.rows)&&JSON.stringify(f.merges||[])===JSON.stringify(draft.merges))return;
      mutate(()=>{f.rows=draft.rows;f.merges=draft.merges;});
    });
    click('shape-btn',()=>addFrame('shape'));click('table-btn',()=>{if(currentPage().frames.length>=300)return toast('A page can hold at most 300 objects.');tableEditor.open();});click('table-edit',openTable);
    change('table-header',el=>editObject(f=>{Objects.tableGrid({...f,header:el.checked});f.header=el.checked;},'table'));change('table-size',el=>editObject(f=>{f.tableSize=clamp(number(el.value,10),6,36);},'table'));
    for(const key of ['text','header','body','alternate','border'])change('table-'+key+'-color',el=>editObject(f=>{f.tableAppearance={...Objects.tableAppearance(f),[key]:el.value};},'table'));
    for(const [id,key,read] of [['table-banded','banded',el=>el.checked],['table-border-width','borderWidth',el=>clamp(number(el.value,.25),0,3)],['table-padding','padding',el=>clamp(number(el.value,.7),0,5)],['table-align','align',el=>el.value]])change(id,el=>editObject(f=>{f.tableAppearance={...Objects.tableAppearance(f),[key]:read(el)};},'table'));
    const mergeDialog=$('#table-merge-dialog'),mergeList=$('#table-merge-list'),mergeStatus=$('#table-merge-status');
    let mergeTarget=null;
    function mergeFrame(){const f=selectedFrame();return f?.type==='table'&&f.id===mergeTarget&&!selectionLocked()?f:null;}
    function refreshMerges(f){mergeList.replaceChildren();for(const [i,m] of (f.merges||[]).entries())mergeList.add(new Option(`Row ${m.row+1}, column ${m.col+1}: ${m.rows} × ${m.cols}`,String(i)));$('#table-merge-remove').disabled=!mergeList.options.length;if(mergeList.options.length)mergeList.selectedIndex=0;}
    click('table-merge-edit',()=>{const f=selectedFrame();if(f?.type!=='table'||selectionLocked())return;mergeTarget=f.id;mergeStatus.textContent='';for(const [id,max,val] of [['merge-row',f.rows.length,1],['merge-col',f.rows[0].length,1],['merge-rows',f.rows.length,1],['merge-cols',f.rows[0].length,Math.min(2,f.rows[0].length)]]){const el=$('#'+id);el.max=max;el.value=val;}refreshMerges(f);mergeDialog.showModal();$('#merge-row').focus();});
    click('table-merge-close',()=>mergeDialog.close());
    click('table-merge-add',()=>{const f=mergeFrame();if(!f)return;try{const value=id=>Number($('#'+id).value),m={row:value('merge-row')-1,col:value('merge-col')-1,rows:value('merge-rows'),cols:value('merge-cols')},merges=[...(f.merges||[]),m];Objects.tableGrid({...f,merges});mutate(()=>{f.merges=merges;});refreshMerges(f);mergeStatus.textContent='Cells merged.';}catch(error){mergeStatus.textContent=error.message;}});
    click('table-merge-remove',()=>{const f=mergeFrame();if(!f||mergeList.selectedIndex<0)return;const i=Number(mergeList.value);mutate(()=>{f.merges=f.merges.filter((_,n)=>n!==i);});refreshMerges(f);mergeStatus.textContent='Cells split.';});
    change('baseline-spacing',el=>mutate(()=>{state.doc.paper.baseline=clamp(number(el.value,0),0,30);}));change('object-reading-order',el=>editObject(f=>{if(el.value==='')delete f.readingOrder;else f.readingOrder=clamp(Math.round(number(el.value,0)),0,10000);}));
    change('shape-kind',el=>editObject(f=>{f.shape=Objects.kinds.includes(el.value)?el.value:'rectangle';},'shape'));
    for(const [id,key,read] of [['shape-fill','fill',el=>el.value],['shape-stroke','stroke',el=>el.value],['shape-stroke-width','strokeWidth',el=>clamp(number(el.value,.5),0,20)],['shape-opacity','opacity',el=>clamp(number(el.value,100),0,100)/100],['shape-rotation','rotation',el=>clamp(number(el.value,0),-180,180)]])change(id,el=>editObject(f=>{f.appearance=Objects.appearance(state.doc,f);delete f.objectStyleId;if(['fill','stroke'].includes(key))delete f[key+'Swatch'];f.appearance[key]=read(el);},'shape'));
    for(const key of ['fill','stroke'])change('shape-'+key+'-swatch',el=>editObject(f=>{f.appearance=Objects.appearance(state.doc,f);if(el.value)f[key+'Swatch']=el.value;else delete f[key+'Swatch'];},'shape'));
    click('swatch-add',()=>editObject(f=>{const name=$('#swatch-name').value.trim().slice(0,64);if(!name)throw Error('Enter a swatch name.');const rows=state.doc.swatches??=[];if(rows.length>=100)throw Error('Swatch limit reached.');const id='swatch-'+uid();rows.push({id,name,color:Objects.appearance(state.doc,f).fill});f.fillSwatch=id;},'shape'));
    click('swatch-update',()=>editObject(f=>{const c=state.doc.swatches?.find(s=>s.id===f.fillSwatch);if(c){const name=$('#swatch-name').value.trim().slice(0,64);if(name)c.name=name;c.color=$('#swatch-edit-color').value;}},'shape'));
    change('object-style-select',el=>editObject(f=>{f.appearance=Objects.appearance(state.doc,f);if(el.value)f.objectStyleId=el.value;else delete f.objectStyleId;},'shape'));
    click('object-style-add',()=>editObject(f=>{const name=$('#object-style-name').value.trim().slice(0,64);if(!name)throw Error('Enter a style name.');const rows=state.doc.objectStyles??=[];if(rows.length>=100)throw Error('Object style limit reached.');const id='object-'+uid();rows.push({id,name,style:Objects.appearance(state.doc,f)});f.objectStyleId=id;},'shape'));
    click('object-style-update',()=>editObject(f=>{const style=state.doc.objectStyles?.find(s=>s.id===f.objectStyleId);if(style){const name=$('#object-style-name').value.trim().slice(0,64);if(name)style.name=name;style.style={...Objects.appearance(state.doc,f),fill:$('#style-edit-fill').value,stroke:$('#style-edit-stroke').value};}},'shape'));
    click('thread-attach',()=>editObject(f=>{const id=$('#thread-target').value,chain=frameChain(id);if(!state.doc.stories?.[id]||f.storyId||f.groupId)throw Error('Choose an existing thread and an ungrouped frame.');if(f.html.replace(/<[^>]*>/g,'').trim()&&!confirm('Replace this frame’s text with the linked manuscript?'))return;f.storyId=id;f.manualFlow=true;Objects.orderThread([...chain,{frame:f}]);reflowStory(id);},'text'));
    for(const [id,delta] of [['thread-earlier',-1],['thread-later',1]])click(id,()=>editObject(f=>{if(!f.storyId)return;const chain=frameChain(f.storyId),i=chain.findIndex(item=>item.frame.id===f.id),j=i+delta;if(j<0||j>=chain.length)return;[chain[i],chain[j]]=[chain[j],chain[i]];Objects.orderThread(chain);reflowStory(f.storyId);},'text'));
    click('thread-detach',()=>editObject(f=>{if(!f.storyId||!confirm('Detach this frame? The manuscript will be retained and reflowed into its remaining frames.'))return;const id=f.storyId;delete f.storyId;delete f.manualFlow;delete f.flowOrder;f.html='';if(frameChain(id).length)reflowStory(id);else toast('Manuscript retained without a frame. Reattach it using the Manuscript Thread selector.');},'text'));
    click('image-replace',async()=>{const f=selectedFrame(),doc=state.doc;if(f?.type!=='image'||selectionLocked())return;try{const image=await window.skoshPressAPI?.importImage();if(image&&state.doc===doc&&doc.pages.some(p=>p.frames.includes(f))&&!f.locked)mutate(()=>{f.src=image.src;delete f.displayType;});}catch(error){showError(error);}});
  }
  function populateTextStylePicker(){
    const select=$('#text-style-select');select.replaceChildren(new Option('Unlinked formatting',''));
    for(const item of state.doc.textStyles||[])select.add(new Option(item.name,item.id));
  }
  function applyTextStyle(id){
    const f=selectedFrame();if(!f||f.type!=='text')return;
    mutate(()=>{const style=(state.doc.textStyles||[]).find(item=>item.id===id);
      if(style){f.styleId=id;f.style=clone(style.style);}else{f.style=effectiveStyle(f);delete f.styleId;}
      if(f.storyId){const story=state.doc.stories[f.storyId];if(story){story.style=clone(f.style);if(style)story.styleId=id;else delete story.styleId;}reflowStory(f.storyId);}
    });
  }
  function createTextStyle(){
    const f=selectedFrame();if(!f||f.type!=='text')return;
    if((state.doc.textStyles||[]).length>=60)return toast('Maximum 60 named text styles.');
    const name=$('#text-style-name').value.trim().slice(0,64)||'Custom style';
    const style=clone(effectiveStyle(f)),id='style-'+uid().toLowerCase();
    mutate(()=>{state.doc.textStyles ||= [];state.doc.textStyles.push({id,name,style});f.styleId=id;f.style=clone(style);
      if(f.storyId){const story=state.doc.stories[f.storyId];if(story){story.style=clone(style);story.styleId=id;}reflowStory(f.storyId);}
    });toast(`Created and linked style “${name}”.`);
  }
  function updateTextStyle(){
    const f=selectedFrame(),style=f&&(state.doc.textStyles||[]).find(item=>item.id===f.styleId);
    if(!style)return;
    const name=$('#text-style-name').value.trim().slice(0,64)||style.name;
    const settings={...SkoshTypesetting.settings(effectiveStyle(f)),font:$('#frame-font').value,fontSize:clamp(number($('#frame-size').value,11),6,150),leading:clamp(number($('#frame-leading').value,1.45),.8,3),align:$('#frame-align').value,
      tracking:clamp(number($('#frame-tracking').value,0),-3,12),indent:clamp(number($('#frame-indent').value,0),0,40),hyphenate:$('#frame-hyphenate').checked,wordSpacing:clamp(number($('#frame-word-spacing').value,0),-2,8),paragraphGap:clamp(number($('#frame-paragraph-gap').value,.55),0,2),kerning:$('#frame-kerning').checked,pretty:$('#frame-pretty').checked};
    mutate(()=>{style.name=name;style.style=settings;
      for(const [id,story] of Object.entries(state.doc.stories||{}))if(story.styleId===style.id || frameChain(id)[0]?.frame.styleId===style.id)reflowStory(id);
    });toast('Updated '+name+' across linked frames.');
  }
  function deleteTextStyle(){
    const f=selectedFrame(),id=f?.styleId;
    if(!id)return;
    mutate(()=>{
      for(const page of state.doc.pages)for(const frame of page.frames)if(frame.styleId===id){frame.style=clone(effectiveStyle(frame));delete frame.styleId;}
      for(const story of Object.values(state.doc.stories||{}))if(story.styleId===id){story.style=clone(Layout.effective(state.doc,story));delete story.styleId;}
      state.doc.textStyles=state.doc.textStyles.filter(item=>item.id!==id);
    });toast('Style removed. Text formatting kept.');
  }
  function populateMasterPicker(){
    const select=$('#page-master-select');select.replaceChildren(new Option('No parent page',''));
    for(const item of state.doc.masters||[])select.add(new Option(item.name,item.id));
    select.value=currentPage().masterId||'';
    const bulk=$('#parent-bulk-select'),previous=bulk.value;bulk.replaceChildren(new Option('No parent page',''));for(const item of state.doc.masters||[])bulk.add(new Option(item.name,item.id));bulk.value=[...bulk.options].some(o=>o.value===previous)?previous:'';
    for(const id of ['parent-range-start','parent-range-end'])$('#'+id).max=state.doc.pages.length;
  }
  // Frame Placement
  function framePlacement(width,height){
    const paper=state.doc.paper;
    const margin=Math.max(0,paper.margin);
    const bottom=paper.height-margin;
    const horizontal=frame=>frame.x<margin+width+3&&frame.x+frame.w>margin-3;
    const occupied=currentPage().frames.filter(horizontal).map(frame=>({start:clamp(frame.y-3,margin,bottom),end:clamp(frame.y+frame.h+3,margin,bottom)})).sort((a,b)=>a.start-b.start);
    const gaps=[];let cursor=margin;
    for(const area of occupied){if(area.start>cursor)gaps.push({start:cursor,end:area.start});cursor=Math.max(cursor,area.end);}
    if(cursor<bottom)gaps.push({start:cursor,end:bottom});
    const desired=gaps.find(gap=>gap.end-gap.start>=height);
    const largest=[...gaps].sort((a,b)=>(b.end-b.start)-(a.end-a.start))[0];
    const gap=desired||largest;
    if(gap&&gap.end-gap.start>=Math.min(24,height))return {x:margin,y:round(gap.start),w:width,h:round(Math.min(height,gap.end-gap.start))};
    return {x:margin,y:round(clamp(margin+currentPage().frames.length*9,0,paper.height-height)),w:width,h:height};
  }
  function addFrame(kind, options={}) {
    if(currentPage().frames.length>=300)return toast('A page can hold at most 300 objects.');
    const paper=state.doc.paper;let f;
    const geometry=kind==='text'?framePlacement(Math.max(30,paper.width-paper.margin*2),Math.min(48,paper.height-paper.margin*2)):framePlacement(Math.min(85,paper.width-paper.margin*2),Math.min(80,paper.height-paper.margin*2));
    if(kind==='text') f=textFrame('<p>Double-click to edit your text.</p>',geometry.x,geometry.y,geometry.w,geometry.h,'Text '+(currentPage().frames.filter(f=>f.type==='text').length+1));
    else if(kind==='shape')f={id:uid(),type:'shape',label:'Shape',shape:'rectangle',appearance:Objects.defaults(),...geometry};
    else if(kind==='table')f={id:uid(),type:'table',label:'Table',...window.SkoshTableEditor.blank(),...options,tableSize:10,...geometry};
    else f={id:uid(),type:'image',label:(options.name||'Image').slice(0,200),src:options.src,fit:'cover',alt:(options.alt||'').slice(0,500),decorative:!!options.decorative,...geometry};
    mutate(()=>{currentPage().frames.push(f);state.selected=f.id;});toast(kind==='text'?'Text frame added. Double-click to edit.':kind==='image'?'Image placed. Drag its label to move.':kind+' added. Edit its properties in the Object inspector.');
  }
  function addPage() {if(state.doc.pages.length>=700)return toast('Publication exceeds the 700-page limit.');mutate(()=>{const page=newPage();if(currentPage().masterId)page.masterId=currentPage().masterId;state.doc.pages.splice(state.index+1,0,page);state.index++;state.selected=null;});toast(`Page ${state.index+1} added.`);}
  function duplicateFrame(){
    const picked=selectedObjects();if(!picked.length||selectionLocked())return;
    if(currentPage().frames.length+picked.length>300)return toast('A page can hold at most 300 objects.');
    const delta=Publication.translation(picked,state.doc.paper,5,5),groups=new Map();
    const copies=picked.map(f=>{const copy=clone(f);copy.id=uid();copy.label=(copy.label+' copy').slice(0,200);delete copy.storyId;delete copy.manualFlow;delete copy.flowOrder;delete copy.readingOrder;delete copy.locked;if(f.groupId){if(!groups.has(f.groupId))groups.set(f.groupId,'group-'+uid());copy.groupId=groups.get(f.groupId);}copy.x=round(f.x+delta.dx);copy.y=round(f.y+delta.dy);return copy;});
    mutate(()=>{currentPage().frames.push(...copies);state.selected=copies[0].id;extraSelection=copies.slice(1).map(f=>f.id);});
  }
  function deleteFrame(){const picked=selectedObjects();if(!picked.length||selectionLocked())return;const ids=new Set(picked.map(f=>f.id));mutate(()=>{const stories=new Set(picked.map(f=>f.storyId).filter(Boolean));currentPage().frames=currentPage().frames.filter(v=>!ids.has(v.id));state.selected=null;for(const id of stories)if(frameChain(id).length)reflowStory(id);else toast('Manuscript retained without a frame. Reattach it using the Manuscript Thread selector.');});}
  function frameChange(prop,value){const f=selectedFrame();if(!f||selectionLocked())return;if(selectedObjects().length>1&&['w','h'].includes(prop))return toast('Ungroup objects before resizing.');if(['x','y'].includes(prop)&&selectedObjects().length>1){const picked=selectedObjects(),delta=Publication.translation(picked,state.doc.paper,prop==='x'?value-f.x:0,prop==='y'?value-f.y:0);mutate(()=>{for(const item of picked){item.x=round(item.x+delta.dx);item.y=round(item.y+delta.dy);}});return;}mutate(()=>{const bleed=f.type==='image'?25:0,maxX=state.doc.paper.width+bleed,maxY=state.doc.paper.height+bleed;f[prop]=prop==='w'?round(clamp(value,8,Math.min(1000,maxX-f.x))):prop==='h'?round(clamp(value,8,Math.min(1000,maxY-f.y))):prop==='x'?round(clamp(value,-bleed,Math.min(1000,maxX-f.w))):round(clamp(value,-bleed,Math.min(1000,maxY-f.h)));if(f.storyId){if(frameChain(f.storyId)[0]?.frame.id!==f.id)f.manualFlow=true;reflowStory(f.storyId);}});}
  function styleChange(key,value){return styleChanges({[key]:value});}
  function styleChanges(settings){const f=selectedFrame();if(!f||f.type!=='text'||selectionLocked())return;
    mutate(()=>{
      const linked=(state.doc.textStyles||[]).find(item=>item.id===f.styleId);
      if(linked){
        Object.assign(linked.style,settings);
        for(const [id,story] of Object.entries(state.doc.stories||{})){
          if(story.styleId===linked.id || frameChain(id)[0]?.frame.styleId===linked.id)reflowStory(id);
        }
      }else{
        f.style={...effectiveStyle(f),...settings};
        if(f.storyId){const story=state.doc.stories[f.storyId];if(story){story.style=clone(f.style);delete story.styleId;}reflowStory(f.storyId);}
      }
    });
  }
  // Layout Commands
  function alignSelectedFrame(direction){
    const picked=selectedObjects();if(!picked.length||selectionLocked())return;
    const relative=$('#alignment-target').value==='selection'&&!picked.some(f=>f.groupId);
    mutate(()=>{Publication.align(picked,state.doc.paper,direction,relative);for(const id of new Set(picked.map(f=>f.storyId).filter(Boolean))){for(const f of picked)if(f.storyId===id&&frameChain(id)[0]?.frame.id!==f.id)f.manualFlow=true;reflowStory(id);}});toast('Selection aligned '+direction+'.');
  }
  function reorderPage(source,target){
    if(source===target||target<0||target>=state.doc.pages.length)return;
    if(!Publication.canMovePage(state.doc,source,target)){toast('Reordering across linked manuscript pages is not supported. Move unlinked pages within their section.');return;}
    mutate(()=>{const [page]=state.doc.pages.splice(source,1);state.doc.pages.splice(target,0,page);state.index=target;state.selected=null;});
    announceSelection(`Moved page to position ${state.index+1} of ${state.doc.pages.length}`);
  }
  function moveCurrentPage(delta){reorderPage(state.index,state.index+delta);}
  function savePathName(path) {return path?.split(/[\\/]/).pop()||'';}
  async function importManuscript() {
    if(!window.skoshPressAPI){toast('Run with Electron to import manuscripts.');return;}
    try{const result=await window.skoshPressAPI.importManuscript();if(!result)return;const html=sanitizeHtml(result.html);if(!html.trim()){toast('The selected manuscript contains no readable text.');return;}
      mutate(()=>{
        let targetIndex=state.index;if(currentPage().frames.length) {state.doc.pages.splice(targetIndex+1,0,newPage());targetIndex++;}
        const storyId=uid(),p=state.doc.paper;
        const name=String(result.name||'Imported manuscript').slice(0,200);
        const initial={ id:uid(),type:'text',label:name,html:'',style:defaultStyle(),storyId,x:p.margin,y:p.margin,w:p.width-p.margin*2,h:p.height-p.margin*2 };
        state.doc.pages[targetIndex].frames.push(initial);
        state.doc.stories[storyId]={id:storyId,name,html,...(result.notes?.length?{notes:Book.validateNotes(result.notes)}:{}),style:clone(initial.style),geometry:{x:initial.x,y:initial.y,w:initial.w,h:initial.h}};
        reflowStory(storyId);state.index=targetIndex;state.selected=state.doc.pages[targetIndex].frames[0]?.id||null;
      });toast(`Imported “${result.name}” and flowed into pages.`);
    }catch(e){showError(e);}
  }



  function splitRichHtml(html,style,widthMm,heightMm,config={}){
    const source=document.createElement('div');source.innerHTML=sanitizeHtml(html);
    const walker=document.createTreeWalker(source,NodeFilter.SHOW_TEXT),nodes=[],blocks=[];
    let pos=0;while(walker.nextNode()){const node=walker.currentNode;nodes.push({node,start:pos,end:pos+node.length});pos+=node.length;}
    if(!pos)return [source.innerHTML];
    const resolvedStyles=SkoshCompositionStyles.resolve(config.compositionStyles??state.doc.compositionStyles);
    let offset=0;for(const node of source.childNodes){const end=offset+node.textContent.length;const item=resolvedStyles.get(node.getAttribute?.('data-paragraph-style'));blocks.push({start:offset,end,tag:node.nodeName,keepNext:item?.kind==='paragraph'&&item.values.keepNext==='yes'});offset=end;}
    const plain=source.textContent,paragraphEnds=Layout.blockBreaks(source);
    const openingRanges=window.SkoshChapters.protect(source,blocks,config.opening);
    const protectedRanges=[];
    for(const item of nodes)if(item.node.parentElement.closest('sup'))protectedRanges.push(item);
    const tester=document.createElement('div');tester.className='frame-text';tester.setAttribute('aria-hidden','true');
    Object.assign(tester.style,{position:'fixed',top:'-20000px',left:'-20000px',height:'auto',overflow:'visible',display:'flow-root',padding:'0',margin:'0',visibility:'hidden'});
    Object.assign(tester.style,styleProperties(style));applyParagraphGap(tester,style);tester.lang=state.doc.metadata?.language||'en';document.body.append(tester);
    function point(n,start){const item=nodes.find(item=>start?n<item.end:n<=item.end)||nodes.at(-1);return [item.node,clamp(n-item.start,0,item.node.length)];}
    function fragmentHtml(start,end){
      if(start===0&&end===pos)return source.innerHTML;
      const range=document.createRange();range.setStart(...point(start,true));range.setEnd(...point(end,false));
      let fragment=range.cloneContents(),ancestor=range.commonAncestorContainer;
      if(ancestor.nodeType===Node.TEXT_NODE)ancestor=ancestor.parentElement;
      while(ancestor&&ancestor!==source){const wrapper=ancestor.cloneNode(false);wrapper.append(fragment);fragment=wrapper;ancestor=ancestor.parentElement;}
      const buffer=document.createElement('div');buffer.append(fragment);return buffer.innerHTML;
    }
    function chunk(start,end){let html=fragmentHtml(start,end);if(end<pos&&plain[end-1]==='\u00ad'){const el=document.createElement('div');el.innerHTML=html;const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);let last;while(walker.nextNode())last=walker.currentNode;if(last?.data.endsWith('\u00ad'))last.data=last.data.slice(0,-1)+'‐';html=el.innerHTML;}return Book.withNotes(html,config.notes);}
    let currentShapes=[];
    function fits(start,end,height){const html=chunk(start,end),parts=config.bottomNotes?Book.splitNotes(html,config.notes):{body:html,notes:''};setComposition(tester,{...parts,shapes:currentShapes},MM);SkoshEditorCompositionStyles.paint(tester,config.compositionStyles??state.doc.compositionStyles);chapters.paint(tester,config.opening,start===0,state.doc.publicationTheme);return tester.scrollHeight<=height*MM+1;}
    function safeBreak(start,end){
      const inside=protectedRanges.find(r=>r.start<end&&end<r.end);
      if(inside)return inside.start>start?inside.start:inside.end;
      if(end<pos&&/[\uD800-\uDBFF]/.test(plain[end-1]))end--;
      while(end>start&&end<pos&&(/^[\p{M}\u200d]/u.test(plain.slice(end))||plain[end-1]==='\u200d')){end--;if(/[\uD800-\uDBFF]/.test(plain[end-1]))end--;}
      return end;
    }
    const parts=[];let start=0;
    try{
      while(start<pos&&parts.length<450){
        const slot=config.slot?.(parts.length)||{w:widthMm,h:heightMm};
        tester.style.width=slot.w*MM+'px';currentShapes=slot.shapes||[];
        const chapter=config.chapterBreaks?blocks.find(b=>b.tag==='H1'&&b.start>start&&plain.slice(start,b.start).trim()):null;
        const limit=chapter?.start??pos;
        let hi=Math.min(limit,start+256),best=start;
        while(fits(start,hi,slot.h)){best=hi;if(hi===limit)break;hi=Math.min(limit,start+(hi-start)*2);}
        let lo=best+1;
        while(lo<=hi&&best<limit){const mid=Math.floor((lo+hi)/2);if(fits(start,mid,slot.h)){best=mid;lo=mid+1;}else hi=mid-1;}
        if(best<limit){
          best=Layout.preferredBreak(start,best,paragraphEnds,plain);
          const block=blocks.find(b=>b.start<best&&b.end>best);
          if(block&&config.widows>1&&block.end>best){
            const lineHeight=parseFloat(tester.style.fontSize)*parseFloat(tester.style.lineHeight);
            const lines=(a,b)=>{tester.innerHTML=fragmentHtml(a,b);SkoshEditorCompositionStyles.paint(tester,config.compositionStyles??state.doc.compositionStyles);const el=tester.firstElementChild;return Math.max(1,Math.round((el?.getBoundingClientRect().height||tester.scrollHeight)/lineHeight));};
            if(block.start>start&&lines(block.start,best)<config.widows)best=block.start;
            else if(lines(best,block.end)<config.widows){
              let cut=best;for(let n=0;n<160&&cut>Math.max(start,block.start)+1;n++){
                cut--;if(/\s/.test(plain[cut-1]||'')&&lines(cut,block.end)>=config.widows){if(lines(Math.max(start,block.start),cut)>=config.widows)best=cut;break;}
              }
            }
          }
          const trailing=blocks.find(b=>/^H[123]$/.test(b.tag)&&b.start>start&&b.start<best&&b.end>=best);
          if(trailing)best=trailing.start;
          best=SkoshCompositionStyles.keepBreak(blocks,start,best);
        }
        best=window.SkoshChapters.keep(openingRanges,start,safeBreak(start,best));
        if(best<=start||!fits(start,best,slot.h))throw Error('A manuscript passage or footnote does not fit its text frame. Enlarge the frame or shorten the note.');
        parts.push(chunk(start,best));start=best;
      }
      if(start<pos)throw Error('Manuscript exceeds the 450-page automatic-flow limit.');
      return parts;
    }finally{tester.remove();}
  }
  const SkoshStoryFlow=window.SkoshStoryFlow;
  function frameChain(id){return SkoshStoryFlow.frameChain(state.doc,id);}
  function paginateStory(doc,id){
    const story=doc.stories[id],chain=SkoshStoryFlow.frameChain(doc,id),master=chain[0].frame,config=Book.options(story);
    return splitRichHtml(story.html,Layout.effective(doc,{style:story.style||master.style,styleId:story.styleId||master.styleId}),master.w,master.h,{...config,opening:Themes.opening(story,doc.publicationTheme),compositionStyles:doc.compositionStyles,notes:story.notes,slot:i=>{
      const geometry=SkoshStoryFlow.geometry(master,chain[i]);
      const images=chain[i]?Publication.visibleFrames(doc,chain[i].page):[],local=config.wrapImages&&config.localWrap&&!config.bottomNotes;
      const inset=config.wrapImages&&!local?Book.wrapInsets(geometry,images):{left:0,right:0};
      return {w:Math.max(1,geometry.w-inset.left-inset.right),h:geometry.h,shapes:local?Book.wrapShapes(geometry,images,3,config.contourWrap):[]};
    }});
  }
  function reflowStory(id){
    const story=state.doc.stories[id];if(!story||!frameChain(id).length)return;
    const active=currentPage(),selected=state.selected;
    if(Book.options(story).bottomNotes){
      for(const {page,frame} of frameChain(id)){
        const bottom=state.doc.paper.height-state.doc.paper.margin,next=bottom-frame.y;
        if(next<8)throw Error('The linked frame begins too close to the bottom margin.');
        if(next>frame.h&&Publication.visibleFrames(state.doc,page).some(f=>f!==frame&&f.type==='text'&&f.x<frame.x+frame.w&&f.x+f.w>frame.x&&f.y<bottom&&f.y+f.h>frame.y+frame.h))throw Error('Page-bottom notes would extend into another text frame. Move the other text first.');
        frame.h=next;
      }
    }
    SkoshStoryFlow.reflow(state.doc,id,paginateStory(state.doc,id),uid);
    const index=state.doc.pages.indexOf(active);state.index=index<0?clamp(state.index,0,state.doc.pages.length-1):index;
    if(selected&&!currentPage().frames.some(f=>f.id===selected))state.selected=null;
  }
  function readFlowOptions(){return {widows:Number($('#story-widows').value),chapterBreaks:$('#story-chapters').checked,wrapImages:$('#story-wrap').checked,bottomNotes:$('#story-bottom-notes').checked,localWrap:$('#story-local-wrap').checked,contourWrap:$('#story-contour').checked,...(chapterEditor.value()?{opening:chapterEditor.value()}:{})};}
  function addContinuation(){
    const f=selectedFrame();if(!f?.storyId)return toast('Select a linked manuscript frame first.');
    try{mutate(()=>{
      const chain=frameChain(f.storyId),last=chain.at(-1),page=newPage();
      if(state.doc.pages.length>=700)throw Error('Publication exceeds the 700-page limit.');
      if(last.page.masterId)page.masterId=last.page.masterId;
      const next={...clone(f),id:uid(),html:'',manualFlow:true};delete next.readingOrder;delete next.flowOrder;if(chain.some(item=>item.frame.flowOrder!==undefined))Objects.orderThread([...chain,{frame:next}]);page.frames.push(next);state.doc.pages.splice(last.index+1,0,page);
      reflowStory(f.storyId);state.index=state.doc.pages.indexOf(page);state.selected=next.id;
    });}catch(error){showError(error);}
  }
  function contentsEntries(pages){
    const entries=[];
    pages.forEach((page,index)=>{
      if(page.indexPage)return;
      if(page.section)entries.push({title:page.section.title,index,level:1});
      for(const frame of Publication.visibleFrames(state.doc,page))if(frame.type==='text'){
        const el=document.createElement('div');el.innerHTML=sanitizeHtml(frame.html);
        for(const heading of el.querySelectorAll('h1,h2,h3')){const title=heading.textContent.trim().slice(0,300);if(title&&!(page.section?.title===title))entries.push({title,index,level:Number(heading.tagName[1])});}
      }
    });return entries;
  }
  function generateContents(){
    try{mutate(()=>{
      const old=state.doc.pages.filter(p=>p.contents),pages=state.doc.pages.filter(p=>!p.contents),entries=contentsEntries(pages),p=state.doc.paper;
      if(!entries.length)throw Error('Add chapter headings or named sections before generating contents.');
      const firstStory=pages.findIndex(page=>page.frames.some(f=>f.storyId)||page.section);
      const at=old.length?Math.min(state.doc.pages.indexOf(old[0]),pages.length):firstStory===0?0:Math.min(1,pages.length);
      const style=defaultStyle(),w=p.width-p.margin*2,h=p.height-p.margin*2;
      let count=old.length||1,parts=[];
      for(let i=0;i<8;i++){
        const html='<h1>Contents</h1>'+entries.map(e=>`<p>${e.level>1?'&nbsp;'.repeat((e.level-1)*3):''}${safe(e.title)} · ${e.index+1+(e.index>=at?count:0)}</p>`).join('');
        parts=splitRichHtml(html,style,w,h);if(parts.length===count)break;count=parts.length;
        if(i===7)throw Error('Contents pagination did not settle.');
      }
      if(pages.length+parts.length>700)throw Error('Contents exceeds the publication page limit.');
      const generated=parts.map((html,i)=>({id:old[i]?.id||uid(),label:i?'Contents (continued)':'Contents',contents:true,frames:[{...textFrame(html,p.margin,p.margin,w,h,'Generated contents'),id:old[i]?.frames[0]?.id||uid()}]}));
      state.doc.pages=[...pages.slice(0,at),...generated,...pages.slice(at)];state.index=at;state.selected=null;
    });toast('Contents generated from visible headings and sections. Refresh after editing the book.');}catch(error){showError(error);}
  }
  function generateIndex(){
    try{mutate(()=>{
      const terms=$('#book-index-terms').value.split(/\r?\n/).filter(t=>t.trim());if(!terms.length)throw Error('Enter one or more index terms.');
      const old=state.doc.pages.filter(p=>p.indexPage),pages=state.doc.pages.filter(p=>!p.indexPage),p=state.doc.paper;
      const folios=pages.map((_,i)=>Book.sectionAt({pages},i).folio),counts=new Map();for(const n of folios)counts.set(n,(counts.get(n)||0)+1);
      state.doc.indexTerms=terms.map(t=>t.trim());
      const entries=Book.indexEntries(pages.map((page,i)=>({folio:counts.get(folios[i])>1?`${folios[i]} (p. ${i+1})`:folios[i],text:Publication.visibleFrames(state.doc,page).filter(f=>f.type==='text'&&!page.contents).map(f=>{const el=document.createElement('div');el.innerHTML=sanitizeHtml(f.html.replace(/<\/(p|h[1-3]|li|div)>/gi,' </$1>'));return el.textContent;}).join(' ')})),terms,state.doc.metadata?.language);
      const found=entries.filter(e=>e.pages.length);if(!found.length)throw Error('No index terms found in visible publication text.');
      const w=p.width-2*p.margin,h=p.height-2*p.margin,html='<h1>Index</h1>'+found.map(e=>`<p>${safe(e.label)} · ${[...new Set(e.pages)].join(', ')}</p>`).join('');
      const parts=splitRichHtml(html,defaultStyle(),w,h);if(pages.length+parts.length>700)throw Error('Index exceeds the publication page limit.');
      const generated=parts.map((html,i)=>({id:old[i]?.id||uid(),label:i?'Index (continued)':'Index',indexPage:true,frames:[{...textFrame(html,p.margin,p.margin,w,h,'Generated index'),id:old[i]?.frames[0]?.id||uid()}]}));
      state.doc.pages=[...pages,...generated];state.index=pages.length;state.selected=null;
    });toast('Index generated from visible text. Refresh after editing the book.');}catch(error){showError(error);}
  }
  // Canonical Editing
  let chapterEditor;
  let editingStoryId=null;
  let editingStoryDirtyBefore=false;
  let editingStoryCommitted=false;
  function openStoryEditor(id) {
    const story=state.doc.stories[id];if(!story)return;
    const dialog=$('#story-dialog');if(dialog.open)return;
    editingStoryId=id;editingStoryCommitted=false;editingStoryDirtyBefore=state.dirty;
    $('#story-editor-name').textContent=story.name||'Linked manuscript';
    const editor=$('#story-editable');editor.innerHTML=sanitizeHtml(story.html);SkoshEditorCompositionStyles.paint(editor,state.doc.compositionStyles);
    const flow=Book.options(story);chapterEditor.reset(flow.opening);$('#story-widows').value=flow.widows;$('#story-chapters').checked=flow.chapterBreaks;$('#story-wrap').checked=flow.wrapImages;$('#story-bottom-notes').checked=flow.bottomNotes;$('#story-local-wrap').checked=flow.localWrap;$('#story-contour').checked=flow.contourWrap;syncContourControl();$('#story-notes').value=(story.notes||[]).map(n=>`${n.number}: ${n.text}`).join('\n');
    editor.spellcheck=preferences.spellcheck!==false;
    editor.lang=preferences.spellLanguage||'en-US';
    dialog.showModal();editor.focus();
  }
  function saveStoryEditor() {
    if(!editingStoryId)return true;
    const id=editingStoryId,story=state.doc.stories[id];
    if(!story)return false;
    const raw=$('#story-editable').innerHTML;
    if(raw.length>5_000_000){toast('Manuscript exceeds the 5 MB rich-text limit.');return false;}
    const html=sanitizeHtml(raw);
    try{
      const flow=readFlowOptions(),notes=Book.parseNotes($('#story-notes').value);
      if(html!==story.html||JSON.stringify(flow)!==JSON.stringify(Book.options(story))||JSON.stringify(notes)!==JSON.stringify(story.notes||[]))mutate(()=>{story.html=html;story.flow=flow;story.notes=notes;reflowStory(id);state.index=frameChain(id)[0].index;state.selected=frameChain(id)[0]?.frame.id||null;});
      else {state.dirty=editingStoryDirtyBefore;updateHeader();}
      editingStoryCommitted=true;$('#story-dialog').close();
      return true;
    }catch(error){showError(error);return false;}
  }
  function syncContourControl(){
    $('#story-contour').disabled=!$('#story-wrap').checked||!$('#story-local-wrap').checked||$('#story-bottom-notes').checked;
  }
  function bindStoryEditor() {
    chapterEditor=window.SkoshEditorChapters.bind({markDirty});
    for(const id of ['story-wrap','story-local-wrap','story-bottom-notes'])$('#'+id).addEventListener('change',syncContourControl);
    const dialog=$('#story-dialog');
    $('#story-editable').addEventListener('input',markDirty);
    for(const id of ['story-widows','story-chapters','story-wrap','story-bottom-notes','story-local-wrap','story-contour','story-notes'])$('#'+id).addEventListener('input',markDirty);
    $('#story-soft-hyphen').addEventListener('mousedown',e=>e.preventDefault());
    $('#story-soft-hyphen').addEventListener('click',()=>{const editor=$('#story-editable');editor.focus();const sel=window.getSelection();if(lastTextSelection&&editor.contains(lastTextSelection.commonAncestorContainer)){sel.removeAllRanges();sel.addRange(lastTextSelection);}document.execCommand('insertText',false,'\u00ad');markDirty();});
    $('#story-note-insert').addEventListener('mousedown',e=>e.preventDefault());
    $('#story-note-insert').addEventListener('click',()=>{const n=Number($('#story-note-number').value);if(!Number.isInteger(n)||n<1||n>9999)return toast('Enter a footnote number from 1 to 9999.');const editor=$('#story-editable');editor.focus();const sel=window.getSelection();if(lastTextSelection&&editor.contains(lastTextSelection.commonAncestorContainer)){sel.removeAllRanges();sel.addRange(lastTextSelection);}document.execCommand('insertHTML',false,`<sup>[${n}]</sup>`);markDirty();});
    $('#story-heading').addEventListener('change',e=>{const editor=$('#story-editable');editor.focus();const sel=window.getSelection();if(lastTextSelection&&editor.contains(lastTextSelection.commonAncestorContainer)){sel.removeAllRanges();sel.addRange(lastTextSelection);}document.execCommand('formatBlock',false,e.target.value);markDirty();});
    $('#story-save').addEventListener('click',saveStoryEditor);
    $('#story-cancel').addEventListener('click',()=>dialog.close());
    $('#story-cancel-button').addEventListener('click',()=>dialog.close());
    dialog.addEventListener('close',()=>{
      const committed=editingStoryCommitted;
      editingStoryId=null;editingStoryCommitted=false;chapterEditor.reset(undefined);
      if(!committed){
        state.dirty=editingStoryDirtyBefore;recoveryPaused=true;updateHeader();
        void clearRecovery().catch(showError).finally(()=>{recoveryPaused=false;if(state.dirty)scheduleRecovery();});
      }
    });
    for(const button of dialog.querySelectorAll('[data-story-command]')){
      button.addEventListener('mousedown',event=>event.preventDefault());
      button.addEventListener('click',()=>{
        $('#story-editable').focus();
        document.execCommand(button.dataset.storyCommand,false,null);
      });
    }
  }
  function flowSelectedFrame() {
    const f=selectedFrame();if(!f||f.type!=='text'||selectionLocked())return;if(f.groupId)return toast('Ungroup this frame before linking a manuscript.');
    mutate(()=>{if(!f.storyId){const id=uid();f.storyId=id;state.doc.stories[id]={id,name:f.label,html:f.html,style:clone(f.style),geometry:{x:f.x,y:f.y,w:f.w,h:f.h}};}
      const currentId=f.storyId;reflowStory(currentId);state.index=frameChain(currentId)[0].index;state.selected=frameChain(currentId)[0]?.frame.id||null;
    });toast('Text reflowed into linked page frames. Double-click to edit the whole manuscript.');
  }
  // Project Saving
  async function save(saveAs=false,compact=false) {
    if(saving||state.moving)return false;
    if(editingStoryId && !saveStoryEditor())return false;
    if(!window.skoshPressAPI){toast('Open Skosh Press with Electron to save files.');return false;}

    if(document.activeElement?.isContentEditable || ['INPUT','TEXTAREA'].includes(document.activeElement?.tagName))document.activeElement.blur();
    saving=true;recoveryPaused=true;
    try{
      await recovery.drain();
      const snapshot=history.capture(state.doc);
      const result=await window.skoshPressAPI.saveProject(window.SkoshEditorHistory.restore(snapshot),saveAs,compact);
      if(!result)return false;
      state.path=result.path;

      state.dirty=!window.SkoshEditorHistory.equal(history.capture(state.doc),snapshot);
      updateHeader();toast(`Saved ${savePathName(result.path)}`);if(result.recoveryWarning)notices.show(result.recoveryWarning,true);
      return !state.dirty;
    }catch(e){showError(e);return false;}finally{saving=false;recoveryPaused=false;if(state.dirty)scheduleRecovery();}
  }
  async function open() {
    if(saving||state.moving)return;
    if(!window.skoshPressAPI){toast('Open Skosh Press with Electron to open projects.');return;}
    if(state.dirty&&!confirm('Discard unsaved changes and open another project?'))return;
    saving=true;recoveryPaused=true;
    try{
      await recovery.drain();
      const result=await window.skoshPressAPI.openProject();if(!result)return;
      validateProject(result.project);if(!result.recoveryCleared)await clearRecovery();
      state.doc=result.project;$('#book-index-terms').value=(state.doc.indexTerms||[]).join('\n');state.path=result.path;state.dirty=false;state.undo=[];state.redo=[];state.index=0;state.selected=null;$('#doc-name').value=state.doc.name;render();
      toast(result.migrated?`Imported ${result.sourceName}; Save creates a new .skoshpress file.`:`Opened ${savePathName(result.path)}`);
    }catch(error){showError(error);}finally{saving=false;recoveryPaused=false;if(state.dirty)scheduleRecovery();}
  }
  function validateProject(doc) {
    if(!doc||doc.format!=='skosh-press-1'||!Array.isArray(doc.pages)||doc.pages.length<1||doc.pages.length>700||!doc.paper||doc.paper.width<50||doc.paper.width>1000||doc.paper.height<50||doc.paper.height>1000)throw Error('Invalid or unsupported Skosh Press project.');
    if(doc.publicationTheme!==undefined)Themes.validate(doc.publicationTheme);
    Objects.validate(doc);Publication.validate(doc);Book.validate(doc);SkoshCompositionStyles.validate(doc);
    doc.stories=doc.stories && typeof doc.stories==='object'?doc.stories:{};doc.fonts=Array.isArray(doc.fonts)?doc.fonts:[];doc.metadata=doc.metadata && typeof doc.metadata==='object' && !Array.isArray(doc.metadata)?doc.metadata:{author:'',language:'en',description:'',publisher:'',rights:''};
    doc.pages.forEach(page=>{if(!Array.isArray(page.frames)||page.frames.length>300)throw Error('This project has an invalid frame list.');page.frames.forEach(f=>{if(!['text','image','shape','table'].includes(f.type)||typeof f.id!=='string'||!Number.isFinite(f.x)||!Number.isFinite(f.y)||!Number.isFinite(f.w)||!Number.isFinite(f.h))throw Error('A frame in this project is invalid.');if(f.displayType!==undefined&&(f.type!=='image'||!window.SkoshDisplayType.valid(f.displayType)))throw Error('Invalid display type design.');if(!SkoshCollage.valid(f))throw Error('Invalid collage appearance.');if(f.note!==undefined && (typeof f.note!=='string'||f.note.length>2000))throw Error('Invalid object note.');if(f.alt!==undefined && (typeof f.alt!=='string'||f.alt.length>500))throw Error('Invalid image alternative text.');if(f.decorative!==undefined && typeof f.decorative!=='boolean')throw Error('Invalid decorative image setting.');if(f.type==='text'){f.html=sanitizeHtml(f.html);f.style=f.style||defaultStyle();}else if(f.type==='image'&&(typeof f.src!=='string'||!/^data:image\/(?:png|jpe?g|webp|gif);base64,/.test(f.src)))throw Error('Image source is invalid.');});});
  }
  async function freshProject() {if(saving)return;if(state.dirty&&!confirm('Start a new project? Unsaved changes will be lost.'))return;recoveryPaused=true;try{await clearRecovery();if(window.skoshPressAPI?.resetProjectPath)await window.skoshPressAPI.resetProjectPath();state.doc=starterProject();$('#book-index-terms').value='';state.path=null;state.undo=[];state.redo=[];state.dirty=false;state.index=0;state.selected=null;$('#doc-name').value=state.doc.name;render();toast('New blank publication created.');}catch(error){showError(error);}finally{recoveryPaused=false;if(state.dirty)scheduleRecovery();}}
  function changeZoom(next){state.zoom=clamp(Math.round(next*20)/20,0.25,1.8);render();}
  function fitCanvas(){const box=$('#canvas-scroll');const count=state.allPages?1:state.spread?2:1;const horizontal=(box.clientWidth-115-(count-1)*34)/(state.doc.paper.width*MM*count);const vertical=(box.clientHeight-124)/(state.doc.paper.height*MM);changeZoom(Math.min(horizontal,vertical,1.5));}
  function travelHistory(direction){if(history.travel(state,direction)){$('#doc-name').value=state.doc.name;$('#book-index-terms').value=(state.doc.indexTerms||[]).join('\n');render();}}
  function undo(){travelHistory('undo');}
  function redo(){travelHistory('redo');}
  function showError(error){console.error(error);notices.show(error?.message||'Unexpected error.',true);}

  const PREF_KEY='skoshpress-accessibility-v1';
  const LEGACY_PREF_KEY='tinypress-accessibility-v1';
  const DEFAULT_PREFS={theme:'light',largeText:false,highContrast:false,reducedMotion:false,largeHandles:false,simpleStage:false,readingComfort:false,enhancedFocus:false,announceSelection:true,showRulers:true,spellcheck:true,spellLanguage:'en-US'};
  function localGet(key){try{return localStorage.getItem(key);}catch(_err){return null;}}
  function localSet(key,value){try{localStorage.setItem(key,value);}catch(_err){}}
  function loadPreferences(){
    try {const raw=JSON.parse(localGet(PREF_KEY)||localGet(LEGACY_PREF_KEY)||'null');
      if(raw && typeof raw==='object')return {...DEFAULT_PREFS,...Object.fromEntries(Object.keys(DEFAULT_PREFS).filter(k=>k==='theme'?['light','dark','system'].includes(raw[k]):k==='spellLanguage'?['en-US','en-GB','en-CA','en-AU','fr','de','es'].includes(raw[k]):typeof raw[k]==='boolean').map(k=>[k,raw[k]]))};
    } catch(_error){}
    return {...DEFAULT_PREFS,theme:localGet('layoutlist-theme')==='dark'?'dark':'light'};
  }
  // Appearance Settings
  function applyPreferences(next){
    const root=document.documentElement;
    root.dataset.theme=next.theme==='system'?((typeof matchMedia==='function' && matchMedia('(prefers-color-scheme: dark)').matches)?'dark':'light'):next.theme;
    for(const [prop,key] of [['largeText','large-text'],['highContrast','high-contrast'],['reducedMotion','reduced-motion'],['largeHandles','large-handles'],['simpleStage','simple-stage'],['readingComfort','reading-comfort'],['enhancedFocus','enhanced-focus']])root.setAttribute(`data-${key}`,String(Boolean(next[prop])));
    $('.inspector-tabs').setAttribute('aria-orientation',next.largeText?'vertical':'horizontal');
    document.querySelectorAll('.frame-text').forEach(el=>{el.spellcheck=next.spellcheck!==false;el.lang=state.doc.metadata?.language||'en';});
    $('#theme-btn').setAttribute('aria-pressed',String(root.dataset.theme==='dark'));
    window.skoshPressAPI?.setSpelling?.(next.spellcheck!==false,next.spellLanguage||'en-US').catch(()=>{});
  }
  function setPreferences(next){preferences={...DEFAULT_PREFS,...next};localSet(PREF_KEY,JSON.stringify(preferences));applyPreferences(preferences);}
  function openSettings(){
    for(const [key,id] of [['largeText','large-text'],['highContrast','high-contrast'],['reducedMotion','reduced-motion'],['largeHandles','large-handles'],['simpleStage','simple-stage'],['readingComfort','reading-comfort'],['enhancedFocus','enhanced-focus']])$('#settings-'+id).checked=preferences[key];
    $('#settings-announce-selection').checked=preferences.announceSelection;$('#settings-announce-selection').checked=preferences.announceSelection;$('#settings-rulers').checked=preferences.showRulers;$('#settings-theme').value=preferences.theme;$('#settings-spellcheck').checked=preferences.spellcheck;$('#settings-spelling-language').value=preferences.spellLanguage;
    $('#settings-dialog').showModal();refreshDictionaries();
  }
  async function refreshDictionaries(){
    const line=$('#dictionary-status');
    if(!window.skoshPressAPI?.listDictionaries){line.textContent='Offline dictionary management requires Electron.';return;}
    try{const info=await window.skoshPressAPI.listDictionaries();line.textContent=info.platform==='darwin'?'macOS: dictionaries are managed through System Settings.':`Installed locally: ${info.installed.length?info.installed.join(', '):'none'} · Selected: ${$('#settings-spelling-language').value}`;}
    catch(error){line.textContent=`Dictionary information unavailable: ${error.message}`;}
  }


  function bindTactileFeedback(){
    document.addEventListener('click',event=>{
      const button=event.target.closest('button');
      if(!button || button.disabled || preferences.reducedMotion ||
         (typeof matchMedia==='function' && matchMedia('(prefers-reduced-motion: reduce)').matches))return;
      button.classList.remove('tactile-click');
      void button.offsetWidth;
      button.classList.add('tactile-click');
      setTimeout(()=>button.classList.remove('tactile-click'),190);
    },true);
  }
  function trackUncommittedFields(){

    const inputs=['doc-name','frame-label','frame-note','frame-x','frame-y','frame-w','frame-h',
      'frame-size','frame-leading','image-alt','page-label','metadata-author','metadata-description','metadata-publisher','metadata-rights','metadata-language-tag','page-width','page-height','page-margin','page-columns','page-gutter'];
    inputs.forEach(id=>document.getElementById(id)?.addEventListener('input',()=>markDirty()));
  }
  // Preference Controls
  function bindSettings(){
    onClick('#settings-btn',openSettings);
    onClick('#settings-close',()=>$('#settings-dialog').close());
    onClick('#settings-done',()=>$('#settings-dialog').close());
    onClick('#settings-reset',()=>{setPreferences(DEFAULT_PREFS);openSettingsUpdate();});
    onClick('#settings-focus-preview',()=>{$('#settings-focus-preview').focus();$('#settings-focus-status').textContent=preferences.enhancedFocus?'Strong focus outline enabled.':'Standard focus outline enabled.';});
    $('#settings-theme').addEventListener('change',e=>setPreferences({...preferences,theme:e.target.value}));
    $('#settings-spellcheck').addEventListener('change',e=>setPreferences({...preferences,spellcheck:e.target.checked}));
    $('#settings-spelling-language').addEventListener('change',e=>{setPreferences({...preferences,spellLanguage:e.target.value});refreshDictionaries();});
    onClick('#dictionary-import',async()=>{
      if(!window.skoshPressAPI?.importDictionary){toast('Open with Electron to import dictionaries.');return;}
      try{const result=await window.skoshPressAPI.importDictionary($('#settings-spelling-language').value);
        if(result){$('#dictionary-status').textContent=`${result.language} dictionary installed. Restart Skosh Press to activate it.`;toast('Dictionary installed; restart Skosh Press.');}
      }catch(error){showError(error);} 
    });
    onClick('#dictionary-words',async()=>{
      if(!window.skoshPressAPI?.importWords){toast('Open with Electron to add personal words.');return;}
      try{const result=await window.skoshPressAPI.importWords();if(result){$('#dictionary-status').textContent=`Added ${result.added} of ${result.total} personal words.`;toast('Personal word list imported.');}}catch(error){showError(error);}
    });
    for(const [key,id] of [['largeText','large-text'],['highContrast','high-contrast'],['reducedMotion','reduced-motion'],['largeHandles','large-handles'],['simpleStage','simple-stage'],['readingComfort','reading-comfort'],['enhancedFocus','enhanced-focus']])$('#settings-'+id).addEventListener('change',e=>setPreferences({...preferences,[key]:e.target.checked}));
    $('#settings-announce-selection').addEventListener('change',e=>setPreferences({...preferences,announceSelection:e.target.checked}));
    $('#settings-rulers').addEventListener('change',e=>toggleRulers(e.target.checked));
  }
  const onClick=(selector,fn)=>$(selector).addEventListener('click',fn);
  function toggleRulers(enabled){setPreferences({...preferences,showRulers:Boolean(enabled)});render();toast(enabled?'Page rulers shown.':'Page rulers hidden.');}
  function openSettingsUpdate(){for(const [key,id] of [['largeText','large-text'],['highContrast','high-contrast'],['reducedMotion','reduced-motion'],['largeHandles','large-handles'],['simpleStage','simple-stage'],['readingComfort','reading-comfort'],['enhancedFocus','enhanced-focus']])$('#settings-'+id).checked=preferences[key];$('#settings-announce-selection').checked=preferences.announceSelection;$('#settings-rulers').checked=preferences.showRulers;$('#settings-theme').value=preferences.theme;$('#settings-spellcheck').checked=preferences.spellcheck;$('#settings-spelling-language').value=preferences.spellLanguage;}
  try{matchMedia('(prefers-color-scheme: dark)').addEventListener('change',()=>{if(preferences.theme==='system')applyPreferences(preferences);});}catch(_error){}


  // Editorial Counts
  function documentTextStats(){return textStats(state.doc);}
  function htmlToPlain(html){const el=document.createElement('div');el.innerHTML=sanitizeHtml(html);return el.textContent||'';}
  const BUITLINS=[['Default','Single editable A5 starter page'],['Book','Cover and chapter spread'],['Zine','Four half-letter pages'],['Pamphlet','Letter-sized three-panel draft']];
  // Template Controls
  async function refreshTemplates(){
    const host=$('#user-templates');host.replaceChildren();
    if(!window.skoshPressAPI?.listTemplates){host.textContent='User templates are available in the Electron desktop app.';return;}
    try{
      const rows=await window.skoshPressAPI.listTemplates();
      if(!rows.length){host.innerHTML='<p class="empty-note">No saved templates yet.</p>';return;}
      for(const entry of rows){
        const wrap=document.createElement('div');wrap.className='template-owned';wrap.setAttribute('role','listitem');
        const use=document.createElement('button');use.className='template-entry';use.type='button';
        const name=document.createElement('strong');name.textContent=entry.name;const info=document.createElement('small');info.textContent=entry.pages+' page(s) — Start a new project';use.append(name,info);
        use.onclick=async()=>{if(state.dirty && !confirm('Discard unsaved edits and open this template?'))return;try{const doc=await window.skoshPressAPI.loadTemplate(entry.id);if(doc)await startFromTemplate(doc);}catch(e){showError(e);}};
        const del=document.createElement('button');del.type='button';del.className='template-delete';del.textContent='✕';del.setAttribute('aria-label','Delete template '+entry.name);
        del.onclick=async()=>{if(!confirm(`Delete template “${entry.name}”?`))return;try{await window.skoshPressAPI.deleteTemplate(entry.id);await refreshTemplates();}catch(e){showError(e);}};
        wrap.append(use,del);host.append(wrap);
      }
    }catch(e){host.textContent='Could not load templates: '+e.message;}
  }
  async function startFromTemplate(doc,sourceDialog=$('#templates-dialog')){
    if(saving)return;
    validateProject(doc);recoveryPaused=true;try{await clearRecovery();if(window.skoshPressAPI?.resetProjectPath)await window.skoshPressAPI.resetProjectPath();state.doc=clone(doc);$('#book-index-terms').value=(state.doc.indexTerms||[]).join('\n');state.doc.name='A Skosh Press Project';
    state.path=null;state.dirty=false;state.undo=[];state.redo=[];state.index=0;state.selected=null;
    $('#doc-name').value=state.doc.name;
    if(sourceDialog?.open)sourceDialog.close();render();toast('New publication created from template.');}finally{recoveryPaused=false;if(state.dirty)scheduleRecovery();}
  }
  function bindTemplates(){
    const host=$('#builtin-templates');
    for(const [name,desc] of BUITLINS){const row=document.createElement('div');row.setAttribute('role','listitem');
      const b=document.createElement('button');b.type='button';b.className='template-entry';
      const t=document.createElement('strong');t.textContent=name;const d=document.createElement('small');d.textContent=desc;b.append(t,d);
      b.onclick=()=>{if(state.dirty&&!confirm('Discard unsaved edits and open a built-in template?'))return;startFromTemplate(builtInTemplate(name)).catch(showError);};row.append(b);host.append(row);}
    onClick('#templates-btn',()=>{$('#templates-dialog').showModal();refreshTemplates();});
    onClick('#templates-close',()=>$('#templates-dialog').close());
    onClick('#template-save',async()=>{
      const name=$('#template-name').value.trim().slice(0,80);
      if(!name){toast('Enter a template name first.');$('#template-name').focus();return;}
      if(!window.skoshPressAPI?.saveTemplate){toast('Templates can only be stored from the Electron app.');return;}
      try{await window.skoshPressAPI.saveTemplate(name,state.doc);$('#template-name').value='';await refreshTemplates();toast('Template saved: '+name);}catch(e){showError(e);}
    });
  }
  function findOccurrences(){
    const query=$('#find-query').value;if(!query)return [];
    const sensitive=$('#find-case').checked;const needle=sensitive?query:query.toLocaleLowerCase();
    const hits=[];
    for(const [pageIndex,page] of state.doc.pages.entries())for(const f of page.frames){
      if(f.type!=='text'||!Publication.visible(state.doc,f))continue;
      const txt=htmlToPlain(f.html),hay=sensitive?txt:txt.toLocaleLowerCase();
      let pos=0;while((pos=hay.indexOf(needle,pos))>=0){hits.push({pageIndex,id:f.id,offset:pos});pos+=Math.max(1,needle.length);if(hits.length>25000)return hits;}
    }
    return hits;
  }
  let findPosition=-1;
  function updateEditorialPanel(){
    const stats=documentTextStats();$('#editorial-stats').textContent=`${stats.words.toLocaleString()} words · ${stats.characters.toLocaleString()} characters · ${stats.pages} pages`;
    const host=$('#editorial-notes-list');host.replaceChildren();let count=0;
    state.doc.pages.forEach((page,i)=>page.frames.forEach(f=>{if(!f.note)return;count++;
      const b=document.createElement('button');b.type='button';b.textContent=`Page ${i+1} · ${f.label}: ${f.note.slice(0,160)}`;b.onclick=()=>{$('#find-dialog').close();selectFrame(f.id,i);};host.append(b);
    }));
    if(!count){const p=document.createElement('span');p.className='empty-note';p.textContent='No editorial notes yet.';host.append(p);}
  }
  function highlightHit(hit,query){
    selectFrame(hit.id,hit.pageIndex);
    const target=[...document.querySelectorAll('.frame')].find(el=>el.dataset.frame===hit.id)?.querySelector('.frame-text');
    if(!target)return;
    let start=0;const walker=document.createTreeWalker(target,NodeFilter.SHOW_TEXT);
    while(walker.nextNode()){
      const n=walker.currentNode,end=start+n.textContent.length;
      if(hit.offset>=start && hit.offset+query.length<=end){
        const range=document.createRange();range.setStart(n,hit.offset-start);range.setEnd(n,hit.offset-start+query.length);
        const sel=window.getSelection();sel.removeAllRanges();sel.addRange(range);target.scrollIntoView({block:'nearest'});break;
      }
      start=end;
    }
  }
  function replaceHtmlText(html,needle,replacement,sensitive,limit=Infinity){
    const root=document.createElement('div');root.innerHTML=sanitizeHtml(html);
    const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);let replaced=0;
    while(walker.nextNode() && replaced<limit){
      const node=walker.currentNode,source=node.textContent;const hay=sensitive?source:source.toLocaleLowerCase();const match=sensitive?needle:needle.toLocaleLowerCase();
      let at=0,parts=[];while(at<source.length && replaced<limit){
        const index=hay.indexOf(match,at);if(index<0)break;
        parts.push(source.slice(at,index),replacement);replaced++;at=index+needle.length;
      }
      if(parts.length)node.textContent=parts.join('')+source.slice(at);
    }
    return {html:root.innerHTML,count:replaced};
  }
  function replaceAtTextOffset(html,offset,needle,replacement,sensitive){
    const root=document.createElement('div');root.innerHTML=sanitizeHtml(html);
    const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);let position=0;
    const match=sensitive?needle:needle.toLocaleLowerCase();
    while(walker.nextNode()){
      const node=walker.currentNode,end=position+node.textContent.length;
      if(offset>=position && offset+needle.length<=end){
        const start=offset-position;
        const piece=node.textContent.slice(start,start+needle.length);
        if((sensitive?piece:piece.toLocaleLowerCase())===match){
          node.textContent=node.textContent.slice(0,start)+replacement+node.textContent.slice(start+needle.length);
          return {html:root.innerHTML,count:1};
        }
      }
      position=end;
    }
    return {html,count:0};
  }
  function replaceAllInDocument(limit=Infinity){
    const needle=$('#find-query').value,replacement=$('#replace-query').value,sensitive=$('#find-case').checked;
    if(!needle){toast('Enter text to find first.');return;}
    if(!findOccurrences().length){$('#find-result').textContent='Nothing to replace.';return;}
    let total=0;mutate(()=>{

    for(const [id,story] of Object.entries(state.doc.stories||{})){
      const out=replaceHtmlText(story.html,needle,replacement,sensitive,limit-total);story.html=out.html;total+=out.count;
      if(out.count)reflowStory(id);
    }
    for(const page of state.doc.pages)for(const frame of page.frames){
      if(frame.type!=='text' || frame.storyId || frame.locked || !Publication.visible(state.doc,frame) || total>=limit)continue;
      const out=replaceHtmlText(frame.html,needle,replacement,sensitive,limit-total);frame.html=out.html;total+=out.count;
    }
    });
    findPosition=-1;updateEditorialPanel();$('#find-result').textContent=`Replaced ${total} occurrence${total===1?'':'s'}.`;
  }
  function bindEditorial(){
    onClick('#find-btn',()=>{$('#find-dialog').showModal();updateEditorialPanel();$('#find-query').focus();});
    onClick('#find-close',()=>$('#find-dialog').close());
    $('#find-query').addEventListener('input',()=>{findPosition=-1;$('#find-result').textContent=`${findOccurrences().length} matches found.`;});
    $('#find-case').addEventListener('change',()=>{findPosition=-1;$('#find-result').textContent=`${findOccurrences().length} matches found.`;});
    onClick('#find-next',()=>{
      const found=findOccurrences();if(!found.length){$('#find-result').textContent='No matches found.';return;}
      findPosition=(findPosition+1)%found.length;$('#find-result').textContent=`Match ${findPosition+1} of ${found.length} · Page ${found[findPosition].pageIndex+1}`;
      highlightHit(found[findPosition],$('#find-query').value);
    });
    onClick('#replace-all',()=>replaceAllInDocument());
    onClick('#replace-current',()=>{
      const hits=findOccurrences();if(!hits.length){$('#find-result').textContent='Nothing to replace.';return;}
      const hit=hits[Math.max(0,Math.min(findPosition,hits.length-1))];
      const frame=state.doc.pages[hit.pageIndex].frames.find(f=>f.id===hit.id);
      if(!frame){$('#find-result').textContent='Match no longer exists.';return;}if(frame.locked){$('#find-result').textContent='Unlock this object before replacing text.';return;}
      const query=$('#find-query').value,replacement=$('#replace-query').value,sensitive=$('#find-case').checked;
      let edited;
      if(frame.storyId){
        const story=state.doc.stories[frame.storyId];if(!story)return;
        const frames=frameChain(frame.storyId);
        let offset=hit.offset;
        for(const row of frames){if(row.frame.id===hit.id)break;offset+=htmlToPlain(row.frame.html).length;}
        edited=replaceAtTextOffset(story.html,offset,query,replacement,sensitive);
        if(edited.count)mutate(()=>{story.html=edited.html;reflowStory(frame.storyId);});
      }else{
        edited=replaceAtTextOffset(frame.html,hit.offset,query,replacement,sensitive);
        if(edited.count&&!frame.locked)mutate(()=>{frame.html=edited.html;});
      }
      if(edited?.count){updateEditorialPanel();findPosition=-1;$('#find-result').textContent='Replaced selected match.';}
      else $('#find-result').textContent='Could not replace across formatting boundaries. Try Replace all or edit that text directly.';
    });
    document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&!e.altKey&&!e.shiftKey&&e.key.toLowerCase()==='f'&&SkoshEditorInterface.canUseProjectCommand(document)){e.preventDefault();$('#find-dialog').showModal();updateEditorialPanel();$('#find-query').focus();}});
  }
  // Focus Controls
  function updateFocusTools(){
    $('#focus-page-position').textContent=`Page ${state.index+1} / ${state.doc.pages.length}`;
    $('#focus-previous-page').disabled=state.index===0;
    $('#focus-next-page').disabled=state.index>=state.doc.pages.length-1;
    $('#focus-duplicate').disabled=!selectedFrame()||selectionLocked();
    $('#focus-zoom-value').textContent=Math.round(state.zoom*100)+'%';
    $('#focus-zoom-out').disabled=state.zoom<=0.25;
    $('#focus-zoom-in').disabled=state.zoom>=1.8;
  }
  function focusAddedFrame(){
    const frame=[...document.querySelectorAll('.frame')].find(el=>el.dataset.frame===state.selected && el.closest('.paper')?.dataset.page===String(state.index));
    frame?.focus({preventScroll:true});
    frame?.scrollIntoView({block:'nearest',inline:'nearest'});
  }
  function toggleFocusMode(value){
    const enabled=typeof value==='boolean'?value:document.documentElement.dataset.focusMode!=='true';
    document.documentElement.dataset.focusMode=String(enabled);
    $('#focus-tools').hidden=!enabled;
    $('#focus-mode-btn').setAttribute('aria-pressed',String(enabled));
    $('#focus-mode-btn').textContent=enabled?'◩ Exit focus':'◫ Focus';
    if(enabled){updateFocusTools();$('#focus-add-text').focus({preventScroll:true});}
    else $('#focus-mode-btn').focus({preventScroll:true});
    toast(enabled?'Focus view. Use the small toolbar above the page.':'Full editor restored.');
  }
  async function placeImage(){
    try{
      const image=await window.skoshPressAPI?.importImage();
      if(image){addFrame('image',image);if(document.documentElement.dataset.focusMode==='true')focusAddedFrame();}
      else if(!window.skoshPressAPI)toast('Run with Electron to place images.');
    }catch(error){showError(error);}
  }
  function bindFocusTools(){
    onClick('#focus-add-text',()=>{addFrame('text');focusAddedFrame();});
    onClick('#focus-add-image',()=>{void placeImage();});
    onClick('#focus-add-page',()=>{addPage();updateFocusTools();});
    onClick('#focus-duplicate',()=>{duplicateFrame();focusAddedFrame();});
    onClick('#focus-previous-page',()=>selectPage(state.index-1,true));
    onClick('#focus-next-page',()=>selectPage(state.index+1,true));
    onClick('#focus-zoom-out',()=>changeZoom(state.zoom-.1));
    onClick('#focus-zoom-in',()=>changeZoom(state.zoom+.1));
    onClick('#focus-exit',()=>toggleFocusMode(false));
    $('#focus-tools').addEventListener('keydown',event=>{
      if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key) || event.altKey || event.ctrlKey || event.metaKey || !event.target.closest('button'))return;
      const buttons=[...$('#focus-tools').querySelectorAll('button:not([disabled])')];
      const index=buttons.indexOf(event.target);if(index<0)return;
      const next=event.key==='Home'?0:event.key==='End'?buttons.length-1:event.key==='ArrowLeft'?(index+buttons.length-1)%buttons.length:(index+1)%buttons.length;
      event.preventDefault();buttons[next]?.focus();
    });
  }
  function bindPublishingTools(){
    onClick('#preflight-btn',openPreflight);onClick('#preflight-close',()=>$('#preflight-dialog').close());
    onClick('#preflight-refresh',checkPublication);onClick('#preflight-copy',()=>{void copyPreflight();});
    $('#preflight-filter').addEventListener('change',renderPreflightIssues);
    onClick('#focus-mode-btn',()=>toggleFocusMode());bindFocusTools();
    for(const button of document.querySelectorAll('[data-align]'))button.addEventListener('click',()=>attempt(()=>alignSelectedFrame(button.dataset.align)));
    onClick('#add-continuation',addContinuation);onClick('#book-contents',generateContents);onClick('#book-index',generateIndex);
    onClick('#section-apply',()=>{const title=$('#section-title').value.trim().slice(0,200),start=Number($('#section-start').value);if(title&&(!Number.isInteger(start)||start<1||start>10000))return toast('Enter a starting page number from 1 to 10000.');mutate(()=>{if(title)currentPage().section={...currentPage().section,title,start};else delete currentPage().section;});});
    onClick('#page-move-before',()=>moveCurrentPage(-1));onClick('#page-move-after',()=>moveCurrentPage(1));
    $('#page-label').addEventListener('change',event=>mutate(()=>{currentPage().label=event.target.value.trim().slice(0,200); }));
    for(const key of ['author','description','publisher','rights'])$('#metadata-'+key).addEventListener('change',event=>mutate(()=>{
      if(!state.doc.metadata)state.doc.metadata={};state.doc.metadata[key]=event.target.value.trim().slice(0,{author:160,description:1000,publisher:160,rights:300}[key]);
    }));
    $('#metadata-language').addEventListener('change',event=>{
      if(event.target.value==='other'){$('#metadata-language-custom').hidden=false;$('#metadata-language-tag').focus();return;}
      mutate(()=>{if(!state.doc.metadata)state.doc.metadata={};state.doc.metadata.language=event.target.value;for(const id of Object.keys(state.doc.stories||{}))reflowStory(id);});
    });
    $('#metadata-language-tag').addEventListener('change',event=>{
      const value=event.target.value.trim();if(!/^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8}){0,3}$/.test(value)){toast('Enter a valid language tag, such as en-US.');return;}
      mutate(()=>{if(!state.doc.metadata)state.doc.metadata={};state.doc.metadata.language=value;for(const id of Object.keys(state.doc.stories||{}))reflowStory(id);});
    });
    $('#image-alt').addEventListener('change',event=>{const f=selectedFrame();if(f?.type==='image')mutate(()=>{f.alt=event.target.value.trim().slice(0,500);});});
    $('#image-decorative').addEventListener('change',event=>{const f=selectedFrame();if(f?.type==='image')mutate(()=>{f.decorative=event.target.checked;});});
    document.addEventListener('keydown',event=>{
      if(!(event.ctrlKey||event.metaKey)||!event.shiftKey||document.querySelector('dialog[open]'))return;
      if(event.key.toLowerCase()==='p'){event.preventDefault();openPreflight();}
      if(event.key.toLowerCase()==='l'){event.preventDefault();toggleFocusMode();}
    });
  }
  // Help Dialogs
  function openHelpDialog(selector){
    const dialog=$(selector);
    if(!dialog.open){dialog.showModal();dialog.querySelector('.help-content').scrollTop=0;dialog.querySelector('.help-close').focus();}
  }
  // Event Wiring
  function bind() {
    notices=SkoshEditorInterface.createNotices(document);
    collage=SkoshEditorCollage.bind({getSelection:()=>{const f=selectedFrame();return f?.type==='image'&&!selectionLocked()&&selectedObjects().length===1?f:null;},commit:(f,patch)=>mutate(()=>Object.assign(f,patch)),notify:(message,error)=>notices.show(message,error)});
    window.SkoshEditorWall.bind({
      getDocument:()=>state.doc,getIndex:()=>state.index,renderPage:(index,theme)=>printFramesFor(state.doc.pages[index],0,theme),
      applyTheme:theme=>Themes.apply(state.doc,theme,reflowStory),overflow:()=>measureTextOverflow().length,
      canUndoTheme:()=>history.canRecord(state.doc),
      goTo:index=>selectPage(index,true),mutate,undo,lastUndo:()=>state.undo.at(-1),
      selectIndex:index=>{state.index=index;state.selected=null;extraSelection=[];}
    });
    SkoshEditorProof.bind({getDocument:()=>state.doc,getIndex:()=>state.index,renderPage:index=>printFramesFor(state.doc.pages[index])});
    SkoshEditorCompositionStyles.bind({getDocument:()=>state.doc,getTarget:()=>{const f=selectedFrame();if(f?.type!=='text'||selectionLocked())return null;const story=state.doc.stories?.[f.storyId];return {id:f.id,storyId:f.storyId,html:story?.html??f.html,styles:state.doc.compositionStyles,fonts:state.doc.fonts,base:styleProperties(effectiveStyle(f)),gap:effectiveStyle(f).paragraphGap??.55,scope:story?'Editing the entire linked manuscript.':'Editing the selected text frame.'};},commit:(target,html,styles)=>{const f=selectedFrame();if(f?.id!==target.id||selectionLocked())throw Error('The selected frame changed. Reopen the style editor.');mutate(()=>SkoshEditorCompositionStyles.commitDocument(state.doc,f,target,html,styles,reflowStory,sanitizeHtml));},notify:(message,error)=>notices.show(message,error),newId:()=> 'cs-'+uid().toLowerCase().replace(/[^a-z0-9-]/g,''),sanitize:sanitizeHtml});
    quickStyles=SkoshEditorQuickStyles.bind({getFrame:()=>{const f=selectedFrame();return f?.type==='text'&&!f.storyId&&!selectionLocked()?f:null;},getStyles:()=>state.doc.compositionStyles||[],sanitize:sanitizeHtml,commit:(frame,html)=>{if(frame!==selectedFrame()||selectionLocked())throw Error('Select the text again.');mutate(()=>{frame.html=html;});}});
    SkoshEditorTypesetting.bind({getSelection:()=>{const f=selectedFrame();return f?.type==='text'&&!selectionLocked()?{id:f.id,style:effectiveStyle(f),scope:f.styleId?'Applies to all frames linked to this reusable style.':f.storyId?'Applies to the linked manuscript.':'Applies to this text frame.'}:null;},apply:styleChanges,previewStyle:styleProperties,notify:(message,error)=>notices.show(message,error)});
    window.SkoshEditorDisplayType.bind({
      getDocument:()=>state.doc,currentPage,selectedFrame,selectionLocked,framePlacement,mutate,uid,toast,
      fonts:FONTS,loadFont:id=>installedFonts.get(id)?.face.load(),
      select:id=>{state.selected=id;extraSelection=[];state.tab='object';}
    });
    SkoshEditorArtwork.bind({getSelection:()=>{const f=selectedFrame();return f?.type==='image'&&!selectionLocked()?{id:f.id,src:f.src}:null;},replace:src=>{const f=selectedFrame();if(f?.type!=='image'||selectionLocked())throw Error('Select an unlocked image.');mutate(()=>{f.src=src;delete f.displayType;});},copy:src=>{const f=selectedFrame();if(f?.type!=='image'||selectionLocked()||currentPage().frames.length>=300)throw Error('Select an unlocked image on a page with room for another object.');const delta=Publication.translation([f],state.doc.paper,5,5),item={...clone(f),id:uid(),src,label:(f.label+' treated copy').slice(0,200),x:round(f.x+delta.dx),y:round(f.y+delta.dy)};delete item.displayType;delete item.groupId;delete item.readingOrder;mutate(()=>{currentPage().frames.push(item);state.selected=item.id;extraSelection=[];});},notify:(message,error)=>notices.show(message,error)});
    window.SkoshEditorWorkspace.bind({getDocument:()=>state.doc,goTo:(index,id)=>{selectPage(index,true);if(id){selectFrame(id,index);focusAddedFrame();}else $('#page-list .page-list-item.active')?.focus({preventScroll:true});},place:asset=>{if(currentPage().frames.length>=300)return toast('A page can hold at most 300 objects.');attempt(()=>addFrame('image',asset));focusAddedFrame();if(asset.mixedDescriptions)toast('Image placed. Review its alternative text in the inspector.');},applyFont:id=>{if(selectedFrame()?.type!=='text'||selectionLocked())return toast('Select an unlocked text frame before applying a font.');attempt(()=>styleChange('font',id));},libraryFont:file=>attempt(()=>embedFont(file)),saveCompact:()=>save(true,true),run:id=>{if(id==='@story'){const frame=selectedFrame();if(!frame?.storyId||selectionLocked())return toast('Select an unlocked linked manuscript frame first.');openStoryEditor(frame.storyId);return;}const button=document.getElementById(id);if(button?.disabled)return toast('This command is unavailable for the current selection.');button?.click();},exportPackage:async()=>{try{if(!window.skoshPressAPI?.exportPackage)throw Error('Open Skosh Press in Electron to package a publication.');if(!confirm('Package the complete editable publication, including hidden content and embedded fonts?'))return;const result=await window.skoshPressAPI.exportPackage(recoveryDocument());if(result)toast('Publication package saved: '+savePathName(result.path));}catch(error){showError(error);}}});
    SkoshEditorZines.bind({document,getDocument:()=>state.doc,notify:(message,error)=>notices.show(message,error),
      createProject:async config=>{
        if(saving||state.dirty&&!confirm('Discard unsaved edits and create a new zine?'))return false;
        await startFromTemplate(SkoshZineLayout.blankProject(starterProject(),config,newPage),null);markDirty();return true;
      },
      appendPages:count=>{if(count)mutate(()=>{for(let i=0;i<count;i++)state.doc.pages.push({...newPage(),label:'Blank'});});},
      openPrint:openPrintLab,
      exportMini:async(plan,guides)=>{
        if(!window.skoshPressAPI?.exportPdf)throw Error('Open Skosh Press with Electron to export PDF.');
        const result=await window.skoshPressAPI.exportPdf(printHtml(false,null,null,{plan,guides}),plan.width,plan.height,false);
        toast(result?'Folded-sheet PDF saved: '+savePathName(result.path):'PDF export canceled.');
      }
    });
    bindRibbonNavigation();bindToolbarCustomization();bindSettings(); bindTemplates(); bindEditorial(); bindRevisions(); bindPrintLab(); bindStoryEditor(); bindPublishingTools(); bindMasterStudio();bindLayoutTools();bindTypographyStudio();
    const on=(id,fn)=>$(id).addEventListener('click',fn);
    on('#undo-btn',undo);on('#redo-btn',redo);
    on('#help-basics-btn',()=>openHelpDialog('#help-basics-dialog'));
    on('#help-basics-close',()=>$('#help-basics-dialog').close());
    on('#help-privacy-close',()=>$('#help-privacy-dialog').close());
    bindPageObjectTools();$('#preflight-profile').addEventListener('change',checkPublication);
    on('#new-btn',()=>freshProject());on('#open-btn',open);on('#save-btn',()=>save(false));on('#save-as-btn',()=>save(true));on('#import-btn',importManuscript);on('#genealogy-btn',()=>$('#genealogy-dialog').showModal());on('#genealogy-close',()=>$('#genealogy-dialog').close());on('#genealogy-import',importGenealogy);on('#genealogy-generate',generateGenealogy);on('#genealogy-csv',exportGenealogyCsv);on('#genealogy-batch',generateGenealogyBatch);on('#genealogy-chart-refresh',()=>refreshGenealogyView(false));on('#genealogy-chart-insert',appendGenealogyChart);on('#genealogy-photo-add',appendGenealogyPhoto);for(const id of ['genealogy-chart-search','genealogy-chart-depth','genealogy-chart-mode','genealogy-chart-root','genealogy-private'])$('#'+id).addEventListener('input',invalidateGenealogyView);$('#genealogy-chart-search').addEventListener('change',()=>refreshGenealogyView(true));$('#genealogy-private').addEventListener('change',()=>refreshGenealogyView(true));for(const id of ['genealogy-chart-root','genealogy-chart-mode','genealogy-chart-depth'])$('#'+id).addEventListener('change',()=>refreshGenealogyView());on('#genealogy-batch-cancel',()=>{cancelGenealogyBatch();$('#genealogy-batch-status').textContent='Finishing the current step before cancelling…';});on('#text-btn',()=>addFrame('text'));on('#image-btn',()=>{void placeImage();});
    on('#pdf-btn',()=>exportPdf(false));on('#booklet-btn',()=>exportPdf(true));
    on('#interchange-btn',()=>$('#interchange-dialog').showModal());
    on('#interchange-close',()=>$('#interchange-dialog').close());
    $('#publication-export-format').addEventListener('change',describePublicationFormat);
    on('#publication-export-submit',exportSelectedPublication);on('#add-page-btn',addPage);on('#sidebar-add-page',addPage);
    on('#single-view-btn',()=>{state.spread=false;state.allPages=false;render();});
    on('#spread-btn',()=>{state.spread=true;state.allPages=false;if(state.zoom>0.7)state.zoom=0.6;render();});
    on('#all-pages-btn',()=>{state.allPages=true;state.spread=false;if(state.zoom>0.7)state.zoom=0.55;render();document.querySelector(`.paper[data-page="${state.index}"]`)?.scrollIntoView({block:'nearest',inline:'center'});});
    on('#rulers-btn',()=>toggleRulers(!preferences.showRulers));
    on('#zoom-out-btn',()=>changeZoom(state.zoom-.1));on('#zoom-in-btn',()=>changeZoom(state.zoom+.1));on('#fit-btn',fitCanvas);
    on('#tab-object',()=>{state.tab='object';renderInspector();});on('#tab-document',()=>{state.tab='document';renderInspector();});on('#tab-fonts',()=>{state.tab='fonts';renderInspector();});on('#font-import-btn',importFont);
    document.querySelector('.inspector-tabs').addEventListener('keydown',event=>{
      const tabs=['object','document','fonts'];const index=tabs.indexOf(state.tab);
      const vertical=preferences.largeText;
      const next=(event.key==='ArrowRight'||(vertical&&event.key==='ArrowDown'))?(index+1)%tabs.length:(event.key==='ArrowLeft'||(vertical&&event.key==='ArrowUp'))?(index+tabs.length-1)%tabs.length:event.key==='Home'?0:event.key==='End'?tabs.length-1:-1;
      if(next<0)return;event.preventDefault();state.tab=tabs[next];renderInspector();$('#tab-'+state.tab).focus();
    });
    on('#theme-btn',()=>{const theme=document.documentElement.dataset.theme==='dark'?'light':'dark';document.documentElement.dataset.theme=theme;setPreferences({...preferences,theme});});
    $('#doc-name').addEventListener('change',e=>{const value=e.target.value.trim().slice(0,100)||'Untitled Publication';mutate(()=>{state.doc.name=value;});});
    $('#frame-note').addEventListener('change',e=>{const f=selectedFrame();if(f)mutate(()=>{f.note=e.target.value.slice(0,2000);});});
    $('#frame-label').addEventListener('change',e=>{const f=selectedFrame();if(f)mutate(()=>{f.label=e.target.value.trim()||'Untitled frame';});});
    for(const key of ['x','y','w','h'])$('#frame-'+key).addEventListener('change',e=>{const f=selectedFrame();if(f)attempt(()=>frameChange(key,measured(number(e.target.value,displayed(f[key])))));});
    $('#frame-font').addEventListener('change',e=>styleChange('font',fontChoice(e.target.value)));
    $('#frame-size').addEventListener('change',e=>styleChange('fontSize',clamp(number(e.target.value,11),6,150)));
    $('#frame-leading').addEventListener('change',e=>styleChange('leading',clamp(number(e.target.value,1.45),.8,3)));
    $('#frame-align').addEventListener('change',e=>styleChange('align',e.target.value));
    $('#frame-tracking').addEventListener('change',e=>styleChange('tracking',clamp(number(e.target.value,0),-3,12)));
    $('#frame-indent').addEventListener('change',e=>styleChange('indent',clamp(number(e.target.value,0),0,40)));
    $('#frame-hyphenate').addEventListener('change',e=>styleChange('hyphenate',e.target.checked));
    for(const [id,key,min,max,def] of [['frame-word-spacing','wordSpacing',-2,8,0],['frame-paragraph-gap','paragraphGap',0,2,.55]])$('#'+id).addEventListener('change',e=>styleChange(key,clamp(number(e.target.value,def),min,max)));
    for(const [id,key] of [['frame-kerning','kerning'],['frame-pretty','pretty']])$('#'+id).addEventListener('change',e=>styleChange(key,e.target.checked));
    $('#text-style-select').addEventListener('change',e=>applyTextStyle(e.target.value));
    on('#text-style-new',createTextStyle);on('#text-style-update',updateTextStyle);on('#text-style-remove',deleteTextStyle);
    $('#page-master-select').addEventListener('change',e=>mutate(()=>{if(e.target.value)currentPage().masterId=e.target.value;else delete currentPage().masterId;}));
    $('#image-fit').addEventListener('change',e=>{const f=selectedFrame();if(f)mutate(()=>{f.fit=e.target.value==='contain'?'contain':'cover';});});
    for(const [id,key] of [['image-crop-x','cropX'],['image-crop-y','cropY']])$('#'+id).addEventListener('change',e=>{const f=selectedFrame();if(f?.type==='image'&&!selectionLocked())mutate(()=>{f[key]=clamp(number(e.target.value,50),0,100);});});
    document.querySelectorAll('[data-format]').forEach(btn=>btn.addEventListener('mousedown',e=>e.preventDefault()));
    document.querySelectorAll('[data-format]').forEach(btn=>btn.addEventListener('click',()=>{applyFormatting(btn.dataset.format);}));
    $('#paragraph-style').addEventListener('change',e=>{applyFormatting('formatBlock',e.target.value);});
    on('#reflow-btn',()=>attempt(flowSelectedFrame));on('#duplicate-btn',()=>attempt(duplicateFrame));on('#delete-btn',()=>attempt(deleteFrame));
    $('#page-preset').addEventListener('change',e=>{const preset=e.target.value;attempt(()=>mutate(()=>{state.doc.paper.preset=preset;if(PRESETS[preset]){state.doc.paper.width=PRESETS[preset][0];state.doc.paper.height=PRESETS[preset][1];fitColumns();for(const [id,story] of Object.entries(state.doc.stories||{}))if(Book.options(story).bottomNotes)reflowStory(id);}}));});
    for(const key of ['width','height'])$('#page-'+key).addEventListener('change',e=>{attempt(()=>mutate(()=>{state.doc.paper[key]=clamp(measured(number(e.target.value,displayed(state.doc.paper[key]))),50,1000);state.doc.paper.preset='custom';fitColumns();for(const [id,story] of Object.entries(state.doc.stories||{}))if(Book.options(story).bottomNotes)reflowStory(id);}));});
    $('#page-margin').addEventListener('change',e=>{attempt(()=>mutate(()=>{state.doc.paper.margin=clamp(measured(number(e.target.value,displayed(state.doc.paper.margin))),0,Math.min(100,Math.min(state.doc.paper.width,state.doc.paper.height)/2-1));fitColumns();for(const [id,story] of Object.entries(state.doc.stories||{}))if(Book.options(story).bottomNotes)reflowStory(id);}));});
    $('#measurement-units').addEventListener('change',e=>{measurement.unit=e.target.value;render();});
    $('#custom-units-per-inch').addEventListener('change',e=>{measurement.perInch=clamp(number(e.target.value,10),.01,100000);render();});
    $('#nudge-step').addEventListener('change',e=>{measurement.nudge=e.target.value==='unit'?'unit':'pixel';});
    $('#page-columns').addEventListener('change',e=>mutate(()=>{state.doc.paper.columns=clamp(Math.round(number(e.target.value,1)),1,12);fitColumns();}));
    $('#page-gutter').addEventListener('change',e=>mutate(()=>{const maximum=Math.min(25,Math.max(0,(state.doc.paper.width-2*state.doc.paper.margin)/Math.max(1,state.doc.paper.columns||1)));state.doc.paper.gutter=clamp(measured(number(e.target.value,displayed(state.doc.paper.gutter??5))),0,maximum);}));
    $('#show-columns').addEventListener('change',e=>{state.showColumns=e.target.checked;renderStage();});
    $('#show-rulers').addEventListener('change',e=>toggleRulers(e.target.checked));
    $('#snap-columns').addEventListener('change',e=>{state.snapColumns=e.target.checked;});
    $('#show-guides').addEventListener('change',e=>{state.guides=e.target.checked;renderStage();});
    on('#duplicate-page-btn',()=>{if(state.doc.pages.length>=700)return toast('Publication exceeds the 700-page limit.');attempt(()=>mutate(()=>{const dup=clone(currentPage());dup.id=uid();dup.autoStory=undefined;const groups=new Map();dup.frames.forEach(f=>{f.id=uid();if(f.groupId){if(!groups.has(f.groupId))groups.set(f.groupId,'group-'+uid());f.groupId=groups.get(f.groupId);}delete f.storyId;delete f.manualFlow;delete f.flowOrder;});delete dup.contents;delete dup.indexPage;delete dup.section;state.doc.pages.splice(state.index+1,0,dup);state.index++;state.selected=null;}));});
    on('#delete-page-btn',()=>{if(currentPage().frames.some(f=>f.locked))return toast('Unlock objects before deleting this page.');if(state.doc.pages.length===1){toast('A publication needs at least one page.');return;}mutate(()=>{const removed=state.doc.pages.splice(state.index,1)[0],stories=new Set(removed.frames.map(f=>f.storyId).filter(Boolean));state.index=Math.min(state.index,state.doc.pages.length-1);state.selected=null;for(const id of stories)if(frameChain(id).length)reflowStory(id);else toast('Manuscript retained without a frame. Reattach it using the Manuscript Thread selector.');});});
    document.addEventListener('keydown',e=>{
      const active=document.activeElement;const inText=active?.isContentEditable;const inInput=active&&['INPUT','TEXTAREA','SELECT'].includes(active.tagName);
      if(document.querySelector('dialog[open]'))return;
      if(e.key==='Escape') {if(inInput)return;if(inText)active.blur();else {state.selected=null;render();}return;}
      if(inText || inInput) return;
      const workspaceFocus=active===document.body || active?.id==='canvas-scroll' || active?.classList?.contains('frame') || active?.classList?.contains('layer-item');
      if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key) && !e.ctrlKey && !e.altKey && !e.metaKey && selectedFrame() && (!active || active===document.body || active.classList.contains('frame') || active.classList.contains('layer-item'))){
        e.preventDefault();
        const f=selectedFrame();if(selectionLocked())return;const step=measurement.nudge==='unit'?Units.mmPerUnit(measurement.unit,measurement.perInch):Units.mmPerUnit('px');
        const delta=step*(e.shiftKey?10:1), before={x:f.x,y:f.y};
        const xDelta=e.key==='ArrowRight'?delta:e.key==='ArrowLeft'?-delta:0;
        const yDelta=e.key==='ArrowDown'?delta:e.key==='ArrowUp'?-delta:0;
        const picked=selectedObjects(),translation=Publication.translation(picked,state.doc.paper,xDelta,yDelta);
        const nx=f.x+translation.dx,ny=f.y+translation.dy;
        if(nx!==before.x || ny!==before.y){
          if(picked.some(item=>item.storyId||item.type==='image')&& (picked.some(item=>item.storyId)||wrapSignatures(state.doc).size)){
            const focused=active?.classList?.contains('frame')?'frame':active?.classList?.contains('layer-item')?'layer-item':null;
            attempt(()=>mutate(()=>{for(const item of picked){item.x=Number((item.x+translation.dx).toFixed(5));item.y=Number((item.y+translation.dy).toFixed(5));}for(const id of new Set(picked.map(item=>item.storyId).filter(Boolean))){for(const item of picked)if(item.storyId===id&&frameChain(id)[0]?.frame.id!==item.id)item.manualFlow=true;reflowStory(id);}}));
            if(focused)[...document.querySelectorAll('.'+focused)].find(el=>el.dataset.frame===f.id)?.focus({preventScroll:true});return;
          }
          if(!e.repeat || !state.nudgeHistoryOpen)checkpoint();state.nudgeHistoryOpen=true;
          for(const item of picked){item.x=Number((item.x+translation.dx).toFixed(5));item.y=Number((item.y+translation.dy).toFixed(5));const el=[...document.querySelectorAll('.frame')].find(el=>el.dataset.frame===item.id);if(el){el.style.left=item.x*MM*state.zoom+'px';el.style.top=item.y*MM*state.zoom+'px';}}state.dirty=true;
          const thumb=$(`#page-list .page-thumb[data-index="${state.index}"]`);if(thumb)renderThumbnail(thumb,state.index);
          updateHeader();renderInspector();showCoordinates(f);
        }
        return;
      }
      if(workspaceFocus && (e.key==='Delete'||e.key==='Backspace') && !e.ctrlKey && !e.altKey && !e.metaKey){if(selectedFrame()){e.preventDefault();attempt(deleteFrame);}}
      if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();e.shiftKey?redo():undo();}
    });
    document.addEventListener('keyup',e=>{if(e.key.startsWith('Arrow'))state.nudgeHistoryOpen=false;});

    window.addEventListener('beforeunload',event=>{
      if(!window.skoshPressAPI && state.dirty){event.preventDefault();event.returnValue='';}
    });
    window.skoshPressAPI?.onSaveBeforeClose?.(()=>save(false));
    bindTactileFeedback();
    trackUncommittedFields();
    setInterval(()=>{if(state.dirty)void snapshotRecovery();},10000);
    if(window.skoshPressAPI?.onMenu)window.skoshPressAPI.onMenu(action=>{if(!SkoshEditorInterface.canUseProjectCommand(document)){if(['undo','redo'].includes(action)&&document.activeElement?.isContentEditable)document.execCommand(action);return;}const commands={new:freshProject,open,save:()=>save(false),saveAs:()=>save(true),import:importManuscript,genealogy:()=>$('#genealogy-dialog').showModal(),font:importFont,templates:()=>$('#templates-btn').click(),find:()=>$('#find-btn').click(),revisions:showRevisions,printlab:openPrintLab,zines:()=>$('#zine-studio-btn').click(),preflight:openPreflight,focus:()=>toggleFocusMode(),export:()=>exportPdf(false),formats:()=>$('#interchange-dialog').showModal(),scribus:()=>exportInterchange('sla'),indesign:()=>exportInterchange('rtf'),settings:openSettings,helpBasics:()=>openHelpDialog('#help-basics-dialog'),helpPrivacy:()=>openHelpDialog('#help-privacy-dialog'),theme:()=>$('#theme-btn').click(),undo:()=>{if(document.activeElement?.isContentEditable)document.execCommand('undo');else undo();},redo:()=>{if(document.activeElement?.isContentEditable)document.execCommand('redo');else redo();}};commands[action]?.();});
  }
  // Editor Modules
  const {bindTypographyStudio}=window.SkoshEditorTypography.create({$,uid,clone,state,toast,mutate,selectedFrame,selectionLocked,styleChange});
  const {bindToolbarCustomization,bindRibbonNavigation}=window.SkoshEditorRibbon.create({$,localGet,localSet});
  const {bindMasterStudio}=window.SkoshEditorParents.create({MM,Layout,$,uid,clone,clamp,number,state,toast,mutate,attempt,currentPage});
  const {showRevisions,bindRevisions}=window.SkoshEditorRevisions.create({$,state,toast,selectPage,selectFrame,showError,onClick});
  const {printFramesFor,productionSideMarkup,printHtml,exportPdf,describePublicationFormat,exportSelectedPublication,exportInterchange}=window.SkoshEditorExports.create({Publication,Objects,$,clamp,safe,number,printFont,effectiveStyle,state,toast,frameInsets,printComposition,styleProperties,masterMarkup,savePathName,showError});
  const {measureTextOverflow,checkPublication,renderPreflightIssues,copyPreflight,openPreflight}=window.SkoshEditorPreflight.create({MM,Publication,Objects,$,effectiveStyle,state,applyInsets,frameComposition,selectPage,selectFrame,styleProperties,applyParagraphGap,toggleFocusMode});
  const {openPrintLab,bindPrintLab}=window.SkoshEditorPrint.create({MM,Publication,$,clamp,round,state,toast,savePathName,productionSideMarkup,printHtml,exportPdf,showError,onClick,measureTextOverflow});
  const {cancelGenealogyBatch,importGenealogy,invalidateGenealogyView,refreshGenealogyView,appendGenealogyChart,appendGenealogyPhoto,generateGenealogy,exportGenealogyCsv,generateGenealogyBatch}=window.SkoshEditorGenealogy.create({$,uid,clone,safe,newPage,defaultStyle,textFrame,starterProject,sanitizeHtml,state,toast,mutate,savePathName,splitRichHtml,reflowStory,showError});
  let preferences=loadPreferences();applyPreferences(preferences);
  try{$('#doc-name').value=state.doc.name;bind();render();void restoreRecovery();}catch(error){console.error('Skosh Press startup failed',error);const bar=$('#status-text');if(bar)bar.textContent='Startup error: '+error.message;}
})();
