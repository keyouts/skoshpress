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
    page.locator('#open-btn').click();page.wait_for_selector('.frame[data-frame=f1]')
    page.locator('.frame[data-frame=f1]').focus();page.locator('#composition-open').click()
    assert page.get_by_role('dialog',name='CHARACTER & PARAGRAPH STYLES').is_visible()
    page.locator('#composition-usage-panel summary').click()
    page.locator('#composition-usage-refresh').click()
    usage=page.locator('#composition-usage-results').inner_text();assert 'Body (paragraph) — 1 marked element in 1 source' in usage,usage
    assert 'Emphasis (character) — 0 marked elements' in usage,usage
    page.locator('#composition-library-panel summary').click();page.locator('#composition-save-file').click();page.wait_for_function('styleFile!==null');assert 'Style library file saved' in page.locator('#composition-status').inner_text()
    page.locator('#composition-open-file').click();page.wait_for_function("document.querySelector('#composition-status').textContent.includes('2 styles imported from file')")
    page.locator('#composition-commit').click()
    page.locator('#quick-style-panel summary').click()
    frame=page.locator('.frame[data-frame=f1]');frame.focus();frame.press('Enter')
    page.locator('.frame[data-frame=f1] .frame-text p').first.evaluate("el=>{const range=document.createRange();range.setStart(el.firstChild,0);range.setEnd(el.firstChild,6);const sel=getSelection();sel.removeAllRanges();sel.addRange(range);}")
    page.wait_for_timeout(100)
    page.locator('#quick-style-select').select_option('cs-emphasis');page.locator('#quick-style-apply').click()
    assert page.locator('#quick-style-status').inner_text()=='Style applied to selected text.',page.locator('#quick-style-status').inner_text()
    mark=page.locator('.frame[data-frame=f1] [data-character-style="cs-emphasis"]');assert mark.inner_text()=='Office';assert mark.evaluate('el=>getComputedStyle(el).fontWeight')=='700'
    frame.focus();frame.press('Enter')
    page.locator('.frame[data-frame=f1] .frame-text p').nth(1).evaluate("el=>{const range=document.createRange();range.setStart(el.firstChild,0);range.setEnd(el.firstChild,6);const sel=getSelection();sel.removeAllRanges();sel.addRange(range);}")
    page.wait_for_timeout(80);page.locator('#quick-style-select').select_option('cs-body');page.locator('#quick-style-apply').click()
    assert page.locator('.frame[data-frame=f1] p[data-paragraph-style="cs-body"]').inner_text()=='Second paragraph'
    assert page.locator('.frame[data-frame=f1] [data-paragraph-style="cs-body"]').count()==1
    page.locator('#ribbon-tab-edit').click();page.locator('#undo-btn').click();assert page.locator('.frame[data-frame=f1] p[data-paragraph-style="cs-body"]').count()==0
    page.locator('#redo-btn').click();assert page.locator('.frame[data-frame=f1] p[data-paragraph-style="cs-body"]').count()==1
    assert page.evaluate("""()=>{const styles=[{id:'cs-body',kind:'paragraph',name:'Body',values:{}}],html='<p data-paragraph-style="cs-body">Text</p>',doc={stories:{s:{html}},pages:[{frames:[{type:'text',storyId:'s',html}]},{frames:[{type:'text',storyId:'s',html}]}]};return SkoshEditorStyleInspector.usage(doc,{storyId:'s'},html,styles,SkoshEditorText.sanitizeHtml).get('cs-body').references===1;}""")
    page.locator('#save-btn').click();page.wait_for_function('saved!==null');assert page.evaluate("saved.pages[0].frames[0].html.includes('data-character-style')")
    page.locator('#ribbon-tab-output').click();page.locator('#pdf-btn').click();page.wait_for_function('printed!==null');assert 'data-character-style="cs-emphasis"' in page.evaluate('printed')
    assert not errors,errors
    print('PASS: style usage, library file bridge, direct canvas character and paragraph styling, undo and redo, project save and PDF markup')
    browser.close()
