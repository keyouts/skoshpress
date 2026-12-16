from pathlib import Path
from playwright.sync_api import sync_playwright
import re, subprocess
root=Path(__file__).resolve().parent
raw=(root/'src/index.html').read_text()
html=re.sub(r'<meta http-equiv="Content-Security-Policy"[^>]*>|<script[^>]*></script>|<link rel="stylesheet"[^>]*>','',raw)
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
    page=browser.new_page(viewport={'width':1530,'height':1000}); page.set_default_timeout(6000)
    errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:d.accept())
    page.set_content(html);page.add_style_tag(content=(root/'src/styles.css').read_text());page.add_style_tag(content=(root/'src/interface.css').read_text());page.add_style_tag(content=(root/'src/motion.css').read_text())
    page.add_script_tag(content='''const c=document.createElement('canvas');c.width=8;c.height=8;const ctx=c.getContext('2d');ctx.fillStyle='#aaa';ctx.fillRect(0,0,8,8);ctx.fillStyle='#123456';ctx.fillRect(0,0,4,8);window.original=c.toDataURL();window.saved=null;window.printed=null;window.styleFile=null;const style={font:'Georgia, serif',fontSize:14,leading:1.2};window.fixture={format:'skosh-press-1',version:5,name:'Typesetting proof',paper:{preset:'a5',width:148,height:210,margin:16},pages:[{id:'p',frames:[{id:'f1',type:'text',label:'First',html:'<p>Office 0123</p><p>Second paragraph</p>',x:10,y:10,w:100,h:25,style,styleId:'style-proof'},{id:'f2',type:'text',label:'Second',html:'<p data-paragraph-style="cs-body">Affinity 4567</p>',x:10,y:45,w:100,h:25,style,styleId:'style-proof'},{id:'im',type:'image',label:'Artwork',x:10,y:90,w:50,h:50,src:original,fit:'cover',alt:'Two gray tones'}]}],stories:{},fonts:[],compositionStyles:[{id:'cs-emphasis',kind:'character',name:'Emphasis',values:{weight:'bold'}},{id:'cs-body',kind:'paragraph',name:'Body',values:{fontSize:12}}],textStyles:[{id:'style-proof',name:'Proof',style}]};window.skoshPressAPI={reportDirty:()=>{},setSpelling:async()=>{},checkRecovery:async()=>null,clearRecovery:async()=>true,snapshotRecovery:async()=>({saved:true}),resetProjectPath:async()=>{},openProject:async()=>({path:'proof.skoshpress',project:JSON.parse(JSON.stringify(saved||fixture))}),saveProject:async doc=>{window.saved=JSON.parse(JSON.stringify(doc));return {path:'proof.skoshpress'}},saveStyleLibrary:async raw=>{window.styleFile=raw;return {saved:true}},openStyleLibrary:async()=>window.styleFile,exportPdf:async html=>{window.printed=html;return {path:'proof.pdf'}}};''')
    for script in re.findall(r'<script defer src="([^"]+)"></script>',raw):page.add_script_tag(content=(root/'src'/script).resolve().read_text())
    page.evaluate("fixture.pages.push({id:'second-page',label:'Second page',frames:[]},{id:'third-page',label:'Third page',frames:[]},{id:'fourth-page',label:'Fourth page',frames:[]})")
    page.locator('#open-btn').click();page.wait_for_selector('.frame[data-frame=im]')
    frame=page.locator('.frame[data-frame=im]');frame.focus();appearance=frame.locator('.frame-content')
    page.locator('#collage-panel summary').click()
    assert page.locator('#image-replace').evaluate("el=>el.getBoundingClientRect().top-document.querySelector('#artwork-open').getBoundingClientRect().bottom")>=8
    assert page.locator('#collage-reset').evaluate("el=>el.getBoundingClientRect().top-document.querySelector('#collage-mask').getBoundingClientRect().bottom")>=12
    page.locator('#collage-opacity').fill('55');page.locator('#collage-opacity').press('Tab')
    page.locator('#collage-border').fill('1.5');page.locator('#collage-border').press('Tab')
    page.locator('#collage-border-color').evaluate("el=>{el.value='#123456';el.dispatchEvent(new Event('change',{bubbles:true}))}")
    assert appearance.evaluate('el=>el.style.opacity')=='0.55';assert 'rgb(18, 52, 86)' in appearance.evaluate('el=>el.style.border')
    page.locator('#collage-mask').select_option('custom');assert appearance.evaluate('el=>el.style.border')==''
    page.locator('#mask-add').click();assert page.locator('#mask-point option').count()==4
    page.locator('#mask-point').select_option('1');page.locator('#mask-x').fill('72');page.locator('#mask-x').press('Tab');assert '72,' in page.locator('#collage-polygon').input_value()
    page.locator('#mask-preview-svg').scroll_into_view_if_needed();svg=page.locator('#mask-preview-svg').bounding_box();dot=page.locator('#mask-preview-points circle').nth(1).bounding_box()
    page.mouse.move(dot['x']+dot['width']/2,dot['y']+dot['height']/2);page.mouse.down();page.mouse.move(svg['x']+svg['width']*.65,svg['y']+svg['height']*.55,steps=5);page.mouse.up()
    assert abs(float(page.locator('#mask-x').input_value())-65)<2
    page.locator('#collage-polygon-apply').click();assert 'polygon(' in appearance.evaluate('el=>el.style.clipPath')
    page.locator('#collage-mask').select_option('rectangle');assert 'rgb(18, 52, 86)' in appearance.evaluate('el=>el.style.border')
    page.locator('#save-btn').click();page.wait_for_function('saved!==null');assert page.evaluate("saved.pages[0].frames[2].src===original && saved.pages[0].frames[2].artOpacity===55 && saved.pages[0].frames[2].artBorder===1.5 && saved.pages[0].frames[2].artPolygon.length===4")
    page.locator('#open-btn').click();page.wait_for_selector('.frame[data-frame=im]');assert appearance.evaluate('el=>el.style.opacity')=='0.55'
    page.locator('#ribbon-tab-output').click();page.locator('#publication-proof-open').click();page.locator('#publication-proof-spread').check();assert page.locator('#publication-proof-page .publication-proof-blank').count()==1
    page.locator('#publication-proof-next').click();assert 'Pages 2–3 of 4' in page.locator('#publication-proof-status').inner_text();assert page.locator('#publication-proof-page .lab-proof-paper').count()==2
    page.locator('#publication-proof-next').click();assert 'Page 4 of 4' in page.locator('#publication-proof-status').inner_text();assert page.locator('#publication-proof-next').is_disabled()
    page.locator('#publication-proof-prev').click();assert 'Pages 2–3 of 4' in page.locator('#publication-proof-status').inner_text()
    page.locator('#publication-proof-full').click();assert page.locator('#publication-proof-full').get_attribute('aria-pressed')=='true';assert page.locator('#publication-proof-dialog').bounding_box()['width']>1400
    page.locator('#publication-proof-close').click();assert not page.locator('#publication-proof-dialog').is_visible()
    page.locator('#pdf-btn').click();page.wait_for_function('printed!==null');markup=page.evaluate('printed');assert 'opacity:0.55' in markup and 'solid #123456' in markup
    subprocess.run(['node','-e',"const h=require('node:fs').readFileSync(0,'utf8'),s=require('./lib/security');if(!s.safePrintMarkup(h)||!s.safeStandaloneHtml(h))process.exit(1)"],cwd=root,input=markup,text=True,check=True)
    pdf=browser.new_page();pdf.set_content(markup);assert pdf.locator('.print-frame img').evaluate('el=>getComputedStyle(el.parentElement).opacity')=='0.55';assert pdf.locator('.print-frame img').evaluate('el=>getComputedStyle(el.parentElement).borderTopColor')=='rgb(18, 52, 86)';assert len(pdf.pdf(prefer_css_page_size=True,print_background=True))>1000;pdf.close()
    assert not errors,errors
    print('PASS: inspector spacing, visual point drag and keyboard coordinates, opacity, borders, persistence, facing pages, expanded proof and PDF rendering')
    browser.close()
