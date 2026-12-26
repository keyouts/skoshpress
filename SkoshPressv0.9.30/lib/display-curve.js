'use strict';
(function(root){
  // Curve controls
  function bind(change){
    const $=id=>document.getElementById('display-'+id),board=$('guide'),select=$('point'),cx=$('cx'),cy=$('cy');
    let points=[],drag=null;
    const x=i=>30+5.4*points[2*i],y=i=>23+2.43*points[2*i+1];
    const clamp=(v,lo,hi)=>Math.round(Math.min(hi,Math.max(lo,v)));
    function paint(){
      const ctx=board.getContext('2d'),i=select.selectedIndex;
      ctx.fillStyle='#f6f5ed';ctx.fillRect(0,0,600,290);
      ctx.lineWidth=2;ctx.strokeStyle='#8e8b81';ctx.setLineDash([8,6]);
      ctx.beginPath();ctx.moveTo(x(0),y(0));ctx.lineTo(x(1),y(1));ctx.moveTo(x(2),y(2));ctx.lineTo(x(3),y(3));ctx.stroke();
      ctx.setLineDash([]);ctx.strokeStyle='#1e47a1';ctx.lineWidth=5;
      ctx.beginPath();ctx.moveTo(x(0),y(0));ctx.bezierCurveTo(x(1),y(1),x(2),y(2),x(3),y(3));ctx.stroke();
      for(let j=0;j<4;j++){
        ctx.beginPath();ctx.arc(x(j),y(j),j===i?16:12,0,2*Math.PI);
        ctx.fillStyle=j===i?'#ffe350':'#fff';ctx.fill();ctx.strokeStyle='#171717';ctx.lineWidth=4;ctx.stroke();
      }
    }
    function sync(){
      const i=select.selectedIndex;
      cx.disabled=i===0||i===3;
      cx.min=i===2?points[2]:i===1?1:0;cx.max=i===1?points[4]:i===2?99:100;
      cx.value=points[2*i];cy.value=points[2*i+1];paint();
    }
    function set(data){points=data.slice();select.selectedIndex=1;drag=null;sync();}
    select.addEventListener('change',sync);
    for(const input of [cx,cy])input.addEventListener('change',()=>{
      if(Number.isFinite(input.valueAsNumber))points[2*select.selectedIndex+(input===cy?1:0)]=clamp(input.valueAsNumber,+input.min,+input.max);
      sync();change();
    });
    $('reset').addEventListener('click',()=>{set(root.SkoshDisplayType.defaults.curve);change();});
    // Pointer editing
    function position(event){
      const r=board.getBoundingClientRect();
      return [(event.clientX-r.left)*600/r.width,(event.clientY-r.top)*290/r.height];
    }
    board.addEventListener('pointerdown',event=>{
      if(event.button!==0||drag!==null)return;
      const [a,b]=position(event);
      const distance=i=>Math.hypot(x(i)-a,y(i)-b);
      const i=[0,1,2,3].sort((j,k)=>distance(j)-distance(k))[0];
      if(distance(i)>36)return;
      board.setPointerCapture(event.pointerId);drag=event.pointerId;select.selectedIndex=i;sync();
    });
    board.addEventListener('pointermove',event=>{
      if(event.pointerId!==drag)return;
      const [a,b]=position(event),i=select.selectedIndex;
      if(!cx.disabled)points[2*i]=clamp((a-30)/5.4,+cx.min,+cx.max);
      points[2*i+1]=clamp((b-23)/2.43,0,100);
      sync();change();
    });
    board.addEventListener('lostpointercapture',()=>{drag=null;});
    return Object.freeze({set,values:()=>points.slice()});
  }
  root.SkoshDisplayCurve=Object.freeze({bind});
})(window);
