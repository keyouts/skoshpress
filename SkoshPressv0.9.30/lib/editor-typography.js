'use strict';
(function(root){
  function create({$,uid,clone,state,toast,mutate,selectedFrame,selectionLocked,styleChange}){
    const PixelFont=window.SkoshPixelFont;
    // Typography Studio
    function bindTypographyStudio(){
      const dialog=$('#typography-studio-dialog'),designPicker=$('#studio-design'),charPicker=$('#studio-glyph');
      const board=$('#studio-vector-canvas'),VectorFont=window.SkoshVectorFont,SvgGlyph=window.SkoshSvgGlyph;
      const Word=window.SkoshTypeWorkspace,wordBoard=$('#studio-word-canvas'),GlyphTools=window.SkoshGlyphTools;
      const Outline=window.SkoshOutlineOperations,FontVariations=window.SkoshFontVariations;
      const Components=window.SkoshGlyphComponents,Integrity=window.SkoshFontIntegrity,Spacing=window.SkoshSpacingStudio,Master=window.SkoshMasterCompatibility,Specimen=window.SkoshTypeSpecimen;
      const Ink=window.SkoshLetteringInk;
      let paintTool='edit',stroke=null;
      let wordDrag=null,wordSelectionIndex=0;
      const SVGNS='http://www.w3.org/2000/svg';
      let draft=null,currentChar='A',activeStyle='Regular',activeKind='base',activeSequence='',activeAlt=0,selection=null,drawMode=false,drawPoints=[];
      const starterCache=new Map(),history=[],redoHistory=[];
      const Workbench=window.SkoshTypeWorkbench,GeneratedCheck=window.SkoshGeneratedFontCheck;
      let glyphPage=0,visibleGlyphs=[];
      let masterReport=null,reviewedIndex=-1,integrityReport=null;
      let specimenFace=null,specimenFont=null,specimenSerial=0,specimenDraftDirty=true;
      for(const [label,chars] of PixelFont.REPERTOIRE){
        const group=document.createElement('optgroup');group.label=label;
        for(const char of chars){
          const name=char===' '?'Space':char==='\u00a0'?'Nonbreaking space':char==='\u00ad'?'Soft hyphen':char;
          group.append(new Option(chars===PixelFont.CHARS?name:`${name} · U+${char.codePointAt(0).toString(16).toUpperCase().padStart(4,'0')}`,char));
          $('#studio-copy-from').add(new Option(name,char));
          if(chars===PixelFont.CHARS&&char!==' ')$('#studio-alt-char').add(new Option(char,char));
        }
        charPicker.append(group);
        $('#studio-glyph-group').add(new Option(label,label));
      }
      $('#studio-copy-from').value='B';
      $('#studio-alt-char').value='A';
      const node=(type,attrs={},parent=board)=>{
        const el=document.createElementNS(SVGNS,type);
        for(const [key,value] of Object.entries(attrs))el.setAttribute(key,String(value));
        parent.append(el);return el;
      };
      function traceTemplate(ch){
        if(ch===' ')return [];
        const w=160,h=210,canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
        const ctx=canvas.getContext('2d',{willReadFrequently:true});
        ctx.clearRect(0,0,w,h);ctx.fillStyle='#000';
        let size=172;ctx.font=`700 ${size}px Arial, sans-serif`;
        while(ctx.measureText(ch).width>w-8&&size>80){size-=4;ctx.font=`700 ${size}px Arial, sans-serif`;}
        ctx.fillText(ch,(w-ctx.measureText(ch).width)/2,175);
        const rgba=ctx.getImageData(0,0,w,h).data,bits=new Uint8Array(w*h);
        for(let i=0;i<bits.length;i++)bits[i]=rgba[i*4+3]>115?1:0;
        return VectorFont.traceBitmap(bits,w,h);
      }
      function template(ch){
        if(!starterCache.has(ch))starterCache.set(ch,traceTemplate(ch));
        return starterCache.get(ch);
      }
      function glyphFor(ch,style=activeStyle){
        const stored=(style==='Regular'?draft.glyphs:draft.variants?.[style]?.glyphs)?.[ch]??draft.glyphs[ch];
        return stored??(draft.componentLinks?.[ch]?.length?[]:template(ch));
      }
      function composed(ch,style=activeStyle,outline=glyphFor(ch,style)){
        const base=Components.resolve(outline,draft.components||{},draft.componentLinks?.[ch]||[],false);
        return Spacing.resolveSpacing(base,draft,ch).glyph;
      }
      function refreshVariationControls(){
        $('#studio-variant-select').value=activeStyle;
        $('#studio-variant-create').disabled=activeStyle==='Regular';
        $('#studio-variant-delete').disabled=activeStyle==='Regular'||!draft?.variants?.[activeStyle];
        $('#studio-variant-state').textContent=activeStyle==='Regular'?'Editing Regular':draft?.variants?.[activeStyle]?`Editing ${activeStyle} face`:`${activeStyle} uses Regular until created`;
      }
      function markSpecimenStale(){
        specimenDraftDirty=true;
        if(integrityReport){
          integrityReport=null;
          $('#studio-integrity-summary').textContent='Design changed. Run the integrity check again.';
          $('#studio-integrity-counts').textContent='';
          $('#studio-integrity-results').replaceChildren();
        }
        if($('#studio-specimen-render').disabled){
          specimenSerial++;
          $('#studio-specimen-render').disabled=false;
          $('#studio-specimen-status').textContent='Design changed during preview. Refresh the proof.';
        }
        if(specimenFont)$('#studio-specimen-status').textContent='Font design or spacing changed. Refresh compiled-font proof to reflect current edits.';
      }
      function markMasterReviewStale(){
        markSpecimenStale();
        $('#studio-master-word-status').textContent='Outlines changed. Refresh the interpolated word proof.';
        if(!masterReport)return;
        masterReport=null;reviewedIndex=-1;
        $('#studio-master-summary').textContent='Design changed since the last compatibility review. Recheck before exporting.';
        $('#studio-master-next').disabled=true;
        $('#studio-master-issues').replaceChildren();
      }
      function showMasterPlaceholder(svg,lines){
        const top=480-(lines.length-1)*33;
        for(const [index,message] of lines.entries()){
          const text=document.createElementNS(SVGNS,'text');
          text.setAttribute('x','380');
          text.setAttribute('y',String(top+index*66));
          text.setAttribute('text-anchor','middle');
          text.setAttribute('class','studio-master-placeholder');
          text.textContent=message;
          svg.append(text);
        }
      }
      function renderMasterPreview(){
        if(!draft)return;
        const input=$('#studio-master-weight');
        const min=draft.variants?.Light?300:400;
        input.min=String(min);
        if(Number(input.value)<min)input.value=String(min);
        const weight=Number(input.value);
        input.setAttribute('aria-valuetext',`${weight} font weight units`);
        $('#studio-master-weight-value').value=String(weight);
        $('#studio-master-middle-label').textContent=`Interpolated · ${weight}`;
        $('#studio-master-copy').disabled=activeKind!=='base'||activeStyle==='Regular'||!draft.variants?.[activeStyle]||activeStyle==='Italic';
        const issue=Master.inspectGlyph(draft,currentChar,template);
        const status=$('#studio-master-preview-message');
        const glyphName=Master.nameOf(currentChar);
        const choices={Regular:null,Bold:null,Interpolated:null},errors={};
        try{choices.Regular=Master.outline(draft,currentChar,'Regular',template);}catch(error){errors.Regular=error.message;}
        if(draft.variants?.Bold){
          try{choices.Bold=Master.outline(draft,currentChar,'Bold',template);}catch(error){errors.Bold=error.message;}
          try{choices.Interpolated=Master.interpolate(draft,currentChar,weight,template);}catch(error){errors.Interpolated=error.message;}
        }
        const elements=[['Regular','studio-master-regular'],['Interpolated','studio-master-interpolated'],['Bold','studio-master-bold']];
        for(const [face,id] of elements){
          const svg=$('#'+id);svg.replaceChildren();
          const guide=document.createElementNS(SVGNS,'line');guide.setAttribute('x1','0');guide.setAttribute('x2','760');guide.setAttribute('y1','800');guide.setAttribute('y2','800');guide.setAttribute('class','studio-master-guide');svg.append(guide);
          let placeholder=null;
          if(face!=='Regular'&&!draft.variants?.Bold)placeholder=['Generate a Bold master','under Font Variations'];
          else if(errors[face])placeholder=['Preview unavailable','Check master outlines'];
          else if(!choices[face]?.length)placeholder=['No outline for','this glyph'];
          if(placeholder)showMasterPlaceholder(svg,placeholder);
          else {
            const path=document.createElementNS(SVGNS,'path');path.setAttribute('d',VectorFont.path(choices[face]));
            path.setAttribute('class','studio-master-outline');svg.append(path);
          }
          svg.setAttribute('aria-label',`${face} outline preview for ${glyphName}${face==='Interpolated'?`, weight ${weight}`:''}.${placeholder?' '+placeholder.join(' ')+'.':''}`);
        }
        renderMasterOverlay();
        if(!draft.variants?.Bold)status.textContent='Generate a Bold master under Font Variations to enable interpolation.';
        else if(issue.level!=='ok')status.textContent=`${glyphName}: ${issue.problems.map(p=>p.message).join(' ')}`;
        else if(Object.keys(errors).length)status.textContent=`${glyphName}: ${Object.values(errors).join(' ')}`;
        else status.textContent=`${glyphName}: source outlines are compatible at ${weight} weight units.`;
      }
      function renderMasterOverlay(){
        if(!draft)return;
        const face=$('#studio-overlay-face').value;
        const svg=$('#studio-master-overlay'),status=$('#studio-overlay-summary');
        const glyphName=Master.nameOf(currentChar);
        svg.replaceChildren();
        svg.setAttribute('aria-label',`Overlaid Regular and ${face} master for ${glyphName}`);
        if(!draft.variants?.[face]){
          showMasterPlaceholder(svg,[`Generate a ${face} master`,'under Font Variations']);
          svg.setAttribute('aria-label',`Overlay unavailable for ${glyphName}. Generate a ${face} master under Font Variations.`);
          status.textContent=`Generate a ${face} master under Font Variations to compare outlines and anchors.`;
          return;
        }
        try{
          const result=Master.overlay(draft,currentChar,face,template);
          if(!result.regular.length&&!result.other.length){
            showMasterPlaceholder(svg,['No outline for','this glyph']);
            svg.setAttribute('aria-label',`No outline for ${glyphName} in either the Regular or ${face} master.`);
            status.textContent=`${glyphName}: neither master has an outline for this glyph.`;
            return;
          }
          const guide=document.createElementNS(SVGNS,'line');
          for(const [key,value] of Object.entries({x1:0,y1:800,x2:760,y2:800,class:'studio-master-guide'}))guide.setAttribute(key,String(value));
          svg.append(guide);
          for(const [glyph,cls] of [[result.regular,'studio-overlay-regular'],[result.other,'studio-overlay-other']]){
            if(!glyph.length)continue;
            const path=document.createElementNS(SVGNS,'path');path.setAttribute('d',VectorFont.path(glyph));path.setAttribute('class',cls);svg.append(path);
          }
          const nodes=$('#studio-overlay-nodes').checked,links=$('#studio-overlay-links').checked;
          for(const entry of result.matches){
            if(links){const line=document.createElementNS(SVGNS,'line');
              for(const [key,value] of Object.entries({x1:entry.regular[0],y1:entry.regular[1],x2:entry.other[0],y2:entry.other[1],class:'studio-overlay-link'}))line.setAttribute(key,String(value));
              svg.append(line);
            }
            if(nodes){
              for(const [point,cls] of [[entry.regular,'studio-overlay-anchor-base'],[entry.other,'studio-overlay-anchor-other']]){
                const dot=document.createElementNS(SVGNS,'circle');
                for(const [key,value] of Object.entries({cx:point[0],cy:point[1],r:6,class:cls}))dot.setAttribute(key,String(value));
                svg.append(dot);
              }
            }
          }
          if(nodes)for(const entry of result.matches.slice(0,24)){
            const label=document.createElementNS(SVGNS,'text');
            label.setAttribute('x',String((entry.regular[0]+entry.other[0])/2+9));
            label.setAttribute('y',String((entry.regular[1]+entry.other[1])/2-9));
            label.setAttribute('class','studio-overlay-anchor-label');
            label.textContent=`${entry.contour+1}:${entry.anchor+1}`;
            svg.append(label);
          }
          if(nodes)for(const entry of result.unmatched){
            const dot=document.createElementNS(SVGNS,'circle');
            for(const [key,value] of Object.entries({cx:entry.position[0],cy:entry.position[1],r:9,class:'studio-overlay-orphan'}))dot.setAttribute(key,String(value));
            svg.append(dot);
          }
          const state=result.issue?.level==='error'?'Incompatible topology':result.issue?.level==='warning'?'Check winding direction':'Matching contour and anchor counts';
          status.textContent=`${glyphName} · ${face}: ${state}. ${result.matches.length} paired anchors, ${result.unmatched.length} unpaired within preview.${result.limited?' Anchor display capped at 220 for readability.':''}${result.issue?' '+result.issue.reason:''}`;
        }catch(error){
          showMasterPlaceholder(svg,['Overlay unavailable','Check master outlines']);
          svg.setAttribute('aria-label',`Overlay unavailable for ${glyphName}. Check ${face} master outlines.`);
          status.textContent=`Overlay unavailable: ${error.message}`;
        }
      }
      $('#studio-overlay-face').addEventListener('change',renderMasterOverlay);
      $('#studio-overlay-nodes').addEventListener('change',renderMasterOverlay);
      $('#studio-overlay-links').addEventListener('change',renderMasterOverlay);
      function checkMasterCompatibility(){
        masterReport=Master.inspect(draft,template);reviewedIndex=-1;
        const report=masterReport,host=$('#studio-master-issues');host.replaceChildren();
        $('#studio-master-summary').textContent=`${report.ready?'Masters structurally compatible':'Variable export needs attention'} · ${report.total-report.errors.length}/${report.total} glyphs without blocking topology errors · ${report.errors.length} errors · ${report.warnings.length} advisories`;
        const needsReview=report.glyphs.filter(item=>item.level!=='ok');
        $('#studio-master-next').disabled=!needsReview.length;
        for(const entry of needsReview){
          const li=document.createElement('li');li.dataset.level=entry.level;
          const face=entry.problems[0]?.face||'Bold';
          const button=document.createElement('button');button.type='button';button.className='studio-master-issue-link';
          button.textContent=`Review ${face}: ${entry.label}`;
          button.setAttribute('aria-label',`Review ${face} master glyph ${entry.label}: ${entry.problems.map(p=>p.message).join(' ')}`);
          button.addEventListener('click',()=>goToMasterIssue(entry));li.append(button);
          const detail=document.createElement('span');detail.textContent=' · '+entry.problems.map(p=>p.message).join(' ');li.append(detail);host.append(li);
        }
        if(!needsReview.length){const li=document.createElement('li');li.textContent=report.missingBold?'No Bold master yet. Generate Bold from Regular to begin.':'No contour-count, anchor-count, or direction differences identified.';host.append(li);}
        for(const notice of report.notices){const li=document.createElement('li');li.textContent=notice;host.append(li);}
        return report;
      }
      function goToMasterIssue(entry){
        const face=entry.problems[0]?.face||'Bold';
        const previousStyle=activeStyle;
        if(draft.variants?.[face])activeStyle=face;
        else activeStyle='Regular';
        if(activeStyle!==previousStyle){history.length=0;redoHistory.length=0;}
        focusGlyph('b'+entry.char);
        $('#studio-status').textContent=`Reviewing ${entry.label} in ${activeStyle}: ${entry.problems.map(p=>p.message).join(' ')}`;
        $('#studio-vector-canvas').scrollIntoView({block:'nearest'});
      }
      $('#studio-master-check').addEventListener('click',()=>{
        if(!draft)return;
        try{checkMasterCompatibility();}catch(error){$('#studio-master-summary').textContent='Compatibility review failed: '+error.message;}
      });
      $('#studio-master-next').addEventListener('click',()=>{
        if(!masterReport)return;
        const issues=masterReport.glyphs.filter(item=>item.level!=='ok');if(!issues.length)return;
        reviewedIndex=(reviewedIndex+1)%issues.length;goToMasterIssue(issues[reviewedIndex]);
      });
      $('#studio-master-weight').addEventListener('input',renderMasterPreview);
      $('#studio-master-copy').addEventListener('click',()=>{
        if(!draft||activeKind!=='base'||!['Light','Bold'].includes(activeStyle)||!draft.variants?.[activeStyle])return;
        if(!window.confirm(`Replace the ${activeStyle} outline for ${Master.nameOf(currentChar)} with the Regular outline? This is undoable and linked components stay linked.`))return;
        const source=VectorFont.copy(glyphFor(currentChar,'Regular'));
        const applied=edit(glyph=>glyph.splice(0,glyph.length,...source));
        if(applied)$('#studio-status').textContent=`Copied Regular contour structure into ${activeStyle} ${Master.nameOf(currentChar)}. Move anchors to develop the weight, then recheck compatibility.`;
      });
      const key=()=>activeKind==='ligature'?`l${activeSequence}`:activeKind==='alternate'?`a${currentChar}${activeAlt}`:`b${currentChar}`;
      function glyphAt(target){
        if(target.startsWith('l'))return draft.ligatures[target.slice(1)]?.glyph;
        if(target.startsWith('a'))return draft.alternates[target[1]]?.[Number(target.slice(2))];
        const char=target.slice(1);return glyphFor(char);
      }
      function storeGlyph(target,glyph){
        if(target.startsWith('l'))draft.ligatures[target.slice(1)].glyph=glyph;
        else if(target.startsWith('a'))draft.alternates[target[1]][Number(target.slice(2))]=glyph;
        else if(activeStyle==='Regular')draft.glyphs[target.slice(1)]=glyph;
        else{draft.variants[activeStyle]??={glyphs:{}};draft.variants[activeStyle].glyphs[target.slice(1)]=glyph;}
      }
      function current(){return draft?glyphAt(key()):[];}
      function targetName(){return activeKind==='ligature'?`Ligature ${activeSequence}`:activeKind==='alternate'?`Alternate ${activeAlt+1} for ${currentChar}`:`${activeStyle} glyph ${currentChar}`;}
      function focusGlyph(target){
        if(target.startsWith('l')){activeKind='ligature';activeSequence=target.slice(1);currentChar=activeSequence[0];}
        else if(target.startsWith('a')){activeKind='alternate';currentChar=target[1];activeAlt=Number(target.slice(2));}
        else{activeKind='base';currentChar=target.slice(1);}
        charPicker.value=currentChar;selection=null;drawPoints=[];drawMode=false;
        refreshMetrics();renderEditor();
      }
      // Glyph Transactions
      function snapshotGlyph(target){
        const face=activeStyle==='Regular'?draft:draft.variants[activeStyle];
        const inherited=target.startsWith('b')&&!Object.hasOwn(face?.glyphs??{},target.slice(1));
        return {key:target,inherited,missingFace:!face,glyph:inherited?null:VectorFont.copy(glyphAt(target))};
      }
      function restoreGlyph(entry){
        if(!entry.inherited)storeGlyph(entry.key,entry.glyph);
        else{
          const face=activeStyle==='Regular'?draft:draft.variants[activeStyle];
          if(face)delete face.glyphs[entry.key.slice(1)];
          if(entry.missingFace&&activeStyle!=='Regular'&&face&&!Object.keys(face.glyphs).length)delete draft.variants[activeStyle];
        }
        markMasterReviewStale();focusGlyph(entry.key);
      }
      function edit(change){
        if(!draft)return false;
        if(busy()){$('#studio-status').textContent='Finish or cancel the current gesture first.';return false;}
        const target=key(),previous=snapshotGlyph(target),next=VectorFont.copy(current());
        try{
          change(next);
          if(!VectorFont.valid(next))throw new Error('This letter has reached its contour, coordinate or anchor limit.');
          if(activeKind==='base'&&draft.componentLinks?.[currentChar]?.length)
            Components.resolve(next,draft.components,draft.componentLinks[currentChar],true);
        }catch(error){
          $('#studio-status').textContent=error.message||'Could not change this outline.';
          return false;
        }
        if(!previous.inherited&&JSON.stringify(next)===JSON.stringify(previous.glyph))return true;
        history.push(previous);if(history.length>40)history.shift();redoHistory.length=0;
        storeGlyph(target,next);markMasterReviewStale();renderEditor();return true;
      }
      function renderGlyphWorkbench(){
        if(!draft||!$('#studio-workbench-panel').open)return;
        const chars=Workbench.search(draft,$('#studio-glyph-query').value,$('#studio-glyph-group').value,$('#studio-glyph-filter').value,activeStyle);
        glyphPage=Math.max(0,Math.min(glyphPage,Math.ceil(chars.length/64)-1));visibleGlyphs=chars.slice(glyphPage*64,glyphPage*64+64);
        const grid=$('#studio-glyph-grid');grid.replaceChildren();
        for(const ch of visibleGlyphs){const btn=document.createElement('button');btn.type='button';btn.textContent=/^\p{M}$/u.test(ch)?'◌'+ch:ch===' '?'␣':ch;btn.title=Master.nameOf(ch);btn.setAttribute('aria-label',btn.title);btn.dataset.authored=String(Workbench.authored(draft,ch,activeStyle));btn.setAttribute('aria-current',String(ch===currentChar));btn.addEventListener('click',()=>focusGlyph('b'+ch));grid.append(btn);}
        $('#studio-glyph-count').textContent=`${chars.length} matches · ${chars.length?glyphPage*64+1:0}–${Math.min(chars.length,(glyphPage+1)*64)} · underline indicates authored`;
        $('#studio-glyph-prev').disabled=glyphPage===0;$('#studio-glyph-next').disabled=(glyphPage+1)*64>=chars.length;
      }
      // Batch History
      function changeEntries(before,after){
        const patches=[];
        for(const field of ['glyphs','advances','leftBearings','kerning','components','componentLinks','variants']){
          const a=before[field]||{},b=after[field]||{};
          for(const k of new Set([...Object.keys(a),...Object.keys(b)])){
            if(field==='variants'){
              const aa=a[k]?.glyphs||{},bb=b[k]?.glyphs||{};
              for(const ch of new Set([...Object.keys(aa),...Object.keys(bb)]))if(JSON.stringify(aa[ch])!==JSON.stringify(bb[ch]))patches.push({field,face:k,k:ch,before:aa[ch],after:bb[ch]});
            }else if(JSON.stringify(a[k])!==JSON.stringify(b[k]))patches.push({field,k,before:a[k],after:b[k]});
          }
        }
        return patches;
      }
      function applyPatches(patches,side){
        for(const p of patches){const dest=p.field==='variants'?draft.variants[p.face].glyphs:(draft[p.field]??={});if(p[side]===undefined)delete dest[p.k];else dest[p.k]=clone(p[side]);}
        markMasterReviewStale();refreshMetrics();refreshKerningList();renderEditor();
      }
      function commitWorkbench(next,message){
        validatePlacements(next);
        const patches=changeEntries(draft,next);if(!patches.length)return;
        if(JSON.stringify(patches).length>4*1024*1024)throw new Error('Batch exceeds the undo budget; use fewer characters.');
        history.push({patches:clone(patches)});while(history.length>40||history.reduce((n,h)=>n+(h.patches?JSON.stringify(h.patches).length:0),0)>8*1024*1024)history.shift();redoHistory.length=0;
        applyPatches(patches,'after');$('#studio-status').textContent=message;
      }
      function workbenchLookup(ch,face,fallback){
        if(Workbench.authored(draft,ch,face)||PixelFont.CHARS.includes(ch))return VectorFont.copy(glyphFor(ch,face));
        if(fallback)return VectorFont.copy(template(fallback));
        if(/^\p{M}$/u.test(ch))throw new Error('Draw combining mark '+Master.nameOf(ch)+' first.');
        return VectorFont.copy(template(ch));
      }
      $('#studio-workbench-panel').addEventListener('toggle',renderGlyphWorkbench);
      for(const id of ['studio-glyph-group','studio-glyph-query','studio-glyph-filter'])$('#'+id).addEventListener(id==='studio-glyph-query'?'input':'change',()=>{glyphPage=0;renderGlyphWorkbench();});
      $('#studio-glyph-prev').addEventListener('click',()=>{glyphPage--;renderGlyphWorkbench();});$('#studio-glyph-next').addEventListener('click',()=>{glyphPage++;renderGlyphWorkbench();});
      $('#studio-batch-add').addEventListener('click',()=>{try{$('#studio-batch-chars').value=Workbench.selection($('#studio-batch-chars').value+currentChar).join('');}catch(error){$('#studio-status').textContent=error.message;}});
      $('#studio-batch-page').addEventListener('click',()=>{$('#studio-batch-chars').value=visibleGlyphs.join('');});
      $('#studio-batch-operation').addEventListener('change',()=>{$('#studio-batch-value').value=({compose:24,advance:780,bearing:40,kern:-40})[$('#studio-batch-operation').value]??0;});
      $('#studio-batch-run').addEventListener('click',()=>{try{
        const chars=Workbench.selection($('#studio-batch-chars').value),op=$('#studio-batch-operation').value,value=Number($('#studio-batch-value').value);
        if(op==='copy'&&activeStyle==='Regular')throw new Error('Select a non-Regular master first.');
        if(['compose','center','copy'].includes(op)&&!window.confirm(`Replace the selected ${chars.length} outline(s) in ${activeStyle}?`))return;
        const next=Workbench.batch(draft,chars,op,{value,gap:value,right:$('#studio-batch-right').value},workbenchLookup,activeStyle);
        commitWorkbench(next,`Applied ${op} to ${chars.length} characters. Undo glyph reverses the batch.`);
      }catch(error){$('#studio-status').textContent=error.message;}});
      function convertPixelDesign(d){
        const converted={id:d.id,name:d.name,kind:'vector',glyphs:{},spacing:0,advances:{},kerning:{}};
        for(const [char,rows] of Object.entries(d.glyphs)){
          if(!PixelFont.isGlyph(rows))continue;
          const w=160,h=210,bits=new Uint8Array(w*h);
          for(let y=0;y<h;y++)for(let x=0;x<w;x++){
            const py=Math.floor(y*12/h),px=Math.floor(x*8/w);
            bits[y*w+x]=rows[py][px]==='1'?1:0;
          }
          converted.glyphs[char]=VectorFont.traceBitmap(bits,w,h);
        }
        return converted;
      }
      async function refreshLibraryPicker(preferred=''){
        const picker=$('#studio-library-picker');
        if(!window.skoshPressAPI?.listStudioFonts)return;
        try{
          const previous=preferred||picker.value;
          picker.replaceChildren(new Option('Select a saved library font…',''));
          for(const font of await window.skoshPressAPI.listStudioFonts())picker.add(new Option(font.name,font.id));
          picker.value=[...picker.options].some(o=>o.value===previous)?previous:'';
        }catch(error){$('#studio-status').textContent='Font library: '+error.message;}
      }
      function refreshComponents(){
        if(!draft)return;
        const picker=$('#studio-component-select'),previous=picker.value;
        picker.replaceChildren(new Option('Select a component…',''));
        for(const [id,component] of Object.entries(draft.components||{}))picker.add(new Option(component.name,id));
        picker.value=Object.hasOwn(draft.components||{},previous)?previous:'';
        const links=$('#studio-component-links'),oldLink=links.value;
        links.replaceChildren(new Option('Select a linked placement…',''));
        if(activeKind==='base')for(const [i,link] of (draft.componentLinks?.[currentChar]||[]).entries()){
          links.add(new Option(`${draft.components[link.id]?.name||'Missing'} · (${link.dx}, ${link.dy}) · ${link.scale}%`,String(i)));
        }
        links.value=oldLink!==''&&Number(oldLink)<(draft.componentLinks?.[currentChar]?.length||0)?oldLink:'';
        $('#studio-component-unlink').disabled=links.value==='';
        $('#studio-component-place').disabled=activeKind!=='base'||!picker.value;
        $('#studio-component-create').disabled=!selection||!current()?.[selection.ci];
        $('#studio-component-update').disabled=!selection||!picker.value;
        $('#studio-component-delete').disabled=!picker.value;
      }
      function refreshDesignPicker(){
        designPicker.replaceChildren(new Option('New unsaved design',''));
        for(const d of state.doc.fontDesigns||[])designPicker.add(new Option(d.name,d.id));
        designPicker.value=(state.doc.fontDesigns||[]).some(d=>d.id===draft?.id)?draft.id:'';
      }
      function loadDesign(id,libraryDesign=null){
        const stored=libraryDesign||(state.doc.fontDesigns||[]).find(d=>d.id===id);
        draft=stored?(stored.kind==='vector'?clone(stored):convertPixelDesign(stored)):
          {id:'font-'+uid().toLowerCase(),name:'My Skosh Vector',kind:'vector',glyphs:{},spacing:0,advances:{},kerning:{}};
        draft.spacing??=0;draft.advances??={};draft.kerning??={};draft.leftBearings??={};draft.kerningClasses??={left:{},right:{}};draft.classKerning??={};draft.ligatures??={};draft.alternates??={};draft.variants??={};draft.components??={};draft.componentLinks??={};
        $('#studio-word').value=Word.cleanWord(draft.previewWord??'AVATAR')||'AVATAR';
        draft.previewWord=$('#studio-word').value;
        resetViewTools();view={x:0,y:0,z:1};$('#letter-view').open=false;
        group=[];groupSource=null;
        scopeTarget='';paintTool='edit';currentChar='A';activeStyle='Regular';activeKind='base';activeSequence='';activeAlt=0;wordSelectionIndex=Word.cleanWord($('#studio-word').value).indexOf('A');if(wordSelectionIndex<0)wordSelectionIndex=null;charPicker.value=currentChar;selection=null;drawMode=false;drawPoints=[];history.length=0;redoHistory.length=0;
        $('#studio-name').value=draft.name;
        $('#studio-status').textContent=stored?.kind!=='vector'&&stored?'Legacy pixel design converted to editable vector outlines. Save to keep the conversion.':'Choose Brush to draw freehand, or Edit points to refine curves.';
        masterReport=null;reviewedIndex=-1;$('#studio-master-issues').replaceChildren();
        $('#studio-master-summary').textContent='Create a Bold master, then check compatibility.';
        $('#studio-master-word-status').textContent='';const proof=$('#studio-master-word-canvas');proof.getContext('2d').clearRect(0,0,proof.width,proof.height);
        $('#studio-batch-chars').value='';glyphPage=0;
        refreshDesignPicker();refreshMetrics();refreshKerningList();refreshFeatureLists();refreshVariationControls();renderEditor();
        integrityReport=null;$('#studio-integrity-summary').textContent='';$('#studio-integrity-counts').textContent='';$('#studio-integrity-results').replaceChildren();
        $('#studio-specimen-render').disabled=false;specimenDraftDirty=true;specimenSerial++;if(specimenFont){document.fonts.delete(specimenFont);specimenFont=null;}specimenFace=null;
        $('#studio-specimen-preset').value='lorem';$('#studio-specimen-text').value=Specimen.PRESETS.lorem;$('#studio-specimen-status').textContent='Select a sample and refresh to proof its compiled font.';$('#studio-specimen-coverage').textContent='';
      }
      function refreshMetrics(){
        if(!draft)return;
        $('#studio-spacing').value=String(draft.spacing??0);
        $('#studio-advance').value=String(draft.advances?.[currentChar]??780);
        $('#studio-advance').disabled=activeKind!=='base';$('#studio-reset-advance').disabled=activeKind!=='base';
        $('#studio-liga-advance').disabled=activeKind!=='ligature';
        if(activeKind==='ligature')$('#studio-liga-advance').value=String(draft.ligatures[activeSequence]?.advance??780);
        refreshKerningValue();refreshAdvancedSpacing();
      }
      function refreshAdvancedSpacing(){
        const base=Components.resolve(glyphFor(currentChar),draft.components||{},draft.componentLinks?.[currentChar]||[],false);
        const ink=Spacing.resolveSpacing(base,draft,currentChar);
        $('#studio-bearing-left').value=String(Math.round(ink.left));
        $('#studio-bearing-right').value=String(Math.round(ink.right));
        const disabled=activeKind!=='base';
        for(const id of ['studio-bearing-left','studio-bearing-right','studio-bearing-left-set','studio-bearing-right-set','studio-bearing-reset'])$('#'+id).disabled=disabled;
        const list=$('#studio-class-list'),previous=list.value;list.replaceChildren(new Option('Select class pair…',''));
        for(const [pair,val] of Object.entries(draft.classKerning||{}).sort(([a],[b])=>a.localeCompare(b)))list.add(new Option(`${pair} · ${val>0?'+':''}${val}`,pair));
        list.value=Object.hasOwn(draft.classKerning||{},previous)?previous:'';
        $('#studio-class-remove').disabled=!list.value;
      }
      function refreshKerningValue(){
        const pair=$('#studio-kern-pair').value;
        $('#studio-kern-value').value=String(draft?.kerning?.[pair]??0);
      }
      function refreshKerningList(){
        const picker=$('#studio-kern-list');
        const previous=picker.value;
        picker.replaceChildren(new Option('Select a pair…',''));
        for(const [pair,value] of Object.entries(draft?.kerning||{}).sort(([a],[b])=>a.localeCompare(b))){
          const label=pair.replace(/ /g,'␣');picker.add(new Option(`${label}  ${value>0?'+':''}${value}`,pair));
        }
        picker.value=Object.hasOwn(draft?.kerning||{},previous)?previous:'';
      }
      function refreshFeatureLists(){
        if(!draft)return;
        const liga=$('#studio-liga-list'),oldLiga=liga.value;
        liga.replaceChildren(new Option('Choose a ligature…',''));
        for(const seq of Object.keys(draft.ligatures).sort())liga.add(new Option(seq,seq));
        liga.value=activeKind==='ligature'?activeSequence:(Object.hasOwn(draft.ligatures,oldLiga)?oldLiga:'');
        $('#studio-liga-edit').disabled=$('#studio-liga-remove').disabled=!liga.value||activeStyle!=='Regular';
        if(activeKind==='ligature')$('#studio-liga-sequence').value=activeSequence;
        const alt=$('#studio-alt-list'),oldAlt=alt.value;
        alt.replaceChildren(new Option('Choose an alternate…',''));
        for(const [ch,versions] of Object.entries(draft.alternates).sort(([a],[b])=>a.localeCompare(b))){
          versions.forEach((_,i)=>alt.add(new Option(`${ch} · variation ${i+1}`,`a${ch}${i}`)));
        }
        alt.value=activeKind==='alternate'?key():oldAlt;
        if(![...alt.options].some(o=>o.value===alt.value))alt.value='';
        $('#studio-alt-edit').disabled=$('#studio-alt-remove').disabled=!alt.value||activeStyle!=='Regular';
        for(const id of ['studio-liga-create','studio-alt-create','studio-liga-advance'])$('#'+id).disabled=activeStyle!=='Regular';
        $('#studio-feature-target').textContent='Editing '+targetName();
        $('#studio-feature-base').disabled=activeKind==='base';
      }
      function sampleLigature(seq){
        const nodes=[],parts=[...seq];
        for(let i=0;i<parts.length;i++){
          const part=draft.glyphs[parts[i]]??template(parts[i]);
          for(const contour of part){
            if(nodes.length>=VectorFont.MAX_CONTOURS)break;
            nodes.push(contour.map(p=>p.map((v,j)=>j%2===0?Math.round((v/parts.length+i*690/parts.length+8)*10)/10:v)));
          }
        }
        return VectorFont.valid(nodes)?nodes:VectorFont.copy(draft.glyphs[seq[0]]??template(seq[0]));
      }
      function drawFeatureProof(){
        if(!draft)return;
        const canvas=$('#studio-feature-proof'),ctx=canvas.getContext('2d');
        ctx.setTransform(1,0,0,1,0,0);ctx.fillStyle='#fcfbf7';ctx.fillRect(0,0,canvas.width,canvas.height);
        const content=$('#studio-feature-proof-text').value.slice(0,40),useLiga=$('#studio-feature-preview-liga').checked;
        const alternate=Number($('#studio-feature-preview-alt').value),runs=[];
        for(let i=0;i<content.length;){
          let seq='';
          if(useLiga)for(const count of [3,2]){const part=content.slice(i,i+count);if(part.length===count&&draft.ligatures[part]){seq=part;break;}}
          if(seq){const entry=draft.ligatures[seq];runs.push({glyph:entry.glyph,width:entry.advance,source:seq,kind:'ligature'});i+=seq.length;continue;}
          const ch=content[i++];
          if(!PixelFont.isSupportedChar(ch))continue;
          const alt=alternate>0?draft.alternates[ch]?.[alternate-1]:null;
          runs.push({glyph:alt??composed(ch),width:VectorFont.advanceFor(draft,ch),source:ch,kind:alt?'alternate':'base'});
        }
        const total=runs.reduce((sum,r)=>sum+r.width,0)||750,scale=Math.min(.13,718/total);
        let x=10;for(const run of runs){
          if(run.glyph?.length){ctx.save();ctx.translate(x,5);ctx.scale(scale,scale);ctx.fillStyle=run.kind==='ligature'?'#8c4b25':run.kind==='alternate'?'#186466':'#163f59';ctx.fill(new Path2D(VectorFont.path(run.glyph)),'nonzero');ctx.restore();}
          x+=run.width*scale;
        }
        ctx.font='11px system-ui,sans-serif';ctx.fillStyle='#6c7382';
        ctx.fillText(`Ligatures ${useLiga?'on':'off'} · stylistic set ${alternate||'off'} · ${Object.keys(draft.ligatures).length} ligatures / ${Object.values(draft.alternates).reduce((n,a)=>n+a.length,0)} alternates`,10,158);
      }
      function refreshOutlineSelectors(glyph){
        const first=$('#studio-boolean-a'),second=$('#studio-boolean-b'),oldA=first.value,oldB=second.value;
        const options=(select,previous,fallback)=>{
          select.replaceChildren();
          glyph.forEach((contour,index)=>select.add(new Option(`Contour ${index+1} · ${contour.length} anchors`,String(index))));
          select.value=Number.isInteger(Number(previous))&&Number(previous)<glyph.length&&previous!==''?previous:String(fallback);
          if(!glyph.length)select.value='';
        };
        options(first,oldA,0);options(second,oldB,glyph.length>1?1:0);
        if(first.value===second.value&&glyph.length>1)second.value=first.value==='0'?'1':'0';
        for(const id of ['studio-boolean-union','studio-boolean-subtract','studio-boolean-intersect'])$('#'+id).disabled=glyph.length<2;
      }
      function renderEditor(){
        stopInk();stopSculpt();
        if(canvasAction){
          const id=canvasAction.id;canvasAction=null;
          if(board.hasPointerCapture(id))board.releasePointerCapture(id);
        }
        board.replaceChildren();const glyph=current();
        if(selection&&!glyph[selection.ci]?.[selection.ni])selection=null;
        if(groupSource!==glyph||selection||!canLasso()){group=[];groupSource=null;}
        if(!canLasso())lassoToggle.checked=false;
        $('#lasso-option').hidden=$('#lasso-help').hidden=!canLasso();
        const painting=paintTool!=='edit';
        board.classList.toggle('inking',painting);
        $('#point-options').hidden=painting;
        $('#ink-taper').hidden=paintTool!=='brush';
        const mirror=$('#studio-mirror').checked&&(drawMode||painting);
        $('#ink-options').hidden=!painting||paintTool==='sculpt';
        $('#sculpt-options').hidden=paintTool!=='sculpt';
        board.setAttribute('aria-describedby','studio-vector-help studio-anchor-description');
        board.setAttribute('aria-keyshortcuts','Enter ArrowLeft ArrowRight ArrowUp ArrowDown');
        for(const tool of ['edit','brush','eraser','sculpt'])$('#studio-'+tool).setAttribute('aria-pressed',String(tool===paintTool));
        $('#ink-count').textContent=group.length?group.length+' selected':glyph.reduce((n,c)=>n+c.length,0)+' points';
        $('#studio-vector-help').hidden=painting||group.length>0;
        $('#group-guide').hidden=!group.length;
        $('#anchor-actions').hidden=!canLasso()||!selection;
        $('#studio-finish').hidden=!drawMode;
        inkHint.textContent=paintTool==='eraser'?'Drag to erase. This retraces all editable outlines in this letter. Linked components stay separate.':'Drag to draw or tap for a dot. Clear letter starts a blank glyph. Switch to Edit points to refine strokes.';
        refreshOutlineSelectors(glyph);refreshFeatureLists();refreshVariationControls();refreshComponents();renderGlyphWorkbench();
        node('rect',{x:0,y:0,width:760,height:960,fill:'#faf9f5'});
        if($('#studio-grid-visible').checked){
          const step=Number($('#studio-grid-step').value)||20;
          for(let x=step;x<760;x+=step)node('line',{x1:x,y1:0,x2:x,y2:960,class:'vector-grid-line'});
          for(let y=step;y<960;y+=step)node('line',{x1:0,y1:y,x2:760,y2:y,class:'vector-grid-line'});
        }
        const advance=activeKind==='ligature'?(draft.ligatures[activeSequence]?.advance??780):VectorFont.advanceFor(draft||{},currentChar);
        if(advance<=760)node('line',{x1:advance,y1:0,x2:advance,y2:960,class:'vector-advance-guide'});
        for(const [y,label] of [[120,'CAP'],[430,'X-HEIGHT'],[800,'BASELINE']]){
          node('line',{x1:0,y1:y,x2:760,y2:y,class:'vector-guide'});
          const text=node('text',{x:10,y:y-10,class:'vector-guide-label','aria-hidden':'true'});text.textContent=label;
        }
        if($('#studio-reference').checked){
          const guide=node('text',{x:380,y:800,'text-anchor':'middle',class:'vector-trace-label','aria-hidden':'true'});guide.textContent=activeKind==='ligature'?activeSequence:currentChar;
        }
        const shape=VectorFont.path(glyph);
        if(shape)node('path',{d:shape,class:'vector-outline'});
        if(activeKind==='base'&&draft.componentLinks?.[currentChar]?.length){
          const attached=Components.resolve([],draft.components,draft.componentLinks[currentChar],false);
          const linkedPath=VectorFont.path(attached);
          if(linkedPath)node('path',{d:linkedPath,class:'vector-outline',fill:'#5575a8',opacity:.62,'pointer-events':'none'});
        }
        if(!painting)glyph.forEach((contour,ci)=>{
          node('path',{d:VectorFont.path([contour]),stroke:'transparent','stroke-width':22,fill:'none',
            'data-role':'contour','data-contour':ci});
          contour.forEach((pt,ni)=>{
            node('circle',{cx:pt[0],cy:pt[1],r:9,class:'vector-anchor'+(inGroup(ci,ni)||selection?.ci===ci&&selection?.ni===ni?' selected':''),
              'aria-pressed':inGroup(ci,ni)||selection?.ci===ci&&selection?.ni===ni,
              'data-role':'anchor','data-contour':ci,'data-point':ni,'role':'button',
              'aria-label':`Anchor ${ni+1} of contour ${ci+1}, ${targetName()}; select then use arrow keys to reposition`,
              'tabindex':selection?.ci===ci&&selection?.ni===ni?'0':'-1'});
          });
        });
        if(!painting&&selection&&glyph[selection.ci]?.[selection.ni]){
          const p=glyph[selection.ci][selection.ni];
          for(const [role,x,y] of [['in',p[2],p[3]],['out',p[4],p[5]]]){
            if(Math.hypot(x-p[0],y-p[1])<2)continue;
            node('line',{x1:p[0],y1:p[1],x2:x,y2:y,class:'vector-handle-line','data-handle':role});
            node('rect',{x:x-9,y:y-9,width:18,height:18,rx:2,class:'vector-handle',
              'data-role':role,'data-contour':selection.ci,'data-point':selection.ni,
              'role':'button','tabindex':'-1','aria-label':`${role==='in'?'Incoming':'Outgoing'} Bézier handle for anchor ${selection.ni+1}`});
          }
        }
        if(mirror){
          node('line',{x1:380,x2:380,y1:0,y2:960,stroke:'#b64d23','stroke-width':3,
            'stroke-dasharray':'13 8','pointer-events':'none','aria-hidden':'true'});
          if(drawPoints.length){
            node('polyline',{points:drawPoints.map(([x,y])=>(760-x)+','+y).join(' '),
              fill:'none',stroke:'#168478','stroke-width':6,'stroke-dasharray':'12 7','aria-hidden':'true'});
            for(const [x,y] of drawPoints)node('circle',{cx:760-x,cy:y,r:8,fill:'#168478','aria-hidden':'true'});
          }
        }
        if(drawPoints.length){
          node('polyline',{points:drawPoints.map(p=>p.join(',')).join(' '),class:'vector-draw-line'});
          for(const p of drawPoints)node('circle',{cx:p[0],cy:p[1],r:8,class:'path-point',fill:'#ce9220'});
        }
        if(mirror&&paintTool==='eraser')inkHint.textContent='Erase on both sides of the guide. Erasing retraces the editable outlines. Linked components stay separate.';
        if(mirror&&paintTool==='brush')inkHint.textContent='Draw either half. The brush reflects across the dashed centerline. Undo removes both sides together.';
        if(paintTool==='brush'&&(Number($('#ink-start').value)||Number($('#ink-end').value)))inkHint.textContent+=' Tapers apply on release.';
        $('#studio-draw').setAttribute('aria-pressed',String(drawMode));
        $('#studio-finish').disabled=drawPoints.length<3;
        $('#studio-insert').disabled=!selection;
        $('#studio-delete').disabled=!selection;
        $('#studio-smooth').disabled=!selection;
        $('#studio-corner').disabled=!selection;
        $('#studio-reverse').disabled=!selection;
        $('#studio-flip-x').disabled=!selection;
        $('#studio-flip-y').disabled=!selection;
        for(const id of ['studio-duplicate-contour','studio-align-cap','studio-align-base'])$('#'+id).disabled=!selection;
        $('#studio-undo').disabled=!history.length;
        $('#studio-redo').disabled=!redoHistory.length;
        const point=selection&&glyph[selection.ci]?.[selection.ni];
        board.setAttribute('aria-label',`Editable ${targetName()}: use Enter to select an anchor, arrows to nudge, Shift plus arrows for larger steps`);
        if(!painting&&!group.length)$('#studio-anchor-description').textContent=point?`Selected anchor ${selection.ni+1} in contour ${selection.ci+1} of ${targetName()}, X ${Math.round(point[0])}, Y ${Math.round(point[1])}. Use the arrow keys to nudge it.`:`No anchor selected in ${targetName()}. Select an anchor with the pointer, then use arrow keys to adjust its position.`;
        if(drawMode){
          board.setAttribute('aria-label',targetName()+', drawing path'+(mirror?' with left and right reflection':''));
          $('#studio-anchor-description').textContent=drawPoints.length+' path points.'+(mirror?' Start and finish on the guide to join both halves.':'');
        }
        if(paintTool==='sculpt'){renderSculpt(glyph);$('#studio-anchor-description').textContent='';}
        else if(painting){
          board.setAttribute('aria-describedby','ink-hint');
          board.setAttribute('aria-keyshortcuts','Escape');
          board.setAttribute('aria-label',targetName()+', '+paintTool+'. Drag to paint. Escape cancels the stroke.');
          $('#studio-anchor-description').textContent='';
        }
        if(group.length){
          board.setAttribute('aria-describedby','group-guide studio-anchor-description');
          board.setAttribute('aria-label',targetName()+', '+group.length+' anchors selected');
          $('#studio-anchor-description').textContent=group.length+' anchors selected in '+targetName()+'.';
        }
        board.setAttribute('aria-describedby',board.getAttribute('aria-describedby')+' letter-view-help'+(canLasso()?' lasso-help anchor-keys':''));
        setView(view);
        drawPreview();renderMasterPreview();
      }
      function renderWord(){
        if(!draft)return;
        const proof=Word.layout($('#studio-word').value,draft);
        wordBoard.replaceChildren();wordBoard.setAttribute('viewBox',`0 0 ${proof.total} 960`);
        wordBoard.style.width=`${Math.max(700,Math.round(proof.total*.215))}px`;
        node('rect',{x:0,y:0,width:proof.total,height:960,fill:'#fcfbf7'},wordBoard);
        for(const y of [120,430,800])node('line',{x1:0,y1:y,x2:proof.total,y2:y,class:'word-guide'},wordBoard);
        for(const item of proof.positions){
          const selected=wordSelectionIndex===item.index;
          if(selected)node('rect',{x:item.x-14,y:86,width:item.advance+28,height:735,class:'word-selected-region'},wordBoard);
          const outline=VectorFont.path(composed(item.char));
          if(outline)node('path',{d:outline,transform:`translate(${item.x},0)`,class:'word-glyph'+(selected?' active':''),
            'data-word-index':item.index,'data-letter':item.char,'aria-label':`Edit letter ${item.char} at position ${item.index+1}`},wordBoard);
          const hit=node('rect',{x:item.x,y:90,width:Math.max(150,item.advance-25),height:710,fill:'transparent',
            'data-word-index':item.index,class:'word-letter-hit'},wordBoard);
          hit.setAttribute('aria-label',`Select ${item.char}`);
          const label=node('text',{x:item.x+22,y:917,class:'word-char-label'},wordBoard);label.textContent=item.char===' '?'SPACE':item.char;
          if(item.pair){
            node('line',{x1:item.x,y1:105,x2:item.x,y2:830,class:'word-kerning-line'},wordBoard);
            const grip=node('circle',{cx:item.x,cy:875,r:30,class:'word-kern-grip',
              'data-word-pair':item.index,'aria-label':`Drag to adjust ${item.pair} kerning: ${item.adjust} units`},wordBoard);
            const tooltip=node('title',{},grip);tooltip.textContent=`${item.pair} kerning ${item.adjust} units — drag left or right`;
            const amount=node('text',{x:item.x+33,y:888,class:'word-kern-value'},wordBoard);amount.textContent=item.adjust?String(item.adjust):'0';
          }
        }
        $('#studio-word-selection').textContent=proof.word?`Editing ${currentChar}  ·  ${proof.word.length} letters  ·  ${Object.keys(draft.kerning||{}).length} saved pairs`:'Type up to 12 letters to begin.';
      }
      function selectWordLetter(index){
        const proof=Word.layout($('#studio-word').value,draft),item=proof.positions[index];
        if(!item)return;
        wordSelectionIndex=index;focusGlyph('b'+item.char);
        $('#studio-status').textContent=`Editing ${item.char} from the word workspace. Changes to its Bézier curves also appear in the word.`;
      }
      function wordPoint(event){
        const matrix=wordBoard.getScreenCTM();
        return matrix?new DOMPoint(event.clientX,event.clientY).matrixTransform(matrix.inverse()).x:0;
      }
      wordBoard.addEventListener('pointerdown',event=>{
        if(event.button!==0||!draft)return;
        const pairIndex=event.target.closest('[data-word-pair]')?.dataset.wordPair;
        if(pairIndex!==undefined){
          const item=Word.layout($('#studio-word').value,draft).positions[Number(pairIndex)];
          if(!item?.pair)return;
          wordDrag={pair:item.pair,origin:item.adjust,start:wordPoint(event),matrix:wordBoard.getScreenCTM(),pointerId:event.pointerId};
          wordBoard.setPointerCapture(event.pointerId);event.preventDefault();return;
        }
        const glyphIndex=event.target.closest('[data-word-index]')?.dataset.wordIndex;
        if(glyphIndex!==undefined){selectWordLetter(Number(glyphIndex));event.preventDefault();}
      });
      wordBoard.addEventListener('pointermove',event=>{
        if(!wordDrag||event.pointerId!==wordDrag.pointerId)return;
        const pointerX=wordDrag.matrix?new DOMPoint(event.clientX,event.clientY).matrixTransform(wordDrag.matrix.inverse()).x:wordPoint(event);
        const amount=Word.kernFromDrag(wordDrag.origin,wordDrag.start,pointerX);
        try{draft.kerning=Word.setPair(draft,wordDrag.pair,amount);}
        catch(error){$('#studio-status').textContent=error.message;return;}
        $('#studio-kern-pair').value=wordDrag.pair;$('#studio-kern-value').value=String(amount);
        markSpecimenStale();refreshKerningList();renderWord();drawPreviewCanvas();event.preventDefault();
      });
      function endWordDrag(event){
        if(!wordDrag||event.pointerId!==wordDrag.pointerId)return;
        const pair=wordDrag.pair,value=draft.kerning[pair]??0;
        wordDrag=null;refreshKerningList();renderWord();
        $('#studio-status').textContent=`${pair}: ${value} units of kerning. Save font to include this spacing in the exported TTF.`;
      }
      wordBoard.addEventListener('pointerup',endWordDrag);
      wordBoard.addEventListener('pointercancel',endWordDrag);
      wordBoard.addEventListener('keydown',event=>{
        if(['ArrowUp','ArrowDown'].includes(event.key)&&!event.altKey){
          const positions=Word.layout($('#studio-word').value,draft).positions;
          const item=positions[wordSelectionIndex??0];if(!item?.pair)return;
          event.preventDefault();
          const amount=Math.max(-400,Math.min(400,item.adjust+(event.key==='ArrowUp'?5:-5)));
          try{draft.kerning=Word.setPair(draft,item.pair,amount);markMasterReviewStale();
            $('#studio-kern-pair').value=item.pair;$('#studio-kern-value').value=String(amount);refreshKerningList();renderWord();drawPreviewCanvas();
            $('#studio-status').textContent=`${item.pair}: ${amount} kerning units.`;
          }catch(error){$('#studio-status').textContent=error.message;}return;
        }
        if(['ArrowLeft','ArrowRight'].includes(event.key)&&!event.altKey){
          const word=Word.cleanWord($('#studio-word').value);
          if(!word)return;
          event.preventDefault();selectWordLetter(Math.max(0,Math.min(word.length-1,(wordSelectionIndex??0)+(event.key==='ArrowLeft'?-1:1))));
        }
      });
      $('#studio-word').addEventListener('input',()=>{
        const input=$('#studio-word');const clean=Word.cleanWord(input.value);
        if(input.value!==clean)input.value=clean;
        if(draft)draft.previewWord=clean;
        wordSelectionIndex=clean.indexOf(currentChar);if(wordSelectionIndex<0)wordSelectionIndex=null;
        renderWord();
      });
      function drawPreview(){
        renderWord();drawPreviewCanvas();drawFeatureProof();
      }
      function drawPreviewCanvas(){
        const canvas=$('#studio-glyph-preview'),ctx=canvas.getContext('2d');
        ctx.setTransform(1,0,0,1,0,0);ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
        const paint=(ch,x,y,scale)=>{
          const glyph=composed(ch);
          if(!glyph?.length)return;
          ctx.save();ctx.translate(x,y);ctx.scale(scale,scale);
          ctx.fillStyle='#163f59';ctx.fill(new Path2D(VectorFont.path(glyph)),'nonzero');ctx.restore();
        };
        if(activeKind==='base')paint(currentChar,13,11,.132);
        else {const glyph=current();if(glyph?.length){ctx.save();ctx.translate(13,11);ctx.scale(.132,.132);ctx.fillStyle='#163f59';ctx.fill(new Path2D(VectorFont.path(glyph)),'nonzero');ctx.restore();}}
        ctx.strokeStyle='#d6dfe8';ctx.strokeRect(12,10,102,129);
        ctx.font='13px sans-serif';ctx.fillStyle='#333';ctx.fillText(`U+${currentChar.charCodeAt(0).toString(16).toUpperCase().padStart(4,'0')}`,135,30);
        ctx.fillText('Smooth Bézier outline',135,51);
        ctx.font='11px sans-serif';ctx.fillText('Editable anchors + handles',135,71);
        ctx.fillText(`Advance: ${activeKind==='ligature'?draft.ligatures[activeSequence].advance:VectorFont.advanceFor(draft||{},currentChar)} units`,135,92);
        let y=172;for(const line of ($('#studio-sample').value||'').split('\n').slice(0,2)){
          let x=6,previous='';for(const ch of line.slice(0,40)){
            if(!PixelFont.isSupportedChar(ch))continue;
            x+=VectorFont.kernFor(draft||{},previous+ch)*.023;
            if(x>canvas.width-8)break;
            paint(ch,x,y,.023);
            x+=VectorFont.advanceFor(draft||{},ch)*.023;
            previous=ch;
          }y+=36;
        }
      }
      function generateFont(face='Regular',variableCompatible=false,persistTemplates=true){
        if(!draft)throw new Error('No font selected.');
        if(!['Regular','Light','Bold','Italic'].includes(face)||face!=='Regular'&&!draft.variants?.[face])throw new Error('Create the selected font face before exporting it.');
        draft.name=$('#studio-name').value.trim().slice(0,64)||'My Skosh Vector';
        const glyphs={};
        // Variation Coverage
        const all=[...PixelFont.CHARS,...PixelFont.EXTENDED_CHARS.filter(ch=>Object.hasOwn(draft.glyphs,ch)||draft.componentLinks?.[ch]?.length||
          (variableCompatible?['Light','Bold'].some(master=>Object.hasOwn(draft.variants?.[master]?.glyphs||{},ch)):Object.hasOwn(draft.variants?.[face]?.glyphs||{},ch)))];
        for(const ch of all){
          glyphs[ch]=Components.resolve((face==='Regular'?draft.glyphs:draft.variants[face].glyphs)[ch]??draft.glyphs[ch]??(draft.componentLinks?.[ch]?.length?[]:template(ch)),draft.components,draft.componentLinks[ch]||[]);
          if(!VectorFont.valid(glyphs[ch]))throw new Error('Glyph '+ch+' has invalid outlines.');
        }
        const binary=VectorFont.buildTTF(glyphs,draft.name,{...draft,style:face},{variableCompatible});
        GeneratedCheck.check(binary,all);
        if(face==='Regular'){
          // Component Preservation
          if(persistTemplates)for(const ch of PixelFont.CHARS)if(!Object.hasOwn(draft.glyphs,ch)&&!draft.componentLinks?.[ch]?.length)draft.glyphs[ch]=clone(template(ch));
        }
        return binary;
      }
      function base64(bytes){
        let binary='';for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
        return btoa(binary);
      }
      function saveDesign(){
        try{
          if(!draft)throw new Error('Create a design first.');
          if(!(state.doc.fontDesigns||[]).some(d=>d.id===draft.id)&&(state.doc.fontDesigns||[]).length>=6)throw new Error('This document has reached its limit of six editable font designs.');
          const faces=['Regular',...['Light','Bold','Italic'].filter(style=>draft.variants?.[style])];
          const ids=faces.map(style=>FontVariations.fontId(draft.id,style));
          const other=(state.doc.fonts||[]).filter(font=>font.id!==draft.id&&!['Light','Bold','Italic'].some(style=>font.id===`${draft.id}-${style.toLowerCase()}`));
          if(other.length+ids.length>30)throw new Error('The font library would exceed 30 fonts.');
          const entries=faces.map((style,index)=>{
            const bytes=generateFont(style);
            return {id:ids[index],name:`${draft.name} ${style}`,data:'data:font/ttf;base64,'+base64(bytes)};
          });
          if(other.reduce((n,f)=>n+f.data.length*3/4,0)+entries.reduce((n,f)=>n+f.data.length*3/4,0)>16*1024*1024)throw new Error('The font library would exceed 16 MB.');
          mutate(()=>{
            state.doc.fontDesigns ||= [];state.doc.fonts ||= [];
            const index=state.doc.fontDesigns.findIndex(f=>f.id===draft.id);
            if(index>=0)state.doc.fontDesigns[index]=clone(draft);else state.doc.fontDesigns.push(clone(draft));
            state.doc.fonts=[...other,...entries];
          });
          refreshDesignPicker();
          $('#studio-status').textContent=`Saved ${faces.join(', ')} as embedded TrueType faces for “${draft.name}”.`;
          return true;
        }catch(error){$('#studio-status').textContent=error.message;return false;}
      }
      function pointerPosition(event){
        const matrix=board.getScreenCTM();
        if(!matrix)return [0,0];
        const p=new DOMPoint(event.clientX,event.clientY).matrixTransform(matrix.inverse());
        return [Math.round(Math.max(0,Math.min(760,p.x))*10)/10,Math.round(Math.max(0,Math.min(960,p.y))*10)/10];
      }
      // Canvas View
      const panToggle=$('#letter-pan'),lassoToggle=$('#letter-lasso');
      let view={x:0,y:0,z:1},canvasAction=null,group=[],groupSource=null;
      const sameAnchor=(a,b)=>a.ci===b.ci&&a.ni===b.ni;
      const inGroup=(ci,ni)=>group.some(p=>p.ci===ci&&p.ni===ni);
      const canLasso=()=>paintTool==='edit'&&!drawMode;
      const busy=()=>Boolean(gesture||stroke||canvasAction);
      function viewCaption(){
        const mode=panToggle.checked?'Pan':lassoToggle.checked?'Lasso':'Canvas';
        $('#view-caption').textContent=mode+' · '+Math.round(view.z*100)+'%';
        board.classList.toggle('view-pan',panToggle.checked);
        board.classList.toggle('view-lasso',lassoToggle.checked);
        board.classList.toggle('view-moving',canvasAction?.kind==='pan');
      }
      function sizeControls(shape=current()){
        const scale=1/view.z;
        for(const el of board.querySelectorAll('.vector-anchor'))el.setAttribute('r',9*scale);
        for(const el of board.querySelectorAll('[data-role="contour"]'))el.setAttribute('stroke-width',22*scale);
        for(const el of board.querySelectorAll('.vector-handle')){
          const p=shape[selection.ci][selection.ni],i=el.dataset.role==='in'?2:4;
          el.setAttribute('x',p[i]-9*scale);el.setAttribute('y',p[i+1]-9*scale);
          el.setAttribute('width',18*scale);el.setAttribute('height',18*scale);
        }
        board.style.setProperty('--view-unit',String(scale));
      }
      function setView(next){
        view=next;
        board.setAttribute('viewBox',[view.x,view.y,760/view.z,960/view.z].join(' '));
        $('#letter-zoom').value=Math.round(view.z*100);
        $('#letter-zoom').setAttribute('aria-valuetext',Math.round(view.z*100)+' percent');
        panToggle.disabled=view.z===1;
        if(panToggle.disabled)panToggle.checked=false;
        sizeControls();viewCaption();
      }
      function zoomAt(z,point=[view.x+380/view.z,view.y+480/view.z]){
        if(busy())return;
        clearNibs();
        setView(GlyphTools.viewport(view,z,...point));
        announce('Canvas zoom '+Math.round(view.z*100)+' percent.');
      }
      function panTo(x,y){
        setView(GlyphTools.viewport({x,y,z:view.z},view.z));
      }
      function resetViewTools(){
        panToggle.checked=lassoToggle.checked=false;
        viewCaption();
      }
      $('#letter-zoom').addEventListener('input',e=>zoomAt(Number(e.target.value)/100));
      $('#letter-fit').addEventListener('click',()=>zoomAt(1));
      for(const toggle of [panToggle,lassoToggle])toggle.addEventListener('change',()=>{
        if(toggle.checked){
          (toggle===panToggle?lassoToggle:panToggle).checked=false;
          clearNibs();
        }
        viewCaption();
      });
      board.addEventListener('wheel',e=>{
        if(!(e.ctrlKey||e.metaKey))return;
        e.preventDefault();e.stopPropagation();
        if(!e.deltaY)return;
        const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?300:1);
        zoomAt(view.z*Math.exp(Math.max(-.35,Math.min(.35,-delta*.0025))),pointerPosition(e));
      },{passive:false});
      // Point Groups
      function selectPoints(points){
        group=points.length>1?points:[];
        groupSource=group.length?current():null;
        selection=points.length===1?points[0]:null;
        renderEditor();
        board.focus({preventScroll:true});
        if(!points.length)announce('Selection cleared.');
      }
      function moveGroup(next){
        const points=group;
        if(edit(g=>g.splice(0,g.length,...next))){
          selectPoints(points);
          const p=next[points[0].ci][points[0].ni];
          announce('Moved '+points.length+' points. First anchor at '+Math.round(p[0])+', '+Math.round(p[1])+'.');
        }else renderEditor();
      }
      function startCanvasAction(e){
        if(busy())return true;
        const pan=e.button===1||(e.button===0&&panToggle.checked);
        const picking=canLasso()&&e.button===0;
        const target=e.target,role=target.dataset.role;
        const anchor=role==='anchor'?{ci:Number(target.dataset.contour),ni:Number(target.dataset.point)}:null;
        const lasso=picking&&(lassoToggle.checked||e.shiftKey&&role!=='in'&&role!=='out');
        const moving=picking&&anchor&&inGroup(anchor.ci,anchor.ni);
        if(!pan&&!lasso&&!moving){
          if(picking&&!role&&(group.length||selection)){
            selectPoints([]);return true;
          }
          if(picking&&group.length){group=[];groupSource=null;}
          return false;
        }
        e.preventDefault();
        board.focus({preventScroll:true});
        if(pan&&view.z===1)return true;
        const start=pointerPosition(e);
        canvasAction={id:e.pointerId,kind:pan?'pan':lasso?'lasso':'move',start,anchor,
          previous:view,client:[e.clientX,e.clientY],scale:board.getScreenCTM().a,
          add:e.shiftKey,points:[start]};
        board.setPointerCapture(e.pointerId);
        clearNibs();
        if(canvasAction.kind==='lasso'){
          canvasAction.line=node('polygon',{class:'point-lasso','aria-hidden':'true'});
        }
        viewCaption();return true;
      }
      function updateCanvasAction(e){
        const a=canvasAction;
        if(!a||a.id!==e.pointerId)return;
        e.preventDefault();
        if(a.kind==='pan'){
          panTo(a.previous.x-(e.clientX-a.client[0])/a.scale,a.previous.y-(e.clientY-a.client[1])/a.scale);
          return;
        }
        const pos=pointerPosition(e);
        if(a.kind==='lasso'){
          const last=a.points.at(-1);
          if(Math.hypot(pos[0]-last[0],pos[1]-last[1])*a.scale>=1.5){
            if(a.points.length>=2048)a.points=a.points.filter((_,i)=>i%2===0);
            a.points.push(pos);
            a.line.setAttribute('points',a.points.map(p=>p.join(',')).join(' '));
          }
          return;
        }
        let dx=pos[0]-a.start[0],dy=pos[1]-a.start[1];
        if((dx||dy)&&(!a.role||a.role==='anchor')&&$('#studio-grid-snap').checked){
          const p=current()[a.anchor.ci][a.anchor.ni];
          const snap=GlyphTools.snapPoint(p[0]+dx,p[1]+dy,Number($('#studio-grid-step').value));
          dx=snap[0]-p[0];dy=snap[1]-p[1];
        }
        try{
          a.preview=null;
          if(dx||dy){
            if(a.role==='in'||a.role==='out')a.preview=GlyphTools.moveHandle(current(),a.anchor,a.role,dx,dy,e.shiftKey);
            else a.preview=GlyphTools.movePoints(current(),a.kind==='point'?[a.anchor]:group,dx,dy);
          }
          a.error='';
        }catch(error){a.preview=null;a.error=error.message;}
        const shape=a.preview||current();
        board.querySelector('.vector-outline').setAttribute('d',VectorFont.path(shape));
        if(a.kind==='point'){
          const p=shape[a.anchor.ci][a.anchor.ni];
          for(const line of board.querySelectorAll('.vector-handle-line')){
            const k=line.dataset.handle==='in'?2:4;
            line.setAttribute('x1',p[0]);line.setAttribute('y1',p[1]);
            line.setAttribute('x2',p[k]);line.setAttribute('y2',p[k+1]);
          }
          sizeControls(shape);
        }
        for(const el of board.querySelectorAll('.vector-anchor.selected')){
          const p=shape[el.dataset.contour][el.dataset.point];
          el.setAttribute('cx',p[0]);el.setAttribute('cy',p[1]);
        }
      }
      function finishCanvasAction(cancel=false){
        const a=canvasAction;if(!a)return;
        canvasAction=null;
        if(board.hasPointerCapture(a.id))board.releasePointerCapture(a.id);
        a.line?.remove();
        if(a.kind==='pan'){
          if(cancel)setView(a.previous);
          viewCaption();return;
        }
        if(cancel){renderEditor();announce('Gesture canceled.');return;}
        if(a.kind==='point'){
          if(a.preview&&edit(g=>g.splice(0,g.length,...a.preview)))return;
          if(a.error){announce(a.error);$('#studio-status').textContent=a.error;}
          renderEditor();return;
        }
        if(a.kind==='move'){
          if(a.preview)moveGroup(a.preview);
          else if(a.error){renderEditor();announce(a.error);$('#studio-status').textContent=a.error;}
          return;
        }
        lassoToggle.checked=false;
        let points=a.add?(selection?[selection]:group.slice()):[];
        if(a.points.length<3&&a.anchor){
          const i=points.findIndex(p=>sameAnchor(p,a.anchor));
          if(i<0)points.push(a.anchor);else points.splice(i,1);
        }else{
          for(const p of GlyphTools.enclosed(current(),a.points)){
            if(!points.some(q=>sameAnchor(p,q)))points.push(p);
          }
        }
        selectPoints(points);
      }
      board.addEventListener('lostpointercapture',e=>{
        if(e.target===board&&canvasAction?.id===e.pointerId)finishCanvasAction(true);
      });
      dialog.addEventListener('close',()=>{finishCanvasAction(true);resetViewTools();});
      dialog.addEventListener('keydown',e=>{
        if(e.key!=='Escape'||gesture||stroke)return;
        if(!canvasAction&&!group.length&&!panToggle.checked&&!lassoToggle.checked&&!(selection&&board.contains(e.target))&&!drawMode)return;
        e.preventDefault();e.stopPropagation();
        if(canvasAction)finishCanvasAction(true);
        else if(panToggle.checked||lassoToggle.checked)resetViewTools();
        else if(drawMode){
          drawPoints=[];drawMode=false;renderEditor();announce('Unfinished path canceled.');
        }else selectPoints([]);
      },true);
      // Canvas Shortcuts
      board.addEventListener('keydown',e=>{
        if(e.ctrlKey||e.metaKey){
          if(canLasso()&&e.key.toLowerCase()==='a'&&!busy()){
            e.preventDefault();e.stopImmediatePropagation();
            selectPoints(current().flatMap((r,ci)=>r.map((p,ni)=>({ci,ni}))));
          }
          return;
        }
        if(canLasso()&&!busy()&&!e.altKey&&['[',']'].includes(e.key)){
          e.preventDefault();e.stopImmediatePropagation();
          const points=current().flatMap((ring,ci)=>ring.map((p,ni)=>({ci,ni})));
          if(!points.length){announce('No editable anchors.');return;}
          const index=selection?points.findIndex(p=>sameAnchor(p,selection)):-1;
          const next=e.key===']'?index+1:index===-1?points.length-1:index-1;
          selection=points[(next+points.length)%points.length];
          renderEditor();board.focus({preventScroll:true});
          const [x,y]=current()[selection.ci][selection.ni];
          if(x<view.x||y<view.y||x>view.x+760/view.z||y>view.y+960/view.z)panTo(x-380/view.z,y-480/view.z);
          return;
        }
        const arrow=['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key);
        const zoom=['+','=','-','0'].includes(e.key);
        if(busy()&&!(gesture&&gesture.id===null)&&(arrow||e.key==='Enter'||e.key===' ')){e.preventDefault();e.stopImmediatePropagation();return;}
        if(!zoom&&!(arrow&&(e.altKey||group.length)))return;
        e.preventDefault();e.stopImmediatePropagation();
        if(busy())return;
        if(zoom){zoomAt(e.key==='0'?1:view.z*(e.key==='-' ? .8 : 1.25));return;}
        const step=e.altKey?70/view.z:e.shiftKey?10:1;
        const dx=e.key==='ArrowLeft'?-step:e.key==='ArrowRight'?step:0;
        const dy=e.key==='ArrowUp'?-step:e.key==='ArrowDown'?step:0;
        if(e.altKey){panTo(view.x+dx,view.y+dy);announce('Canvas origin '+Math.round(view.x)+', '+Math.round(view.y));return;}
        try{moveGroup(GlyphTools.movePoints(current(),group,dx,dy));}
        catch(error){announce(error.message);$('#studio-status').textContent=error.message;}
      },true);
      // Sculpt Controls
      const sculptHelp={
        push:'Sweep across the outline to push curves along your stroke.',
        relax:'Drag to even out anchor spacing along the outline. Corners stay in place.',
        flatten:'Drag along the line you want nearby curves to follow.',
        thicken:'Drag outward from your starting point to add weight near the brush center.',
        thin:'Drag outward from your starting point to reduce weight near the brush center.',
        lattice:'Drag a grid handle to warp nearby curves. Release to apply and reset the grid.',
        grab:'Drag to pull nearby curves. The effect fades toward the circle edge.',
        pinch:'Drag away from the center to draw nearby curves inward.',
        twist:'Drag right for clockwise rotation or left for counterclockwise.',
        smooth:'Drag farther to soften corners and even out nearby curves.'
      };
      let gesture=null,sculptCursor=[380,480],scopeTarget='';
      const announce=message=>$('#lettering-feedback').textContent=message;
      function sculptMessage(message){
        $('#sculpt-hint').textContent=message;
        announce(message);
      }
      function sculptSettings(){
        const scope=$('#sculpt-scope').value;
        const mode=$('#sculpt-mode').value,grid=Number($('#sculpt-grid').value)||3;
        return {mode,grid,mirror:$('#studio-mirror').checked,radius:mode==='lattice'?1150/(grid-1):Number($('#sculpt-radius').value),
          strength:Number($('#sculpt-strength').value)/100,scope:scope===''?null:Number(scope),
          refine:$('#sculpt-refine').checked};
      }
      // Deformation Grid
      function drawLattice(x,y,dx,dy){
        const {grid,mirror,strength}=sculptSettings();
        const [cx,cy]=GlyphTools.gridPoint(x,y,grid);
        board.querySelector('.warp-grid')?.remove();
        const layer=node('g',{class:'warp-grid','aria-hidden':'true','pointer-events':'none'});
        const pts=[];
        for(let row=0;row<grid;row++){
          for(let col=0;col<grid;col++){
            const u=40+680*col/(grid-1),v=40+880*row/(grid-1);
            const direct=u===cx&&v===cy,paired=mirror&&Math.abs(u+cx-760)<.01&&v===cy;
            const px=u+strength*dx*(Number(direct)-Number(paired)),py=v+(direct||paired?strength*dy:0);
            pts.push({px,py,active:direct||paired});
            for(const prev of [col?pts.at(-2):null,row?pts.at(-grid-1):null]){
              if(prev)node('line',{x1:prev.px,y1:prev.py,x2:px,y2:py,stroke:'#128b87','stroke-width':3},layer);
            }
          }
        }
        for(const {px,py,active} of pts)node('circle',{cx:px,cy:py,r:active?15:11,class:active?'warp-active':'warp-point',
          fill:active?'#ffbb42':'#fff',stroke:'#11595a','stroke-width':4},layer);
      }
      function showRadius([x,y]){
        const {mode,mirror}=sculptSettings();
        if(mode==='lattice'){drawLattice(x,y,0,0);return;}
        if(mirror){
          const other=board.querySelector('.paired-ring')||node('circle',{class:'sculpt-ring paired-ring','aria-hidden':'true'});
          other.setAttribute('cx',760-x);other.setAttribute('cy',y);other.setAttribute('r',$('#sculpt-radius').value);
        }
        const ring=board.querySelector('.primary-ring')||node('circle',{class:'sculpt-ring primary-ring','aria-hidden':'true'});
        ring.setAttribute('cx',x);ring.setAttribute('cy',y);ring.setAttribute('r',$('#sculpt-radius').value);
      }
      function renderSculpt(glyph){
        const select=$('#sculpt-scope'),target=activeStyle+':'+key();
        const previous=target===scopeTarget?select.value:'';
        scopeTarget=target;
        select.replaceChildren(new Option('All contours',''));
        glyph.forEach((ring,i)=>select.add(new Option('Contour '+(i+1),String(i))));
        if(previous!==''&&glyph[previous])select.value=previous;
        const {mode,scope}=sculptSettings();
        $('#sculpt-grid-label').hidden=mode!=='lattice';
        $('#sculpt-radius-label').hidden=mode==='lattice';
        if(scope!==null)node('path',{d:VectorFont.path([glyph[scope]]),class:'sculpt-target','aria-hidden':'true'});
        $('#sculpt-hint').textContent=glyph.length?sculptHelp[mode]+' Escape cancels. Turn off Add points to keep the point count.':'Draw a stroke or add an editable outline first.';
        board.setAttribute('aria-label',targetName()+', sculpt with '+mode+', '+$('#ink-count').textContent);
        board.setAttribute('aria-describedby','sculpt-hint sculpt-keys');
        board.setAttribute('aria-keyshortcuts','Enter Escape ArrowLeft ArrowRight ArrowUp ArrowDown');
        if($('#studio-mirror').checked&&glyph.length){
          $('#sculpt-hint').textContent+=scope===null?' Mirror is on.':' Mirror affects only the selected contour.';
        }
        if(mode==='lattice'){
          board.setAttribute('aria-describedby','sculpt-hint lattice-keys');
          sculptCursor=GlyphTools.gridPoint(...sculptCursor,sculptSettings().grid);
          showRadius(sculptCursor);
        }else if(document.activeElement===board)showRadius(sculptCursor);
      }
      for(const id of ['mode','scope','refine','ghost','grid']){
        $('#sculpt-'+id).addEventListener('change',()=>{renderEditor();announce($('#sculpt-hint').textContent);});
      }
      for(const [id,out,unit] of [['radius','size',''],['strength','power','%']]){
        $('#sculpt-'+id).addEventListener('input',e=>{
          $('#sculpt-'+out).value=e.target.value+unit;
          if(!gesture&&id==='radius'&&paintTool==='sculpt')showRadius(sculptCursor);
        });
      }
      // Gesture Preview
      function beginSculpt(id,position){
        const settings=sculptSettings(),pointer=position;
        if(settings.mode==='lattice')position=GlyphTools.gridPoint(...position,settings.grid);
        const [x,y]=position,options={...settings,x,y},original=current();
        if(!original.length){sculptMessage('Draw a stroke or add an editable outline first.');return;}
        try{
          const base=GlyphTools.prepareSculpt(original,options);
          const path=board.querySelector('.vector-outline');
          if(id!==null)board.setPointerCapture(id);
          const proof=activeKind==='base'?[...wordBoard.querySelectorAll('.word-glyph')].filter(el=>el.dataset.letter===currentChar):[];
          gesture={id,base,options,path,pointer,last:[x,y],working:base,original:VectorFont.path(original),basePath:VectorFont.path(base),
            proof,proofPath:proof[0]?.getAttribute('d'),next:null,error:''};
          sculptCursor=position;
          board.querySelector('.sculpt-target')?.setAttribute('visibility','hidden');
          if($('#sculpt-ghost').checked)node('path',{class:'sculpt-origin',d:gesture.original,'aria-hidden':'true'});
          showRadius(position);
          if(id===null)announce('Sculpting at '+position.join(', ')+'. Arrows reshape. Enter applies. Escape cancels.');
        }catch(error){sculptMessage(error.message);}
      }
      function previewSculpt([x,y]){
        const g=gesture,dx=x-g.pointer[0],dy=y-g.pointer[1];
        sculptCursor=[x,y];
        g.next=null;g.error='';
        try{
          if(dx||dy||g.options.mode==='push'){
            let next;
            if(g.options.mode==='push'){
              const [u,v]=g.last;
              next=g.working;
              if(x!==u||y!==v){
                const brush={...g.options,x:u,y:v};
                const prepared=GlyphTools.prepareSculpt(g.working,brush);
                const moved=GlyphTools.sculpt(prepared,brush,x-u,y-v);
                if(VectorFont.path(prepared)!==VectorFont.path(moved))next=moved;
                g.working=next;g.last=[x,y];
              }
              showRadius([x,y]);
            }else next=GlyphTools.sculpt(g.base,g.options,dx,dy);
            if(VectorFont.path(next)!==g.basePath){
              if(activeKind==='base'&&draft.componentLinks?.[currentChar]?.length)
                Components.resolve(next,draft.components,draft.componentLinks[currentChar],true);
              g.next=next;
            }
          }
        }catch(error){g.error=error.message;}
        g.path.setAttribute('d',g.next?VectorFont.path(g.next):g.original);
        if(g.proof.length){
          const outline=g.next?VectorFont.path(composed(currentChar,activeStyle,g.next)):g.proofPath;
          for(const el of g.proof)el.setAttribute('d',outline);
        }
        if(g.options.mode==='lattice')drawLattice(g.options.x,g.options.y,dx,dy);
        const line=board.querySelector('.sculpt-drag')||node('line',{class:'sculpt-drag',x1:g.options.x,y1:g.options.y,
          stroke:'#e68b2e','stroke-width':4,'pointer-events':'none','aria-hidden':'true'});
        line.setAttribute('x2',x);line.setAttribute('y2',y);
        if(g.id===null)announce(g.error||'Offset '+Math.round(dx)+', '+Math.round(dy)+(g.next?'':'. No points affected.'));
      }
      function stopSculpt(){
        const g=gesture;if(!g)return;
        gesture=null;
        if(g.id!==null&&board.hasPointerCapture(g.id))board.releasePointerCapture(g.id);
        g.path.setAttribute('d',g.original);
        for(const el of g.proof)el.setAttribute('d',g.proofPath);
        board.querySelector('.sculpt-origin')?.remove();
        board.querySelector('.sculpt-drag')?.remove();
        board.querySelector('.sculpt-target')?.removeAttribute('visibility');
        if(g.options.mode==='lattice')sculptCursor=[g.options.x,g.options.y];
        if(paintTool==='sculpt')showRadius(sculptCursor);
      }
      function applySculpt(){
        const g=gesture;stopSculpt();
        if(!g.next){
          sculptMessage(g.error||'No points moved. Try a larger radius or turn on Add points.');
          return;
        }
        if(edit(outline=>outline.splice(0,outline.length,...g.next))){
          announce(g.options.mode+' applied to '+targetName()+'. '+$('#ink-count').textContent+'. Undo glyph restores the original.');
        }else sculptMessage($('#studio-status').textContent);
      }
      // Keyboard Sculpting
      board.addEventListener('focus',()=>{if(paintTool==='sculpt'&&!gesture)showRadius(sculptCursor);});
      board.addEventListener('blur',()=>{if(gesture?.id===null)stopSculpt();});
      board.addEventListener('keydown',e=>{
        if(paintTool!=='sculpt'||(gesture&&gesture.id!==null)||e.ctrlKey||e.altKey||e.metaKey)return;
        const directions={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]};
        if(e.key!=='Enter'&&!Object.hasOwn(directions,e.key))return;
        e.preventDefault();e.stopPropagation();
        if(e.key==='Enter'){
          if(!e.repeat){if(gesture)applySculpt();else beginSculpt(null,sculptCursor);}
          return;
        }
        const {mode,grid}=sculptSettings();
        if(!gesture&&mode==='lattice'){
          const [a,b]=directions[e.key];
          sculptCursor=GlyphTools.gridPoint(sculptCursor[0]+a*680/(grid-1),sculptCursor[1]+b*880/(grid-1),grid);
          showRadius(sculptCursor);
          announce('Grid column '+(1+Math.round((sculptCursor[0]-40)*(grid-1)/680))+', row '+(1+Math.round((sculptCursor[1]-40)*(grid-1)/880)));
          return;
        }
        const distance=e.shiftKey?40:5;
        const position=directions[e.key].map((d,k)=>Math.min(k?960:760,Math.max(0,sculptCursor[k]+d*distance)));
        if(gesture)previewSculpt(position);
        else{sculptCursor=position;showRadius(position);announce('Brush center '+position.join(', '));}
      });
      board.addEventListener('pointerleave',()=>{
        if(!gesture){
          board.querySelector('.primary-ring')?.remove();board.querySelector('.paired-ring')?.remove();
        }
      });
      board.addEventListener('lostpointercapture',e=>{
        if(e.target===board&&gesture?.id===e.pointerId)stopSculpt();
      });
      dialog.addEventListener('close',stopSculpt);
      dialog.addEventListener('keydown',e=>{
        if(e.key==='Escape'&&gesture){e.preventDefault();e.stopPropagation();stopSculpt();announce('Sculpt canceled.');}
      },true);
      const inkHint=$('#ink-hint');
      function chooseTool(tool){
        resetViewTools();group=[];groupSource=null;
        paintTool=tool;selection=null;drawMode=false;drawPoints=[];
        renderEditor();
        if(tool==='sculpt')announce($('#sculpt-hint').textContent+' Focus the canvas to sculpt with the keyboard.');
      }
      for(const tool of ['edit','brush','eraser','sculpt']){
        $('#studio-'+tool).addEventListener('click',()=>chooseTool(tool));
      }
      $('#ink-size').addEventListener('input',()=>$('#ink-width').value=$('#ink-size').value);
      // Mirror Controls
      $('#studio-mirror').addEventListener('change',()=>{
        renderEditor();
        announce($('#studio-mirror').checked?'Mirror on for drawing, erasing and sculpting. Center guide at X 380.':'Mirror off.');
      });
      function clearNibs(){
        board.querySelector('.ink-cursor')?.remove();
        board.querySelector('.mirror-cursor')?.remove();
      }
      // Pen Settings
      $('#ink-nib').addEventListener('change',()=>{
        $('#ink-calligraphy').hidden=$('#ink-nib').value!=='custom';
        clearNibs();
      });
      for(const id of ['angle','ratio','start','end']){
        $('#ink-'+id).addEventListener('input',e=>{
          $('#ink-'+id+'-out').value=e.target.value+(id==='angle'?'°':'%');
          if(paintTool==='brush'&&(id==='start'||id==='end'))inkHint.textContent='Tapers apply on release. Each slider sets the percentage of the stroke that narrows.';
        });
      }
      function nib(){
        const kind=$('#ink-nib').value;
        if(kind==='custom')return {radius:Number($('#ink-size').value)/2,ratio:Number($('#ink-ratio').value)/100,angle:-Number($('#ink-angle').value)};
        return {radius:Number($('#ink-size').value)/2,ratio:kind==='round'?1:.32,
          angle:kind==='round'?0:kind==='broad'?-35:-60};
      }
      function hoverNib(e){
        if(paintTool==='edit'||stroke||e.pointerType==='touch')return;
        const [x,y]=pointerPosition(e),{radius,ratio,angle}=nib();
        function cursorAt(name,cx,rotation){
          const cursor=board.querySelector('.'+name)||node('ellipse',{class:name,
          fill:'none',stroke:paintTool==='eraser'?'#df6724':'#219caa','stroke-width':3,'pointer-events':'none'});
          cursor.setAttribute('transform',`translate(${cx} ${y}) rotate(${rotation})`);
          cursor.setAttribute('rx',radius);cursor.setAttribute('ry',radius*ratio);
        }
        cursorAt('ink-cursor',x,angle);
        if($('#studio-mirror').checked)cursorAt('mirror-cursor',760-x,-angle);
      }
      board.addEventListener('pointerleave',clearNibs);
      function beginInk(e){
        const erase=paintTool==='eraser',pad=erase?300:100;
        const canvas=document.createElement('canvas');
        canvas.width=760+2*pad;canvas.height=960+2*pad;
        const ctx=canvas.getContext('2d',{willReadFrequently:true});
        if(!ctx)throw new Error('Drawing canvas unavailable. Close other windows and try again.');
        ctx.translate(pad,pad);ctx.fillStyle='#183e58';
        clearNibs();
        const original=current().length?board.querySelector('.vector-outline'):null;
        if(erase&&!original){inkHint.textContent='There are no editable outlines to erase.';return;}
        let before=null;
        if(erase){
          ctx.fill(new Path2D(VectorFont.path(current())),'nonzero');
          before=ctx.getImageData(0,0,canvas.width,canvas.height).data;
          ctx.globalCompositeOperation='destination-out';
        }
        const brush=Ink.create(ctx,{id:e.pointerId,original,before,...nib(),mirror:$('#studio-mirror').checked,
          start:erase?0:Number($('#ink-start').value)/100,end:erase?0:Number($('#ink-end').value)/100,
          pressure:$('#ink-pressure').checked&&e.pointerType==='pen',
          smooth:Number($('#ink-smooth').value)/100,detail:Number($('#ink-detail').value)});
        board.setPointerCapture(e.pointerId);
        const layer=node('foreignObject',{x:-pad,y:-pad,width:canvas.width,height:canvas.height,'pointer-events':'none','aria-hidden':'true'});
        layer.append(canvas);
        stroke=brush;stroke.layer=layer;
        if(erase)original.setAttribute('visibility','hidden');
        inkSample(e);
      }
      function inkFailure(error){
        stopInk();
        inkHint.textContent=error.message||'Unable to draw. The previous outline is unchanged.';
      }
      function inkSample(event){
        try{Ink.sample(stroke,pointerPosition(event),event.pressure);}
        catch(error){inkFailure(error);}
      }
      function stopInk(){
        const s=stroke;if(!s)return;
        stroke=null;s.layer.remove();s.original?.removeAttribute('visibility');
        if(board.hasPointerCapture(s.id))board.releasePointerCapture(s.id);
      }
      function commitInk(e){
        const s=stroke;
        let contours;
        try{
          Ink.sample(s,pointerPosition(e),e.pressure,true);
          contours=Ink.finish(s,current());
        }catch(error){inkFailure(error);return;}
        finally{stopInk();}
        if(!contours)return;
        const ok=edit(g=>{
          if(s.before)g.length=0;
          g.push(...contours);
        });
        if(!ok)inkHint.textContent=$('#studio-status').textContent;
        else announce((s.before?'Erased on ':'Stroke added to ')+targetName()+'. '+$('#ink-count').textContent+'.');
      }
      board.addEventListener('lostpointercapture',e=>{if(e.target===board&&stroke?.id===e.pointerId)stopInk();});
      dialog.addEventListener('keydown',e=>{
        if(e.key==='Escape'&&stroke){e.preventDefault();e.stopPropagation();stopInk();announce('Stroke canceled.');}
      },true);
      dialog.addEventListener('close',stopInk);
      window.addEventListener('blur',()=>{
        if(!dialog.open)return;
        stopInk();stopSculpt();finishCanvasAction(true);
      });
      function finishDrawing(){
        if(drawPoints.length<3){$('#studio-status').textContent='Click at least three points to close the outline.';return;}
        const ci=current().length;
        if(!edit(g=>g.push(...GlyphTools.drawingContours(drawPoints,$('#studio-mirror').checked))))return;
        selection={ci,ni:0};drawPoints=[];drawMode=false;renderEditor();
        $('#studio-status').textContent='Path closed. Select its anchors and drag the square control handles to form curves.';
      }
      board.addEventListener('pointerdown',e=>{
        if(startCanvasAction(e)||e.button!==0)return;
        if(paintTool!=='edit'){
          const point=new DOMPoint(e.clientX,e.clientY).matrixTransform(board.getScreenCTM().inverse());
          if(point.x<0||point.x>760||point.y<0||point.y>960)return;
          e.preventDefault();
          if(paintTool==='sculpt')beginSculpt(e.pointerId,pointerPosition(e));
          else try{beginInk(e);}catch(error){inkFailure(error);}
          return;
        }
        const target=e.target,role=target.dataset.role;
        if(drawMode){
          if(drawPoints.length>=VectorFont.MAX_NODES){$('#studio-status').textContent='Contour point limit reached.';return;}
          const p=pointerPosition(e);
          if($('#studio-mirror').checked&&Math.abs(p[0]-380)<=10)p[0]=380;
          const last=drawPoints.at(-1);
          if(!last||last[0]!==p[0]||last[1]!==p[1])drawPoints.push(p);
          renderEditor();e.preventDefault();return;
        }
        if(role==='contour'){selection={ci:Number(target.dataset.contour),ni:0};renderEditor();return;}
        if(!['anchor','in','out'].includes(role))return;
        selection={ci:Number(target.dataset.contour),ni:Number(target.dataset.point)};
        const start=pointerPosition(e);
        e.preventDefault();board.focus({preventScroll:true});
        board.setPointerCapture(e.pointerId);
        renderEditor();
        canvasAction={id:e.pointerId,kind:'point',role,start,anchor:selection};
      });
      board.addEventListener('pointermove',e=>{
        if(canvasAction){updateCanvasAction(e);return;}
        if(panToggle.checked&&!gesture&&!stroke)return;
        if(paintTool==='sculpt'){
          if(gesture){
            if(gesture.id===e.pointerId)previewSculpt(pointerPosition(e));
          }
          else{
            const {mode,grid}=sculptSettings(),p=pointerPosition(e);
            sculptCursor=mode==='lattice'?GlyphTools.gridPoint(...p,grid):p;
            showRadius(sculptCursor);
          }
          return;
        }
        if(stroke){
          if(e.pointerId!==stroke.id)return;
          const samples=e.getCoalescedEvents?.();
          for(const sample of samples?.length?samples:[e]){if(!stroke)break;inkSample(sample);}
          e.preventDefault();return;
        }
        hoverNib(e);
      });
      board.addEventListener('pointerup',e=>{
        if(canvasAction){
          if(canvasAction.id===e.pointerId){updateCanvasAction(e);finishCanvasAction();}
          return;
        }
        if(gesture?.id===e.pointerId){previewSculpt(pointerPosition(e));applySculpt();}
        else if(stroke?.id===e.pointerId)commitInk(e);
      });
      board.addEventListener('pointercancel',e=>{
        if(canvasAction){if(canvasAction.id===e.pointerId)finishCanvasAction(true);return;}
        if(gesture?.id===e.pointerId)stopSculpt();
        else if(stroke?.id===e.pointerId)stopInk();
      });
      board.addEventListener('dblclick',()=>{if(!panToggle.checked&&drawMode&&drawPoints.length>=3)finishDrawing();});
      $('#studio-library-load').addEventListener('click',async()=>{
        const id=$('#studio-library-picker').value;if(!id)return;
        try{const design=await window.skoshPressAPI.loadStudioFont(id);loadDesign(id,design);$('#studio-status').textContent=`Opened ${design.name} from the independent font library.`;}
        catch(error){$('#studio-status').textContent='Font library: '+error.message;}
      });
      $('#studio-library-save').addEventListener('click',async()=>{
        try{
          if(!draft||!window.skoshPressAPI?.saveStudioFont)throw new Error('Open the desktop application to save to your font library.');
          draft.name=$('#studio-name').value.trim().slice(0,64)||'My Skosh Vector';
          await window.skoshPressAPI.saveStudioFont(clone(draft));
          await refreshLibraryPicker(draft.id);
          $('#studio-status').textContent=`Saved ${draft.name} to Your Font Library. This did not modify the publication.`;
        }catch(error){$('#studio-status').textContent='Font library: '+error.message;}
      });
      $('#studio-library-delete').addEventListener('click',async()=>{
        const id=$('#studio-library-picker').value;if(!id||!window.skoshPressAPI?.deleteStudioFont)return;
        if(!window.confirm('Remove this design from Your Font Library? Publications that already embed it will not be affected.'))return;
        try{await window.skoshPressAPI.deleteStudioFont(id);await refreshLibraryPicker();$('#studio-status').textContent='Removed the saved library design. Existing publications were not changed.';}
        catch(error){$('#studio-status').textContent='Font library: '+error.message;}
      });
      function validatePlacements(next){
        if(!Components.valid(next.components,next.componentLinks))throw new Error('Invalid reusable component settings.');
        for(const [ch,links] of Object.entries(next.componentLinks))for(const face of ['Regular',...Object.keys(next.variants||{})]){
          const glyph=(face==='Regular'?next.glyphs:next.variants[face].glyphs)[ch]??next.glyphs[ch]??[];
          Components.resolve(glyph,next.components,links);
        }
      }
      $('#studio-component-whole').addEventListener('click',()=>{try{
        if(activeKind!=='base'||!current().length)throw new Error('Choose a nonempty base outline.');
        const name=$('#studio-component-name').value.trim().slice(0,48);if(!name)throw new Error('Give the component a name.');
        const next=clone(draft),id='component-'+uid().toLowerCase();next.components[id]={name,glyph:VectorFont.copy(current())};validatePlacements(next);
        commitWorkbench(next,'Saved entire base outline as a reusable component.');$('#studio-component-select').value=id;refreshComponents();
      }catch(error){$('#studio-status').textContent=error.message;}});
      $('#studio-component-reposition').addEventListener('click',()=>{try{
        const selected=$('#studio-component-links').value;if(selected==='')throw new Error('Select a placement.');
        const next=clone(draft),link=next.componentLinks[currentChar]?.[Number(selected)];if(!link)throw new Error('Select a placement.');
        Object.assign(link,{dx:Number($('#studio-component-dx').value),dy:Number($('#studio-component-dy').value),scale:Number($('#studio-component-scale').value)});validatePlacements(next);commitWorkbench(next,'Updated linked placement in every face.');
      }catch(error){$('#studio-status').textContent=error.message;}});
      $('#studio-component-bake').addEventListener('click',()=>{try{
        const links=draft.componentLinks[currentChar];if(activeKind!=='base'||!links?.length)throw new Error('Choose a glyph with linked components.');
        const next=clone(draft);for(const face of Object.keys(next.variants))next.variants[face].glyphs[currentChar]=Components.resolve(glyphFor(currentChar,face),next.components,links);
        next.glyphs[currentChar]=Components.resolve(glyphFor(currentChar,'Regular'),next.components,links);delete next.componentLinks[currentChar];commitWorkbench(next,'Detached component placements into editable contours in every face.');
      }catch(error){$('#studio-status').textContent=error.message;}});
      $('#studio-master-word').addEventListener('click',()=>{try{
        const canvas=$('#studio-master-word-canvas'),ctx=canvas.getContext('2d'),weight=Number($('#studio-master-weight').value),layout=Word.layout($('#studio-word').value,draft);
        const runs=layout.positions.map(item=>({item,glyph:Master.interpolate(draft,item.char,weight,template)}));
        ctx.clearRect(0,0,canvas.width,canvas.height);const scale=Math.min(.12,(canvas.width-20)/layout.total);ctx.save();ctx.translate(10,8);ctx.scale(scale,scale);ctx.fillStyle='#163f59';
        for(const {item,glyph} of runs){ctx.save();ctx.translate(item.x,0);ctx.fill(new Path2D(VectorFont.path(glyph)),'nonzero');ctx.restore();}ctx.restore();$('#studio-master-word-status').textContent=`Interpolated ${runs.length} characters at weight ${weight}.`;
      }catch(error){$('#studio-master-word-status').textContent=error.message;}});
      $('#studio-component-select').addEventListener('change',refreshComponents);
      $('#studio-component-links').addEventListener('change',()=>{const value=$('#studio-component-links').value;$('#studio-component-unlink').disabled=value==='';const link=value!==''?draft.componentLinks[currentChar]?.[Number(value)]:null;if(link){for(const field of ['dx','dy','scale'])$('#studio-component-'+field).value=String(link[field]);}});
      $('#studio-component-create').addEventListener('click',()=>{
        try{
          if(!selection||!current()?.[selection.ci])throw new Error('Select a contour first.');
          if(Object.keys(draft.components).length>=Components.MAX_COMPONENTS)throw new Error(`This font already has ${Components.MAX_COMPONENTS} components.`);
          const name=$('#studio-component-name').value.trim().slice(0,48);
          if(!name)throw new Error('Give the component a name.');
          const id='component-'+uid().toLowerCase();
          const next=clone(draft);next.components[id]={name,glyph:[VectorFont.copy(current()[selection.ci])]};commitWorkbench(next,'Saved reusable contour.');
          $('#studio-component-select').value=id;
          renderEditor();$('#studio-status').textContent=`Saved component “${name}”. Place linked copies in other letters.`;
        }catch(error){$('#studio-status').textContent=error.message;}
      });
      $('#studio-component-update').addEventListener('click',()=>{
        try{
          const id=$('#studio-component-select').value;
          if(!id||!selection||!current()?.[selection.ci])throw new Error('Select a saved component and a source contour.');
          const next=clone(draft);next.components[id].glyph=[VectorFont.copy(current()[selection.ci])];validatePlacements(next);commitWorkbench(next,`Updated component “${draft.components[id].name}” and all linked copies.`);
        }catch(error){$('#studio-status').textContent=error.message;}
      });
      $('#studio-component-delete').addEventListener('click',()=>{
        const id=$('#studio-component-select').value;if(!draft?.components?.[id])return;
        const count=Object.values(draft.componentLinks).reduce((n,links)=>n+links.filter(link=>link.id===id).length,0);
        if(!window.confirm(`Delete this component and remove ${count} linked placement(s) from this font?`))return;
        try{const next=clone(draft),name=next.components[id].name;delete next.components[id];
        for(const [ch,links] of Object.entries(next.componentLinks)){next.componentLinks[ch]=links.filter(link=>link.id!==id);if(!next.componentLinks[ch].length)delete next.componentLinks[ch];}
        commitWorkbench(next,`Deleted “${name}” and its linked placements.`);
        }catch(error){$('#studio-status').textContent=error.message;}
      });
      $('#studio-component-place').addEventListener('click',()=>{
        try{
          if(activeKind!=='base')throw new Error('Choose a base character to place a component.');
          const id=$('#studio-component-select').value;
          if(!draft.components[id])throw new Error('Select a saved component.');
          const dx=Number($('#studio-component-dx').value),dy=Number($('#studio-component-dy').value),scale=Number($('#studio-component-scale').value);
          const link={id,dx,dy,scale};
          const placements=draft.componentLinks[currentChar]||[];
          if(placements.length>=Components.MAX_LINKS)throw new Error('The character already has 12 linked components.');
          Components.resolve(glyphFor(currentChar),draft.components,[...placements,link]);
          const next=clone(draft);
          if(!Object.hasOwn(next.glyphs,currentChar)&&!Object.hasOwn(next.variants?.[activeStyle]?.glyphs||{},currentChar))next.glyphs[currentChar]=VectorFont.copy(glyphFor(currentChar));
          next.componentLinks[currentChar]=[...placements,link];commitWorkbench(next,`Placed a linked “${draft.components[id].name}” in ${currentChar}.`);
        }catch(error){$('#studio-status').textContent=error.message;}
      });
      $('#studio-component-unlink').addEventListener('click',()=>{
        const index=Number($('#studio-component-links').value),links=draft.componentLinks[currentChar];
        if(!links||!Number.isInteger(index)||index<0||index>=links.length)return;
        try{const next=clone(draft);next.componentLinks[currentChar].splice(index,1);if(!next.componentLinks[currentChar].length)delete next.componentLinks[currentChar];commitWorkbench(next,`Removed linked component from ${currentChar}.`);}catch(error){$('#studio-status').textContent=error.message;}
      });
      // Specimen Preview
      function paintSpecimen(){
        if(!draft||!specimenFont)return;
        const text=$('#studio-specimen-text').value;
        const cfg={text,layout:$('#studio-specimen-layout').value,size:Number($('#studio-specimen-size').value),leading:Number($('#studio-specimen-leading').value),fontFamily:specimenFont.family};
        const result=Specimen.draw($('#studio-specimen-canvas'),cfg);
        const missing=Specimen.missing(draft,text,specimenFace);
        $('#studio-specimen-canvas').setAttribute('aria-label',`${result.layout} specimen for ${draft.name}, ${specimenFace} face at ${cfg.size} pixels`);
        $('#studio-specimen-coverage').textContent=missing.length?`${missing.length} sample characters are not mapped in the generated face and may display fallback: ${missing.slice(0,18).map(ch=>`U+${ch.codePointAt(0).toString(16).toUpperCase().padStart(4,'0')}`).join(', ')}${missing.length>18?'…':''}`:'Sample characters are supported or available as ASCII templates.';
        $('#studio-specimen-status').textContent=`${specimenFace} compiled TrueType proof · ${result.linesDrawn} lines/characters rendered.${result.clipped?' Text extends beyond the chosen layout.': ''}${specimenDraftDirty?' Font outlines changed; refresh the proof to update the generated font.':''}`;
      }
      async function refreshSpecimen(){
        if(!draft)return;
        const face=$('#studio-specimen-face').value;
        if(face!=='Regular'&&!draft.variants?.[face]){
          $('#studio-specimen-status').textContent=`Create the ${face} face before proofing it.`;
          return;
        }
        const revision=++specimenSerial;
        $('#studio-specimen-render').disabled=true;
        $('#studio-specimen-status').textContent=`Generating ${face} TrueType proof…`;
        try{
          const bytes=generateFont(face,false,false);
          const family=`SkoshProof_${revision}`;
          const generated=new FontFace(family,`url(data:font/ttf;base64,${base64(bytes)})`,{weight:'400',style:'normal'});
          await generated.load();
          if(revision!==specimenSerial)return;
          if(specimenFont)document.fonts.delete(specimenFont);
          document.fonts.add(generated);
          specimenFont=generated;specimenFace=face;specimenDraftDirty=false;
          paintSpecimen();
        }catch(error){
          if(revision===specimenSerial)$('#studio-specimen-status').textContent=`Compiled-font preview could not load: ${error.message}. Other font editing tools remain available.`;
        }finally{if(revision===specimenSerial)$('#studio-specimen-render').disabled=false;}
      }
      $('#studio-specimen-render').addEventListener('click',()=>void refreshSpecimen());
      $('#studio-specimen-preset').addEventListener('change',()=>{
        const preset=$('#studio-specimen-preset').value;
        if(Object.hasOwn(Specimen.PRESETS,preset))$('#studio-specimen-text').value=Specimen.PRESETS[preset];
        paintSpecimen();
      });
      $('#studio-specimen-reset').addEventListener('click',()=>{
        const preset=$('#studio-specimen-preset').value;
        if(Object.hasOwn(Specimen.PRESETS,preset))$('#studio-specimen-text').value=Specimen.PRESETS[preset];
        else{$('#studio-specimen-preset').value='lorem';$('#studio-specimen-text').value=Specimen.PRESETS.lorem;}
        paintSpecimen();
      });
      $('#studio-specimen-text').addEventListener('input',()=>{
        $('#studio-specimen-preset').value='custom';paintSpecimen();
      });
      $('#studio-specimen-layout').addEventListener('change',paintSpecimen);
      $('#studio-specimen-size').addEventListener('change',paintSpecimen);
      $('#studio-specimen-leading').addEventListener('change',paintSpecimen);
      $('#studio-specimen-face').addEventListener('change',()=>{
        if(specimenFace!==$('#studio-specimen-face').value)$('#studio-specimen-status').textContent='Face selection changed. Refresh the compiled-font proof to show the new face.';
      });
      function goToIntegrityIssue(issue){
        if(issue.target==='components')$('#studio-components-panel').open=true;
        if(issue.target==='spacing')$('#studio-advanced-spacing').open=true;
        if(issue.target==='master')$('.studio-variation-editor').open=true;
        if(issue.face&&draft.variants?.[issue.face]&&activeStyle!==issue.face){
          activeStyle=issue.face;history.length=0;redoHistory.length=0;
        }
        if(issue.glyph&&PixelFont.isSupportedChar(issue.glyph)){
          focusGlyph('b'+issue.glyph);
          $('#studio-vector-canvas').scrollIntoView({block:'nearest'});
        }else if(issue.target==='master')$('#studio-master-check').scrollIntoView({block:'nearest'});
        else if(issue.target==='spacing')$('#studio-advanced-spacing').scrollIntoView({block:'nearest'});
        else if(issue.target==='components')$('#studio-components-panel').scrollIntoView({block:'nearest'});
        $('#studio-status').textContent=`Font Integrity: ${issue.message}`;
      }
      function renderIntegrityIssues(){
        const host=$('#studio-integrity-results');host.replaceChildren();
        if(!integrityReport)return;
        const filter=$('#studio-integrity-filter').value;
        const issues=integrityReport.issues.filter(issue=>filter==='all'||issue.level===filter);
        for(const issue of issues.slice(0,170)){
          const li=document.createElement('li');li.dataset.level=issue.level;
          if(issue.glyph||issue.target){
            const button=document.createElement('button');button.type='button';button.className='studio-integrity-link';
            button.textContent=issue.glyph?`Review ${Master.nameOf(issue.glyph)}`:'Review settings';
            button.setAttribute('aria-label',`${button.textContent}: ${issue.message}`);
            button.addEventListener('click',()=>goToIntegrityIssue(issue));li.append(button);
          }
          const detail=document.createElement('span');detail.textContent=`${issue.level.toUpperCase()}: ${issue.message}`;li.append(detail);host.append(li);
        }
        if(issues.length>170){const li=document.createElement('li');li.textContent=`Showing the first 170 of ${issues.length} findings. Use the severity filter or address the flagged glyphs and review again.`;host.append(li);}
        if(!issues.length){const li=document.createElement('li');li.textContent=filter==='all'?'No issues identified by the local checks. Test exported fonts in the intended applications.':'No findings of this severity.';host.append(li);}
      }
      $('#studio-integrity-run').addEventListener('click',()=>{
        if(!draft)return;
        try{
          integrityReport=Integrity.inspect(draft,template);
          const result=integrityReport,counts=result.counts||{error:0,warning:0,notice:0};
          $('#studio-integrity-summary').textContent=`${result.ready?'Static font export has no blocking findings':'Resolve blocking errors before export'} · ${result.coverage}/${result.capacity} mapped characters · ${result.faces?.length||0} faces`;
          $('#studio-integrity-counts').textContent=`${counts.error} blocking errors · ${counts.warning} warnings · ${counts.notice} suggestions. Select an actionable finding to open the relevant editor.`;
          renderIntegrityIssues();
        }catch(error){$('#studio-integrity-summary').textContent=`Integrity review failed: ${error.message}`;}
      });
      $('#studio-integrity-filter').addEventListener('change',renderIntegrityIssues);
      const open=()=>{loadDesign(state.doc.fontDesigns?.[0]?.id||null);dialog.showModal();void refreshLibraryPicker(draft?.id);};
      $('#typography-studio-btn').addEventListener('click',open);
      $('#font-studio-open').addEventListener('click',open);
      $('#studio-close').addEventListener('click',()=>dialog.close());
      $('#studio-new').addEventListener('click',()=>loadDesign(null));
      designPicker.addEventListener('change',()=>loadDesign(designPicker.value));
      charPicker.addEventListener('change',()=>{const ch=charPicker.value;wordSelectionIndex=Word.cleanWord($('#studio-word').value).indexOf(ch);if(wordSelectionIndex<0)wordSelectionIndex=null;focusGlyph('b'+ch);});
      $('#studio-variant-select').addEventListener('change',()=>{
        if(!draft)return;
        activeStyle=$('#studio-variant-select').value;
        if(activeKind!=='base'){activeKind='base';activeSequence='';}
        history.length=0;redoHistory.length=0;selection=null;drawMode=false;drawPoints=[];
        refreshMetrics();renderEditor();
        $('#studio-status').textContent=activeStyle==='Regular'?'Editing original Regular outlines.':`Editing ${activeStyle}. Generate a starting face, or modify a letter to create an individual override.`;
      });
      $('#studio-variant-create').addEventListener('click',()=>{
        if(!draft||activeStyle==='Regular')return;
        try{
          const {face,simplified}=FontVariations.create(draft.glyphs,activeStyle,template);
          draft.variants[activeStyle]=face;history.length=0;redoHistory.length=0;selection=null;markSpecimenStale();
          markMasterReviewStale();refreshVariationControls();renderEditor();
          $('#studio-status').textContent=`Generated editable ${activeStyle} face from Regular${simplified?`; ${simplified} complex glyphs used a simplified transform`:''}. Save font family to keep it.`;
        }catch(error){$('#studio-status').textContent=error.message;}
      });
      $('#studio-variant-delete').addEventListener('click',()=>{
        if(activeStyle==='Regular'||!draft?.variants?.[activeStyle])return;
        delete draft.variants[activeStyle];history.length=0;redoHistory.length=0;selection=null;markSpecimenStale();
        markMasterReviewStale();refreshVariationControls();renderEditor();
        $('#studio-status').textContent=`Removed ${activeStyle} from this design. Save the font family to update embedded faces.`;
      });
      $('#studio-reference').addEventListener('change',renderEditor);
      $('#studio-grid-visible').addEventListener('change',renderEditor);
      $('#studio-grid-step').addEventListener('change',renderEditor);
      function replaceGlyph(change,message){
        if(!draft)return;
        try{
          // Glyph History
          if(!edit(g=>{const transformed=change(g);g.splice(0,g.length,...transformed);}))return false;
          $('#studio-status').textContent=message;return true;
        }catch(error){$('#studio-status').textContent=error.message;}
      }
      $('#studio-transform-apply').addEventListener('click',()=>{
        const options={width:Number($('#studio-width-scale').value),height:Number($('#studio-height-scale').value),
          slant:Number($('#studio-slant').value),rotation:Number($('#studio-rotation').value)};
        const index=$('#studio-transform-scope').value==='contour'?selection?.ci:null;
        if($('#studio-transform-scope').value==='contour'&&index==null){$('#studio-status').textContent='Select a contour before transforming it.';return;}
        if(Object.values(options).some(n=>!Number.isFinite(n))){$('#studio-status').textContent='Enter valid transform values.';return;}
        replaceGlyph(g=>GlyphTools.transform(g,options,index),'Applied width, height, slant, and rotation to editable Bézier geometry.');
      });
      $('#studio-center').addEventListener('click',()=>{
        replaceGlyph(g=>GlyphTools.centerGlyph(g,VectorFont.advanceFor(draft,currentChar)),`Centered ${currentChar} within its advance width.`);
      });
      $('#studio-duplicate-contour').addEventListener('click',()=>{
        if(!selection)return;
        const index=selection.ci;
        if(!replaceGlyph(g=>GlyphTools.duplicateContour(g,index),'Duplicated selected contour (offset 24 units).'))return;
        if(current().length>index+1)selection={ci:index+1,ni:0};renderEditor();
      });
      for(const [button,target,label] of [['#studio-align-cap','cap','cap-height'],['#studio-align-base','baseline','baseline']]){
        $(button).addEventListener('click',()=>{
          if(!selection)return;
          replaceGlyph(g=>GlyphTools.alignContour(g,selection.ci,target),`Aligned selected contour to ${label} guide.`);
        });
      }
      $('#studio-weight-apply').addEventListener('click',()=>{
        const amount=Number($('#studio-weight').value),scope=$('#studio-weight-scope').value;
        const contour=scope==='contour'?selection?.ci:null;
        if(scope==='contour'&&contour==null){$('#studio-status').textContent='Select an anchor on the contour to adjust first.';return;}
        if(!Number.isInteger(amount)||Math.abs(amount)>60){$('#studio-status').textContent='Choose a whole-number weight from −60 to +60.';return;}
        replaceGlyph(g=>Outline.weight(g,amount,contour),`Adjusted ${scope==='all'?'the glyph':`contour ${contour+1}`} by ${amount>0?'+':''}${amount} weight units. Save to export the result.`);
      });
      for(const [button,operation,label] of [['#studio-boolean-union','union','combined'],['#studio-boolean-subtract','subtract','subtracted'],['#studio-boolean-intersect','intersect','intersected']]){
        $(button).addEventListener('click',()=>{
          const a=Number($('#studio-boolean-a').value),b=Number($('#studio-boolean-b').value);
          if(!Number.isInteger(a)||!Number.isInteger(b)||a===b||!current()[a]||!current()[b]){
            $('#studio-status').textContent='Choose two different contours A and B first.';return;
          }
          try{
            const ok=edit(g=>{const transformed=Outline.boolean(g,a,b,operation);g.splice(0,g.length,...transformed);});
            if(ok){selection=null;renderEditor();$('#studio-status').textContent=current().length?`Contours ${a+1} and ${b+1} ${label}. Other contours preserved. Save the font to keep this change.`:'No filled area remains after this operation. Use Undo glyph to restore the previous outlines.';}
          }catch(error){$('#studio-status').textContent=error.message;}
        });
      }
      $('#studio-liga-list').addEventListener('change',refreshFeatureLists);
      $('#studio-alt-list').addEventListener('change',refreshFeatureLists);
      $('#studio-liga-create').addEventListener('click',()=>{
        const seq=$('#studio-liga-sequence').value;
        if(!/^[!-~]{2,3}$/.test(seq)){$('#studio-status').textContent='Enter 2 or 3 printable non-space characters (such as fi or ffi).';return;}
        if(!draft.ligatures[seq]){
          if(Object.keys(draft.ligatures).length>=16){$('#studio-status').textContent='Maximum of 16 custom ligatures.';return;}
          if(Object.keys(draft.ligatures).length+Object.values(draft.alternates).reduce((n,a)=>n+a.length,0)>=64){$('#studio-status').textContent='The font has reached its 64 additional-glyph limit.';return;}
          draft.ligatures[seq]={glyph:sampleLigature(seq),advance:Math.min(2400,seq.length*650)};
        }
        markSpecimenStale();focusGlyph('l'+seq);$('#studio-status').textContent=`Editing custom ${seq} ligature. Modify its curves and save the font to include an OpenType liga substitution.`;
      });
      $('#studio-liga-edit').addEventListener('click',()=>{const seq=$('#studio-liga-list').value;if(draft.ligatures[seq])focusGlyph('l'+seq);});
      $('#studio-liga-remove').addEventListener('click',()=>{
        const seq=$('#studio-liga-list').value;if(!draft.ligatures[seq])return;
        delete draft.ligatures[seq];history.length=0;redoHistory.length=0;markSpecimenStale();
        if(activeKind==='ligature'&&activeSequence===seq)focusGlyph('b'+currentChar);else renderEditor();
        $('#studio-status').textContent=`Removed ligature ${seq}. Save font to update its substitutions.`;
      });
      $('#studio-liga-advance').addEventListener('change',()=>{
        if(activeKind!=='ligature')return;
        const n=Number($('#studio-liga-advance').value);
        if(Number.isInteger(n)&&n>=320&&n<=2400){draft.ligatures[activeSequence].advance=n;markSpecimenStale();renderEditor();$('#studio-status').textContent=`Ligature ${activeSequence} width is now ${n} font units.`;}
        else{$('#studio-status').textContent='Choose a ligature advance from 320 to 2400.';refreshMetrics();}
      });
      $('#studio-alt-create').addEventListener('click',()=>{
        const ch=$('#studio-alt-char').value;
        if(!/^[!-~]$/.test(ch))return;
        const versions=draft.alternates[ch]??[];
        if(versions.length>=3){$('#studio-status').textContent=`${ch} already has three alternates.`;return;}
        if(!draft.alternates[ch]&&Object.keys(draft.alternates).length>=24){$('#studio-status').textContent='Maximum of 24 characters with stylistic alternates.';return;}
        if(Object.keys(draft.ligatures).length+Object.values(draft.alternates).reduce((n,a)=>n+a.length,0)>=64){$('#studio-status').textContent='The font has reached its 64 additional-glyph limit.';return;}
        versions.push(VectorFont.copy(draft.glyphs[ch]??template(ch)));draft.alternates[ch]=versions;
        markSpecimenStale();focusGlyph(`a${ch}${versions.length-1}`);$('#studio-status').textContent=`Editing variation ${versions.length} of ${ch}. Its base glyph is unchanged.`;
      });
      $('#studio-alt-edit').addEventListener('click',()=>{const target=$('#studio-alt-list').value;if(target&&glyphAt(target))focusGlyph(target);});
      $('#studio-alt-remove').addEventListener('click',()=>{
        const target=$('#studio-alt-list').value;if(!target)return;
        const ch=target[1],index=Number(target.slice(2));if(!draft.alternates[ch]?.[index])return;
        draft.alternates[ch].splice(index,1);if(!draft.alternates[ch].length)delete draft.alternates[ch];
        history.length=0;redoHistory.length=0;
        if(activeKind==='alternate')focusGlyph('b'+ch);else renderEditor();
        $('#studio-status').textContent=`Removed alternate ${index+1} for ${ch}.`;
      });
      $('#studio-feature-base').addEventListener('click',()=>focusGlyph('b'+currentChar));
      for(const id of ['#studio-feature-proof-text','#studio-feature-preview-liga','#studio-feature-preview-alt']){
        $(id).addEventListener(id==='#studio-feature-proof-text'?'input':'change',drawFeatureProof);
      }
      $('#studio-bearing-left-set').addEventListener('click',()=>{
        const n=Number($('#studio-bearing-left').value);
        if(!Number.isInteger(n)||n<-300||n>450){$('#studio-status').textContent='Left sidebearing must be between −300 and 450.';return;}
        const previous=draft.leftBearings[currentChar];draft.leftBearings[currentChar]=n;
        const base=Components.resolve(glyphFor(currentChar),draft.components||{},draft.componentLinks?.[currentChar]||[],false);
        if(!VectorFont.valid(Spacing.resolveSpacing(base,draft,currentChar).glyph)){
          if(previous===undefined)delete draft.leftBearings[currentChar];else draft.leftBearings[currentChar]=previous;
          $('#studio-status').textContent='Sidebearing would exceed the editable outline limits.';return;
        }
        markSpecimenStale();refreshMetrics();renderEditor();$('#studio-status').textContent=`Left sidebearing for ${currentChar}: ${n} units.`;
      });
      $('#studio-bearing-right-set').addEventListener('click',()=>{
        const right=Number($('#studio-bearing-right').value),base=Components.resolve(glyphFor(currentChar),draft.components||{},draft.componentLinks?.[currentChar]||[],false);
        const ink=Spacing.bounds(base),left=draft.leftBearings[currentChar]??Math.round(ink.min);
        const width=Math.round(ink.max+left-ink.min+right-(draft.spacing??0));
        if(!Number.isInteger(right)||right<-300||right>450||width<320||width>1200){$('#studio-status').textContent='Right bearing or resulting advance is outside allowed limits.';refreshMetrics();return;}
        draft.advances[currentChar]=width;markSpecimenStale();refreshMetrics();renderEditor();$('#studio-status').textContent=`Right sidebearing for ${currentChar}: ${right} units.`;
      });
      $('#studio-bearing-reset').addEventListener('click',()=>{
        delete draft.leftBearings[currentChar];delete draft.advances[currentChar];markSpecimenStale();refreshMetrics();renderEditor();
      });
      $('#studio-class-list').addEventListener('change',()=>{
        const pair=$('#studio-class-list').value;
        $('#studio-class-remove').disabled=!pair;
        if(!pair)return;
        const [left,right]=pair.split('/');
        $('#studio-class-left-name').value=left;$('#studio-class-right-name').value=right;
        $('#studio-class-left-chars').value=(draft.kerningClasses.left?.[left]||[]).join('');
        $('#studio-class-right-chars').value=(draft.kerningClasses.right?.[right]||[]).join('');
        $('#studio-class-kern-value').value=String(draft.classKerning[pair]);
      });
      $('#studio-class-save').addEventListener('click',()=>{
        const left=$('#studio-class-left-name').value.trim(),right=$('#studio-class-right-name').value.trim();
        const lchars=[...$('#studio-class-left-chars').value],rchars=[...$('#studio-class-right-chars').value],amount=Number($('#studio-class-kern-value').value);
        const next=clone(draft);
        next.kerningClasses.left[left]=lchars;next.kerningClasses.right[right]=rchars;
        next.classKerning[`${left}/${right}`]=amount;
        if(!VectorFont.validMetrics(next)){$('#studio-status').textContent='Invalid classes: use unique supported members and valid names; limit expanded kerning to 2,500 pairs.';return;}
        draft.kerningClasses=next.kerningClasses;draft.classKerning=next.classKerning;
        markSpecimenStale();refreshAdvancedSpacing();refreshKerningList();renderWord();drawPreviewCanvas();
        $('#studio-status').textContent=`Saved class pair ${left}/${right}: ${amount} units.`;
      });
      $('#studio-class-remove').addEventListener('click',()=>{
        const pair=$('#studio-class-list').value;if(!pair)return;
        delete draft.classKerning[pair];markSpecimenStale();refreshAdvancedSpacing();renderWord();drawPreviewCanvas();
        $('#studio-status').textContent=`Removed class pair ${pair}.`; 
      });
      $('#studio-spacing').addEventListener('change',()=>{
        const n=Number($('#studio-spacing').value);
        if(Number.isInteger(n)&&n>=-250&&n<=350){draft.spacing=n;markSpecimenStale();drawPreview();$('#studio-status').textContent=`Global spacing set to ${n} font units.`;}
        else $('#studio-status').textContent='Letter spacing must be between −250 and 350.';
        refreshMetrics();
      });
      $('#studio-advance').addEventListener('change',()=>{
        const n=Number($('#studio-advance').value);
        if(Number.isInteger(n)&&n>=320&&n<=1200){draft.advances[currentChar]=n;markSpecimenStale();drawPreview();$('#studio-status').textContent=`Advance width for ${currentChar} set to ${n} units.`;}
        else $('#studio-status').textContent='Glyph advance must be between 320 and 1200.';
        refreshMetrics();
      });
      $('#studio-reset-advance').addEventListener('click',()=>{
        delete draft.advances[currentChar];markSpecimenStale();refreshMetrics();drawPreview();
      });
      $('#studio-kern-pair').addEventListener('input',refreshKerningValue);
      $('#studio-kern-list').addEventListener('change',()=>{
        const pair=$('#studio-kern-list').value;
        if(pair){$('#studio-kern-pair').value=pair;refreshKerningValue();}
      });
      $('#studio-kern-save').addEventListener('click',()=>{
        const pair=$('#studio-kern-pair').value,value=Number($('#studio-kern-value').value);
        if([...pair].length!==2||[...pair].some(c=>!PixelFont.isSupportedChar(c))||!Number.isInteger(value)||value<-400||value>400){
          $('#studio-status').textContent='Enter exactly two supported characters and a kerning value from −400 to 400.';return;
        }
        const previous=draft.kerning[pair];
        if(value===0)delete draft.kerning[pair];else draft.kerning[pair]=value;
        if(!VectorFont.validMetrics(draft)){if(previous===undefined)delete draft.kerning[pair];else draft.kerning[pair]=previous;$('#studio-status').textContent='Kerning pair limit reached (300 pairs).';return;}
        markSpecimenStale();refreshKerningList();drawPreview();
        $('#studio-status').textContent=value?`Saved ${pair} kerning adjustment: ${value} units.`:`Removed ${pair} kerning override.`;
      });
      $('#studio-kern-clear').addEventListener('click',()=>{
        const pair=$('#studio-kern-pair').value;delete draft.kerning[pair];markSpecimenStale();refreshKerningList();refreshKerningValue();drawPreview();
      });
      $('#studio-sample').addEventListener('input',drawPreview);
      $('#studio-draw').addEventListener('click',()=>{resetViewTools();drawMode=!drawMode;drawPoints=[];selection=null;renderEditor();$('#studio-status').textContent=drawMode&&$('#studio-mirror').checked?'Draw one half. Start and finish on the centerline to join both sides.':drawMode?'Click three or more positions, then Close path.':'Selection mode: drag anchor points and handles.';});
      $('#studio-finish').addEventListener('click',finishDrawing);
      $('#studio-ellipse').addEventListener('click',()=>{
        if(!edit(g=>{
          const inner=g.length>0;
          const contour=VectorFont.ellipse(380,465,inner?118:212,inner?176:303)[0];
          g.push(inner?VectorFont.reverse([contour],0)[0]:contour);
        }))return;
        selection={ci:current().length-1,ni:0};renderEditor();
      });
      $('#studio-rectangle').addEventListener('click',()=>{
        if(!edit(g=>g.push(...VectorFont.rectangle())))return;
        selection={ci:current().length-1,ni:0};renderEditor();
      });
      for(const [id,axis] of [['#studio-flip-x','x'],['#studio-flip-y','y']]){
        $(id).addEventListener('click',()=>{
          if(!selection)return;
          const ci=selection.ci;
          if(!edit(g=>{const updated=VectorFont.flip(g,axis,ci);g.splice(0,g.length,...updated);}))return;
          selection={ci,ni:0};renderEditor();
        });
      }
      $('#studio-copy-glyph').addEventListener('click',()=>{
        const from=$('#studio-copy-from').value;
        if(!PixelFont.isSupportedChar(from))return;
        if(!edit(g=>g.splice(0,g.length,...VectorFont.copy(glyphFor(from)))))return;
        selection=null;renderEditor();$('#studio-status').textContent=`Copied outlines from ${from} into ${currentChar}.`;
      });
      $('#studio-import-svg').addEventListener('click',()=>$('#studio-svg-file').click());
      $('#studio-svg-file').addEventListener('change',async()=>{
        const input=$('#studio-svg-file'),file=input.files?.[0];if(!file)return;
        try{
          if(file.size>256*1024)throw new Error('SVG files must be 256 KB or smaller.');
          if(!/\.svg$/i.test(file.name))throw new Error('Select an SVG file.');
          const destination={draft,style:activeStyle,key:key(),outline:JSON.stringify(current())};
          const source=await file.text();
          if(!dialog.open||draft!==destination.draft||activeStyle!==destination.style||key()!==destination.key||JSON.stringify(current())!==destination.outline||busy())
            throw new Error('The selection changed while reading the file. Choose the SVG again for the intended letter.');
          if(/<!DOCTYPE|<!ENTITY/i.test(source))throw new Error('SVG documents with DTDs or entities are not supported.');
          const doc=new DOMParser().parseFromString(source,'image/svg+xml');
          if(doc.querySelector('parsererror'))throw new Error('The SVG document could not be parsed.');
          const glyph=SvgGlyph.fromDocument(doc);
          if(!edit(g=>g.splice(0,g.length,...glyph)))return;
          selection=null;renderEditor();
          $('#studio-status').textContent=`Imported ${glyph.length} editable SVG contour(s) into ${currentChar}.`;
        }catch(error){$('#studio-status').textContent='SVG import: '+error.message;}
        finally{input.value='';}
      });
      board.addEventListener('keydown',e=>{
        if(paintTool!=='edit'||group.length||canvasAction||e.ctrlKey||e.metaKey||e.altKey)return;
        if((e.key==='Enter'||e.key===' ')&&!drawMode){
          e.preventDefault();const anchor=e.target.closest?.('[data-role="anchor"]');
          if(anchor)selection={ci:Number(anchor.dataset.contour),ni:Number(anchor.dataset.point)};
          else if(!selection&&current()?.[0]?.[0])selection={ci:0,ni:0};
          renderEditor();board.focus({preventScroll:true});$('#studio-anchor-description').textContent=selection?`Selected anchor ${selection.ni+1} in contour ${selection.ci+1}. Arrow keys move it.`:'No anchors available to select.';return;
        }
        if(!selection||!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key))return;
        const amt=e.shiftKey?10:1,dx=e.key==='ArrowLeft'?-amt:e.key==='ArrowRight'?amt:0,dy=e.key==='ArrowUp'?-amt:e.key==='ArrowDown'?amt:0;
        edit(g=>{const p=g[selection.ci][selection.ni];for(let i=0;i<6;i+=2){p[i]+=dx;p[i+1]+=dy;}});
        board.focus({preventScroll:true});
        e.preventDefault();
      });
      $('#studio-insert').addEventListener('click',()=>{
        if(!selection)return;
        const {ci,ni}=selection;
        if(edit(g=>{const result=Workbench.splitAt(g,ci,ni,Number($('#studio-split-percent').value)/100);g.splice(0,g.length,...result);})) {selection={ci,ni:ni+1};renderEditor();}
      });
      $('#studio-delete').addEventListener('click',()=>{
        if(!selection)return;
        const {ci,ni}=selection;
        edit(g=>{if(g[ci].length===3)g.splice(ci,1);else g[ci].splice(ni,1);});
        selection=null;renderEditor();
      });
      $('#studio-reverse').addEventListener('click',()=>{
        if(!selection)return;
        edit(g=>{const updated=VectorFont.reverse(g,selection.ci);g.splice(0,g.length,...updated);});
      });
      function controlPoint(smooth){
        if(!selection)return;
        const {ci,ni}=selection;
        edit(g=>{
          const pts=g[ci],p=pts[ni],prev=pts[(ni+pts.length-1)%pts.length],next=pts[(ni+1)%pts.length];
          if(!smooth){p[2]=p[4]=p[0];p[3]=p[5]=p[1];return;}
          const dx=(next[0]-prev[0])/6,dy=(next[1]-prev[1])/6;
          p[2]=Math.round((p[0]-dx)*10)/10;p[3]=Math.round((p[1]-dy)*10)/10;
          p[4]=Math.round((p[0]+dx)*10)/10;p[5]=Math.round((p[1]+dy)*10)/10;
        });
      }
      $('#studio-smooth').addEventListener('click',()=>controlPoint(true));
      $('#studio-corner').addEventListener('click',()=>controlPoint(false));
      $('#studio-clear').addEventListener('click',()=>{edit(g=>g.splice(0,g.length));selection=null;renderEditor();});
      $('#studio-autofill').addEventListener('click',()=>{edit(g=>g.splice(0,g.length,...VectorFont.copy(template(currentChar))));selection=null;renderEditor();});
      function stepHistory(from,to,backward){
        if(busy())return;
        const entry=from.pop();if(!entry)return;
        if(entry.patches){
          to.push(entry);applyPatches(entry.patches,backward?'before':'after');
        }else{
          to.push(snapshotGlyph(entry.key));restoreGlyph(entry);
        }
        announce((backward?'Undid':'Redid')+' edit to '+targetName()+'. '+$('#ink-count').textContent+'.');
      }
      $('#studio-undo').addEventListener('click',()=>stepHistory(history,redoHistory,true));
      $('#studio-redo').addEventListener('click',()=>stepHistory(redoHistory,history,false));
      $('#studio-save').addEventListener('click',saveDesign);
      $('#studio-apply').addEventListener('click',()=>{
        if(!saveDesign())return;
        if(selectedFrame()?.type!=='text'||selectionLocked()){toast('Font saved. Select a text frame to apply it.');return;}
        styleChange('font',FontVariations.fontId(draft.id,activeStyle));toast(`${activeStyle} vector font applied to selected text frame.`);
      });
      $('#studio-export').addEventListener('click',async()=>{
        try{
          if(!window.skoshPressAPI?.exportDesignedFont)throw new Error('Open the Electron desktop app to export TTF.');
          const data='data:font/ttf;base64,'+base64(generateFont(activeStyle));
          const result=await window.skoshPressAPI.exportDesignedFont(`${draft.name}-${activeStyle}`,data);
          $('#studio-status').textContent=result?`Exported ${draft.name}-${activeStyle}.ttf.`:'Export cancelled.';
        }catch(error){$('#studio-status').textContent=error.message;}
      });
      $('#studio-import-editable').addEventListener('click',async()=>{
        try{
          if(!window.skoshPressAPI?.importEditableFont)throw new Error('Editable import requires the Electron desktop application.');
          const result=await window.skoshPressAPI.importEditableFont();if(!result)return;
          if(!window.confirm('Open this imported design in Typography Studio? Unsaved studio edits will be replaced.'))return;
          const incoming=clone(result.design);incoming.id='font-'+uid().toLowerCase();
          loadDesign(incoming.id,incoming);
          $('#studio-status').textContent=`Imported ${result.imported??'editable'} glyphs. ${result.notice??''} Only edit/redistribute fonts when your license permits.`;
        }catch(error){$('#studio-status').textContent='Editable import: '+error.message;}
      });
      $('#studio-export-editable').addEventListener('click',async()=>{
        try{
          draft.name=$('#studio-name').value.trim().slice(0,64)||'My Skosh Vector';
          const result=await window.skoshPressAPI.exportEditableFont(clone(draft));
          $('#studio-status').textContent=result?'Exported lossless editable .skoshfont source.':'Source export cancelled.';
        }catch(error){$('#studio-status').textContent='Editable source: '+error.message;}
      });
      $('#studio-export-ufo').addEventListener('click',async()=>{
        try{
          draft.name=$('#studio-name').value.trim().slice(0,64)||'My Skosh Vector';
          const glyphs={};
          for(const char of PixelFont.ALL_CHARS)if(PixelFont.CHARS.includes(char)||Object.hasOwn(draft.glyphs,char)||draft.componentLinks[char]?.length)glyphs[char]=Components.resolve(glyphFor(char,'Regular'),draft.components,draft.componentLinks[char]||[]);
          const result=await window.skoshPressAPI.exportUFOFont(clone(draft),glyphs);
          $('#studio-status').textContent=result?'Exported editable UFO3 Regular outlines; Skosh features/masters remain in .skoshfont source.':'UFO export cancelled.';
        }catch(error){$('#studio-status').textContent='UFO export: '+error.message;}
      });
      $('#studio-export-variable').addEventListener('click',async()=>{
        try{
          const report=checkMasterCompatibility();
          if(!report.ready){
            $('#studio-master-check').closest('details').open=true;
            throw new Error(report.missingBold?'Create and edit a Bold master before exporting the wght variable axis.':`${report.errors.length} incompatible glyphs found. Review the Variable Font Workspace and repair the affected masters before exporting.`);
          }
          const masters={};for(const face of ['Regular',...(draft.variants?.Light?['Light']:[]),'Bold'])masters[face]='data:font/ttf;base64,'+base64(generateFont(face,true));
          const result=await window.skoshPressAPI.exportVariableFont(masters);
          $('#studio-status').textContent=result?'Exported real OpenType wght variable font. Test interpolation in your target software.':'Variable export cancelled.';
        }catch(error){$('#studio-status').textContent='Variable export: '+error.message;}
      });
      $('#studio-export-family').addEventListener('click',async()=>{
        try{
          if(!window.skoshPressAPI?.exportDesignedFamily)throw new Error('Open the Electron desktop application to export a font family.');
          const faces=['Regular',...FontVariations.OPTIONAL.filter(style=>draft.variants?.[style])].map(style=>({style,data:'data:font/ttf;base64,'+base64(generateFont(style))}));
          const result=await window.skoshPressAPI.exportDesignedFamily(draft.name,faces);
          $('#studio-status').textContent=result?`Exported ${result.faces} font faces in ${draft.name}-family.zip.`:'Family export cancelled.';
        }catch(error){$('#studio-status').textContent=error.message;}
      });
    }
    return Object.freeze({bindTypographyStudio});
  }
  root.SkoshEditorTypography=Object.freeze({create});
})(window);
