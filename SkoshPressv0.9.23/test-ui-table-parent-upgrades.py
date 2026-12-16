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
    page.locator('#table-btn').click()
    page.locator('#table-cell-0-0').evaluate('''(el,text)=>{const data=new DataTransfer();data.setData('text/plain',text);el.dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,bubbles:true,cancelable:true}));}''','Name\tYear\tPlace\nFamily\t\t\n\t\t')
    page.locator('#table-apply').click()
    page.locator('#table-merge-edit').click()
    page.locator('#merge-row').fill('2')
    page.locator('#merge-rows').fill('2')
    page.locator('#table-merge-add').click()
    assert page.locator('#table-merge-status').inner_text()=='Cells merged.'
    assert page.locator('.frame-table td[rowspan="2"][colspan="2"]').inner_text()=='Family'
    page.locator('#table-merge-remove').click()
    assert page.locator('.frame-table td').count()==6
    page.locator('#table-merge-add').click()
    page.locator('#table-merge-close').click()
    page.locator('#table-inspector summary').click()
    page.locator('#table-header-color').fill('#123456')
    page.locator('#table-banded').check()
    page.locator('#table-alternate-color').fill('#abcdef')
    assert page.locator('.frame-table th').first.evaluate('(e)=>getComputedStyle(e).backgroundColor')=='rgb(18, 52, 86)'
    page.locator('#sidebar-add-page').click();page.locator('#sidebar-add-page').click()
    page.locator('#tab-document').click();page.locator('#master-manage').click()
    page.locator('#master-name').fill('Running rule');page.locator('#parent-add-decoration').click()
    page.locator('#parent-decoration-color-0').fill('#225588')
    page.locator('#master-save').click();page.locator('#master-close').click()
    assert page.locator('.paper .parent-decoration').count()==1
    page.locator('#parent-bulk-select').select_option(label='Running rule')
    page.locator('#parent-scope').select_option('odd');page.locator('#parent-bulk-apply').click()
    page.locator('#save-btn').click();page.wait_for_function('window.saved!==null')
    saved=page.evaluate('window.saved')
    assert saved['pages'][0]['masterId']==saved['pages'][2]['masterId'] and not saved['pages'][1].get('masterId')
    assert saved['masters'][0]['decorations'][0]['color']=='#225588'
    assert next(f for f in saved['pages'][0]['frames'] if f['type']=='table')['merges']==[{'row':1,'col':0,'rows':2,'cols':2}]
    page.locator('#open-btn').click();page.wait_for_timeout(300)
    assert page.locator('.frame-table td[rowspan="2"][colspan="2"]').count()==1
    assert page.locator('.paper .parent-decoration').count()==1
    page.locator('#ribbon-tab-output').click();page.locator('#pdf-btn').click();page.wait_for_function('window.printed!==null')
    markup=page.evaluate('window.printed')
    assert markup.count('class="print-parent-decoration"')==2 and 'rowspan="2" colspan="2"' in markup
    proof=browser.new_page();proof.set_content(markup);pdf=proof.pdf(print_background=True,prefer_css_page_size=True);assert pdf.startswith(b'%PDF-') and len(pdf)>1000;proof.close()
    assert not errors,errors
    print('PASS: table merging and splitting, table colors, parent decorations, bulk assignments, save/reopen and print')
    browser.close()
