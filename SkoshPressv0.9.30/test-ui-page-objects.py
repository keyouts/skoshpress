from pathlib import Path
from playwright.sync_api import sync_playwright
import re
root=Path(__file__).resolve().parent
raw=(root/'src/index.html').read_text()
html=re.sub(r'<meta http-equiv="Content-Security-Policy"[^>]*>|<script[^>]*></script>|<link rel="stylesheet"[^>]*>','',raw)
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
    page=browser.new_page(viewport={'width':1530,'height':1000})
    page.set_default_timeout(6000)
    errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('dialog',lambda d:d.accept())
    page.set_content(html)
    page.add_style_tag(content=(root/'src/styles.css').read_text())
    page.add_script_tag(content='''window.saved=null;window.printed=null;window.skoshPressAPI={reportDirty:()=>{},setSpelling:async()=>{},checkRecovery:async()=>null,clearRecovery:async()=>true,snapshotRecovery:async()=>({saved:true}),saveProject:async doc=>{window.saved=JSON.parse(JSON.stringify(doc));return {path:'objects.skoshpress'}},openProject:async()=>({path:'objects.skoshpress',project:window.saved}),exportPdf:async html=>{window.printed=html;return {path:'proof.pdf'}}};''')
    for script in re.findall(r'<script defer src="([^"]+)"></script>',raw):
        page.add_script_tag(content=(root/'src'/script).resolve().read_text())
    page.evaluate("""()=>{const m=document.createElement('meta');m.httpEquiv='Content-Security-Policy';m.content="style-src 'self'; style-src-attr 'none'";document.head.append(m)}""")
    page.locator('#shape-btn').click()
    assert page.locator('.layer-item.selected').get_attribute('aria-label').startswith('Shape object:')
    page.locator('#shape-kind').select_option('ellipse')
    page.locator('#shape-fill').fill('#224466')
    page.locator('#swatch-name').fill('Ocean')
    page.locator('#swatch-add').click()
    page.locator('#swatch-edit-color').fill('#123456')
    page.locator('#swatch-update').click()
    assert page.locator('.frame-vector > div').evaluate('(e)=>getComputedStyle(e).backgroundColor')=='rgb(18, 52, 86)'
    page.locator('#object-style-name').fill('Round')
    page.locator('#object-style-add').click()
    page.locator('#table-btn').click()
    page.locator('#table-cell-0-0').evaluate('''(el,text)=>{const data=new DataTransfer();data.setData('text/plain',text);el.dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,bubbles:true,cancelable:true}));}''','Name\tYear\nExample\t1820')
    page.locator('#table-apply').click()
    assert page.locator('.layer-item.selected').get_attribute('aria-label').startswith('Table object:')
    assert 'frame-table-help' in page.locator('.frame.selected').get_attribute('aria-describedby').split()
    assert page.locator('.frame-table th').count()==2
    assert page.locator('.frame-table td').count()==2
    page.locator('#object-reading-order').fill('1');page.locator('#object-reading-order').press('Tab')
    page.locator('#tab-document').click()
    page.locator('#baseline-spacing').fill('4');page.locator('#baseline-spacing').press('Tab')
    assert page.locator('.baseline-grid').count()==1
    page.locator('#save-btn').click();page.wait_for_function('window.saved!==null')
    saved=page.evaluate('window.saved')
    assert saved['version']==5 and saved['paper']['baseline']==4
    assert any(f['type']=='table' and f['readingOrder']==1 for f in saved['pages'][0]['frames'])
    page.locator('#open-btn').click();page.wait_for_timeout(200)
    assert page.locator('.frame-vector').count()==1 and page.locator('.frame-table').count()==1
    page.locator('#ribbon-tab-output').click();page.locator('#pdf-btn').click();page.wait_for_function('window.printed!==null')
    assert '<th scope="col"' in page.evaluate('window.printed') and '#123456' in page.evaluate('window.printed')
    proof=browser.new_page();proof.set_content(page.evaluate('window.printed'));pdf=proof.pdf(print_background=True,prefer_css_page_size=True);assert pdf.startswith(b'%PDF-') and len(pdf)>1000;proof.close()
    assert not errors,errors
    print('PASS: shape appearance, linked swatch, shape style, semantic tables, reading order, baseline guides, save/reopen and print markup')
    browser.close()
