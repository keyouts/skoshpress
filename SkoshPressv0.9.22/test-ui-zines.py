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
    page.set_content(html);page.add_style_tag(content=(root/'src/styles.css').read_text());page.add_style_tag(content=(root/'src/interface.css').read_text())
    page.add_script_tag(content='''window.exports=[];window.saved=null;window.fixture={format:'skosh-press-1',version:5,name:'Mini-zine proof',paper:{preset:'custom',width:69.85,height:107.95,margin:7,columns:1,gutter:5},pages:Array.from({length:8},(_,i)=>({id:'p'+i,label:'Panel '+(i+1),frames:[{id:'f'+i,type:'text',label:'Panel label',html:'<p>PANEL '+(i+1)+'</p>',x:10,y:10,w:45,h:20,style:{font:'Georgia, serif',fontSize:14,leading:1.2}}]})),stories:{},fonts:[]};window.skoshPressAPI={reportDirty:()=>{},setSpelling:async()=>{},checkRecovery:async()=>null,clearRecovery:async()=>true,snapshotRecovery:async()=>({saved:true}),resetProjectPath:async()=>{},openProject:async()=>({path:'fixture.skoshpress',project:JSON.parse(JSON.stringify(fixture))}),saveProject:async doc=>{window.saved=JSON.parse(JSON.stringify(doc));return {path:'zine.skoshpress'}},exportPdf:async(html,w,h,booklet)=>{window.exports.push({html,w,h,booklet});return {path:'zine.pdf'}},listPrinterProfiles:async()=>[]};''')
    for script in re.findall(r'<script defer src="([^"]+)"></script>',raw):page.add_script_tag(content=(root/'src'/script).resolve().read_text())
    page.on('dialog',lambda d:d.accept())
    page.locator('#ribbon-tab-output').click();page.locator('#zine-studio-btn').focus();page.locator('#zine-studio-btn').press('Enter')
    assert page.get_by_role('dialog',name='ZINE STUDIO').is_visible()
    assert page.get_by_role('img',name='Mini-zine folding order').count()==1
    assert page.locator('#zine-pages').is_disabled() and page.locator('#zine-export').is_disabled()
    assert '69.85 × 107.95' in page.locator('#zine-new-summary').inner_text()
    page.locator('#zine-create').click();page.wait_for_function("!document.getElementById('zine-dialog').open")
    assert page.locator('.page-list-item').count()==8 and page.locator('#save-state').inner_text()=='Unsaved changes.'
    page.locator('#save-btn').click();page.wait_for_function('saved!==null')
    assert page.evaluate('saved.pages[0].label')=='Front cover' and page.evaluate('saved.pages[7].label')=='Back cover'
    assert page.evaluate('saved.paper.width')==69.85
    page.locator('#open-btn').click();page.wait_for_selector('.frame[data-frame=f0]')
    page.locator('#zine-studio-btn').click();page.locator('#zine-copies').fill('40')
    assert '40 sheets' in page.locator('#zine-run').inner_text()
    page.locator('#zine-export').click();page.wait_for_function('exports.length===1')
    page.locator('#zine-guides').check();page.locator('#zine-export').click();page.wait_for_function('exports.length===2')
    plain,proof=page.evaluate('exports')
    for item in (plain,proof):
        subprocess.run(['node','-e',"const h=require('node:fs').readFileSync(0,'utf8'),s=require('./lib/security');if(!s.safePrintMarkup(h)||!s.safeStandaloneHtml(h))process.exit(1)"],cwd=root,input=item['html'],text=True,check=True)
    assert (plain['w'],plain['h'])==(279.4,215.9) and not plain['booklet']
    assert plain['html'].count('class="zine-panel"')==8 and plain['html'].count('rotate(180deg)')==4
    assert 'zine-fold-guide' not in plain['html'] and proof['html'].count('class="zine-fold-guide"')==6
    assert re.findall(r'class="zine-panel" data-page="(\d+)"',plain['html'])==list('54326781')
    assert plain['html'].count('class="print-page"')==1
    pdf_page=browser.new_page();pdf_page.set_content(plain['html']);pdf_page.evaluate('document.fonts.ready')
    with tempfile.TemporaryDirectory() as tmp:
        pdf=Path(tmp)/'zine.pdf';pdf_page.pdf(path=str(pdf),prefer_css_page_size=True,print_background=True)
        if shutil.which('pdfinfo'):
            info=subprocess.check_output(['pdfinfo',str(pdf)],text=True)
            assert re.search(r'Pages:\s+1\b',info),info
            size=re.search(r'Page size:\s+([\d.]+) x ([\d.]+) pts',info)
            assert size and abs(float(size[1])-792)<2 and abs(float(size[2])-612)<2,info
        if shutil.which('pdftotext'):
            rendered=subprocess.check_output(['pdftotext',str(pdf),'-'],text=True)
            for i in range(1,9):assert f'PANEL {i}' in rendered,rendered
    pdf_page.close()
    print('PASS: mini-zine creation, keyboard access, exact sheet PDF, artwork, panel order, rotations and optional guides')
    page.locator('#zine-stock').select_option('a4');assert page.locator('#zine-export').is_disabled() and 'Page sizes' in page.locator('#zine-run').inner_text()
    page.locator('#zine-mode').select_option('saddle');page.locator('#zine-stock').select_option('letter');page.locator('#zine-pages').select_option('12');page.locator('#zine-create').click();page.wait_for_function("!document.getElementById('zine-dialog').open")
    assert page.locator('.page-list-item').count()==12
    page.locator('#sidebar-add-page').click();assert page.locator('.page-list-item').count()==13
    page.locator('#zine-studio-btn').click();assert 'Append 3' in page.locator('#zine-pad').inner_text();page.locator('#zine-pad').click();assert '16 pages' in page.locator('#zine-current-summary').inner_text()
    page.locator('#zine-close').press('Escape');assert not page.locator('#zine-dialog').evaluate('el=>el.open')
    page.locator('#ribbon-tab-edit').click();page.locator('#undo-btn').click();assert page.locator('.page-list-item').count()==13
    page.locator('#ribbon-tab-output').click();page.locator('#zine-studio-btn').click();page.locator('#zine-print').click();page.wait_for_selector('#print-lab-dialog[open]')
    assert page.locator('#lab-width').input_value()=='279.4' and page.locator('#lab-height').input_value()=='215.9'
    assert page.locator('#lab-copies').input_value()=='40' and page.locator('#lab-binding').input_value()=='saddle'
    assert page.locator('#lab-orientation').input_value()=='landscape' and page.locator('#lab-export-production').is_enabled()
    print('PASS: booklet creation, undoable padding, print-run handoff and mismatched sheet rejection')
    assert errors==[],errors
    browser.close()
