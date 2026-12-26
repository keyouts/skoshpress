'use strict';
(function(root){
  const model=root.SkoshChapters;
  // Heading treatments
  function heading(el,d){
    if(d.heading==='plain'&&!d.space)return;
    el.classList.add('chapter-heading');
    const css=el.style;
    Object.assign(css,{textIndent:'0',paddingTop:d.space+'em',marginTop:'0'});
    if(d.heading==='plain')return;
    Object.assign(css,{color:d.color,lineHeight:'1.12',fontWeight:'700',marginBottom:'.65em',textWrap:'balance'});
    if(d.heading==='classic'){
      Object.assign(css,{fontFamily:'Georgia, serif',fontSize:'1.9em',textAlign:'center',fontStyle:'italic'});
      const rule=document.createElement('span');
      rule.setAttribute('aria-hidden','true');
      Object.assign(rule.style,{display:'block',width:'2.5em',borderTop:'.09em double currentColor',margin:'.5em auto 0'});
      el.append(rule);
    }else if(d.heading==='modern'){
      Object.assign(css,{fontFamily:'Arial, sans-serif',fontSize:'2.1em',textAlign:'left',letterSpacing:'-.035em',
        borderBottom:'.14em solid currentColor',paddingBottom:'.22em'});
    }else{
      Object.assign(css,{fontFamily:'Arial, sans-serif',fontSize:'1.6em',textAlign:'left',textTransform:'uppercase',letterSpacing:'.04em'});
      const band=document.createElement('span');
      Object.assign(band.style,{display:'block',backgroundColor:d.color,color:contrast(d.color),padding:'.45em .55em',printColorAdjust:'exact'});
      while(el.firstChild)band.append(el.firstChild);
      el.append(band);
    }
  }
  function contrast(hex){
    const [r,g,b]=hex.slice(1).match(/../g).map(v=>parseInt(v,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
    return .2126*r+.7152*g+.0722*b>.179?'#101010':'#ffffff';
  }
  // Initial placement
  function initial(body,d){
    const item=model.letter(body);
    if(!item)return;
    const {node,at,ch}=item,src=d.images.find(pair=>pair[0]===ch)?.[1];
    const box=document.createElement('span'),glyph=document.createElement('span');
    box.className='chapter-initial';
    const inset=d.initial==='box'||d.initial==='reverse';
    const size='calc('+d.lines+'lh - .15em)';
    Object.assign(box.style,{float:'left',display:'inline-flex',alignItems:'center',justifyContent:'center',
      position:'relative',height:size,width:inset||src?size:'auto',margin:'.05em .28em .05em 0',
      color:d.color,textIndent:'0',letterSpacing:'0',fontStyle:'normal',fontWeight:'bold',
      fontFamily:'Georgia, serif',boxSizing:'border-box',printColorAdjust:'exact'});
    if(d.initial==='box')box.style.border='.16em double currentColor';
    if(d.initial==='reverse'){box.style.backgroundColor=d.color;box.style.color=contrast(d.color);}
    glyph.textContent=ch;
    Object.assign(glyph.style,{fontSize:d.lines*(inset?1.08:1.52)+'em',lineHeight:'1'});
    if(src){
      const img=document.createElement('img');img.alt='';img.setAttribute('aria-hidden','true');img.src=src;
      Object.assign(img.style,{width:'100%',height:'100%',objectFit:'contain',display:'block'});
      Object.assign(glyph.style,{position:'absolute',width:'1px',height:'1px',overflow:'hidden',clipPath:'inset(50%)'});
      box.append(img);
    }
    box.append(glyph);
    body.style.textIndent='0';
    const middle=node.splitText(at);middle.splitText(ch.length);
    const lead=document.createRange();lead.selectNodeContents(body);lead.setEndBefore(middle);
    const prefix=lead.toString();
    if(prefix.trim()&&prefix.length<=12&&/^[\s\p{P}]+$/u.test(prefix)){
      const quote=document.createElement('span');
      quote.className='chapter-punctuation';quote.textContent=prefix;
      Object.assign(quote.style,{float:'left',fontSize:'1.45em',lineHeight:'1',color:d.color,textIndent:'0'});
      lead.deleteContents();body.prepend(quote);
    }
    middle.replaceWith(box);
  }
  function paint(host,d,first,theme){
    if(!d&&!theme)return;
    const body=host.querySelector(':scope > .composition-body')||host;
    const wrapped=body.querySelector('.wrap-exclusion');
    for(const h of body.querySelectorAll(':scope > h1')){
      if(d)heading(h,d);
      if(!wrapped&&d&&d.initial!=='none')h.style.clear='both';
    }
    if(theme)for(const h of body.querySelectorAll('h1,h2,h3')){
      const css=h.style;
      if(theme.heading!=='keep')css.fontFamily=root.SkoshThemes.fonts[theme.heading];
      if(h.matches('h1.chapter-heading')&&theme.treatment==='keep')continue;
      if(!h.querySelector(':scope > span[style*="background-color"]'))css.color=theme.accent;
      if(h.tagName!=='H1')continue;
      if(theme.treatment==='classic')Object.assign(css,{textAlign:'center',fontStyle:'italic'});
      if(theme.treatment==='modern')Object.assign(css,{textTransform:'uppercase',textAlign:'left',fontWeight:'900',letterSpacing:'-.035em'});
      if(theme.treatment==='press')Object.assign(css,{borderBlock:'.08em solid currentColor',textAlign:'center',textTransform:'uppercase'});
      if(theme.treatment==='banner'&&!d)Object.assign(css,{backgroundColor:theme.accent,color:contrast(theme.accent),padding:'.3em',printColorAdjust:'exact'});
    }
    if(d&&d.initial!=='none')for(const entry of model.entries(body,first))initial(entry.body,d);
  }
  function markup(html,d,first,theme){
    if(!d&&!theme)return html;
    const host=document.createElement('div');host.innerHTML=html;paint(host,d,first,theme);
    return host.innerHTML;
  }
  // Letter artwork
  function artwork(image,letters){
    const unique=[...new Set(letters)];
    if(!unique.length)throw Error('Add a body paragraph before choosing an image.');
    if(unique.length>64)throw Error('This manuscript uses over 64 different initials. Choose a solid initial.');
    const canvas=document.createElement('canvas');canvas.width=canvas.height=240;
    const ctx=canvas.getContext('2d'),ratio=240/Math.min(image.naturalWidth,image.naturalHeight);
    const w=image.naturalWidth*ratio,h=image.naturalHeight*ratio;
    const images=[];let bytes=0;
    for(const ch of unique){
      ctx.clearRect(0,0,240,240);ctx.font='bold 200px Georgia, serif';
      const m=ctx.measureText(ch),width=m.actualBoundingBoxLeft+m.actualBoundingBoxRight,height=m.actualBoundingBoxAscent+m.actualBoundingBoxDescent;
      if(!width||!height)continue;
      const scale=224/Math.max(width,height);
      ctx.save();ctx.translate(120,120);ctx.scale(scale,scale);
      ctx.fillText(ch,m.actualBoundingBoxLeft-width/2,m.actualBoundingBoxAscent-height/2);ctx.restore();
      ctx.globalCompositeOperation='source-in';ctx.drawImage(image,(240-w)/2,(240-h)/2,w,h);
      ctx.globalCompositeOperation='source-over';
      const png=canvas.toDataURL('image/png');
      if((bytes+=png.length)>6000000)throw Error('The initials exceed the artwork limit. Use a simpler image or ink.');
      images.push([ch,png]);
    }
    return images;
  }
  root.SkoshChapterComposition=Object.freeze({paint,markup,artwork});
})(window);
