from pathlib import Path
from playwright.sync_api import sync_playwright
import re, subprocess
root=Path(__file__).resolve().parent
raw=(root/'src/index.html').read_text()
html=re.sub(r'<meta http-equiv="Content-Security-Policy"[^>]*>|<script[^>]*></script>|<link rel="stylesheet"[^>]*>','',raw)
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
    page=browser.new_page(viewport={'width':1530,'height':1000})
    page.set_default_timeout(10000)
    errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('dialog',lambda d:d.accept())
    page.set_content(html);page.add_style_tag(content=(root/'src/styles.css').read_text())
    page.add_script_tag(content='''window.saved=null;window.printed=null;window.bookSource='<h1>Chapter One</h1><p>First passage <sup>[1]</sup> with a source.</p><h1>Chapter Two</h1><p>'+('Second chapter with rich text and spaces. '.repeat(65))+'</p>';const style={font:'Georgia, serif',fontSize:11,leading:1.45};window.fixture={format:'skosh-press-1',version:4,name:'Book proof',paper:{preset:'a5',width:148,height:210,margin:12},pages:[{id:'p1',frames:[{id:'body',type:'text',label:'Manuscript',storyId:'s',html:'<p>First passage</p>',x:12,y:12,w:124,h:120,style},{id:'picture',type:'image',artMask:'ellipse',label:'Artwork',x:12,y:20,w:30,h:40,src:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aV1sAAAAASUVORK5CYII='}]}],stories:{s:{id:'s',name:'Book',html:window.bookSource,style,geometry:{x:12,y:12,w:124,h:120}}},fonts:[]};window.skoshPressAPI={reportDirty:()=>{},setSpelling:async()=>{},checkRecovery:async()=>null,clearRecovery:async()=>true,snapshotRecovery:async()=>({saved:true}),openProject:async()=>({path:'book.skoshpress',project:JSON.parse(JSON.stringify(window.saved||window.fixture))}),saveProject:async doc=>{window.saved=JSON.parse(JSON.stringify(doc));return {path:'book.skoshpress'}},exportPdf:async html=>{window.printed=html;return {path:'proof.pdf'}}};''')
    for script in re.findall(r'<script defer src="([^"]+)"></script>',raw):page.add_script_tag(content=(root/'src'/script).resolve().read_text())
    page.evaluate('''() => {
      const c=document.createElement('canvas');c.width=c.height=300;
      const ctx=c.getContext('2d'),g=ctx.createLinearGradient(0,0,300,180);
      g.addColorStop(0,'#172560');g.addColorStop(.5,'#ab2756');g.addColorStop(1,'#de821b');
      ctx.fillStyle=g;ctx.fillRect(0,0,300,300);
      window.sourceImage=c.toDataURL();
      skoshPressAPI.importImage=async()=>({src:sourceImage});
      fixture.pages[0].frames.length=1;
      bookSource=fixture.stories.s.html='<h1>The Quiet Hours</h1><p><em>Even</em> the last train had gone. The two men stood on the empty platform as the station clock struck twelve, each waiting for the other to speak. A single light shone behind the ticket window.</p><h1>Northbound</h1><p>“Ángel,” he said. '+('The station clock had stopped, and the night seemed endless. '.repeat(90))+'</p>';
    }''')
    page.locator('#open-btn').click()
    page.locator('#layers-list [data-frame=body]').click()
    page.locator('.paper [data-frame=body]').press('Enter')
    page.locator('#story-chapters').check()
    page.locator('#chapter-open').click()
    assert page.locator('#chapter-position').inner_text()=='1 / 2'
    for mode in ['ink','box','reverse','none']:
        page.locator('#chapter-initial').select_option(mode)
        assert page.locator('#chapter-preview .chapter-initial').count()==int(mode!='none')
    for mode in ['banner','modern','classic']:
        page.locator('#chapter-heading').select_option(mode)
        assert page.locator('#chapter-preview h1').inner_text().lower().strip()=='the quiet hours'
    page.locator('#chapter-next').click()
    page.locator('#chapter-image').click()
    page.wait_for_selector('#chapter-preview img')
    assert page.locator('#chapter-preview .chapter-initial').text_content()=='Á'
    page.locator('#chapter-previous').click()
    page.locator('#chapter-use').click()
    page.locator('#story-save').click()
    page.wait_for_selector('.paper .chapter-initial img')
    page.locator('#save-btn').click()
    page.wait_for_function('saved!==null')
    assert page.evaluate('saved.stories.s.html===bookSource && !JSON.stringify(saved).includes(sourceImage)')
    assert page.evaluate('saved.pages.length>2 && saved.pages.every(p=>!p.frames[0].html.includes("chapter-initial"))')
    subprocess.run(['node','-e',"require('./lib/projects').validateProject(JSON.parse(require('node:fs').readFileSync(0,'utf8')))"],input=page.evaluate('JSON.stringify(saved)'),text=True,cwd=root,check=True)
    page.locator('#open-btn').click()
    page.wait_for_selector('.paper .chapter-initial img')
    page.locator('#ribbon-tab-output').click()
    page.locator('#pdf-btn').click()
    page.wait_for_function('printed!==null')
    markup=page.evaluate('printed')
    assert markup.count('class="chapter-initial"')==2 and markup.count('class="chapter-heading"')==2
    subprocess.run(['node','-e',"const s=require('./lib/security'),h=require('node:fs').readFileSync(0,'utf8');if(!s.safeStandaloneHtml(h)||!s.safePrintMarkup(h))process.exit(1)"],input=markup,text=True,cwd=root,check=True)
    proof=browser.new_page()
    proof.set_content(markup)
    assert proof.locator('.chapter-initial img').evaluate_all('items=>items.every(el=>el.naturalWidth===240)')
    assert proof.locator('.chapter-punctuation').text_content()=='“'
    assert proof.locator('.chapter-punctuation').bounding_box()['x']<proof.locator('.chapter-initial').nth(1).bounding_box()['x']
    assert proof.locator('.chapter-initial').nth(1).evaluate("el=>el.closest('p').textContent.startsWith('“Ángel,”')")
    assert len(proof.pdf(prefer_css_page_size=True,print_background=True))>1000
    proof.close()
    page.locator('#layers-list [data-frame=body]').click()
    page.locator('.paper [data-frame=body]').press('Enter')
    page.locator('#chapter-open').click()
    page.locator('#chapter-remove').click()
    page.locator('#story-save').click()
    assert page.locator('.paper .chapter-initial').count()==0
    page.locator('#ribbon-tab-edit').click()
    page.locator('#undo-btn').click()
    page.wait_for_selector('.paper .chapter-initial')
    assert not errors,errors
    print('PASS: chapter preview, photo lettering, reflow, save, reopen, export, remove and undo')
    browser.close()
