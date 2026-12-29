"""Check Armory text -> local desktop planner. Zero network, no system clipboard."""
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
base=root/'alice-desktop-build'
card=(root/'tmp'/'armory-copy.txt').read_text(encoding='utf8')
with sync_playwright() as pw:
    browser=pw.chromium.launch(channel="msedge",headless=True,args=['--disable-background-networking','--disable-sync','--disable-component-update'])
    page=browser.new_page(viewport={'width':1080,'height':810},reduced_motion='reduce')
    page.set_default_timeout(4000)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('request',lambda r: errors.append('network') if r.url.startswith(('http:','https:')) else None)
    page.goto((base/'build'/'page.html').as_uri())
    paste=lambda s: page.evaluate("""text=>{const ct=new DataTransfer();ct.setData('text/plain',text);
       document.dispatchEvent(new ClipboardEvent('paste',{clipboardData:ct,cancelable:true,bubbles:true}))}""",s)
    paste(card.replace('MAT1002、',''))
    assert page.is_hidden('#planner') and '完整' in page.inner_text('#toast')
    assert not page.locator('#cards .course').count()
    paste(card)
    assert page.is_visible('#planner')
    assert page.input_value('#qpTerm')=='2620' and page.input_value('#qpYear')=='2026' and page.input_value('#qpMajor')=='金融工程'
    assert '6 门' in page.inner_text('#qpTotal') and 'PED1203M' in page.inner_text('#qpOther')
    assert page.is_checked('#qpFriday') and page.is_checked('#qpEarly') and page.is_enabled('#qpGenerate')
    assert page.is_hidden('#qpNotice')
    page.screenshot(path=str(base/'qa'/'armory-import.png'),full_page=True)
    page.click('#qpBack')
    assert not page.locator('#cards .course').count()
    page.click('#paste')
    page.fill('#clip',card.replace('PED1203M','PED1202'))
    page.click('#dialogActions .primary')
    assert '使用 Alice 清单' in page.inner_text('#dialogTitle')
    page.click('#dialogActions .primary')
    assert 'PED1202' in page.inner_text('#qpOther') and 'PED1203M' not in page.inner_text('#qpOther')
    assert not errors, errors
    print('PASS Armory card -> real desktop planner, 6 codes, PE variant, cohort, term and preferences. Incomplete paste rejected. No SIS or network calls.')
    browser.close()
