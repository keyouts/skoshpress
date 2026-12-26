'use strict';
// Zine Layout
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.SkoshZineLayout=api;
})(typeof window!=='undefined'?window:null,()=>{
  const stocks=Object.freeze({letter:Object.freeze({name:'US Letter',width:279.4,height:215.9}),a4:Object.freeze({name:'A4',width:297,height:210}),tabloid:Object.freeze({name:'Tabloid',width:431.8,height:279.4}),a3:Object.freeze({name:'A3',width:420,height:297})});
  const order=Object.freeze([5,4,3,2,6,7,8,1]);
  const folded=mode=>['accordion','gatefold'].includes(mode);
  const single=mode=>mode==='mini'||folded(mode);
  const precision=n=>Math.round(n*10000)/10000;
  function setup(stockId,mode,pages=8,margin=5){
    const stock=Object.hasOwn(stocks,stockId)?stocks[stockId]:null;
    if(!stock||!['mini','saddle','accordion','gatefold'].includes(mode))throw Error('Choose a supported sheet and binding.');
    if(!Number.isInteger(pages)||pages<4||pages>64||pages%4!==0)throw Error('Choose 4–64 pages in multiples of four.');
    if(!Number.isFinite(margin)||margin<0||margin>25)throw Error('Printer margin must be between 0 and 25 mm.');
    const width=precision(single(mode)?stock.width/4:(stock.width-2*margin)/2),height=precision(mode==='mini'?stock.height/2:folded(mode)?stock.height:stock.height-2*margin);
    const count=mode==='mini'?8:folded(mode)?4:pages;
    if(single(mode)&&width-2*Math.max(7,margin)<30)throw Error('Reduce the margin to leave at least 30 mm of usable page width.');
    return {stock,mode,count,paper:{preset:'custom',width,height,margin:Math.max(7,single(mode)?margin:7),columns:1,gutter:5},profile:{name:stock.name+' zine',sheetWidth:stock.width,sheetHeight:stock.height,margin,binding:'saddle',duplex:'short',orientation:'landscape',copies:1}};
  }
  function blankProject(base,config,newPage){
    return {...base,paper:{...config.paper},pages:Array.from({length:config.count},(_,i)=>({...newPage(),label:folded(config.mode)?'Panel '+(i+1):i===0?'Front cover':i===config.count-1?'Back cover':'Page '+(i+1)}))};
  }
  function miniPlan(doc,stockId){
    const config=setup(stockId,'mini');
    if(doc?.pages?.length!==8)throw Error('A one-sheet mini-zine must contain exactly eight pages, including covers.');
    if(!Number.isFinite(doc.paper?.width)||!Number.isFinite(doc.paper?.height)||Math.abs(doc.paper.width-config.paper.width)>0.0001||Math.abs(doc.paper.height-config.paper.height)>0.0001)throw Error(`Use ${config.paper.width} × ${config.paper.height} mm pages for this sheet. Page sizes are not automatically changed.`);
    const {width,height}=config.paper;
    return {width:config.stock.width,height:config.stock.height,cells:order.map((page,i)=>({page,x:precision(i%4*width),y:precision(Math.floor(i/4)*height),width,height,rotation:i<4?180:0}))};
  }
  function foldedPlan(doc,stockId,mode){
    if(!folded(mode))throw Error('Choose accordion or gatefold.');
    const config=setup(stockId,mode);
    if(doc?.pages?.length!==4)throw Error('This folded sheet requires exactly four panels.');
    const {width,height}=config.paper;
    if(!Number.isFinite(doc.paper?.width)||!Number.isFinite(doc.paper?.height)||Math.abs(doc.paper.width-width)>0.0001||Math.abs(doc.paper.height-height)>0.0001)throw Error(`Use ${width} × ${height} mm pages for this sheet. Page sizes are not automatically changed.`);
    return {mode,width:config.stock.width,height:config.stock.height,cells:Array.from({length:4},(_,i)=>({page:i+1,x:precision(i*width),y:0,width,height,rotation:0}))};
  }
  function miniMarkup(plan,renderPage,guides=false){
    const rect=(x,y,w,h)=>`left:${x}mm;top:${y}mm;width:${w}mm;height:${h}mm;`;
    const panels=plan.cells.map(c=>`<div class="zine-panel" data-page="${c.page}" style="position:absolute;overflow:hidden;${rect(c.x,c.y,c.width,c.height)}transform:rotate(${c.rotation}deg)">${renderPage(c.page-1)}</div>`).join('');
    if(!guides)return panels;
    const w=plan.width/4,h=plan.height/2;
    const line=(x,y,width,height,style)=>`<div aria-hidden="true" class="zine-fold-guide" style="position:absolute;${rect(x,y,width,height)}${style}"></div>`;
    if(folded(plan.mode))return panels+(plan.mode==='accordion'?[1,2,3]:[1,3]).map(i=>line(precision(i*w),0,0,plan.height,'border-left:0.2mm dashed #000;')).join('');
    return panels+[1,2,3].map(i=>line(precision(i*w),0,0,plan.height,'border-left:0.2mm dashed #000;')).join('')+line(0,h,w,0,'border-top:0.2mm dashed #000;')+line(3*w,h,w,0,'border-top:0.2mm dashed #000;')+line(w,h,2*w,0,'border-top:0.35mm solid #000;');
  }
  function padding(count){
    if(!Number.isInteger(count)||count<1||count>700)throw Error('Invalid publication page count.');
    return (4-count%4)%4;
  }
  function run(count,copies,mode){
    if(!Number.isInteger(copies)||copies<1||copies>100000)throw Error('Enter a whole number of copies from 1 to 100,000.');
    if(!['mini','saddle','accordion','gatefold'].includes(mode))throw Error('Choose a binding.');
    const blanks=padding(count);
    if(mode==='mini'&&count!==8)throw Error('One-sheet mini-zines require eight pages.');
    if(folded(mode)&&count!==4)throw Error('This folded sheet requires exactly four panels.');
    const sheets=single(mode)?1:(count+blanks)/4;
    return {blanks:single(mode)?0:blanks,sheetsPerCopy:sheets,totalSheets:sheets*copies,printedSides:sheets*copies*(single(mode)?1:2)};
  }
  return Object.freeze({stocks,order,setup,blankProject,miniPlan,foldedPlan,miniMarkup,padding,run});
});
