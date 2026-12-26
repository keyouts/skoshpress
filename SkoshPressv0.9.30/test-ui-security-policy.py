from pathlib import Path
from playwright.sync_api import sync_playwright
import json, subprocess

root = Path(__file__).resolve().parent
policies = json.loads(subprocess.check_output(['node','-e',"const s=require('./lib/security');console.log(JSON.stringify([s.APP_CSP,s.STANDALONE_CSP]))"],cwd=root,text=True))
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
    for policy in policies:
        page=browser.new_page();requests=[]
        page.route('**/*',lambda route:(requests.append(route.request.url),route.abort()))
        page.set_content(f'<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="{policy}"></head><body><p>Proof</p></body></html>')
        page.evaluate("""()=>{window.violations=[];document.addEventListener('securitypolicyviolation',e=>violations.push(e.violatedDirective));const s=document.createElement('script');s.textContent='window.inlineRan=true';document.head.append(s);const img=document.createElement('img');img.src='https://outside.invalid/pixel.png';document.body.append(img)}""")
        page.wait_for_function("violations.includes('script-src-elem') && violations.includes('img-src')",timeout=5000)
        assert not page.evaluate('window.inlineRan===true')
        assert not requests,requests
        page.close()
    print('PASS: editor and standalone content policies block inline execution and remote images')
    browser.close()
