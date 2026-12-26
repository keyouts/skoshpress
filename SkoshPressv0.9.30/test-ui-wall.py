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
    page.evaluate('''()=>{
      fixture.pages=Array.from({length:12},(_,i)=>({
        id:'p'+i,label:'Entry '+(i+1),
        ...(i%4===0?{section:{title:['Overture','Field notes','Index'][i/4],start:i+1}}:{}),
        frames:[{id:'heading'+i,type:'text',label:'Heading',html:'<h1>'+['The Winter Atlas','Under the ice','Snowfall','The river'][i%4]+'</h1><p>'+('The first snowfall came at dusk, falling softly into the empty streets. '.repeat(i%5+1))+'</p>',style:{font:'Georgia, serif',fontSize:16,leading:1.3},x:12,y:14,w:124,h:90+i*3},
        {id:'image'+i,type:'image',src:original,fit:'cover',label:'Art',x:12,y:120,w:i%2?64:124,h:65}]}))
    }''')
    page.locator('#open-btn').click()
    page.wait_for_selector('.frame[data-frame=heading0]')
    page.locator('#ribbon-tab-pages').click()
    page.locator('#wall-open').click()
    page.wait_for_selector('#wall-grid .lab-proof-paper')
    assert page.locator('.wall-tile').count()==7
    assert page.locator('#wall-before').is_disabled()
    page.locator('.wall-page[data-index="0"]').press('ArrowRight')
    assert page.locator('.wall-page[aria-pressed=true]').get_attribute('data-index')=='1'
    for mode in ['book','swiss','press','gray','original','density']:
        page.locator('#wall-view').select_option(mode)
        assert page.locator('#wall-grid').get_attribute('data-view')==mode
    page.wait_for_selector('.wall-map')
    assert page.locator('.wall-map').first.locator('.wall-region').count()==2
    page.locator('#wall-jump').select_option('4')
    page.locator('#wall-section').click()
    page.locator('#wall-color').evaluate("el=>el.value='#996633'")
    page.locator('#wall-apply').click()
    assert page.locator('.wall-page[data-index="5"]').evaluate("el=>el.style.getPropertyValue('--section-ink')")=='#996633'
    page.locator('#wall-view').select_option('original')
    page.locator('.wall-page[data-index="1"]').click()
    page.locator('.wall-page[data-index="1"]').press('Alt+ArrowRight')
    assert page.locator('.wall-page[data-index="3"]').get_attribute('aria-label').startswith('Page 4, Entry 2')
    page.locator('#wall-undo').click()
    assert page.locator('.wall-page[data-index="1"]').get_attribute('aria-label').startswith('Page 2, Entry 2')
    a=page.locator('.wall-tile[data-slot="1"] .wall-grip').bounding_box()
    b=page.locator('.wall-tile[data-slot="2"]').bounding_box()
    page.mouse.move(a['x']+a['width']/2,a['y']+10)
    page.mouse.down()
    page.mouse.move(b['x']+b['width']/2,b['y']+60,steps=10)
    page.mouse.up()
    assert page.locator('.wall-page[data-index="3"]').get_attribute('aria-label').startswith('Page 4, Entry 2')
    page.locator('#wall-group').select_option('pages')
    page.locator('#wall-number').fill('12')
    page.locator('#wall-go').click()
    page.locator('.wall-page[data-index="11"]').press('Enter')
    page.wait_for_selector('.frame[data-frame=heading11]')
    page.locator('#save-btn').click()
    page.wait_for_function('saved!==null')
    assert page.evaluate('saved.pages.map(p=>p.id).slice(0,6)')==['p0','p3','p4','p1','p2','p5']
    assert page.evaluate("saved.pages[2].section.color==='#996633' && saved.pages[0].frames[0].style.font===fixture.pages[0].frames[0].style.font")
    page.locator('#open-btn').click()
    page.wait_for_selector('.frame[data-frame=heading0]')
    page.locator('#ribbon-tab-pages').click()
    page.locator('#wall-open').click()
    assert page.locator('.wall-page[data-index="2"]').evaluate("el=>el.style.getPropertyValue('--section-ink')")=='#996633'
    page.locator('#wall-close').click()
    page.wait_for_selector('#wall-grid .wall-sheet',state='detached')
    page.evaluate('''()=>{
      saved=null;fixture.pages=Array.from({length:700},(_,i)=>({id:'long'+i,frames:[]}));
    }''')
    page.locator('#open-btn').click()
    page.wait_for_function("document.querySelector('#page-count').textContent==='700'")
    page.locator('#ribbon-tab-pages').click()
    page.locator('#wall-open').click()
    page.wait_for_selector('#wall-grid .lab-proof-paper')
    assert page.locator('.wall-page').count()==700
    assert page.locator('#wall-grid .lab-proof-paper').count()<100
    page.locator('.wall-page[data-index="0"]').press('End')
    page.wait_for_selector('.wall-page[data-index="699"] .lab-proof-paper')
    assert page.locator('#wall-grid .lab-proof-paper').count()<100
    page.locator('#wall-close').click()
    assert not errors,errors
    print('PASS: wall previews, coverage, keyboard and drag moves, undo, section persistence and page opening')
    browser.close()
