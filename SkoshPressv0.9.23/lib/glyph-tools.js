'use strict';
// Geometry Tools
(function(root,factory){
  const vector=typeof module==='object'&&module.exports?require('./vector-font'):root.SkoshVectorFont;
  const api=factory(vector);
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.SkoshGlyphTools=api;
})(typeof window!=='undefined'?window:null,Vector=>{
  const round=x=>Math.round(x*10)/10;
  function bounds(glyph){
    if(!Vector.valid(glyph))throw new Error('Invalid glyph.');
    const coords=glyph.flatMap(contour=>contour.map(a=>[a[0],a[1]]));
    if(!coords.length)return null;
    return {left:Math.min(...coords.map(p=>p[0])),right:Math.max(...coords.map(p=>p[0])),top:Math.min(...coords.map(p=>p[1])),bottom:Math.max(...coords.map(p=>p[1]))};
  }
  function commit(glyph){if(!Vector.valid(glyph))throw new Error('Transformation exceeds the editable glyph area. Try a smaller value.');return glyph;}
  function map(glyph,convert,contourIndex=null){
    if(!Vector.valid(glyph))throw new Error('Invalid glyph.');
    const result=Vector.copy(glyph);
    const indices=contourIndex===null?result.map((_,i)=>i):[contourIndex];
    for(const i of indices){
      if(!result[i])throw new Error('Choose a contour first.');
      result[i]=result[i].map(anchor=>{
        const next=[];
        for(let j=0;j<6;j+=2){const pos=convert(anchor[j],anchor[j+1]);next.push(round(pos[0]),round(pos[1]));}
        return next;
      });
    }
    return commit(result);
  }
  function transform(glyph,options={},contourIndex=null){
    const {width=100,height=100,slant=0,rotation=0}=options;
    if(![width,height,slant,rotation].every(Number.isFinite)||width<50||width>160||height<50||height>160||Math.abs(slant)>25||Math.abs(rotation)>45)throw new Error('Invalid transform: width and height 50–160%, slant ±25°, rotation ±45°.');
    const scope=contourIndex===null?glyph:(glyph[contourIndex]?[glyph[contourIndex]]:[]),rect=bounds(scope);
    if(!rect)return Vector.copy(glyph);
    const cx=(rect.left+rect.right)/2,cy=(rect.top+rect.bottom)/2;
    const c=Math.cos(rotation*Math.PI/180),s=Math.sin(rotation*Math.PI/180),k=Math.tan(slant*Math.PI/180);
    return map(glyph,(x,y)=>{
      let nx=(x-cx)*width/100,ny=(y-cy)*height/100;
      const rx=nx*c-ny*s,ry=nx*s+ny*c;
      return [cx+rx+k*(800-(cy+ry)),cy+ry];
    },contourIndex);
  }
  function centerGlyph(glyph,advance=780){
    if(!Number.isFinite(advance)||advance<200||advance>1550)throw new Error('Invalid advance width.');
    const rect=bounds(glyph);if(!rect)return Vector.copy(glyph);
    const offset=(advance-(rect.left+rect.right))/2;
    return map(glyph,(x,y)=>[x+offset,y]);
  }
  function alignContour(glyph,index,target='baseline'){
    const ring=glyph[index];if(!ring)throw new Error('Select a contour first.');
    const rect=bounds([ring]),delta=target==='baseline'?800-rect.bottom:target==='cap'?120-rect.top:NaN;
    if(!Number.isFinite(delta))throw new Error('Invalid alignment guide.');
    return map(glyph,(x,y)=>[x,y+delta],index);
  }
  function duplicateContour(glyph,index){
    if(!Vector.valid(glyph)||!glyph[index])throw new Error('Select a contour first.');
    if(glyph.length>=Vector.MAX_CONTOURS)throw new Error('Contour limit reached.');
    const result=Vector.copy(glyph);
    const extra=map([result[index]],(x,y)=>[x+24,y+24])[0];
    result.splice(index+1,0,extra);return commit(result);
  }
  function snap(number,step){return Math.round(number/step)*step;}
  function snapPoint(x,y,step=20){if(![10,20,40].includes(step))throw new Error('Invalid snap grid.');return [snap(x,step),snap(y,step)];}
  // Mirrored Paths
  function drawingContours(points,mirror=false){
    const ring=points.map(([x,y])=>Vector.anchor(x,y));
    if(!Vector.valid([ring]))throw new Error('Choose at least three points within the drawing area.');
    if(!mirror)return [ring];
    const reflected=Vector.flip([ring])[0];
    if(ring.every(p=>p[0]===380))throw new Error('Add a point away from the mirror guide.');
    if(ring[0][0]===380&&ring.at(-1)[0]===380){
      const joined=ring.concat(reflected.slice(1,-1));
      if(joined.length>Vector.MAX_NODES)throw new Error('Mirrored path exceeds the point limit. Use fewer points.');
      return [joined];
    }
    const same=reflected.some((p,start)=>p[0]===ring[0][0]&&p[1]===ring[0][1]&&ring.every(([x,y],i)=>{
      const q=reflected[(start+i)%ring.length];return x===q[0]&&y===q[1];
    }));
    return same?[ring]:[ring,reflected];
  }
  // Sculpt Preparation
  function prepareSculpt(glyph,{x,y,radius,scope=null,refine=false,mirror=false}){
    if(!Vector.valid(glyph)||![x,y,radius].every(Number.isFinite)||radius<40||radius>600||
      (scope!==null&&(!Number.isInteger(scope)||!glyph[scope])))throw new Error('Invalid sculpt area.');
    const result=Vector.copy(glyph);
    if(!refine)return result;
    let total=result.flat().length;
    result.forEach((ring,ci)=>{
      if(scope!==null&&scope!==ci)return;
      for(let i=ring.length-1;i>=0;i--){
        const a=ring[i],b=ring[(i+1)%ring.length];
        const xs=[a[0],a[4],b[2],b[0]],ys=[a[1],a[5],b[3],b[1]];
        const gap=(values,c)=>Math.max(0,Math.min(...values)-c,c-Math.max(...values));
        const horizontal=mirror?Math.min(gap(xs,x),gap(xs,760-x)):gap(xs,x);
        if(Math.hypot(horizontal,gap(ys,y))>=radius)continue;
        let length=0;
        for(let j=1;j<4;j++)length+=Math.hypot(xs[j]-xs[j-1],ys[j]-ys[j-1]);
        if(length<=radius*.55)continue;
        if(total>=Vector.MAX_POINTS||ring.length>=Vector.MAX_NODES)throw new Error('Point limit reached. Turn off Add points or increase the radius.');
        const split=Vector.split([ring],0,i)[0];
        ring.splice(0,ring.length,...split);
        total++;i+=2;
      }
    });
    return result;
  }
  // Lattice Handles
  function gridPoint(x,y,grid){
    if(![3,4,5].includes(grid))throw new Error('Invalid lattice size.');
    const snap=(c,max)=>Math.max(0,Math.min(grid-1,Math.round((c-40)*(grid-1)/(max-80))));
    return [40+snap(x,760)*680/(grid-1),40+snap(y,960)*880/(grid-1)];
  }
  function influence(u,v,{x,y,mode,grid,radius}){
    if(mode==='lattice'){
      const weight=t=>Math.max(0,1-Math.abs(t));
      return weight((u-x)*(grid-1)/680)*weight((v-y)*(grid-1)/880);
    }
    const t=Math.max(0,1-Math.hypot(u-x,v-y)/radius);
    return t*t*(3-2*t);
  }
  // Paired Brushes
  function sculpt(glyph,options,dx,dy){
    const {mode,x,y,radius,grid,mirror}=options;
    if(mode==='lattice')gridPoint(x,y,grid);
    if(mode==='push'&&Math.hypot(dx,dy)>radius*.25){
      const steps=Math.min(128,Math.ceil(Math.hypot(dx,dy)/(radius*.25)));
      let result=glyph;
      for(let i=0;i<steps;i++)result=sculpt(result,{...options,x:x+i*dx/steps,y:y+i*dy/steps,mode:'grab'},dx/steps,dy/steps);
      return result;
    }
    const first=deform(glyph,options,dx,dy);
    if(!mirror)return commit(first);
    const other={...options,x:760-x};
    const second=deform(glyph,other,-dx,dy);
    const together=glyph.map((ring,ci)=>ring.map((p,i)=>p.map((value,k)=>{
      const j=['smooth','relax','thicken','thin'].includes(mode)?0:k-k%2;
      const a=influence(p[j],p[j+1],options),b=influence(p[j],p[j+1],other);
      if(!a&&!b)return value;
      const factor=mode==='lattice'&&x!==380?1:Math.max(a,b)/(a+b);
      return round(value+((first[ci][i][k]-value)+(second[ci][i][k]-value))*factor);
    })));
    return commit(together);
  }
  // Sculpt Brushes
  function deform(glyph,options,dx,dy){
    const {x,y,radius,scope=null,mode,strength}=options;
    if(!Vector.valid(glyph)||![x,y,radius,strength,dx,dy].every(Number.isFinite)||
      radius<40||radius>600||strength<0||strength>1||
      !['grab','pinch','twist','smooth','push','relax','flatten','thicken','thin','lattice'].includes(mode)||
      (scope!==null&&(!Number.isInteger(scope)||!glyph[scope])))throw new Error('Invalid sculpt settings.');
    const amount=Math.min(1,Math.hypot(dx,dy)/radius);
    const turn=Math.max(-1,Math.min(1,dx/radius))*Math.PI*.75;
    const falloff=(u,v)=>strength*influence(u,v,options);
    const length=Math.hypot(dx,dy)||1;
    const nx=-dy/length,ny=dx/length;
    let area=0;
    if(mode==='thicken'||mode==='thin'){
      for(const ring of glyph){
        const signed=ring.reduce((sum,p,i)=>{
          const q=ring[(i+1)%ring.length];return sum+p[0]*q[1]-p[1]*q[0];
        },0);
        if(Math.abs(signed)>Math.abs(area))area=signed;
      }
    }
    const result=glyph.map((ring,ci)=>{
      if(scope!==null&&scope!==ci)return ring.map(p=>p.slice());
      return ring.map((p,i)=>{
        if(['relax','thicken','thin'].includes(mode)){
          const a=ring[(i+ring.length-1)%ring.length],b=ring[(i+1)%ring.length];
          const w=falloff(p[0],p[1])*amount;
          if(!w)return p.slice();
          const unit=(u,v)=>{
            const h=Math.hypot(u,v)||1;
            return [u/h,v/h];
          };
          const left=unit(p[0]-a[0],p[1]-a[1]),right=unit(b[0]-p[0],b[1]-p[1]);
          const [tx,ty]=unit(left[0]+right[0],left[1]+right[1]);
          let offset;
          if(mode==='relax'){
            const balance=(Math.hypot(b[0]-p[0],b[1]-p[1])-Math.hypot(p[0]-a[0],p[1]-a[1]))*.5;
            const alignment=Math.max(0,left[0]*right[0]+left[1]*right[1]);
            offset=[tx*balance*alignment,ty*balance*alignment];
          }else{
            const size=Math.min(45,radius*.22)*(mode==='thin'?-1:1)*(area<0?-1:1);
            offset=[ty*size,-tx*size];
          }
          return p.map((v,k)=>round(v+w*offset[k%2]));
        }
        if(mode==='smooth'){
          const a=ring[(i+ring.length-1)%ring.length],b=ring[(i+1)%ring.length];
          const w=falloff(p[0],p[1])*amount;
          const l=Math.hypot(p[0]-a[0],p[1]-a[1]),r=Math.hypot(p[0]-b[0],p[1]-b[1]);
          const h=Math.hypot(b[0]-a[0],b[1]-a[1]);
          if(!w||!h||!l||!r)return p.slice();
          const target=[];
          for(let k=0;k<2;k++){
            const center=p[k]+w*.5*((a[k]*r+b[k]*l)/(l+r)-p[k]);
            const tangent=(b[k]-a[k])/(3*h);
            target[k]=center;
            target[k+2]=center+(1-w)*(p[k+2]-p[k])-w*tangent*l;
            target[k+4]=center+(1-w)*(p[k+4]-p[k])+w*tangent*r;
          }
          return target.map(round);
        }
        const point=[];
        for(let k=0;k<6;k+=2){
          const u=p[k],v=p[k+1],w=falloff(u,v);
          if(!w){point.push(u,v);continue;}
          if(['grab','push','lattice'].includes(mode))point.push(round(u+dx*w),round(v+dy*w));
          else if(mode==='flatten'){
            const distance=(u-x)*nx+(v-y)*ny;
            point.push(round(u-nx*distance*w*amount),round(v-ny*distance*w*amount));
          }else if(mode==='twist'){
            const c=Math.cos(turn*w),s=Math.sin(turn*w);
            point.push(round(x+(u-x)*c-(v-y)*s),round(y+(u-x)*s+(v-y)*c));
          }else{
            const scale=-.85*amount*w;
            point.push(round(u+(u-x)*scale),round(v+(v-y)*scale));
          }
        }
        return point;
      });
    });
    return result;
  }
  // Canvas Navigation
  function viewport(view,zoom,px=380,py=480){
    if(![view.x,view.y,view.z,zoom,px,py].every(Number.isFinite)||view.z<=0)throw new Error('Invalid canvas position.');
    const z=Math.max(1,Math.min(8,zoom));
    const axis=(offset,focus,size)=>Math.max(0,Math.min(size-size/z,focus+(offset-focus)*view.z/z));
    return {x:axis(view.x,px,760),y:axis(view.y,py,960),z};
  }
  // Lasso Selection
  function enclosed(glyph,polygon){
    if(!Vector.valid(glyph)||!Array.isArray(polygon)||polygon.length>2048)throw new Error('Invalid selection.');
    if(polygon.length<3)return [];
    const result=[];
    glyph.forEach((ring,ci)=>ring.forEach(([x,y],ni)=>{
      let inside=false;
      for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
        const [ax,ay]=polygon[j],[bx,by]=polygon[i];
        if((ay>y)!==(by>y)&&x<ax+(y-ay)*(bx-ax)/(by-ay))inside=!inside;
      }
      if(inside)result.push({ci,ni});
    }));
    return result;
  }
  function movePoints(glyph,points,dx,dy){
    if(!Vector.valid(glyph)||!Array.isArray(points)||points.length>Vector.MAX_POINTS||![dx,dy].every(Number.isFinite))throw new Error('Invalid point movement.');
    const result=Vector.copy(glyph);
    for(const {ci,ni} of points){
      const p=result[ci]?.[ni];
      if(!p)throw new Error('Select points in this letter first.');
      for(let i=0;i<6;i+=2){p[i]=round(p[i]+dx);p[i+1]=round(p[i+1]+dy);}
    }
    return commit(result);
  }
  // Handle Movement
  function moveHandle(glyph,{ci,ni},role,dx,dy,mirror=false){
    if(!Vector.valid(glyph)||![dx,dy].every(Number.isFinite))throw new Error('Invalid handle movement.');
    const result=Vector.copy(glyph),p=result[ci]?.[ni];
    if(!p||!['in','out'].includes(role))throw new Error('Select a curve handle first.');
    const offset=role==='in'?2:4,other=6-offset;
    for(let i=0;i<2;i++){
      p[offset+i]=round(p[offset+i]+(i?dy:dx));
      if(mirror)p[other+i]=round(2*p[i]-p[offset+i]);
    }
    return commit(result);
  }
  return Object.freeze({moveHandle,viewport,enclosed,movePoints,gridPoint,drawingContours,prepareSculpt,sculpt,bounds,map,transform,centerGlyph,alignContour,duplicateContour,snapPoint});
});
