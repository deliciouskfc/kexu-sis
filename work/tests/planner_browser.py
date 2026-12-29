"""Full local planner flow through embedded PDF.js, stub Registry and synthetic SIS times."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import base64,json,time
w=Path(__file__).resolve().parents[1]
# Single-page PDFs built from original test content. No external fonts or network.
def pdf(lines):
 stream=''.join('BT /F 11 Tf %d %d Td (%s) Tj ET\n'%(x,y,s) for x,y,s in lines)
 objs=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Count 1 /Kids [3 0 R] >>',
       '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F 4 0 R >> >> /Contents 5 0 R >>',
       '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
       '<< /Length '+str(len(stream))+' >>\nstream\n'+stream+'endstream']
 content='%PDF-1.5\n';offsets=[]
 for i,obj in enumerate(objs,1):
  offsets.append(len(content));content+=f'{i} 0 obj\n{obj}\nendobj\n'
 pos=len(content)
 content+='xref\n0 6\n0000000000 65535 f \n'+''.join('%010d 00000 n \n'%x for x in offsets)
 content+='trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+str(pos)+'\n%%EOF'
 return base64.b64encode(content.encode('ascii')).decode()
major=pdf([(60,760,'Major Programme Requirement of Test'),(60,741,'Recommended Course Pattern'),(480,741,'Units'),
 (60,720,'1st term'),(60,698,'School Package: SCI1001'),(60,674,'2nd term'),
 (60,650,'School Package: SCI1002, ART2001 or 2002'),(60,620,'Total')])
sport=pdf([(60,751,'Jump'),(226,751,'PED1101'),(336,751,'PED1201'),
 (60,725,'Run'),(226,725,'PED1102'),(336,725,'PED1202')])
rows={'SCI1002':['MoWe 10:30 - 11:50','Fr 08:30 - 09:50','MoWe 10:30 - 11:50','Fr 08:30 - 09:50'],'ART2001':['Tu 14:00 - 15:30','Th 10:30 - 11:50'],
 'ART2002':['Fr 12:00 - 13:00'],'PED1201':['We 15:30 - 17:20'],'PED1202':['Tu 08:30 - 10:20']}
faculty={'SCI1002':['叶青','林知夏','林知夏','Staff'],'ART2001':['Hu, Meng\n李岚','Hu, Meng'],'PED1201':['TBA']}
journal=[];saved=[];errors=[];web=[]
def bridge(d):
 op=d['op'];journal.append(op)
 if op=='ready':return {}
 if op=='registry':
  u=d['url']
  if u.endswith('/page/22'):html='<h2 class="list-body-title">主修课程规定</h2><h3>研究学院</h3><a href="/page/62">金融工程</a><div class="list-body-title">下一项</div>'
  elif '/page/' in u:
   id=u.rsplit('/',1)[-1]
   html=f'<div class="list-content"><span class="list-title">适用于2026至27及以后入学学生</span><a href="/sites/default/files/2026-01/{id}.pdf">Test</a></div>'
  else:html=major if u.endswith('/62.pdf') else sport
  return dict(data=html,at='2026-01-01 00:00')
 if op=='pdfReader':return {k:(w/'deps'/('pdf'+v+'.min.mjs')).read_text(encoding='utf8') for k,v in [('main',''),('worker','.worker')]}
 if op=='timeCache':
  c=d['code']
  if c=='MIX1201':
   def component(s,n,k,t,name):
    return dict(code=c,section=s,nbr=str(n),status='Open',kind=k,selectable=True,meetings=[dict(time=t,room='Room 2',teacher=name)])
   a=[component(f'L0{i}',6100+i,'LEC','Mo 13:30 - 14:20',name) for i,name in enumerate(['孟晴','萧云','张千','许可','陈然','吴月','Sun, An'],1)]
   a.extend([component('T01',6201,'TUT','We 13:30 - 14:20','叶文'),component('T02',6202,'TUT','We 13:30 - 14:20','柳阳'),
             component('B01',6301,'LAB','Th 15:30 - 16:20','林静'),component('B02',6302,'LAB','Th 15:30 - 16:20','莫雪')])
   now=int(time.time()*1000)
   links={x['nbr']:dict(tut=['6202'] if x['section']=='L07' else ['6201'],lab=['6301','6302'],source='SIS',at=now) for x in a[:7]}
   return json.dumps(dict(v=2,term=d['term'],at=now,code=c,rows=a,links=links))
  if c not in rows:return None
  a=[dict(code=c,section='L0'+str(j+1),status='Open',kind='LEC',nbr=str(list(rows).index(c)*1000+301+j),selectable=True,meetings=[dict(time=s,room='Room 1',teacher=faculty.get(c,['']*len(rows[c]))[j])]) for j,s in enumerate(rows[c])]
  return json.dumps(dict(v=2,term=d['term'],at=int(time.time()*1000),code=c,rows=a,links={}))
 if op=='save':
  saved.append(json.loads(d['content']));return {'saved':True}
 raise ValueError('Unexpected operation '+op)
with sync_playwright() as play:
 b=play.chromium.launch(channel="msedge",headless=True,args=['--disable-background-networking','--disable-sync','--disable-component-update'])
 p=b.new_page(viewport=dict(width=1150,height=790),reduced_motion='reduce')
 p.set_default_timeout(10000)
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.on('request',lambda r:web.append(r.url) if r.url.startswith(('http:','https:')) else None)
 p.expose_function('mockCall',bridge)
 p.add_init_script("""let listener;window.chrome.webview={addEventListener(k,f){listener=f},async postMessage(m){
 try{const result=await mockCall(m);listener({data:{id:m.id,result}})}catch(e){listener({data:{id:m.id,error:e.message}})}}};""")
 p.goto((w/'build'/'page.html').as_uri())
 click=lambda s:p.locator(s).first.click()
 read=lambda s:p.locator(s).first.inner_text()
 def wait():p.wait_for_function("()=>document.getElementById('qpNotice').hidden")
 try:
  p.select_option('#term','2620')
  click('#quickPlan');wait()
  assert 'SCI1002' in read('#qpCurriculum') and '2 门' in read('#qpTotal')
  click('#qpEarly');click('#qpFriday')
  assert p.locator('[data-day="4"]').get_attribute('aria-pressed')=='true'
  click('#qpSport');p.select_option('#qpLastSport','PED1202')
  assert p.locator('[data-sport="PED1202"]').is_disabled()
  click('[data-sport="PED1201"]');click('#dialogActions .primary')
  click('#qpBlock');p.fill('#qpTo','11:00');click('#dialogActions .primary')
  assert '结束时间' in read('#dialogError')
  p.fill('#qpTo','13:00');click('#dialogActions .primary')
  p.locator('[data-alt]').select_option('ART2002');click('#qpGenerate');wait()
  assert 'ART2002' in read('#qpFailure') and '周五' in read('#qpFailure')
  click('#qpSuggest0');wait()
  assert p.is_visible('#qpResults') and not p.locator('[data-column="4"] button').count()
  assert p.locator('#qpPlans button').count()==4
  assert '叶青' in read('#qpClasses') and 'Hu, Meng' in read('#qpClasses')
  click('[data-which="1"]');assert 'SCI1002' in read('#qpCompare') and '叶青 → 林知夏' in read('#qpCompare')
  click('#qpSave');p.wait_for_function("()=>!document.querySelector('#toast').hidden")
  assert len(saved[0]['items'])==3 and not any(i['wait'] for i in saved[0]['items'])
  assert all('teacher' not in item for item in saved[0]['items'])
  click('#qpClasses [data-lock=SCI1002]')
  assert p.locator('[data-teacher=main]').count()==3
  assert not p.locator('[data-teacher=main]').filter(has_text='Staff').count()
  assert p.input_value('#qpLmain')==''
  p.select_option('#qpLmain','L01')
  p.locator('[data-teacher=main]').filter(has_text='林知夏').click()
  assert p.input_value('#qpLmain')==''
  assert '原固定班次' in read('#qpLockInfo')
  assert 'L01' not in read('#qpLmain') and 'L03' in read('#qpLmain') and 'L02' in read('#qpLmain')
  assert '早课' in read('#qpMeetmain')
  p.select_option('#qpLmain','L02')
  click('#dialogActions .primary');assert '老师' in read('#dialogError')
  p.select_option('#qpLmain','')
  for width in [1150,920,680,390,320]:
   p.set_viewport_size(dict(width=width,height=820))
   assert p.evaluate('document.body.scrollWidth<=innerWidth+1 && dialogBody.scrollWidth<=dialogBody.clientWidth+1')
   assert p.is_visible('#dialogActions .primary')
   if width in [1150,390,320]:p.screenshot(path=str(w/'qa'/f'teacher-{width}.png'),full_page=False)
  click('#dialogActions .primary');wait()
  assert p.locator('#qpPlans button').count()==2 and '林知夏' in read('#qpClasses') and 'L03' in read('#qpClasses')
  assert '1 门已选老师' in read('#qpResultHead')
  assert not p.locator('[data-column="4"] button').count()
  click('#qpSave')
  p.wait_for_function('()=>!document.querySelector("#toast").hidden')
  assert next(i for i in saved[-1]['items'] if i['code']=='SCI1002')['teacher']=='林知夏'
  assert not any('teacher' in i for i in saved[-1]['items'] if i['code']!='SCI1002')
  click('#qpClasses [data-lock=SCI1002]')
  assert p.locator('[data-teacher=main][aria-pressed=true]').inner_text().startswith('林知夏')
  click('#qpFreeCourse');assert p.locator('#qpLmain option').count()==5
  click('#dialogActions .primary');wait()
  assert p.locator('#qpPlans button').count()==4
  click('#qpClasses [data-lock=SCI1002]');p.locator('[data-teacher=main]').filter(has_text='林知夏').click()
  click('#dialogActions .primary');wait()
  click('#qpClasses [data-lock=PED1201]')
  assert not p.locator('[data-teacher=main]').count() and '暂未公布' in read('#dialogBody')
  p.keyboard.press('Escape')
  for width in [1150,920,680,390,320]:
   p.set_viewport_size(dict(width=width,height=820))
   assert p.evaluate('document.body.scrollWidth<=innerWidth+1')
   if width==390:assert p.is_visible('.qpAgenda')
  click('#qpClasses [data-lock=SCI1002]');click('#qpPinCurrent');click('#dialogActions .primary');wait()
  assert p.is_visible('#qpUnlock')
  click('#qpEdit');assert p.is_visible('#qpResetLocks')
  click('#qpReuse');click('#qpApply')
  assert p.locator('#cards .course').count()==3 and p.is_hidden('#stop')
  assert p.input_value('#term')=='2620' and p.input_value('#mode')=='validate'
  assert '林知夏' in read('#cards')
  click('#cards .course:has-text("SCI1002") .edit')
  assert p.input_value('#f_teacher')=='林知夏'
  click('#dialogActions .primary')
  assert '林知夏' in read('#cards')
  click('#quickPlan');click('#qpEdit');click('#qpImport');click('#qpOldOnly');click('#qpPinOld')
  click('#dialogActions .primary')
  assert p.is_visible('#qpResetLocks') and '3 门' in read('#qpTotal')
  assert '林知夏' in read('#qpCurriculum')
  click('#qpCurriculum [data-lock=SCI1002]')
  assert '林知夏' in read('[data-teacher=main][aria-pressed=true]')
  p.keyboard.press('Escape')
  p.fill('#qpMajor','没有适用文件的测试专业');p.press('#qpMajor','Enter');wait()
  assert p.is_visible('#qpProblemSource') and p.is_disabled('#qpGenerate')
  click('#qpBlankPlan');click('#dialogActions .primary')
  assert '自选课程' in read('#qpCourseTitle') and '3 门' in read('#qpTotal')
  click('#qpGenerate');wait();assert p.is_visible('#qpResults')
  assert not set(journal)-{'ready','registry','pdfReader','timeCache','save'}
  assert '林知夏' in read('#qpClasses')
  p.set_viewport_size(dict(width=1150,height=865))
  p.wait_for_function('()=>document.querySelector("#toast").hidden')
  p.screenshot(path=str(w/'qa'/'teacher-plan.png'),full_page=True)
  # Pick all three roles before generating. Only the linked tutorial is valid.
  click('#qpEdit');click('#qpAdd');p.fill('#qpCodes','MIX1201');click('#dialogActions .primary')
  click('#qpOther [data-lock=MIX1201]');wait()
  assert p.is_visible('#qpFindmain') and p.locator('[data-teacher=main]').count()==8
  p.fill('#qpFindmain','ＳＵＮ')
  assert p.locator('[data-teacher=main]:visible').count()==2
  p.locator('[data-teacher=main]').filter(has_text='Sun, An').click()
  p.locator('[data-teacher=tut]').filter(has_text='叶文').click()
  p.locator('[data-teacher=lab]').filter(has_text='莫雪').click()
  click('#dialogActions .primary')
  assert '关联班' in read('#dialogError')
  p.locator('[data-teacher=tut]').filter(has_text='柳阳').click()
  assert p.input_value('#qpLmain')==p.input_value('#qpLtut')==p.input_value('#qpLlab')==''
  for width in [320,390,1150]:
   p.set_viewport_size(dict(width=width,height=820))
   assert p.evaluate('document.body.scrollWidth<=innerWidth+1 && dialogBody.scrollWidth<=dialogBody.clientWidth+1')
   assert p.is_visible('#dialogActions .primary')
  click('#dialogActions .primary')
  assert all(s in read('#qpOther') for s in ['Sun, An','柳阳','莫雪'])
  click('#qpGenerate');wait()
  assert p.is_visible('#qpResults') and '林知夏' in read('#qpClasses')
  assert '2 门已选老师' in read('#qpResultHead')
  click('#qpSave');p.wait_for_function('()=>!document.querySelector("#toast").hidden')
  item=next(i for i in saved[-1]['items'] if i['code']=='MIX1201')
  assert [item[k] for k in ['section','tut','lab','teacher','tutTeacher','labTeacher']]==['L07','T02','B02','Sun, An','柳阳','莫雪'],item
  assert not set(journal)-{'ready','registry','pdfReader','timeCache','save'}
  print('Instructor picker OK. Search, three independent components, invalid link, saved selections.',flush=True)
  assert not errors and not web,(errors,web)
  print('Planner browser OK. PDF.js, constraints, alternatives, locks, save and adoption.',flush=True)
 except Exception:
  print('UI:',p.inner_text('body')[-1200:],errors,web,journal[-8:],flush=True)
  raise
 finally:b.close()
