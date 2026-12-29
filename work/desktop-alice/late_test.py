"""Late Add UI and My Class Schedule integration in Edge. Offline fixtures only."""
from pathlib import Path
import json,sys
from playwright.sync_api import sync_playwright
base=Path(__file__).resolve().parents[1]/'alice-desktop-build'
qa=base/'qa';qa.mkdir(exist_ok=True)
read=lambda p:p.read_text(encoding='utf-8')
domain='https://sis.cuhk.edu.cn'
listing=domain+'/psc/csprd/EMPLOYEE/HRMS/c/SA_LEARNER_SERVICES.SSR_SSENRL_LIST.GBL'
portal=listing.replace('/psc/','/psp/')
cart=listing.replace('SSR_SSENRL_LIST','SSR_SSENRL_CART')
term='<span class="SSSKEYTEXT">2026-27 Term 2 | Undergraduate | CUHK(SZ)</span>'
def group(i,name,state,section,nbr,lang='zh'):
 a=f'<table><tr><td>{name} - Test {i}</td></tr><tr><td>'
 headers=['状态','学分','成绩'] if lang=='zh' else ['Status','Units','Grade']
 a+='<table id="SSR_DUMMY_RECVW$scroll$'+str(i)+'"><tr>'+''.join('<th>'+s+'</th>' for s in headers)+f'</tr><tr><td>{state}</td><td>3.0</td><td>PRIVATE_GRADE</td></tr></table>'
 headers=['课程号码','区段','组件','讲师'] if lang=='zh' else ['Class Nbr','Section','Component','Instructor']
 a+='<table id="CLASS_MTG_VW$scroll$'+str(i)+'"><tr>'+''.join('<th>'+s+'</th>' for s in headers)+f'</tr><tr><td>{nbr}</td><td>{section}</td><td>LEC</td><td>PRIVATE_NAME</td></tr></table></td></tr></table>'
 return a
