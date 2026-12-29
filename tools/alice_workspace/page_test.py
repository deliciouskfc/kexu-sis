"""Offline Edge GUI regression for the desktop extension. No SIS or Alice profile."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import json

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT/'work/alice-desktop-build/qa/page'
OUT.mkdir(exist_ok=True,parents=True)
ui = (ROOT/'work/alice-desktop-build/build/page.html').as_uri()
bridge = r"""
(() => {
 const port = new EventTarget(), calls=window.calls=[]
 const send = window.deliver = data => port.dispatchEvent(new MessageEvent('message',{data}))
 const state = window.seed = {major:'金融工程',year:2026,term:'2620',filters:{early:true,days:[4]},codes:[]}
 port.postMessage = x=>{
   calls.push(x)
   let result=true
   if(x.op==='ready')result={page:{seq:1,screen:'home',available:true,docked:true,state}}
   else if(x.op==='pageMode')result={available:true,docked:x.action!=='float'}
   else if(x.op!=='pageReady'&&x.op!=='writerStatus'){throw Error('Unexpected host request '+x.op)}
   queueMicrotask(()=>send({id:x.id,result}))
 }
 window.chrome=window.chrome||{}
 window.chrome.webview=port
})()
"""
with sync_playwright() as pw:
    b=pw.chromium.launch(channel='msedge',headless=True,args=['--disable-background-networking','--disable-component-update','--disable-sync'])
    p=b.new_page(viewport={'width':1152,'height':810},reduced_motion='reduce',service_workers='block')
    p.set_default_timeout(4500)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('request',lambda r:errors.append('network') if r.url.startswith(('http:','https:')) else None)
    p.add_init_script(bridge)
    p.goto(ui)
    p.wait_for_function("calls.some(x=>x.op==='pageReady')")
    def visit(num,screen,**patch):
        p.evaluate("""([seq,screen,patch])=>deliver({signal:'pageOpen', page:{seq,screen,available:true,docked:true,state:{...seed,...patch}}})""",[num,screen,patch])
        p.wait_for_function("calls.some(x=>x.op==='pageReady'&&x.seq==%s)" % num)
    def widths(name, capture):
        for w in (1152,1363,970,960,820,790,768,660,556,540,428,390,360,320):
            p.set_viewport_size({'width':w,'height':810})
            p.evaluate('document.fonts.ready')
            bad=p.evaluate("""()=>{const a = Array.from(document.querySelectorAll('.top,.nav,.brand,nav,#alicePageTools,.heading,.actions')).filter(el=>el.clientWidth&&el.scrollWidth>el.clientWidth+2).map(el=>el.className+' '+el.id);if(document.body.scrollWidth>innerWidth+1)a.push('body');return a}""")
            assert not bad, (name,w,bad)
            if w in capture: p.screenshot(path=str(OUT/(name+'-'+str(w)+'.png')),full_page=True)
        p.set_viewport_size({'width':1152,'height':810})
    assert p.is_visible('#aliceBack') and p.is_visible('#intake')
    widths('home', [1152,1363,390,320])
    p.click('#aliceWindow')
    assert p.inner_text('#aliceWindow')=='贴回 Alice'
    p.click('#aliceWindow')
    p.click('#quickPlan')
    assert p.is_visible('#planner') and p.is_checked('#qpEarly') and p.is_checked('#qpFriday')
    assert p.input_value('#qpMajor')=='金融工程' and p.input_value('#qpTerm')=='2620'
    widths('planner', [1152,390])
    p.fill('#qpMajor','自定义专业')
    p.click('#aliceBack')
    visit(2,'home')
    assert p.input_value('#qpMajor')=='自定义专业' and p.is_visible('#planner')
    visit(3,'planner', codes=['MAT1002','PED1203M'])
    assert p.is_visible('#dialog') and '新的 Alice' in p.inner_text('#dialogTitle')
    p.click('#dialogActions .primary')
    assert 'MAT1002' in p.inner_text('#qpOther') and p.is_enabled('#qpGenerate')
    visit(4,'late')
    assert p.is_hidden('#planner') and p.is_visible('#lateSpace') and p.input_value('#lateMode')=='validate'
    widths('late', [1152,390])
    p.click('#lateBack')
    p.evaluate("""() => {const dt = new DataTransfer();dt.setData('text/plain','学期 2620\\nAAA1001 L01'); document.dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,cancelable:true,bubbles:true}))}""")
    assert p.is_visible('#stop')
    p.click('#aliceBack')
    assert p.is_hidden('#stop')
    visit(5,'home')
    assert p.is_visible('#loaded') and 'AAA1001' in p.inner_text('#cards')
    p.select_option('#mode','register')
    p.check('#consent')
    p.click('#aliceBack')
    visit(6,'home')
    assert p.input_value('#mode')=='validate' and not p.is_checked('#consent')
    p.wait_for_timeout(6300)
    assert p.evaluate("calls.every(x=>['ready','pageReady','pageMode','writerStatus'].includes(x.op))")
    assert p.is_hidden('#stop') and not errors,errors
    assert p.evaluate("""() => [{codes:['AAA1001','AAA1001']},{codes:['xxx']},{major:'<invalid>'},{term:'2650'},{codes:['MAT1002'],incomplete:true},{filters:{path:'x'}}].every(bad=>{try{AliceKeXu.pageSettings({...seed,...bad});return false}catch{return true}})""")
    p.evaluate("deliver({signal:'pageMode',available:false})")
    assert p.is_hidden('#alicePageTools')
    b.close()
    print('PASS 14 widths x 3 pages, task switching, preferences and draft resume, consent reset, countdown cancellation, invalid data and zero SIS calls.')
