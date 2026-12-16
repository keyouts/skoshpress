'use strict';
// Object Model
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;if(root)root.SkoshPageObjects=api;})(typeof window!=='undefined'?window:null,()=>{
  const kinds=['rectangle','rounded','ellipse','line'];
  const color=v=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v);
  const bounded=(v,min,max)=>Number.isFinite(v)&&v>=min&&v<=max;
  const escape=v=>String(v??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g,'');
  const defaults=()=>({fill:'#dce5ef',stroke:'#303030',strokeWidth:.5,opacity:1,rotation:0});
  const styleValid=s=>s&&color(s.fill)&&color(s.stroke)&&bounded(s.strokeWidth,0,20)&&bounded(s.opacity,0,1)&&bounded(s.rotation,-180,180);
  function collection(rows,prefix,valid){
    if(rows===undefined)return;
    if(!Array.isArray(rows)||rows.length>100)throw Error('Invalid publishing resource collection.');
    const ids=new Set();for(const r of rows){if(!r||typeof r.id!=='string'||!new RegExp('^'+prefix+'-[a-z0-9-]{1,80}$','i').test(r.id)||ids.has(r.id)||typeof r.name!=='string'||!r.name.trim()||r.name.length>64||!valid(r))throw Error('Invalid publishing resource.');ids.add(r.id);}
  }
  const tableDefaults=()=>({text:'#111111',header:'#e4e4e4',body:'#ffffff',alternate:'#f1f1f1',border:'#777777',banded:false,padding:.7,borderWidth:.25,align:'left'});
  function tableAppearance(f){return {...tableDefaults(),...f.tableAppearance};}
  function tableGrid(f){
    const rows=f.rows.length,cols=f.rows[0].length,grid=Array.from({length:rows},()=>Array(cols).fill(null));
    const merges=f.merges===undefined?[]:f.merges;
    if(!Array.isArray(merges)||merges.length>1000)throw Error('Invalid table merges.');
    for(const m of merges){
      if(!m||![m.row,m.col,m.rows,m.cols].every(Number.isInteger)||m.row<0||m.col<0||m.rows<1||m.cols<1||m.rows*m.cols<2||m.row+m.rows>rows||m.col+m.cols>cols||(f.header&&m.row===0&&m.rows>1))throw Error('Invalid table merge or merge crosses the header boundary.');
      for(let r=m.row;r<m.row+m.rows;r++)for(let c=m.col;c<m.col+m.cols;c++){
        if(grid[r][c])throw Error('Table merges overlap.');
        if((r!==m.row||c!==m.col)&&f.rows[r][c]!=='')throw Error('Clear covered cells before merging to preserve their contents.');
        grid[r][c]=m;
      }
    }
    return grid;
  }
  function validateTableAppearance(f){
    if(f.tableAppearance!==undefined){const a=f.tableAppearance;if(!a||typeof a!=='object'||Array.isArray(a)||!['text','header','body','alternate','border'].every(k=>color(a[k]))||typeof a.banded!=='boolean'||!bounded(a.padding,0,5)||!bounded(a.borderWidth,0,3)||!['left','center','right'].includes(a.align))throw Error('Invalid table appearance.');}
    tableGrid(f);
  }
  function cellAppearance(f,r){const a=tableAppearance(f);return {fill:f.header&&r===0?a.header:a.banded&&(r-(f.header?1:0))%2===1?a.alternate:a.body,...a};}
  function validate(doc){
    collection(doc.swatches,'swatch',r=>color(r.color));collection(doc.objectStyles,'object',r=>styleValid(r.style));
    const pageIds=new Set();
    if(doc.paper.baseline!==undefined&&!bounded(doc.paper.baseline,0,30))throw Error('Invalid baseline grid spacing.');
    for(const page of doc.pages){
      if(page.id!==undefined){if(pageIds.has(page.id))throw Error('Duplicate page ID.');pageIds.add(page.id);}
      for(const f of page.frames){
        if(f.readingOrder!==undefined&&(!Number.isInteger(f.readingOrder)||!bounded(f.readingOrder,0,10000)))throw Error('Invalid reading order.');
        if(f.flowOrder!==undefined&&(!f.storyId||!Number.isInteger(f.flowOrder)||!bounded(f.flowOrder,0,10000)))throw Error('Invalid text thread order.');
        if(f.type==='shape'){
          if(!kinds.includes(f.shape)||!styleValid(f.appearance))throw Error('Invalid vector object.');
          if(f.objectStyleId!==undefined&&!doc.objectStyles?.some(s=>s.id===f.objectStyleId))throw Error('Missing object style.');
          for(const key of ['fillSwatch','strokeSwatch'])if(f[key]!==undefined&&!doc.swatches?.some(s=>s.id===f[key]))throw Error('Missing color swatch.');
        }
        if(f.type==='table'){
          if(!Array.isArray(f.rows)||!f.rows.length||f.rows.length>100||!Array.isArray(f.rows[0])||!f.rows[0].length||f.rows[0].length>20||f.rows.some(r=>!Array.isArray(r)||r.length!==f.rows[0].length||r.some(c=>typeof c!=='string'||c.length>2000))||typeof f.header!=='boolean'||!bounded(f.tableSize,6,36))throw Error('Invalid publication table.');
          validateTableAppearance(f);
        }
      }
    }
  }
  function appearance(doc,f){const a={...defaults(),...f.appearance,...doc.objectStyles?.find(s=>s.id===f.objectStyleId)?.style};for(const key of ['fill','stroke']){const c=doc.swatches?.find(s=>s.id===f[key+'Swatch']);if(c)a[key]=c.color;}return a;}
  function shapeCss(doc,f,scale){const a=appearance(doc,f),line=f.shape==='line';return `box-sizing:border-box;width:100%;height:100%;background:${line?'transparent':a.fill};border:${line?0:a.strokeWidth*scale}px solid ${a.stroke};border-radius:${f.shape==='ellipse'?'50%':f.shape==='rounded'?'12%':'0'};opacity:${a.opacity};transform:rotate(${a.rotation}deg);${line?`display:flex;align-items:center;`:''}`;}
  function markup(doc,f,scale=96/25.4){
    if(f.type==='shape'){const a=appearance(doc,f);return `<div role="presentation" aria-hidden="true" style="${shapeCss(doc,f,scale)}">${f.shape==='line'?`<div style="width:100%;height:${a.strokeWidth*scale}px;background:${a.stroke}"></div>`:''}</div>`;}
    if(f.type==='table')return tableMarkup(f,scale);
    return '';
  }
  function tableMarkup(f,scale=96/25.4){
    const grid=tableGrid(f),a=tableAppearance(f);
    const rowMarkup=(row,r)=>`<tr>${row.map((cell,c)=>{
      const m=grid[r][c];if(m&&(r!==m.row||c!==m.col))return '';
      const tag=r===0&&f.header?'th':'td',look=cellAppearance(f,r);
      return `<${tag}${tag==='th'?' scope="col"':''}${m?.rows>1?` rowspan="${m.rows}"`:''}${m?.cols>1?` colspan="${m.cols}"`:''} style="border:${a.borderWidth*scale}px solid ${a.border};padding:${scale*a.padding}px;vertical-align:top;background:${look.fill};text-align:${a.align};white-space:pre-wrap">${escape(cell)}</${tag}>`;
    }).join('')}</tr>`;
    return `<table aria-label="${escape(f.label)}" style="border-collapse:collapse;width:100%;table-layout:fixed;color:${a.text};font-size:${f.tableSize*scale*25.4/72}px;line-height:1.2;overflow-wrap:anywhere">${f.header?`<thead>${rowMarkup(f.rows[0],0)}</thead>`:''}<tbody>${f.rows.slice(f.header?1:0).map((row,i)=>rowMarkup(row,i+(f.header?1:0))).join('')}</tbody></table>`;
  }
  function parseTable(text){
    const input=String(text);if(input.length>4_020_000)throw Error('Table exceeds size limit.');
    const lines=input.replace(/\r\n?/g,'\n').split('\n',101);if(lines.length>100)throw Error('Tables support at most 100 rows.');
    const rows=lines.map(r=>r.split('\t',21));const width=Math.max(...rows.map(r=>r.length));if(width>20||rows.some(r=>r.some(c=>c.length>2000)))throw Error('Tables support 100 rows, 20 columns, and 2,000 characters per cell.');return rows.map(r=>Array.from({length:width},(_,i)=>r[i]||''));
  }
  function render(host,doc,f,scale){
    const template=document.createElement('template');template.innerHTML=markup(doc,f,scale);
    for(const el of template.content.querySelectorAll('[style]')){const css=el.getAttribute('style');el.removeAttribute('style');for(const pair of css.split(';')){const i=pair.indexOf(':');if(i>0)el.style.setProperty(pair.slice(0,i),pair.slice(i+1));}}
    host.replaceChildren(template.content);
  }
  function readingFrames(page){return [...page.frames].sort((a,b)=>(a.readingOrder??10001)-(b.readingOrder??10001)||a.y-b.y||a.x-b.x);}
  function orderThread(chain){chain.forEach(({frame},i)=>{frame.flowOrder=i;frame.manualFlow=true;});}
  return Object.freeze({kinds,defaults,color,validate,appearance,markup,render,tableMarkup,tableDefaults,tableAppearance,cellAppearance,tableGrid,validateTableAppearance,parseTable,readingFrames,orderThread});
});
