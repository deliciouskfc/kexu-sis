"""Optional local smoke test of the running Alice console, using its normal Web UI.
Captures only KeXu's controls. No launcher, configuration or SIS actions are submitted.
"""
from pathlib import Path
from playwright.sync_api import sync_playwright
from urllib.parse import urlparse
import sys
root = Path(__file__).resolve().parents[2]
out = root/'work'/'qa'/'workbench'
out.mkdir(exist_ok=True,parents=True)
port = int(sys.argv[1]) if len(sys.argv)>1 else 50100
origin = 'http://127.0.0.1:'+str(port)
with sync_playwright() as pw:
    browser=pw.chromium.launch(channel='msedge',headless=True,args=['--disable-background-networking','--disable-sync','--disable-component-update'])
    page=browser.new_page(viewport={'width':1280,'height':850},reduced_motion='reduce',color_scheme='dark',service_workers='block')
    page.set_default_timeout(6500)
    def check(route):
        req=route.request
        url=urlparse(req.url)
        if url.scheme!='http' or url.netloc!='127.0.0.1:'+str(port):return route.abort()
        if req.method=='GET' or (req.method=='POST' and url.path=='/__alice/stream-ticket'):
            return route.continue_()
        return route.abort()
    page.route('**/*',check)
    errors=[]
    page.on('pageerror',lambda _:errors.append('unexpected renderer error'))
    page.goto(origin+'/#kexu-sis',wait_until='domcontentloaded')
    entry=page.locator('.al-plugin-view .al-plugin-block').filter(has_text='课序工作台').first
    entry.wait_for()
    names=['打开工作台','快速排课','补选']
    assert entry.get_by_role('button').all_text_contents()==names
    assert page.url==origin+'/#kexu-sis'
    assert page.locator('[data-nav=kexu-sis]:visible').count()
    entry.screenshot(path=str(out/'launch.png'))
    for width in (1024,768,390,320,1280):
        page.set_viewport_size({'width':width,'height':850})
        page.wait_for_timeout(330)
        entry.wait_for()
        assert entry.evaluate("el=>[el,...el.querySelectorAll('.al-armory-item-acts')].every(x=>x.scrollWidth<=x.clientWidth+1)"),width
        if width==320:entry.screenshot(path=str(out/'launch320.png'))
    page.locator('[data-nav=armory]:visible').first.click()
    row=page.locator('.al-armory-row').filter(has_text='课序 · 港中深 SIS 排课助手')
    row.wait_for()
    assert '1.4.0' in row.inner_text()
    await_icon = row.locator('img').first.evaluate('el=>el.decode().then(()=>el.naturalWidth>0)')
    assert await_icon
    row.screenshot(path=str(out/'plugin.png'))
    row.get_by_role('button',name='详情',exact=True).click()
    drawer=page.locator('.al-armory-drawer[role=dialog]')
    form=drawer.locator('.al-cfg-form')
    form.wait_for()
    assert form.locator('input').count()==5
    inside=drawer.locator('.al-plugin-block').filter(has_text='课序工作台').filter(has=page.get_by_role('button',name='打开工作台',exact=True)).first
    assert inside.get_by_role('button').all_text_contents()==names
    inside.scroll_into_view_if_needed()
    page.wait_for_timeout(250)
    page.screenshot(path=str(out/'detail.png'),clip=inside.bounding_box())
    drawer.get_by_role('button',name='关闭详情',exact=True).click()
    page.keyboard.press('Control+k')
    page.locator('.al-palette-in').fill('课序')
    for name in [*names[:2],'Late Add 补选']:page.locator('.al-palette-item').filter(has_text='课序 · '+name).first.wait_for()
    assert not errors,errors
    browser.close()
    print('PASS live Alice deep link, three buttons in tab and details, icon, config and shortcuts. No school or workspace actions.')
