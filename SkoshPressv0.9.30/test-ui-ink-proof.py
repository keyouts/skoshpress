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
    page.evaluate('''Object.assign(skoshPressAPI,{exportPlate:async(w,h,p,i)=>{window.plate=[w,h,p.length,i];return {saved:true}},exportView:async r=>{window.view=r;return {saved:true}}})''')
    page.locator('#riso-open').click()
    page.wait_for_selector('#riso-copy:enabled')
    assert page.locator('#ink-name-1').input_value()=='Cobalt blue'
    page.locator('#riso-count').select_option('4')
    page.locator('#riso-screen').select_option('dots')
    page.locator('#ink-x-2').fill('1')
    page.locator('#riso-view').select_option('1')
    page.locator('#riso-save').click()
    assert page.evaluate('plate')==[8,8,64,2]
    page.locator('#riso-copy').click()
    page.locator('#save-btn').click()
    page.wait_for_function('saved!==null')
    assert page.evaluate('saved.pages[0].frames[2].src===original && saved.pages[0].frames[3].src!==original')
    page.locator('#ribbon-tab-output').click()
    page.locator('#publication-proof-open').click()
    page.locator('#publication-proof-spread').check()
    page.locator('#publication-proof-next').click()
    for mode in ['hard','coil','soft','staple','accordion','gate']:
        page.locator('#physical-mode').select_option(mode)
        assert page.locator('.physical-book .lab-proof-sheet').count()==(4 if mode in ('accordion','gate') else 2)
    page.locator('#physical-fold').press('ArrowRight')
    page.locator('#physical-save').click()
    page.wait_for_function('window.view?.width>0')
    page.locator('#publication-proof-close').click()
    page.evaluate("window.saved=null;for(let i=4;i<8;i++)fixture.pages.push({id:'p'+i,frames:[]})")
    page.locator('#open-btn').click()
    page.wait_for_selector('.frame[data-frame=im]')
    page.locator('#ribbon-tab-output').click()
    page.locator('#publication-proof-open').click()
    page.locator('#physical-mode').select_option('mini')
    assert page.locator('.physical-book .lab-proof-paper').evaluate_all('els=>els.map(el=>el.ariaLabel)')==['Page '+str(i) for i in [5,4,3,2,6,7,8,1]]
    page.locator('#physical-play').click()
    page.wait_for_function("Number(document.getElementById('physical-fold').value)>40")
    page.locator('#physical-play').click()
    assert page.locator('#physical-play').get_attribute('aria-pressed')=='false'
    page.emulate_media(reduced_motion='reduce')
    page.locator('#physical-mode').select_option('soft')
    page.locator('#physical-mode').select_option('mini')
    assert page.locator('#physical-play').is_hidden()
    page.locator('#physical-fold').press('End')
    assert page.locator('#physical-fold').input_value()=='100'
    centers=page.locator('.physical-book .lab-proof-sheet').evaluate_all('els=>els.map(el=>{const r=el.getBoundingClientRect();return r.x+r.width/2})')
    assert max(centers)-min(centers)<2
    assert not errors,errors
    print('PASS: ink plates, copy, binding views, preview export and mini-zine order')
    browser.close()