roster_html=term+group(0,'AAA 1001','已注册','L03',8010)+group(1,'BBB 1002','Wait Listed','L04',8102,'en')+group(2,'DDD 1004','已退选','L01',8402)
radios='<table>'+''.join('<tr><td><input name="SSR_DUMMY_RECV1$sels$0" type="radio" id="SSR_DUMMY_RECV1$sels$9$$'+str(i)+'"></td><td id="TERM_CAR$'+str(i)+'">2026-27 Term 2</td><td id="CAREER$'+str(i)+'">'+level+'</td></tr>' for i,level in enumerate(['TPG','Undergraduate']))+'</table><button id="DERIVED_SSS_SCT_SSR_PB_GO">Continue</button>'
plan='学期 2620\nAAA1001 L01\nBBB1002 L04\nCCC1003 L01 T04\nDDD1004 L01\nEEE1005 L01\nFFF1006 L02 P01'
desktop=(base/'build'/'page.html').as_uri()
bridge=r"""
(() => {
 const s=window.testLog={reads:0,actions:[],arms:[],validations:[],registered:0,fail:'',badRead:'',late:false,mode:'',saved:null}
 const all=[['AAA1001','L02','9102'],['BBB1002','L04','9104'],['CCC1003','L01','9105','T04'],['DDD1004','L01','9106'],['EEE1005','L01','9107'],['FFF1006','L02','9108','P01']]
 const enrolled=[{code:'AAA1001',section:'L02',status:'enrolled'},{code:'BBB1002',section:'L04',status:'Wait Listed'},{code:'DDD1004',section:'L01',status:'Dropped'}]
 const checked=new Set()
 let page='cart',rev=1,cb
 const cart=all.map(([code,section,nbr,component],i)=>({code,section,nbr,parts:[section,component].filter(Boolean).join(' '),linkedClasses:[],toggle:{key:'cart'+i,value:false}}))
 function scan(){
  let view={stamp:String(rev),type:page,term:'2620',career:'UG',controls:{},cart:[],codes:[],sections:[],numbers:[],identities:[],partial:false}
  if(page==='cart'){
    view.controls={validate:'validate',enroll:'enroll'}
    view.cart=cart.map((r,i)=>({...r,toggle:{key:'cart'+i,value:checked.has(i)}}))
  }
  if(page==='report')view.validation=cart.filter((r,i)=>checked.has(i)).map(r=>({code:r.code,state:r.code===s.fail?'bad':'ok',message:r.code===s.fail?'Enrollment Requisites are not met.':'OK to Add.'}))
  if(page==='final'||page==='done'){
   view.identities=cart.filter((r,i)=>checked.has(i)).map(r=>({...r,status:page==='done'?'Successfully enrolled':''}))
   if(page==='done')view.type='report'
   view.codes=view.identities.map(r=>r.code)
   view.controls.finish='finish'
  }
  return structuredClone(view)
 }
 function handle(m) {
   if(m.op==='ready')return {ready:true,late:s.late}
   if(m.op==='import')return {kind:'json',text:new TextDecoder().decode(Uint8Array.from(atob(m.data),c=>c.charCodeAt(0)))}
   if(m.op==='arm'){
     if(s.mode)throw Error('Concurrent operations')
     if(['prepare','register'].includes(m.mode)&&!m.consent)throw Error('Missing action consent')
     s.arms.push(m.mode);s.mode=m.mode;return true
   }
   if(m.op==='disarm'){s.mode='';return true}
   if(m.op==='save'){
     if(m.tag==='result')s.csv=m.content
     else s.saved=JSON.parse(m.content)
     return {saved:true}
   }
   if(m.op==='listOpen'){if(s.mode!=='roster')throw Error('unexpected roster');s.reads++;return true}
   if(m.op==='listScan'){
     if(s.badRead==='incomplete')return {type:'incomplete',message:'列表有未展开的课程'}
     if(s.badRead==='busy')return {type:'busy'}
     if(s.badRead==='login')return {type:'login'}
     if(s.badRead==='empty')return {type:'schedule',term:'2620',career:'UG',rows:[],complete:true,empty:true}
     const rows=enrolled.slice()
     if(s.changed||s.confirmNext){s.confirmNext=false;s.changed=true;rows.push({code:'CCC1003',section:s.registered?'L01':'L02',status:'Enrolled'})}
     return {type:'schedule',term:s.badRead==='term'?'2610':'2620',career:'UG',rows,complete:true}
   }
   if(m.op==='open'||m.op==='navigate'){page='cart';rev++;return true}
   if(m.op==='scan')return s.afterReadLogin?{type:'login'}:scan()
   if(m.op==='act'){
     if(s.mode==='roster'||m.stamp!==String(rev))throw Error('stale action')
     s.actions.push(m.key);rev++
     if(/^cart\d+$/.test(m.key)){const i=+m.key.slice(4);if(m.value)checked.add(i);else checked.delete(i)}
     else if(m.key==='validate'){s.validations.push(cart.filter((r,i)=>checked.has(i)).map(r=>r.code));page='report'}
     else if(m.key==='enroll'&&m.explicit&&['prepare','register'].includes(s.mode))page='final'
     else if(m.key==='finish'&&m.explicit&&s.mode==='register'){s.registered++;s.confirmNext=!s.lagging;page='done'}
     else throw Error('Unexpected click '+m.key)
     return {ok:true}
   }
   return true
 }
 window.chrome=window.chrome||{}
 window.chrome.webview={addEventListener:(event,listener)=>cb=listener,postMessage:m=>{
   try{const result=handle(m);queueMicrotask(()=>cb({data:{id:m.id,result}}))}
   catch(e){queueMicrotask(()=>cb({data:{id:m.id,error:e.message}}))}
 }}
})()
"""
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='msedge',headless=True,args=['--disable-background-networking','--disable-sync','--disable-component-update','--no-first-run'])
 c=b.new_context(service_workers='block',reduced_motion='reduce',viewport={'width':1150,'height':850})
 def route(event):
  url=event.request.url
  if url.startswith('file:'):event.continue_();return
  if url.split('?')[0] not in [listing,portal,cart]:event.abort();return
  body='<iframe name="TargetContent" id="ptifrmtgtframe" style="width:800px;height:640px" src="'+listing+'"></iframe>' if url==portal else roster_html
  event.fulfill(content_type='text/html;charset=utf-8',body='<!doctype html><meta charset="utf-8"><body>'+body+'</body>')
 c.route('**/*',route)
 p=c.new_page();err=[]
 p.on('pageerror',lambda e:err.append(str(e)))
 fn=read(base/'build'/'list.js')
 scan=lambda arg={}:p.evaluate('arg=>('+fn+')({op:"listScan",...arg})',arg)
 for url in (listing,portal):
  p.goto(url)
  r=scan()
  assert r['type']=='schedule' and r['term']=='2026-27 Term 2' and len(r['rows'])==3 and r['career']=='Undergraduate',r
  assert r['rows'][0]['code']=='AAA1001' and r['rows'][0]['section']=='L03' and r['rows'][1]['status']=='Wait Listed',r
  assert 'PRIVATE_' not in json.dumps(r)
  assert 'stale' in str(scan({'op':'listAct','key':'finish','stamp':''}))
 p.goto(cart)
 assert scan()['type']=='home'
 p.goto(listing)
 replace=lambda html:p.evaluate('s=>document.body.innerHTML=s',html)
 for html in [term,term+'<h1>Shopping Cart</h1>',roster_html.replace('CLASS_MTG_VW$scroll$2','nope'),roster_html+'<div>1-3 of 8</div>',roster_html+'<label><input type="checkbox">Show Waitlisted Classes</label>',roster_html+'<div>XXX 1234 - Hidden row</div>',roster_html+'<div role="dialog">Review</div>']:
  replace(html)
  assert scan()['type']=='incomplete',scan()
 replace(term+'<h2>You are not enrolled in any classes for this term</h2>')
 assert scan()['empty'] is True
 replace(roster_html+'<label><input type="checkbox">Show Dropped Classes</label>')
 assert scan()['type']=='incomplete'
 replace(roster_html+'<label><input type="checkbox">Show Dropped Classes</label><button id="DERIVED_SSS_SCL_SSR_FILTER" onclick="window.filtersRequested=true">Filter</button>')
 shown=scan()
 assert shown['type']=='listFilters'
 assert scan({'op':'listAct','key':'listFilters','stamp':'old'})['error']=='stale'
 assert not p.is_checked('input[type=checkbox]')
 assert scan({'op':'listAct','key':'listFilters','stamp':shown['stamp']})['ok']
 assert p.evaluate("filtersRequested") and scan()['type']=='schedule'
 assert scan({'op':'listAct','key':'listFilters','stamp':shown['stamp']})['error']=='stale'
 replace(roster_html+'<label><input type="checkbox">Show Dropped Classes</label><button id="DERIVED_X_FINISH">Filter</button>')
 assert scan()['type']=='incomplete'
 replace(radios)
 a=scan()
 assert a['type']=='listTerms' and len(a['terms'])==2,a
 assert scan({'op':'listAct','key':'listTerm1','stamp':a['stamp']})['ok']
 assert scan({'op':'listAct','key':'listGo','stamp':a['stamp']})['error']=='stale'
 a=scan()
 assert a['terms'][1]['checked'] and scan({'op':'listAct','key':'listGo','stamp':a['stamp']})['ok']
 assert not err,err
 p.close()
 print('PASS schedule page, term, frame, language, non-disclosure, empty, incomplete, filter, stale controls',flush=True)
 p=c.new_page();p.set_default_timeout(4800)
 p.on('pageerror',lambda e:err.append(str(e)))
 p.on('request',lambda r:err.append(r.url) if r.url.startswith('http') else None)
 p.add_init_script(script=bridge)
 p.goto(desktop)
 click=lambda s:p.locator(s).click()
 def snap(name):
  assert not err,err
  assert p.evaluate('document.body.scrollWidth<=innerWidth+1')
  issues=p.evaluate("""()=>[...document.querySelectorAll('#lateSpace button,#lateSpace .laBody,#lateSpace .laTop,#lateSpace .laRow,#lateSpace .laPanel,#lateSpace select,#lateSpace .laPlan')].filter(x=>x.clientWidth&&x.getBoundingClientRect().right>innerWidth+1).map(x=>x.id||x.className)""")
  assert not issues,issues
  p.screenshot(path=str(qa/('late-'+name+'.png')),full_page=True)
 def finish():
  p.wait_for_function("()=>!document.querySelector('#lateWork').getClientRects().length && !testLog.mode",timeout=16500)
  assert not err,err
 def load():
  click('#lateFirstPaste');p.fill('#clip',plan)
  click('#dialogActions .primary')
  assert not p.is_visible('#stop') and not p.evaluate('testLog.arms.length')
  assert p.input_value('#lateTerm')=='2620' and p.locator('.laRow').count()==6
 def checked():
  return p.evaluate("""()=>Array.from(document.querySelectorAll('input[data-la-pick]:checked'),x=>x.closest('article').dataset.laCode)""")
 def readlist():
  click('#lateRead');finish()
 def main():
  click('#lateOpen');snap('empty');load()
  readlist()
  assert checked()==['CCC1003','EEE1005','FFF1006'],(checked(),p.inner_text('#lateStatus'),err)
  assert '已选 L02' in p.inner_text('#lateRows')
  assert not p.is_visible('#lateConsent') and not p.is_disabled('#lateRun')
  snap('desktop')
  for width in [320,390,768,791,900,1150]:
   p.set_viewport_size({'width':width,'height':820})
   snap(str(width))
  click('[data-la-tab="other"]');assert p.locator('.laRow').count()==2
  click('[data-la-tab="all"]')
  click('[data-la-pick="3"]')
  assert 'DDD1004' in checked()
  click('[data-la-pick="3"]')
  click('[data-la-apply="5"]');assert '我的申请' in p.inner_text('#dialog')
  click('#dialogActions .primary')
  assert checked()==['CCC1003','EEE1005']
  click('#lateSave')
  saved=p.evaluate('testLog.saved')
  assert saved['pending']==['FFF1006'] and not any(k in saved for k in ['roster','consent','snapshot','mode','grades'])
  click('#lateSelect');assert checked()==[]
  click('#lateSelect');assert checked()==['CCC1003','EEE1005']
  p.select_option('#lateMode','register')
  assert p.is_disabled('#lateRun')
  click('#lateConsent');assert p.is_enabled('#lateRun')
  click('[data-la-pick="2"]');assert p.is_disabled('#lateRun') and not p.is_checked('#lateConsent')
  click('[data-la-pick="2"]')
  p.select_option('#lateMode','validate')
  p.evaluate('testLog.changed=true')
  click('#lateRun');finish()
  assert checked()==['EEE1005'] and not p.evaluate('testLog.actions.length')
  assert '状态变化' in p.inner_text('#lateStatus')
  p.evaluate('testLog.changed=false;testLog.fail="EEE1005"')
  readlist();click('#lateRun');finish()
  assert p.evaluate('testLog.validations')==[['CCC1003','EEE1005']],p.evaluate('testLog')
  assert '验证通过' in p.inner_text('#lateRows') and '未满足选课条件' in p.inner_text('#lateRows')
  assert not p.evaluate('testLog.registered')
  p.locator('#toast').wait_for(state='hidden',timeout=6500)
  snap('partial')
  assert p.locator('#lateStatus').bounding_box()['y']<760
  click('#lateReport')
  export=p.evaluate('testLog.csv')
  assert '已选讲课班' in export and 'L02' in export and '验证通过' in export and '未通过' in export
  assert len(export.splitlines())==7
  # If a register attempt fails validation, it never enters enrollment.
  p.select_option('#lateMode','register')
  click('#lateConsent');click('#lateRun');finish()
  assert p.evaluate('testLog.registered')==0 and 'enroll' not in p.evaluate('testLog.actions')
  assert p.is_enabled('#lateValid') and p.is_visible('#lateValid')
  assert p.input_value('#lateMode')=='validate' and not p.is_checked('#lateConsent')
  click('#lateValid');assert checked()==['CCC1003']
  p.select_option('#lateMode','register')
  assert p.is_disabled('#lateRun')
  click('#lateConsent');click('#lateRun');finish()
  assert p.evaluate('testLog.validations.at(-1)')==['CCC1003']
  assert p.evaluate('testLog.registered')==1 and p.is_disabled('#lateRun')
  assert '正式课表已确认本次补选的 1 门课' in p.inner_text('#lateStatus')
  assert p.inner_text('[data-la-tab="enrolled"] b')=='2'
  assert p.inner_text('[data-la-tab="missing"] b')=='1'
  assert p.evaluate("testLog.arms.slice(-3)")==['roster','register','roster']
  p.evaluate('testLog.changed=false')
  assert p.input_value('#lateMode')=='validate' and not p.is_checked('#lateConsent')
  print('PASS changes on re-read, subset, partial validation, consent reset, one simulated submission',flush=True)
  p.evaluate('testLog.badRead="term"');readlist()
  assert p.is_hidden('#lateActions') and '不一致' in p.inner_text('#lateStatus')
  p.evaluate('testLog.badRead="busy"');click('#lateRead');click('#lateStop');finish()
  assert '停止' in p.inner_text('#lateStatus')
  p.evaluate('testLog.badRead="incomplete"');readlist()
  assert p.is_hidden('#lateActions') and '未展开' in p.inner_text('#lateStatus')
  click('#latePaste')
  p.fill('#lateClip','购物车\nAAA1001 L01');click('#dialogActions .primary')
  assert '购物车' in p.inner_text('#dialogError')
  p.fill('#lateClip','AAA1001 L02\nBBB1002 候补\nDDD1004 已退选')
  click('#dialogActions .primary');click('#dialogActions .primary')
  assert p.is_visible('#dialog') and '核对' in p.inner_text('#dialogError')
  click('#lateFull');click('#dialogActions .primary')
  assert checked()==['CCC1003'] # retain the user's exclusion from Only Valid
  # A pasted roster is only a comparison. No write is allowed on an incomplete recheck.
  count=p.evaluate('testLog.actions.length')
  click('#lateRun');finish()
  assert p.is_hidden('#lateActions') and p.evaluate('testLog.actions.length')==count
  p.evaluate('testLog.badRead="empty"');readlist()
  assert p.is_visible('#lateConsent') and p.is_disabled('#lateRun')
  click('#lateConsent');assert p.is_enabled('#lateRun')
  p.evaluate('testLog.badRead=""')
  click('#lateRun');finish()
  assert p.evaluate('testLog.actions.length')==count and '状态变化' in p.inner_text('#lateStatus')
  assert not p.is_checked('#lateConsent')
  p.evaluate('testLog.badRead="login"')
  click('#lateRun');finish()
  assert p.is_hidden('#lateActions') and '登录' in p.inner_text('#lateStatus')
  assert p.evaluate('testLog.actions.length')==count
  p.evaluate('testLog.badRead="";testLog.afterReadLogin=true');readlist()
  click('#lateRun');finish()
  assert '登录状态' in p.inner_text('#lateStatus') and p.is_disabled('#lateRun')
  assert p.evaluate('testLog.actions.length')==count
  p.evaluate('testLog.afterReadLogin=false')
  print('PASS CSV, subset after failed checkout, manual recheck, empty, sign-in changes before or after recheck',flush=True)
  click('#lateBack')
  assert p.locator('#cards .course').count()==6 and p.is_hidden('#stop')
  expected=p.evaluate('testLog.arms.length')
  p.set_input_files('#file',{'name':'progress.json','mimeType':'application/json','buffer':json.dumps(saved).encode()})
  p.wait_for_selector('#lateSpace')
  assert p.is_hidden('#lateActions') and p.is_disabled('#lateRun')
  assert p.evaluate('testLog.arms.length')==expected
  p.evaluate('testLog.badRead=""');readlist()
  assert checked()==['CCC1003','EEE1005'] and '申请中' in p.inner_text('#lateRows')
  click('[data-la-apply="5"]');click('#dialogActions .primary')
  assert 'FFF1006' in checked()
  click('[data-la-edit="5"]');p.fill('#f_section','L03');click('#dialogActions .primary')
  assert p.is_hidden('#lateActions')
  # Look at the permission controls and stop at a confirmation page.
  click('[data-la-edit="5"]');p.fill('#f_section','L02');click('#dialogActions .primary')
  readlist()
  click('[data-la-pick="4"]')
  click('[data-la-pick="5"]')
  assert checked()==['CCC1003']
  p.select_option('#lateMode','prepare');click('#lateConsent')
  p.evaluate("document.querySelector('#lateRun').click();document.querySelector('#lateRun').click()");finish()
  assert p.evaluate('testLog.registered')==1 and p.is_disabled('#lateRun')
  assert '待确认' in p.inner_text('#lateRows')
  click('#lateBack')
  assert not p.is_visible('#stop') and p.evaluate('testLog.registered')==1
  print('PASS paste refusal, manual confirmation, stop, restore, pending, original plan, edit invalidation, six widths',flush=True)
  # Separate session with a delayed schedule update after successful registration.
  p.reload()
  click('#lateOpen');load();readlist()
  click('[data-la-pick="4"]');click('[data-la-pick="5"]')
  assert checked()==['CCC1003']
  p.evaluate('testLog.lagging=true')
  p.select_option('#lateMode','register');click('#lateConsent');click('#lateRun');finish()
  assert '暂未确认' in p.inner_text('#lateStatus') and p.is_disabled('#lateRun')
  assert p.evaluate("testLog.actions.filter(x=>x==='finish').length")==1
  print('PASS one readback after successful registration, no resend on delayed roster',flush=True)
 try:main()
 except Exception:
  print('UI errors:',err,p.evaluate('testLog'),p.inner_text('#lateStatus'),p.inner_text('#dialogError') if p.locator('#dialogError').count() else '',flush=True)
  p.screenshot(path=str(qa/'late-failed.png'),full_page=True)
  raise
 b.close()
