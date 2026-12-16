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
    page.set_content(html);page.add_style_tag(content=(root/'src/styles.css').read_text());page.add_style_tag(content=(root/'src/interface.css').read_text());page.add_style_tag(content=(root/'src/motion.css').read_text())
    page.add_script_tag(content='''const c=document.createElement('canvas');c.width=8;c.height=8;const ctx=c.getContext('2d');ctx.fillStyle='#aaa';ctx.fillRect(0,0,8,8);ctx.fillStyle='#123456';ctx.fillRect(0,0,4,8);window.original=c.toDataURL();window.saved=null;window.printed=null;const style={font:'Georgia, serif',fontSize:14,leading:1.2};window.fixture={format:'skosh-press-1',version:5,name:'Typesetting proof',paper:{preset:'a5',width:148,height:210,margin:16},pages:[{id:'p',frames:[{id:'f1',type:'text',label:'First',html:'<p>Office 0123</p><p>Second paragraph</p>',x:10,y:10,w:100,h:25,style,styleId:'style-proof'},{id:'f2',type:'text',label:'Second',html:'<p>Affinity 4567</p>',x:10,y:45,w:100,h:25,style,styleId:'style-proof'},{id:'im',type:'image',label:'Artwork',x:10,y:90,w:50,h:50,src:original,fit:'cover',alt:'Two gray tones'}]}],stories:{},fonts:[],textStyles:[{id:'style-proof',name:'Proof',style}]};window.skoshPressAPI={reportDirty:()=>{},setSpelling:async()=>{},checkRecovery:async()=>null,clearRecovery:async()=>true,snapshotRecovery:async()=>({saved:true}),resetProjectPath:async()=>{},openProject:async()=>({path:'proof.skoshpress',project:JSON.parse(JSON.stringify(saved||fixture))}),saveProject:async doc=>{window.saved=JSON.parse(JSON.stringify(doc));return {path:'proof.skoshpress'}},exportPdf:async html=>{window.printed=html;return {path:'proof.pdf'}}};''')
    for script in re.findall(r'<script defer src="([^"]+)"></script>',raw):page.add_script_tag(content=(root/'src'/script).resolve().read_text())
    page.locator('#open-btn').click();page.wait_for_selector('.frame[data-frame=f1]')
    page.locator('.frame[data-frame=f1]').focus();page.locator('#composition-open').click()
    assert page.get_by_role('dialog',name='CHARACTER & PARAGRAPH STYLES').is_visible()
    def select_text(selector,a,b):
        page.locator(selector).evaluate("(el,offsets)=>{document.getElementById('composition-editable').focus();const r=document.createRange();r.setStart(el.firstChild,offsets[0]);r.setEnd(el.firstChild,offsets[1]);const sel=getSelection();sel.removeAllRanges();sel.addRange(r);}",[a,b]);page.wait_for_timeout(80)
    assert page.locator('#composition-dialog').evaluate('el=>getComputedStyle(el).animationName')=='interface-dialog'
    page.emulate_media(reduced_motion='reduce');assert page.locator('#composition-dialog').evaluate('el=>getComputedStyle(el).animationName')=='none'
    page.emulate_media(reduced_motion='no-preference');page.evaluate("document.documentElement.dataset.reducedMotion='true'");assert page.locator('#composition-dialog').evaluate('el=>getComputedStyle(el).animationName')=='none';page.evaluate("delete document.documentElement.dataset.reducedMotion")
    page.locator('#composition-name').fill('Body');page.locator('#composition-field-fontSize').fill('12');page.locator('#composition-field-leftIndent').fill('5');page.locator('#composition-field-indent').fill('-5');page.locator('#composition-save-style').click()
    body=page.locator('#composition-list').input_value()
    page.locator('#composition-list').select_option('');page.locator('#composition-name').fill('Heading');page.locator('#composition-base').select_option(body);page.locator('#composition-next').select_option(body);page.locator('#composition-field-weight').select_option('bold');page.locator('#composition-field-keepNext').select_option('yes');page.locator('#composition-save-style').click()
    heading=page.locator('#composition-list').input_value()
    assert page.locator('#composition-field-fontSize-inherited').inner_text()=='Base: 12 · inherited'
    select_text('#composition-editable p:nth-child(1)',0,0);page.locator('#composition-apply').click()
    assert page.locator('#composition-editable p').first.evaluate('el=>getComputedStyle(el).fontSize')=='16px'
    select_text('#composition-editable p:nth-child(1)',11,11);page.keyboard.press('Enter');page.keyboard.type('Body following heading')
    assert page.locator('#composition-editable').evaluate('(el,id)=>[...el.children].some(p=>p.textContent.includes("Body following heading")&&p.getAttribute("data-paragraph-style")===id)',body)
    page.locator('#composition-list').select_option(body);page.locator('#composition-field-fontSize').fill('14');page.locator('#composition-save-style').click()
    assert page.locator('#composition-editable p').first.evaluate('el=>getComputedStyle(el).fontSize') in ['18.6667px','18.666666px']
    page.locator('#composition-library-panel summary').click();page.locator('#composition-export-library').click();library=page.locator('#composition-library').input_value();assert 'skosh-style-library-1' in library
    page.locator('#composition-import-library').click();assert '2 styles imported' in page.locator('#composition-status').inner_text();assert page.locator('#composition-list option').count()==5
    page.locator('#composition-commit').click();page.locator('#save-btn').click();page.wait_for_function('saved!==null');assert page.evaluate('saved.compositionStyles.length===4')
    assert page.locator('.frame[data-frame=f1] [data-paragraph-style]').first.evaluate('el=>getComputedStyle(el).textIndent').startswith('-')
    page.locator('#ribbon-tab-output').click();page.locator('#pdf-btn').click();page.wait_for_function('printed!==null');proof=browser.new_page();proof.set_content(page.evaluate('printed'));assert proof.locator('.print-text [data-paragraph-style]').first.evaluate('el=>getComputedStyle(el).fontWeight')=='700';assert proof.locator('.print-text [data-paragraph-style]').first.evaluate('el=>getComputedStyle(el).textIndent').startswith('-');assert len(proof.pdf(print_background=True))>1000;proof.close()
    page.evaluate('saved=null');page.locator('#save-btn').click();page.wait_for_function('saved!==null');page.locator('#open-btn').click();page.wait_for_selector('.frame[data-frame=f1]');assert page.locator('.frame[data-frame=f1] [data-paragraph-style]').count()>=2
    page.locator('.frame[data-frame=f1]').focus();page.locator('#reflow-btn').click();page.locator('.frame[data-frame=f1]').focus();page.locator('#composition-open').click()
    page.locator('#composition-list').select_option(heading);page.locator('#composition-field-keepNext').select_option('no');page.locator('#composition-save-style').click()
    page.locator('#composition-editable').evaluate("(el,id)=>{el.innerHTML='<p>'+('Earlier passage in the text. '.repeat(3))+'</p><p data-paragraph-style=\"'+id+'\">Kept heading</p><p>Following text goes here. A few more words for the next paragraph.</p>';el.dispatchEvent(new Event('input',{bubbles:true}));}",heading)
    page.locator('#composition-commit').click(timeout=30000);page.evaluate('saved=null');page.locator('#save-btn').click();page.wait_for_function('saved!==null')
    initial=page.evaluate("saved.pages.flatMap(p=>p.frames).filter(f=>f.storyId).map(f=>f.html)")
    assert any('Kept heading' in f and 'Following text' not in f for f in initial),initial
    page.locator('.frame[data-frame=f1]').focus();page.locator('#composition-open').click();page.locator('#composition-list').select_option(heading);page.locator('#composition-field-keepNext').select_option('yes');page.locator('#composition-save-style').click();page.locator('#composition-commit').click(timeout=30000)
    page.evaluate('saved=null');page.locator('#save-btn').click();page.wait_for_function('saved!==null')
    kept=page.evaluate("saved.pages.flatMap(p=>p.frames).filter(f=>f.storyId).map(f=>f.html)")
    assert any('Kept heading' in f and 'Following text' in f for f in kept),kept
    assert not errors,errors
    print('PASS: style inheritance, next paragraph, hanging indents, library transfer, PDF, project reload, keep with next and reduced motion')
    browser.close()
