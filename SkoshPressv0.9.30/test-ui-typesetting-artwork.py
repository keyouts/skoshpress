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
    page.set_content(html);page.add_style_tag(content=(root/'src/styles.css').read_text());page.add_style_tag(content=(root/'src/interface.css').read_text())
    page.add_script_tag(content='''const c=document.createElement('canvas');c.width=8;c.height=8;const ctx=c.getContext('2d');ctx.fillStyle='#aaa';ctx.fillRect(0,0,8,8);ctx.fillStyle='#123456';ctx.fillRect(0,0,4,8);window.original=c.toDataURL();window.saved=null;window.printed=null;const style={font:'Georgia, serif',fontSize:14,leading:1.2};window.fixture={format:'skosh-press-1',version:5,name:'Typesetting proof',paper:{preset:'a5',width:148,height:210,margin:16},pages:[{id:'p',frames:[{id:'f1',type:'text',label:'First',html:'<p>Office 0123</p>',x:10,y:10,w:100,h:25,style,styleId:'style-proof'},{id:'f2',type:'text',label:'Second',html:'<p>Affinity 4567</p>',x:10,y:45,w:100,h:25,style,styleId:'style-proof'},{id:'im',type:'image',label:'Artwork',x:10,y:90,w:50,h:50,src:original,fit:'cover',alt:'Two gray tones'}]}],stories:{},fonts:[],textStyles:[{id:'style-proof',name:'Proof',style}]};window.skoshPressAPI={reportDirty:()=>{},setSpelling:async()=>{},checkRecovery:async()=>null,clearRecovery:async()=>true,snapshotRecovery:async()=>({saved:true}),resetProjectPath:async()=>{},openProject:async()=>({path:'proof.skoshpress',project:JSON.parse(JSON.stringify(saved||fixture))}),saveProject:async doc=>{window.saved=JSON.parse(JSON.stringify(doc));return {path:'proof.skoshpress'}},exportPdf:async html=>{window.printed=html;return {path:'proof.pdf'}}};''')
    for script in re.findall(r'<script defer src="([^"]+)"></script>',raw):page.add_script_tag(content=(root/'src'/script).resolve().read_text())
    page.locator('#open-btn').click();page.wait_for_selector('.frame[data-frame=f1]')
    page.locator('.frame[data-frame=f1]').focus();page.locator('#typesetting-open').focus();page.locator('#typesetting-open').press('Enter')
    assert page.get_by_role('dialog',name='ADVANCED TYPESETTING').is_visible()
    assert 'all frames linked' in page.locator('#typeset-scope').inner_text()
    page.locator('#typeset-caps').select_option('small-caps');page.locator('#typeset-figures').select_option('oldstyle-nums');page.locator('#typeset-figureWidth').select_option('tabular-nums');page.locator('#typeset-weight').select_option('bold');page.locator('#typeset-ligatures').select_option('none')
    assert page.locator('#typeset-preview').evaluate('el=>getComputedStyle(el).fontVariantCaps')=='small-caps'
    page.locator('#typeset-apply').click();assert not page.locator('#typesetting-dialog').evaluate('el=>el.open')
    for id in ['f1','f2']:
        assert page.locator(f'.frame[data-frame={id}] .frame-text').evaluate('el=>getComputedStyle(el).fontVariantNumeric')=='oldstyle-nums tabular-nums'
    page.locator('#save-btn').click();page.wait_for_function('saved!==null')
    assert page.evaluate('saved.textStyles[0].style.caps')=='small-caps'
    page.locator('#ribbon-tab-output').click();page.locator('#pdf-btn').click();page.wait_for_function('printed!==null')
    assert page.evaluate('printed.includes("font-variant-caps:small-caps;") && printed.includes("font-variant-numeric:oldstyle-nums tabular-nums;")')
    proof=browser.new_page();proof.set_content(page.evaluate('printed'));assert proof.locator('.print-text').first.evaluate('el=>getComputedStyle(el).fontVariantCaps')=='small-caps';assert len(proof.pdf(print_background=True))>1000;proof.close()
    page.locator('.frame[data-frame=im]').focus();page.locator('#image-crop-x').fill('20');page.locator('#image-crop-x').press('Tab');assert page.locator('.frame[data-frame=im] img').evaluate('el=>getComputedStyle(el).objectPosition')=='20% 50%';page.locator('#artwork-open').click();page.wait_for_function('!document.getElementById("artwork-copy").disabled')
    assert page.get_by_role('dialog',name='ARTWORK LAB').is_visible()
    assert '8 × 8' in page.locator('#artwork-status').inner_text()
    assert page.locator('#artwork-preview').evaluate('el=>[...el.getContext("2d").getImageData(0,0,8,8).data].filter((_,i)=>i%4===0).every(v=>v===0||v===255)')
    page.locator('#artwork-copy').click();assert page.locator('.paper .frame').count()==4
    page.evaluate('saved=null');page.locator('#save-btn').click();page.wait_for_function('saved!==null')
    assert page.evaluate('saved.pages[0].frames.find(f=>f.id==="im").src===original && saved.pages[0].frames.find(f=>f.id==="im").cropX===20')
    assert page.evaluate('saved.pages[0].frames.at(-1).src!==original && saved.pages[0].frames.at(-1).alt==="Two gray tones"')
    page.locator('#open-btn').click();page.wait_for_selector('.frame[data-frame=im]');assert page.locator('.paper .frame').count()==4
    page.locator('.frame[data-frame=im]').focus();page.locator('#artwork-open').click();page.wait_for_function('!document.getElementById("artwork-apply").disabled')
    page.locator('#artwork-mode').select_option('halftone');page.locator('#artwork-apply').click();assert page.locator('.frame[data-frame=im] img').get_attribute('src')!=page.evaluate('original')
    page.locator('#ribbon-tab-edit').click();page.locator('#undo-btn').click();assert page.locator('.frame[data-frame=im] img').get_attribute('src')==page.evaluate('original')
    assert not errors,errors
    print('PASS: keyboard dialogs, linked typography, saved options, printed PDF, threshold pixels, original-preserving copy, reopening, halftone and undo')
    browser.close()
