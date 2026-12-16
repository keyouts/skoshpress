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
    assert page.locator('#table-cell-0-0').evaluate('(e)=>document.activeElement===e')
    page.locator('#table-cancel').click()
    assert page.locator('.frame-table').count()==0
    page.locator('#table-btn').click()
    page.locator('#table-cell-0-0').fill('Name')
    page.locator('#table-cell-0-0').press('Tab')
    assert page.locator('#table-cell-0-1').evaluate('(e)=>document.activeElement===e')
    page.keyboard.insert_text('Year')
    page.keyboard.press('Enter')
    assert page.locator('#table-cell-1-1').evaluate('(e)=>document.activeElement===e')
    page.keyboard.insert_text('1820')
    page.keyboard.press('Alt+ArrowLeft')
    page.keyboard.insert_text('Example')
    page.locator('#table-add-col').click()
    assert page.locator('#table-cell-1-1').evaluate('(e)=>document.activeElement===e')
    page.locator('#table-cell-0-1').fill('Place')
    page.locator('#table-cell-1-1').fill('Pennsylvania')
    page.locator('#table-add-row').click()
    assert page.locator('#table-cell-2-1').evaluate('(e)=>document.activeElement===e')
    page.locator('#table-cell-2-0').fill('Family')
    page.locator('#table-cell-2-1').click(modifiers=['Shift'])
    assert page.locator('#table-selection').inner_text().startswith('A3:B3')
    page.locator('#table-grid-merge').click()
    assert page.locator('#table-status').inner_text()=='Cells merged.'
    assert page.locator('#table-cell-2-0').locator('..').get_attribute('colspan')=='2'
    page.locator('#table-delete-col').click()
    assert 'Split intersecting' in page.locator('#table-status').inner_text()
    page.locator('#table-grid-split').click()
    assert page.locator('#table-cell-2-1').count()==1
    page.locator('#table-cell-2-0').focus()
    page.keyboard.press('Alt+Shift+ArrowRight')
    page.locator('#table-grid-merge').click()
    assert page.locator('#table-status').inner_text()=='Cells merged.'
    page.locator('#table-cell-1-2').evaluate("""(el,text)=>{const data=new DataTransfer();data.setData('text/plain',text);el.dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,bubbles:true,cancelable:true}));}""",'1820\tNotes\n1825\tMore')
    assert page.locator('#table-cell-2-3').input_value()=='More'
    page.locator('#table-cell-2-3').focus()
    page.locator('#table-delete-col').click()
    assert page.locator('#table-cell-2-3').count()==0
    page.locator('#table-apply').click()
    assert page.locator('.frame-table th').all_inner_texts()==['Name','Place','Year']
    assert page.locator('.frame-table td[colspan="2"]').inner_text()=='Family'
    page.locator('#table-edit').click()
    assert page.locator('#table-cell-1-2').input_value()=='1820'
    page.locator('#table-cell-1-2').fill('Discard this')
    page.locator('#table-dismiss').click()
    assert page.locator('.frame-table td').all_inner_texts()==['Example','Pennsylvania','1820','Family','1825']
    page.locator('#table-edit').click()
    page.locator('#table-cell-1-2').fill('1900')
    page.locator('#table-apply').click()
    assert '1900' in page.locator('.frame-table td').all_inner_texts()
    page.locator('#ribbon-tab-edit').click()
    page.locator('#undo-btn').click()
    assert '1820' in page.locator('.frame-table td').all_inner_texts()
    page.locator('#redo-btn').click()
    assert '1900' in page.locator('.frame-table td').all_inner_texts()
    page.locator('#save-btn').click();page.wait_for_function('window.saved!==null')
    saved=page.evaluate('window.saved')
    table=next(f for f in saved['pages'][0]['frames'] if f['type']=='table')
    assert table['rows']==[['Name','Place','Year'],['Example','Pennsylvania','1900'],['Family','','1825']]
    assert table['merges']==[{'row':2,'col':0,'rows':1,'cols':2}]
    page.locator('#open-btn').click();page.wait_for_timeout(300)
    assert page.locator('.frame-table td[colspan="2"]').inner_text()=='Family'
    page.locator('#ribbon-tab-output').click();page.locator('#pdf-btn').click();page.wait_for_function('window.printed!==null')
    assert '1900' in page.evaluate('window.printed') and 'colspan="2"' in page.evaluate('window.printed')
    assert not errors,errors
    print('PASS: direct cell editing, keyboard navigation, row and column editing, range selection, merging, clipboard paste, cancel, undo/redo, save/reopen and print')
    browser.close()
