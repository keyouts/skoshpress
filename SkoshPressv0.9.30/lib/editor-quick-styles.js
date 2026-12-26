'use strict';
(function(root){
  function bind({getFrame,getStyles,sanitize,commit}){
    const $=id=>document.getElementById(id),panel=$('quick-style-panel'),picker=$('quick-style-select'),button=$('quick-style-apply'),status=$('quick-style-status'),engine=root.SkoshEditorCompositionStyles;
    let captured=null,lastFrame=null,styleSignature='';
    function capture(){
      const frame=getFrame(),selection=root.getSelection();if(!frame||!selection?.rangeCount)return;
      const range=selection.getRangeAt(0),node=range.commonAncestorContainer,host=(node.nodeType===1?node:node.parentElement)?.closest('.frame[data-frame] .frame-text');
      if(!host||host.closest('.frame').dataset.frame!==frame.id||!host.isContentEditable)return;
      if(range.collapsed){captured=null;return;}
      const [start,end]=engine.offsets(host,range);captured={frame,html:sanitize(host.innerHTML),start,end};
    }
    document.addEventListener('selectionchange',capture);
    panel.addEventListener('pointerdown',capture,true);
    function refresh(){const frame=getFrame(),styles=getStyles(),old=picker.value;if(frame!==lastFrame){captured=null;lastFrame=frame;status.textContent='';}panel.hidden=!frame;const signature=JSON.stringify(styles.map(({id,kind,name})=>[id,kind,name]));if(signature!==styleSignature){styleSignature=signature;picker.replaceChildren(new Option('Choose a style',''),...styles.map(s=>new Option(`${s.kind==='character'?'Character':'Paragraph'} / ${s.name}`,s.id)));picker.value=styles.some(s=>s.id===old)?old:'';}button.disabled=!frame||!styles.length;}
    button.addEventListener('click',()=>{try{const frame=getFrame(),style=getStyles().find(s=>s.id===picker.value);if(!style)throw Error('Choose a named style first.');if(!frame||captured?.frame!==frame||sanitize(frame.html)!==captured.html)throw Error('Select text in the current frame again.');const html=engine.applyToHtml(frame.html,captured.start,captured.end,style.kind,style.id,sanitize);commit(frame,html);captured=null;status.textContent='Style applied to selected text.';}catch(e){status.textContent=e.message;}});
    // Status Feedback
    status.className='panel-hint';
    return {refresh};
  }
  root.SkoshEditorQuickStyles=Object.freeze({bind});
})(window);
