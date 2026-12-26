'use strict';
// Style Inspection
(function(root){
  const attrs=root.SkoshCompositionStyles.attributes;
  function usage(doc,target,html,styles,sanitize){
    const counts=new Map(styles.map(s=>[s.id,{references:0,sources:0,locations:[],dependents:0}]));
    function inspect(raw,label){
      if(typeof raw!=='string'||!raw.includes('data-'))return;
      const host=document.createElement('div');host.innerHTML=sanitize(raw);const used=new Set();
      for(const el of host.querySelectorAll('[data-character-style],[data-paragraph-style]'))for(const attr of Object.values(attrs)){
        const id=el.getAttribute(attr),entry=counts.get(id);if(!entry)continue;entry.references++;used.add(id);
      }
      for(const id of used){const entry=counts.get(id);entry.sources++;if(entry.locations.length<12)entry.locations.push(label);}
    }
    for(const [id,story] of Object.entries(doc.stories||{}))inspect(target.storyId===id?html:story.html,'Linked manuscript '+(story.label||story.name||id));
    for(const [i,page] of doc.pages.entries())for(const f of page.frames||[])if(f.type==='text'&&!doc.stories?.[f.storyId])inspect(f.id===target.id&&!target.storyId?html:f.html,`Page ${i+1}: ${f.label||'Text frame'}`);
    for(const master of doc.masters||[])for(const f of master.frames||[])if(f.type==='text')inspect(f.html,`Parent page: ${master.name||master.label||'Untitled'} / ${f.label||'Text frame'}`);
    for(const style of styles)for(const id of new Set([style.basedOn,style.nextStyle]))if(id&&id!==style.id&&counts.has(id))counts.get(id).dependents++;
    return counts;
  }
  function render(host,doc,target,html,styles,sanitize){
    const counts=usage(doc,target,html,styles,sanitize);host.replaceChildren();
    if(!styles.length){host.textContent='No named composition styles yet.';return;}
    const list=document.createElement('ul');for(const style of styles){const c=counts.get(style.id),li=document.createElement('li'),title=document.createElement('strong'),details=document.createElement('span');title.textContent=`${style.name} (${style.kind})`;details.textContent=` — ${c.references} marked ${c.references===1?'element':'elements'} in ${c.sources} ${c.sources===1?'source':'sources'}; ${c.dependents} related ${c.dependents===1?'style':'styles'}.`;li.append(title,details);if(c.locations.length){const locations=document.createElement('div');locations.className='panel-hint';locations.textContent=c.locations.join(' · ')+(c.sources>c.locations.length?' · more sources not listed':'');li.append(locations);}list.append(li);}host.append(list);
  }
  root.SkoshEditorStyleInspector=Object.freeze({usage,render});
})(window);
