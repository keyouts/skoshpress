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
    page.set_content(html);page.add_style_tag(content=(root/'src/styles.css').read_text())
    page.add_script_tag(content='''const c=document.createElement('canvas');c.width=8;c.height=8;const ctx=c.getContext('2d');ctx.fillStyle='#aaa';ctx.fillRect(0,0,8,8);ctx.fillStyle='#123456';ctx.fillRect(0,0,4,8);window.original=c.toDataURL();window.saved=null;window.printed=null;const style={font:'Georgia, serif',fontSize:14,leading:1.2};window.fixture={format:'skosh-press-1',version:5,name:'Typesetting proof',paper:{preset:'a5',width:148,height:210,margin:16},pages:[{id:'p',frames:[{id:'f1',type:'text',label:'First',html:'<p>Office 0123</p><p>Second paragraph</p>',x:10,y:10,w:100,h:25,style,styleId:'style-proof'},{id:'f2',type:'text',label:'Second',html:'<p>Affinity 4567</p>',x:10,y:45,w:100,h:25,style,styleId:'style-proof'},{id:'im',type:'image',label:'Artwork',x:10,y:90,w:50,h:50,src:original,fit:'cover',alt:'Two gray tones'}]}],stories:{},fonts:[],textStyles:[{id:'style-proof',name:'Proof',style}]};window.skoshPressAPI={reportDirty:()=>{},setSpelling:async()=>{},checkRecovery:async()=>null,clearRecovery:async()=>true,snapshotRecovery:async()=>({saved:true}),resetProjectPath:async()=>{},openProject:async()=>({path:'proof.skoshpress',project:JSON.parse(JSON.stringify(saved||fixture))}),saveProject:async doc=>{window.saved=JSON.parse(JSON.stringify(doc));return {path:'proof.skoshpress'}},exportPdf:async html=>{window.printed=html;return {path:'proof.pdf'}}};''')
    for script in re.findall(r'<script defer src="([^"]+)"></script>',raw):page.add_script_tag(content=(root/'src'/script).resolve().read_text())
    page.locator('#open-btn').click();page.wait_for_selector('.frame[data-frame=f1]')
    page.locator('.frame[data-frame=f1]').focus();page.locator('#composition-open').click()
    assert page.get_by_role('dialog',name='CHARACTER & PARAGRAPH STYLES').is_visible()
    def select_text(selector,a,b):
        page.locator(selector).evaluate("(el,offsets)=>{document.getElementById('composition-editable').focus();const r=document.createRange();r.setStart(el.firstChild,offsets[0]);r.setEnd(el.firstChild,offsets[1]);const sel=getSelection();sel.removeAllRanges();sel.addRange(r);}",[a,b]);page.wait_for_timeout(80)
    page.locator('#composition-name').fill('Heading')
    page.locator('#composition-field-fontSize').fill('20');page.locator('#composition-field-align').select_option('center');page.locator('#composition-field-after').fill('8');page.locator('#composition-save-style').click()
    select_text('#composition-editable p:nth-child(1)',2,2);page.locator('#composition-apply').click()
    assert page.locator('#composition-editable p').first.evaluate('el=>getComputedStyle(el).textAlign')=='center'
    assert page.locator('#composition-editable p').nth(1).get_attribute('data-paragraph-style') is None
    page.locator('#composition-kind').select_option('character');page.locator('#composition-name').fill('Emphasis');page.locator('#composition-field-weight').select_option('bold');page.locator('#composition-field-slant').select_option('italic');page.locator('#composition-save-style').click()
    select_text('#composition-editable p:nth-child(1)',0,6);page.locator('#composition-apply').click()
    assert page.locator('#composition-editable [data-character-style]').inner_text()=='Office'
    # Range Clearing
    select_text('#composition-editable [data-character-style]',2,4);page.locator('#composition-clear').click()
    assert page.locator('#composition-editable [data-character-style]').all_text_contents()==['Of','ce']
    page.locator('#composition-commit').click();assert not page.locator('#composition-dialog').evaluate('el=>el.open')
    page.locator('#save-btn').click();page.wait_for_function('saved!==null')
    assert page.evaluate('saved.compositionStyles.length===2 && saved.pages[0].frames[0].html.includes("data-character-style") && !saved.pages[0].frames[0].html.includes(" style=")')
    assert page.locator('.frame[data-frame=f1] .frame-text p').first.evaluate('el=>getComputedStyle(el).textAlign')=='center'
    page.locator('.frame[data-frame=f2]').focus();page.locator('#composition-open').click();page.locator('#composition-list').select_option(label='Heading');select_text('#composition-editable p',0,3);page.locator('#composition-apply').click();page.locator('#composition-field-align').select_option('right');page.locator('#composition-save-style').click();page.locator('#composition-commit').click()
    for id in ['f1','f2']:
        assert page.locator(f'.frame[data-frame={id}] .frame-text p').first.evaluate('el=>getComputedStyle(el).textAlign')=='right'
    page.locator('#ribbon-tab-output').click();page.locator('#pdf-btn').click();page.wait_for_function('printed!==null')
    proof=browser.new_page();proof.set_content(page.evaluate('printed'));assert proof.locator('.print-text [data-paragraph-style]').first.evaluate('el=>getComputedStyle(el).fontSize') in ['26.6667px','26.666666px'];assert proof.locator('.print-text [data-character-style]').first.evaluate('el=>getComputedStyle(el).fontStyle')=='italic';assert len(proof.pdf(print_background=True))>1000;proof.close()
    page.evaluate('saved=null');page.locator('#save-btn').click();page.wait_for_function('saved!==null');page.locator('#open-btn').click();page.wait_for_selector('.frame[data-frame=f1]');assert page.locator('.frame[data-frame=f1] [data-character-style]').count()==2
    # Manuscript Flow
    page.locator('.frame[data-frame=f1]').focus();page.locator('#reflow-btn').click();page.locator('.frame[data-frame=f1]').focus();page.locator('#composition-open').click()
    assert 'entire linked manuscript' in page.locator('#composition-scope').inner_text()
    page.locator('#composition-editable').evaluate("el=>{el.innerHTML='<p>'+('Long manuscript passage. '.repeat(90))+'</p><p>Separate ending.</p>';el.dispatchEvent(new Event('input',{bubbles:true}));}")
    page.locator('#composition-list').select_option(label='Heading');select_text('#composition-editable p:nth-child(1)',0,0);page.locator('#composition-apply').click();page.locator('#composition-commit').click(timeout=30000)
    assert not page.locator('#composition-dialog').evaluate('el=>el.open'),page.locator('#composition-status').inner_text()
    page.evaluate('saved=null');page.locator('#save-btn').click();page.wait_for_function('saved!==null')
    assert page.evaluate("Object.values(saved.stories).some(s=>s.html.includes('data-paragraph-style'))")
    assert page.evaluate("saved.pages.flatMap(p=>p.frames).filter(f=>f.storyId && f.html.includes('data-paragraph-style')).length>1")
    assert page.evaluate("Object.values(saved.stories)[0].html.includes('Separate ending.')")
    assert not errors,errors
    print('PASS: independent styles, partial-range clearing, linked definition update, saved references, reopening, PDF rendering and manuscript reflow')
    browser.close()
