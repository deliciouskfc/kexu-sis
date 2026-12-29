"""UI functional and responsive acceptance checks for the compiled front end."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import json,sys
base=Path(__file__).resolve().parents[1]
target=(base/'build'/'page.html').as_uri()
qa=base/'qa';qa.mkdir(exist_ok=True)
with sync_playwright() as pl:
 browser=pl.chromium.launch(channel="msedge",headless=True,args=['--disable-background-networking','--disable-sync','--disable-component-update'])
 ctx=browser.new_context(viewport={'width':1152,'height':770},reduced_motion='reduce')
 page=ctx.new_page()
 errors=[];web=[]
 page.on('pageerror',lambda e: errors.append(str(e)))
 page.on('console',lambda e:errors.append(e.text[:230]) if e.type=='error' else None)
 page.on('request',lambda r:web.append(r.url) if r.url.startswith(('https:','http:')) else None)
 page.set_default_timeout(5500)
 page.goto(target)
 def snap(name):
  print(name,page.evaluate('()=>[innerWidth,innerHeight,document.body.scrollWidth,document.body.scrollHeight]'),flush=True)
  assert page.evaluate('document.body.scrollWidth <= window.innerWidth+1')
  page.screenshot(path=str(qa/(name+'.png')),full_page=True)
 snap('desktop')
 page.locator('#sample').click();snap('desktop-demo')
 page.locator('#run').click()
 try:page.wait_for_function("()=>document.querySelector('#run').textContent.includes('再演示')",timeout=10000)
 except:
  print(errors,[page.locator('#stage').inner_text()])
  raise
 snap('desktop-result')
 print('demo',page.locator('#stage').text_content(),page.locator('.chip').all_text_contents(),errors,flush=True)
 assert len(page.locator('.chip.good').all_text_contents())==4
 page.locator('#sample').click();page.locator('#paste').click()
 page.locator('#clip').fill('学期 2620\nCSC1001 L01 T02\nMAT1011H L03 (2214)')
 page.locator('#dialogActions .primary').click()
 assert page.locator('#stop').is_visible()
 page.locator('#stop').click();assert page.locator('#run').is_enabled()
 page.locator('.edit').first.click();page.locator('#f_section').fill('L02');page.locator('#dialogActions .primary').click()
 assert 'L02' in page.locator('.course').first.inner_text()
 page.locator('#addRow').click();page.locator('#f_code').fill('CSC1001');page.locator('#f_section').fill('L01');page.locator('#dialogActions .primary').click()
 snap('error');assert page.locator('#run').is_disabled()
 page.locator('.edit').last.click();page.locator('.remove').click()
 page.locator('#mode').select_option('register');assert page.locator('#run').is_disabled()
 page.locator('#consent').check();assert page.locator('#run').is_enabled()
 page.locator('#sample').click();page.locator('#sample').click()
 assert page.locator('#mode').input_value()=='validate'
 page.locator('#reset').click();page.locator('#dialogActions .primary').click()
 for w,h in [(900,700),(390,844),(320,632)]:
  page.set_viewport_size(dict(width=w,height=h));snap('empty-'+str(w));page.locator('#sample').click();snap('list-'+str(w));page.locator('#sample').click()
 page.set_viewport_size(dict(width=390,height=824));page.locator('#new').click();snap('mobile-form')
 page.locator('#f_nbr').fill('2214');page.locator('#dialogActions .primary').click()
 assert page.locator('#run').is_enabled()
 page.locator('#help').click();snap('mobile-guide');page.keyboard.press('Escape')
 page.locator('#sample').click();page.locator('#run').click();page.locator('#stop').click()
 page.wait_for_function("()=>document.getElementById('stop').hidden")
 assert '已停止' in page.locator('#stage').inner_text()
 assert not web,web
 assert not errors,errors
 print("UI OK",flush=True)
 browser.close()
