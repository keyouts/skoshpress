'use strict';
// Table Drafts
(function(root,factory){const api=factory(typeof module==='object'&&module.exports?require('./page-objects'):root.SkoshPageObjects);if(typeof module==='object'&&module.exports)module.exports=api;if(root)root.SkoshTableEditor=api;})(typeof window!=='undefined'?window:null,Objects=>{
  const MAX_ROWS=100,MAX_COLS=20,MAX_CELL=2000;
  const copy=f=>({header:f.header,rows:f.rows.map(row=>[...row]),merges:(f.merges||[]).map(m=>({...m}))});
  const blank=()=>({header:true,rows:[['Column 1','Column 2'],['','']],merges:[]});
  const dimensions=f=>[f.rows.length,f.rows[0].length];
  function validate(f){
    if(!Array.isArray(f.rows)||!f.rows.length||f.rows.length>MAX_ROWS||!Array.isArray(f.rows[0])||!f.rows[0].length||f.rows[0].length>MAX_COLS||f.rows.some(row=>!Array.isArray(row)||row.length!==f.rows[0].length||row.some(v=>typeof v!=='string'||v.length>MAX_CELL)))throw Error('Tables support 100 rows, 20 columns and 2,000 characters per cell.');
    Objects.tableGrid(f);return f;
  }
  function coordinate(f,r,c){const [rows,cols]=dimensions(f);if(!Number.isInteger(r)||!Number.isInteger(c)||r<0||c<0||r>=rows||c>=cols)throw Error('Select a cell inside the table.');}
  function resize(f,axis,index,insert){
    if(!['row','col'].includes(axis))throw Error('Invalid table axis.');
    const n=copy(f),[rows,cols]=dimensions(n),isRow=axis==='row',size=isRow?rows:cols,span=isRow?'rows':'cols',limit=isRow?MAX_ROWS:MAX_COLS;
    if(!Number.isInteger(index)||index<0||index>=size)throw Error('Select a row or column first.');
    if(insert&&size>=limit)throw Error(`Maximum ${limit} ${span}.`);
    if(!insert&&size===1)throw Error('A table must retain at least one row and column.');
    const at=insert?index+1:index;
    for(const m of n.merges){
      if(insert){if(m[axis]<at&&at<m[axis]+m[span])m[span]++;else if(m[axis]>=at)m[axis]++;}
      else{if(m[axis]<=at&&at<m[axis]+m[span])throw Error('Split intersecting merged cells before deleting this row or column.');if(m[axis]>at)m[axis]--;}
    }
    if(isRow){if(insert)n.rows.splice(at,0,Array(cols).fill(''));else n.rows.splice(at,1);}
    else for(const row of n.rows){if(insert)row.splice(at,0,'');else row.splice(at,1);}
    return validate(n);
  }
  function merge(f,a,b){
    coordinate(f,a.r,a.c);coordinate(f,b.r,b.c);const n=copy(f),row=Math.min(a.r,b.r),col=Math.min(a.c,b.c);
    n.merges.push({row,col,rows:Math.abs(a.r-b.r)+1,cols:Math.abs(a.c-b.c)+1});return validate(n);
  }
  function split(f,r,c){coordinate(f,r,c);const n=copy(f),m=Objects.tableGrid(n)[r][c];if(!m)throw Error('Select a merged cell to split.');n.merges=n.merges.filter(v=>v!==m);return validate(n);}
  function paste(f,r,c,values){
    coordinate(f,r,c);validate({rows:values,header:false,merges:[]});const n=copy(f),[rows,cols]=dimensions(n),height=Math.max(rows,r+values.length),width=Math.max(cols,c+values[0].length);
    if(height>MAX_ROWS||width>MAX_COLS)throw Error('Pasted cells exceed the table size limit.');
    const grid=Objects.tableGrid(n);
    for(let y=0;y<values.length;y++)for(let x=0;x<values[y].length;x++){
      const m=grid[r+y]?.[c+x];if(m&&(m.row!==r+y||m.col!==c+x))throw Error('Split merged cells before pasting into their covered cells.');
    }
    for(const row of n.rows)while(row.length<width)row.push('');
    while(n.rows.length<height)n.rows.push(Array(width).fill(''));
    for(let y=0;y<values.length;y++)for(let x=0;x<values[y].length;x++)n.rows[r+y][c+x]=values[y][x];
    return validate(n);
  }
  function clipboardRows(text){
    if(text.length>4_020_000)throw Error('Table exceeds size limit.');
    const source=text.replace(/\r\n?/g,'\n'),rows=[],row=[];let field='',quoted=false,closed=false;
    const finishField=()=>{if(field.length>MAX_CELL||row.length>=MAX_COLS)throw Error('Pasted cells exceed the column or cell size limit.');row.push(field);field='';closed=false;};
    const finishRow=()=>{finishField();if(rows.length>=MAX_ROWS)throw Error('Tables support at most 100 rows.');rows.push(row.splice(0));};
    for(let i=0;i<source.length;i++){
      const ch=source[i];
      if(quoted){if(ch==='"'){if(source[i+1]==='"'){field+='"';i++;}else{quoted=false;closed=true;}}else field+=ch;}
      else if(ch==='\t')finishField();
      else if(ch==='\n')finishRow();
      else if(ch==='"'&&!field&&!closed&&source.indexOf('"',i+1)!==-1)quoted=true;
      else{if(closed)throw Error('Invalid quoted spreadsheet cell.');field+=ch;}
      if(field.length>MAX_CELL)throw Error('A cell can contain at most 2,000 characters.');
    }
    if(quoted)throw Error('Unclosed quoted spreadsheet cell.');
    if(!source.endsWith('\n')||field||row.length||closed||!rows.length)finishRow();
    const width=Math.max(...rows.map(v=>v.length));return rows.map(v=>Array.from({length:width},(_,i)=>v[i]??''));
  }
  // Grid Interface
  function create(dialog,onApply){
    const get=id=>dialog.querySelector('#'+id),host=get('table-grid'),status=get('table-status'),selection=get('table-selection');
    let draft=null,active={r:0,c:0},anchor={r:0,c:0},target=null,grid=[],editors=new Map(),extending=false;
    const key=(r,c)=>`${r}:${c}`,column=c=>String.fromCharCode(65+c),message=text=>{status.textContent=text;};
    const range=()=>({top:Math.min(active.r,anchor.r),bottom:Math.max(active.r,anchor.r),left:Math.min(active.c,anchor.c),right:Math.max(active.c,anchor.c)});
    function refreshSelection(){
      const bounds=range(),[rows,cols]=dimensions(draft),m=grid[active.r][active.c];
      for(const el of editors.values()){const r=Number(el.dataset.row),c=Number(el.dataset.col),span=grid[r][c];el.closest('td').classList.toggle('table-cell-selected',r<=bounds.bottom&&r+(span?.rows||1)-1>=bounds.top&&c<=bounds.right&&c+(span?.cols||1)-1>=bounds.left);}
      selection.textContent=`${column(bounds.left)}${bounds.top+1}${bounds.top!==bounds.bottom||bounds.left!==bounds.right?':'+column(bounds.right)+(bounds.bottom+1):''} · ${rows} rows × ${cols} columns`;
      get('table-add-row').disabled=rows>=MAX_ROWS;get('table-add-col').disabled=cols>=MAX_COLS;get('table-delete-row').disabled=rows===1;get('table-delete-col').disabled=cols===1;
      get('table-grid-merge').disabled=bounds.top===bounds.bottom&&bounds.left===bounds.right;get('table-grid-split').disabled=!m;
    }
    function focusCell(r,c,extend=false){
      const [rows,cols]=dimensions(draft);r=Math.max(0,Math.min(rows-1,r));c=Math.max(0,Math.min(cols-1,c));const m=grid[r][c];if(m){r=m.row;c=m.col;}
      active={r,c};if(!extend)anchor={...active};extending=extend;const el=editors.get(key(r,c));el?.focus();if(!extend)el?.select();extending=false;refreshSelection();
    }
    function render(){
      grid=Objects.tableGrid(draft);editors=new Map();const table=document.createElement('table');table.className='table-edit-grid';table.setAttribute('aria-label','Editable table cells');
      const head=table.createTHead().insertRow(),corner=document.createElement('th');corner.scope='col';corner.textContent='#';corner.setAttribute('aria-label','Row number');head.append(corner);
      for(let c=0;c<draft.rows[0].length;c++){const th=document.createElement('th');th.scope='col';th.textContent=column(c);head.append(th);}
      const body=table.createTBody();
      draft.rows.forEach((row,r)=>{const tr=body.insertRow();if(r===0&&draft.header)tr.classList.add('table-header-row');const th=document.createElement('th');th.scope='row';th.textContent=String(r+1);tr.append(th);
        row.forEach((value,c)=>{const m=grid[r][c];if(m&&(m.row!==r||m.col!==c))return;
          const td=tr.insertCell();if(m){td.rowSpan=m.rows;td.colSpan=m.cols;td.classList.add('table-cell-merged');}
          const el=document.createElement('textarea');el.rows=2;el.maxLength=MAX_CELL;el.value=value;el.dataset.row=String(r);el.dataset.col=String(c);el.id=`table-cell-${r}-${c}`;el.setAttribute('aria-label',`Row ${r+1}, column ${c+1}${r===0&&draft.header?', header':''}${m?`, merged ${m.rows} rows by ${m.cols} columns`:''}`);el.setAttribute('aria-describedby','table-keyboard-help');el.spellcheck=true;
          el.addEventListener('input',()=>{draft.rows[r][c]=el.value;});
          el.addEventListener('focus',()=>{active={r,c};if(!extending)anchor={...active};refreshSelection();});
          el.addEventListener('pointerdown',e=>{if(e.shiftKey){e.preventDefault();focusCell(r,c,true);}else{active={r,c};anchor={...active};refreshSelection();}});
          el.addEventListener('keydown',e=>navigate(e,r,c,m));el.addEventListener('paste',e=>handlePaste(e,r,c));td.append(el);editors.set(key(r,c),el);
        });
      });host.replaceChildren(table);refreshSelection();
    }
    function navigate(e,r,c,m){
      if(e.isComposing||e.ctrlKey||e.metaKey)return;
      if(e.key==='Enter'&&!e.shiftKey&&!e.altKey){e.preventDefault();focusCell(r+(m?.rows||1),c);return;}
      if(e.altKey&&['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key)){
        e.preventDefault();focusCell(r+(e.key==='ArrowDown'?(m?.rows||1):e.key==='ArrowUp'?-1:0),c+(e.key==='ArrowRight'?(m?.cols||1):e.key==='ArrowLeft'?-1:0),e.shiftKey);return;
      }
      if(!e.shiftKey&&!e.altKey&&e.target.selectionStart===e.target.selectionEnd){
        const el=e.target,pos=el.selectionStart,oneLine=!el.value.includes('\n');
        let nr=r,nc=c;
        if(e.key==='ArrowLeft'&&pos===0)nc--;
        if(e.key==='ArrowRight'&&pos===el.value.length)nc+=m?.cols||1;
        if(e.key==='ArrowUp'&&oneLine)nr--;
        if(e.key==='ArrowDown'&&oneLine)nr+=m?.rows||1;
        if((nr!==r||nc!==c)&&nr>=0&&nc>=0&&nr<draft.rows.length&&nc<draft.rows[0].length){e.preventDefault();focusCell(nr,nc);return;}
      }
      if(e.key==='Tab'&&!e.altKey){const fields=[...editors.values()],index=fields.indexOf(e.target)+(e.shiftKey?-1:1);if(index>=0&&index<fields.length){e.preventDefault();const next=fields[index];focusCell(Number(next.dataset.row),Number(next.dataset.col));}}
    }
    function change(action,r=active.r,c=active.c,notice='Table updated.'){
      try{draft=action();const [rows,cols]=dimensions(draft);active={r:Math.min(r,rows-1),c:Math.min(c,cols-1)};anchor={...active};render();focusCell(active.r,active.c);message(notice);}catch(error){message(error.message);}
    }
    function handlePaste(e,r,c){
      const text=e.clipboardData?.getData('text/plain');if(typeof text!=='string')return;
      if(!/[\t\r\n]/.test(text)){if(e.target.value.length-(e.target.selectionEnd-e.target.selectionStart)+text.length>MAX_CELL){e.preventDefault();message('A cell can contain at most 2,000 characters.');}return;}
      e.preventDefault();change(()=>paste(draft,r,c,clipboardRows(text)),r,c,'Spreadsheet cells pasted.');
    }
    for(const [id,axis,insert] of [['table-add-row','row',true],['table-add-col','col',true],['table-delete-row','row',false],['table-delete-col','col',false]])get(id).addEventListener('click',()=>{
      const m=grid[active.r][active.c],index=(axis==='row'?active.r:active.c)+(insert?(axis==='row'?m?.rows||1:m?.cols||1)-1:0);
      try{const next=resize(draft,axis,index,insert);if(!insert&&(axis==='row'?draft.rows[index].some(v=>v!==''):draft.rows.some(row=>row[index]!==''))&&!window.confirm(`Delete this ${axis==='row'?'row':'column'} and its contents?`))return;change(()=>next,insert&&axis==='row'?index+1:active.r,insert&&axis==='col'?index+1:active.c,`${axis==='row'?'Row':'Column'} ${insert?'added':'deleted'}.`);}catch(error){message(error.message);}
    });
    get('table-grid-merge').addEventListener('click',()=>{const b=range();change(()=>merge(draft,anchor,active),b.top,b.left,'Cells merged.');});
    get('table-grid-split').addEventListener('click',()=>change(()=>split(draft,active.r,active.c),active.r,active.c,'Cells split.'));
    get('table-cancel').addEventListener('click',()=>dialog.close());get('table-dismiss').addEventListener('click',()=>dialog.close());
    get('table-apply').addEventListener('click',()=>{try{onApply(target,validate(draft));dialog.close();}catch(error){message(error.message);}});
    dialog.addEventListener('close',()=>{if(!dialog.open){draft=null;target=null;editors.clear();host.replaceChildren();}});
    return {open(frame){if(dialog.open)return;draft=copy(frame||blank());target=frame?.id??null;active={r:0,c:0};anchor={...active};message('');render();dialog.showModal();focusCell(0,0);}};
  }
  return Object.freeze({blank,copy,validate,resize,merge,split,paste,clipboardRows,create});
});
