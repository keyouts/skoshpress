'use strict';
// Typesetting Controls
(function(root){
  function bind({getSelection,apply,previewStyle,notify}){
    const $=id=>document.getElementById(id),dialog=$('typesetting-dialog'),model=root.SkoshTypesetting;
    const fields=Object.keys(model.choices);let target=null;
    const read=()=>Object.fromEntries(fields.map(k=>[k,$('typeset-'+k).value]));
    const populate=style=>{const values=model.settings(style);for(const k of fields)$('typeset-'+k).value=values[k];};
    const refresh=()=>{if(target)Object.assign($('typeset-preview').style,previewStyle({...target.style,...read()}));};
    $('typesetting-open').addEventListener('click',()=>{target=getSelection();if(!target)return notify('Select an unlocked text frame.');populate(target.style);$('typeset-scope').textContent=target.scope;refresh();dialog.showModal();});
    for(const k of fields)$('typeset-'+k).addEventListener('change',refresh);
    $('typeset-reset').addEventListener('click',()=>{populate(model.defaults());refresh();});
    $('typeset-close').addEventListener('click',()=>dialog.close());
    $('typeset-apply').addEventListener('click',()=>{try{if(!target||getSelection()?.id!==target.id)throw Error('The selected frame changed. Reopen Typesetting.');apply(read());dialog.close();notify('Typesetting updated.');}catch(error){notify(error.message,true);}});
    dialog.addEventListener('close',()=>{target=null;});
  }
  root.SkoshEditorTypesetting=Object.freeze({bind});
})(window);
