from pathlib import Path
from playwright.sync_api import sync_playwright
import re
root=Path(__file__).resolve().parent
raw=(root/'src/index.html').read_text()
html=re.sub(r'<meta http-equiv="Content-Security-Policy"[^>]*>|<script[^>]*></script>|<link rel="stylesheet"[^>]*>','',raw)
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
    page=browser.new_page(viewport={'width':1530,'height':1000}); page.set_default_timeout(6000)
    errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:d.accept())
    page.set_content(html);page.add_style_tag(content=(root/'src/styles.css').read_text());page.add_style_tag(content=(root/'src/motion.css').read_text())
    page.add_script_tag(content='''const c=document.createElement('canvas');c.width=8;c.height=8;const ctx=c.getContext('2d');ctx.fillStyle='#aaa';ctx.fillRect(0,0,8,8);ctx.fillStyle='#123456';ctx.fillRect(0,0,4,8);window.original=c.toDataURL();window.saved=null;window.printed=null;window.styleFile=null;const style={font:'Georgia, serif',fontSize:14,leading:1.2};window.fixture={format:'skosh-press-1',version:5,name:'Typesetting proof',paper:{preset:'a5',width:148,height:210,margin:16},pages:[{id:'p',frames:[{id:'f1',type:'text',label:'First',html:'<p>Office 0123</p><p>Second paragraph</p>',x:10,y:10,w:100,h:25,style,styleId:'style-proof'},{id:'f2',type:'text',label:'Second',html:'<p data-paragraph-style="cs-body">Affinity 4567</p>',x:10,y:45,w:100,h:25,style,styleId:'style-proof'},{id:'im',type:'image',label:'Artwork',x:10,y:90,w:50,h:50,src:original,fit:'cover',alt:'Two gray tones'}]}],stories:{},fonts:[],compositionStyles:[{id:'cs-emphasis',kind:'character',name:'Emphasis',values:{weight:'bold'}},{id:'cs-body',kind:'paragraph',name:'Body',values:{fontSize:12}}],textStyles:[{id:'style-proof',name:'Proof',style}]};window.skoshPressAPI={reportDirty:()=>{},setSpelling:async()=>{},checkRecovery:async()=>null,clearRecovery:async()=>true,snapshotRecovery:async()=>({saved:true}),resetProjectPath:async()=>{},openProject:async()=>({path:'proof.skoshpress',project:JSON.parse(JSON.stringify(saved||fixture))}),saveProject:async doc=>{window.saved=JSON.parse(JSON.stringify(doc));return {path:'proof.skoshpress'}},saveStyleLibrary:async raw=>{window.styleFile=raw;return {saved:true}},openStyleLibrary:async()=>window.styleFile,exportPdf:async html=>{window.printed=html;return {path:'proof.pdf'}}};''')
    for script in re.findall(r'<script defer src="([^"]+)"></script>',raw):page.add_script_tag(content=(root/'src'/script).resolve().read_text())
    page.evaluate("fixture.pages.push({id:'second-page',label:'Second page',frames:[]})")
    page.locator('#open-btn').click();page.wait_for_selector('.frame[data-frame=f1]')
    frame=page.locator('.frame[data-frame=im]');frame.focus()
    page.locator('#collage-panel summary').click()
    page.locator('#collage-rotation').fill('37');page.locator('#collage-rotation').press('Tab')
    page.locator('#collage-flip-x').check();page.locator('#collage-mask').select_option('ellipse')
    appearance=frame.locator('.frame-content');assert 'ellipse' in appearance.evaluate('el=>el.style.clipPath');assert '37deg' in appearance.evaluate('el=>el.style.transform')
    page.locator('#collage-mask').select_option('custom');page.locator('#collage-polygon').fill('0,0;100,0;75,100;0,100');page.locator('#collage-polygon-apply').click()
    assert '75% 100%' in appearance.evaluate('el=>el.style.clipPath')
    page.locator('#ribbon-tab-edit').click();page.locator('#undo-btn').click();assert '50% 0%' in appearance.evaluate('el=>el.style.clipPath')
    page.locator('#redo-btn').click();assert '75% 100%' in appearance.evaluate('el=>el.style.clipPath')
    page.locator('#save-btn').click();page.wait_for_function('saved!==null');assert page.evaluate("saved.pages[0].frames[2].src===original && saved.pages[0].frames[2].artRotation===37 && saved.pages[0].frames[2].artFlipX")
    page.locator('#open-btn').click();page.wait_for_selector('.frame[data-frame=im]');assert '75% 100%' in appearance.evaluate('el=>el.style.clipPath')
    page.locator('#ribbon-tab-output').click();page.locator('#publication-proof-open').click();assert page.locator('#publication-proof-dialog').is_visible();assert page.locator('#publication-proof-page img').count()==1
    assert '75% 100%' in page.locator('#publication-proof-page img').evaluate('el=>el.parentElement.style.clipPath')
    page.locator('#publication-proof-next').click();assert 'Page 2 of 2' in page.locator('#publication-proof-status').inner_text();assert page.locator('#publication-proof-page img').count()==0
    page.locator('#publication-proof-prev').click();assert 'Page 1 of 2' in page.locator('#publication-proof-status').inner_text()
    page.locator('#publication-proof-gray').check();assert page.locator('.publication-proof-gray').count()==1
    page.locator('#publication-proof-guides').check();assert page.locator('#publication-proof-page .lab-guide').count()==1
    page.locator('#publication-proof-close').click();page.wait_for_function("!document.querySelector('#publication-proof-page img')")
    page.locator('#pdf-btn').click();page.wait_for_function('printed!==null');markup=page.evaluate('printed');assert 'rotate(37deg) scale(-1,1)' in markup and 'polygon(0% 0%,100% 0%,75% 100%,0% 100%)' in markup
    pdf=browser.new_page();pdf.set_content(markup);assert pdf.locator('.print-frame img').evaluate('el=>getComputedStyle(el.parentElement).clipPath')!='none';pdf.pdf(prefer_css_page_size=True,print_background=True);pdf.close()
    assert page.locator('#studio-master-word').inner_text()=='Proof word'
    assert page.locator('#studio-master-word').get_attribute('aria-label')=='Proof current word at weight'
    assert not errors,errors
    print('PASS: artwork masks, rotations, flips, undo/redo, saved project, publication proof and PDF rendering')
    browser.close()
