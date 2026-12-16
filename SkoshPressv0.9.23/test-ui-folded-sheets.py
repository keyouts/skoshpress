from pathlib import Path
from playwright.sync_api import sync_playwright
import re, tempfile, subprocess, shutil

root=Path(__file__).resolve().parent
raw=(root/'src/index.html').read_text()
html=re.sub(r'<meta http-equiv="Content-Security-Policy"[^>]*>|<script[^>]*></script>|<link rel="stylesheet"[^>]*>','',raw)
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
    page=browser.new_page(viewport={'width':1530,'height':1000})
    errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
    page.set_content(html);page.add_style_tag(content=(root/'src/styles.css').read_text())
    page.add_script_tag(content='''window.exports=[];window.saved=null;window.fixture={format:'skosh-press-1',version:5,name:'Mini-zine proof',paper:{preset:'custom',width:69.85,height:107.95,margin:7,columns:1,gutter:5},pages:Array.from({length:8},(_,i)=>({id:'p'+i,label:'Panel '+(i+1),frames:[{id:'f'+i,type:'text',label:'Panel label',html:'<p>PANEL '+(i+1)+'</p>',x:10,y:10,w:45,h:20,style:{font:'Georgia, serif',fontSize:14,leading:1.2}}]})),stories:{},fonts:[]};window.skoshPressAPI={reportDirty:()=>{},setSpelling:async()=>{},checkRecovery:async()=>null,clearRecovery:async()=>true,snapshotRecovery:async()=>({saved:true}),resetProjectPath:async()=>{},openProject:async()=>({path:'fixture.skoshpress',project:JSON.parse(JSON.stringify(fixture))}),saveProject:async doc=>{window.saved=JSON.parse(JSON.stringify(doc));return {path:'zine.skoshpress'}},exportPdf:async(html,w,h,booklet)=>{window.exports.push({html,w,h,booklet});return {path:'zine.pdf'}},listPrinterProfiles:async()=>[]};''')
    for script in re.findall(r'<script defer src="([^"]+)"></script>',raw):page.add_script_tag(content=(root/'src'/script).resolve().read_text())
    page.on('dialog',lambda d:d.accept())
    for mode,guide_count in [('accordion',3),('gatefold',2)]:
        page.locator('#ribbon-tab-output').click();page.locator('#zine-studio-btn').click();page.locator('#zine-mode').select_option(mode)
        assert page.locator('#zine-pages').is_disabled();assert '69.85 × 215.9' in page.locator('#zine-new-summary').inner_text()
        page.locator('#zine-create').click();page.wait_for_function("!document.getElementById('zine-dialog').open")
        assert page.locator('.page-list-item').count()==4
        page.evaluate('saved=null');page.locator('#save-btn').click();page.wait_for_function('saved!==null');assert page.evaluate('saved.pages.map(p=>p.label)')==['Panel 1','Panel 2','Panel 3','Panel 4']
        page.locator('#zine-studio-btn').click();assert '25 sheets' in page.locator('#zine-run').inner_text();page.locator('#zine-guides').check();page.locator('#zine-export').click();page.wait_for_function('exports.length>0')
        result=page.evaluate('exports.pop()');assert (result['w'],result['h'])==(279.4,215.9);assert result['html'].count('class="zine-fold-guide"')==guide_count;assert re.findall(r'class="zine-panel" data-page="(\d+)"',result['html'])==list('1234')
        pdf_page=browser.new_page();pdf_page.set_content(result['html']);assert len(pdf_page.pdf(prefer_css_page_size=True))>1000;pdf_page.close();page.locator('#zine-close').click()
    assert not errors,errors
    print('PASS: accordion and gatefold templates, sheet order, print run, fold guides and PDF generation')
    browser.close()
