from pathlib import Path
from playwright.sync_api import sync_playwright
import re

root = Path(__file__).resolve().parent
raw = (root / 'src/index.html').read_text()
html = re.sub(r'<meta http-equiv="Content-Security-Policy"[^>]*>|<script[^>]*></script>|<link rel="stylesheet"[^>]*>', '', raw)
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path='/usr/bin/chromium', headless=True, args=['--no-sandbox','--disable-dev-shm-usage'])
    page = browser.new_page(viewport={'width':1530,'height':960})
    page.set_default_timeout(6000)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.set_content(html)
    for path in re.findall(r'<link rel="stylesheet" href="([^"]+)"',raw):
        page.add_style_tag(content=(root/'src'/path).read_text())
    page.add_script_tag(content='window.skoshPressAPI={reportDirty:()=>{},setSpelling:async()=>{},onMenu:()=>{},checkRecovery:async()=>null,snapshotRecovery:async()=>({saved:true}),clearRecovery:async()=>true};')
    for script in re.findall(r'<script defer src="([^"]+)"></script>',raw):
        page.add_script_tag(content=(root/'src'/script).resolve().read_text())
    page.locator('.frame').filter(has_text='Start here.').first.focus()
    page.wait_for_selector('#typesetting-open')
    def gap(first,second):
        return page.evaluate('([a,b])=>document.querySelector(b).getBoundingClientRect().top-document.querySelector(a).getBoundingClientRect().bottom',[first,second])
    def sidebar_fits():
        return page.locator('.right-sidebar').evaluate('e=>e.scrollWidth<=e.clientWidth+1')
    def check_object():
        assert gap('#typesetting-open','#composition-open')>=9
        assert gap('#add-continuation','#reflow-btn')>=9
        assert sidebar_fits()
    check_object()
    page.locator('#quick-style-panel summary').click()
    assert page.locator('#quick-style-panel').evaluate('e=>e.open')
    assert page.locator('#quick-style-apply').evaluate('e=>getComputedStyle(e).marginTop')=='10px'
    page.locator('#quick-style-panel summary').press('Enter')
    assert not page.locator('#quick-style-panel').evaluate('e=>e.open')
    page.locator('#tab-document').click()
    assert gap('#parent-bulk-apply','#master-manage')>=9
    assert gap('#duplicate-page-btn','#delete-page-btn')>=9
    assert sidebar_fits()
    page.locator('#tab-fonts').click()
    assert gap('#font-studio-open','#font-import-btn')>=9
    page.locator('#project-more summary').click();page.locator('#settings-btn').click()
    page.locator('#settings-large-text').check()
    page.locator('#settings-reduced-motion').check()
    page.locator('#settings-close').click()
    page.locator('#tab-object').click();page.locator('#tab-object').focus();page.locator('#tab-object').press('ArrowDown')
    assert page.locator('.inspector-tabs').get_attribute('aria-orientation')=='vertical'
    assert page.locator('#tab-document').get_attribute('aria-selected')=='true'
    assert page.evaluate('document.activeElement.id')=='tab-document'
    assert page.locator('#tab-document').evaluate('e=>getComputedStyle(e).outlineStyle')=='solid'
    assert page.locator('.inspector-tabs').evaluate('e=>getComputedStyle(e).gridTemplateColumns.split(" ").length')==1
    assert page.locator('#page-width').evaluate('e=>getComputedStyle(e).fontSize')=='14px'
    assert page.locator('#page-width').evaluate('e=>e.getBoundingClientRect().top') < page.locator('#page-height').evaluate('e=>e.getBoundingClientRect().top')
    assert page.locator('#tab-document').evaluate('e=>getComputedStyle(e).transitionDuration')=='0s'
    assert sidebar_fits()
    page.set_viewport_size({'width':1100,'height':780})
    assert sidebar_fits()
    page.locator('#tab-object').click();check_object()
    page.locator('#project-more summary').click();page.locator('#theme-btn').click()
    assert page.locator('html').get_attribute('data-theme')=='dark'
    assert sidebar_fits()
    page.locator('#project-more summary').click();page.locator('#settings-btn').click()
    page.locator('#settings-large-text').uncheck();page.locator('#settings-reduced-motion').uncheck();page.locator('#settings-close').click()
    assert page.locator('.inspector-tabs').get_attribute('aria-orientation')=='horizontal'
    page.emulate_media(reduced_motion='reduce')
    page.locator('#tab-object').focus()
    assert page.locator('#tab-object').evaluate('e=>getComputedStyle(e).transitionDuration')=='0s'
    page.emulate_media(reduced_motion='no-preference')
    page.locator('#tab-object').press('Tab')
    assert not errors,errors
    print('PASS: inspector control spacing, compact and large text layouts, keyboard navigation, dark theme, and reduced motion')
    browser.close()
