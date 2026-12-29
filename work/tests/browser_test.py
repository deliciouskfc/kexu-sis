"""Browser integration tests. All network requests are fulfilled by local fixtures, including the host URL."""
from pathlib import Path
import sys,os,json
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
src=root/'src'/'ui'
read=lambda p:p.read_text(encoding='utf-8')
host="https://sis.cuhk.edu.cn"
cart=host+'/psc/csprd/EMPLOYEE/HRMS/c/SA_LEARNER_SERVICES_2.SSR_SSENRL_CART.GBL?Page=SSR_SSENRL_CART&Action=A'
portal=cart.replace('/psc/', '/psp/')
search_frame=host+'/psc/csprd/EMPLOYEE/HRMS/c/SA_LEARNER_SERVICES.CLASS_SEARCH.GBL?Page=SSR_CLSRCH_ENTRY&Action=U'
other_portal=portal+'&mock=search'
multiple="CSC1001 L01 T02\nMAT1011H L03 (2214)\nDDA2001 L02 P01"
cases=[
 ('instructor-only','Code,Teacher\nCSC1001,金舟',{'teachers':{'1049':'金舟一','1050':'金舟'}},'cart',['added']),
 ('instructor-team','Code,Section,Teacher\nCSC1001,L02,"Tong, Mei"',{'teachers':{'1049':'周宁','1050':'周宁<br>Tong, Mei'},'frame':True},'validate',['valid']),
 ('instructor-wrong','Code,Section,Teacher\nCSC1001,L02,陆飞',{'teachers':{'1049':'陆飞','1050':'周岚'}},'cart',['skipped']),
 ('instructor-missing','Code,Section,Teacher\nCSC1001,L02,陆飞',{'teachers':{}},'cart',['skipped']),
 ('instructor-ambiguous','Code,Teacher\nCSC1001,陆飞',{'teachers':{'1049':'陆飞','1050':'陆飞'}},'cart',['skipped']),
 ('instructor-return','Code,Section,Teacher\nCSC1001,L02,陆飞',{'old':['1050'],'returnOnResults':True,'teachers':{'1050':'陆飞'}},'validate',['valid']),
 ('instructor-previous','Code,Section,Teacher\nCSC1001,L02,陆飞',{'old':['1050'],'teachers':{'1050':'陆飞'}},'validate',['valid']),
 ('instructor-changed','Code,Section,Teacher\nCSC1001,L02,陆飞',{'old':['1050'],'teachers':{'1050':'陆存'}},'validate',['review']),
 ('instructor-race','Code,Section,Teacher\nCSC1001,L02,陆飞',{'changeTeacher':True,'teachers':{'1050':'陆飞'}},'cart',['review']),
 ('instructor-catalog','Code,Section,Teacher\nCSC1001,L02,陆飞',{'teachers':{'1050':'陆飞'}},'catalog',['resolved']),
 ('instructor-no-tutorial','Code,Section,Teacher,Tut,Tutor\nCSC1001,L01,陆飞,T02,赵一',{'teachers':{'1049':'陆飞'}},'validate',['skipped']),
 ('inspect-empty','2214',{'searchLanding':True,'inline':True,'frame':True},'inspect',['pending']),
 ('inspect-existing','2214',{'initialCart':True,'inline':True,'old':['2214']},'inspect',['pending']),
 ('inspect-mismatch','2214',{'wrongTerm':True,'searchLanding':True,'inline':True},'inspect',['pending']),
 ('actual-landing','MAT1011H L03 (2214)',{'searchLanding':True,'inline':True,'frame':True},'validate',['valid']),
 ('actual-search','CSC1001 L02',{'searchLanding':True,'inline':True,'frame':True},'validate',['valid']),
 ('actual-existing','2214',{'initialCart':True,'inline':True,'old':['2214']},'cart',['existing']),
 ('actual-prepare','MAT1011H L03',{'searchLanding':True,'inline':True},'prepare',['prepared']),
 ('actual-enroll','2214',{'initialCart':True,'inline':True,'manual':True},'register',['enrolled']),
 ('actual-timeout','2214',{'initialCart':True,'inline':True},'register',['valid']),
 ('actual-other-challenge','2214',{'initialCart':True,'inline':True,'otherPrompt':True},'validate',['pending']),
 ('cart-search','MAT1011H L03 (2214)',{'searchLanding':True,'frame':True},'validate',['valid']),
 ('search-already-open','2214',{'initialSearch':True,'frame':True},'cart',['added']),
 ('cart-already-open','2214',{'initialCart':True,'frame':True},'cart',['added']),
 ('cart-search-iframe','2214',{'searchLanding':True,'frame':True,'searchFrame':True},'cart',['added']),
 ('cart-search-code','CSC1001 L01 T02',{'searchLanding':True},'validate',['valid']),
 ('cart-search-old','2214',{'searchLanding':True,'old':['2214','8770']},'validate',['valid']),
 ('cart-search-cn','2214',{'searchLanding':True,'cnReturn':True},'cart',['added']),
 ('cart-search-slow','2214',{'searchLanding':True,'slow':27},'cart',['added']),
 ('cart-search-results','2214',{'resultsLanding':True},'cart',['added']),
 ('cart-search-tab','2214',{'resultsLanding':True,'tabReturn':True},'cart',['added']),
 ('cart-search-field','2214',{'searchLanding':True,'missingField':True},'cart',['added']),
 ('cart-search-stale-error','2214',{'initialSearch':True,'oldError':True},'cart',['added']),
 ('cart-search-no-term','2214',{'initialSearch':True,'noSearchTerm':True},'cart',['added']),
 ('cart-search-after-add','2214',{'afterSearch':True},'validate',['valid']),
 ('cart-search-missing','2214',{'searchLanding':True,'noReturn':True},'cart',['pending']),
 ('cart-search-stuck','2214',{'searchLanding':True,'stuckSearch':True},'cart',['pending']),
 ('cart-search-bounce','2214',{'searchLanding':True,'bounce':True},'cart',['pending']),
 ('cart-search-drift','2214',{'searchLanding':True,'driftReturn':True},'cart',['pending']),
 ('cart-search-bad-link','2214',{'searchLanding':True,'badReturn':True},'cart',['pending']),
 ('cart-search-ambiguous','2214',{'searchLanding':True,'duplicateReturn':True},'cart',['pending']),
 ('cart-search-wrong-term','2214',{'searchLanding':True,'wrongTerm':True},'cart',['pending']),
 ('cart-search-stale-page','2214',{'searchLanding':True,'staleReturn':True},'cart',['pending']),
 ('multi',multiple,{},'validate',['valid']*3),
 ('direct','2214\n1050',{},'cart',['added','added']),
 ('old+new','CSC1001 L02\nENG1001 L01',{'old':['1050','8770'],'precheck':True},'validate',['valid','valid']),
 ('same-different','CSC1001 L02',{'old':['1049']},'cart',['skipped']),
 ('ambig','CSC1001',{},'cart',['skipped']),
 ('noclue','CSC1001 L01',{},'cart',['skipped']),
 ('mismatch','CSC1001 L02 (2214)',{},'cart',['added']),
 ('unresolved-no-section','CSC1001 (2214)',{},'cart',['skipped']),
 ('unresolved-no-target','CSC1001 L09 (2214)',{},'cart',['skipped']),
 ('correct-existing','CSC1001 L02 (2214)',{'old':['1050','2214']},'validate',['valid']),
 ('stale-unrelated-in-cart','CSC1001 L02 (2214)',{'old':['2214']},'validate',['valid']),
 ('stale-guard','CSC1001 L02 (2214)',{},'register',['valid']),
 ('noisy-details','CSC1001 L01 (2214) T02',{'noisy':True,'inline':True},'validate',['valid']),
 ('noisy-preq','ENG1001 L01 (2214)',{'noisy':True},'cart',['added']),
 ('wrong-section','ENG1001 L01 (2214)',{'noisy':True,'wrongSection':True},'cart',['skipped']),
 ('closed-related','CSC1001 L01 (2214) T02',{'noisy':True,'closedRelated':True},'cart',['skipped']),
 ('related-mismatch','CSC1001 L01 (2214) T02',{'relatedMismatch':True},'cart',['skipped']),
 ('over-50','MAT1011H L03 (1050)',{'over50':True,'inline':True,'frame':True},'validate',['valid']),
 ('unsaved-warning','MAT1011H L03 (1050)',{'unsaved':True},'cart',['review']),
 ('double-back','2214',{'resultsLanding':True,'duplicateBack':True},'cart',['added']),
 ('catalog-only','ENG1001 L01 (2214)\nMAT1011H L03 (1050)',{'over50':True},'catalog',['resolved','resolved']),
 ('bad-detail','MAT1011H L03',{'wrongDetail':True},'cart',['skipped']),
 ('wrong-heading','MAT1011H L03',{'wrongHeading':True},'cart',['skipped']),
 ('bad-tut','CSC1001 L01 T07',{},'cart',['skipped']),
 ('closed','GEB2500 L01',{},'cart',['skipped']),
 ('wait','课程代码,讲课班,允许候补\nGEB2500,L01,是',{},'cart',['added']),
 ('wrong-term','2214',{'wrongTerm':True},'cart',['pending']),
 ('auto','2214',{'single':True,'noTerm':True},'cart',['added']),
 ('two-terms','2214',{'noTerm':True},'cart',['pending']),
 ('paging','CSC1001 L02',{'pages':True},'cart',['added']),
 ('time-conflict',multiple,{'fail':'2214'},'register',['valid','invalid','valid']),
 ('final-extra','MAT1011H L03',{'extraFinal':True},'register',['valid']),
 ('captcha','MAT1011H L03',{'captcha':True},'prepare',['prepared']),
 ('formally',multiple,{},'register',['enrolled']*3),
 ('stalled','2214\n1050',{'stall':True},'cart',['review','pending']),
 ('report','ENG1001 L01',{'report':True},'validate',['valid']),
 ('vr-mixed',multiple,{'vr':'normal','separateRows':True,'inline':True,'frame':True,'fail':'2214'},'validate',['valid','invalid','valid']),
 ('vr-old',multiple,{'vr':'normal','separateRows':True,'inline':True,'frame':True,'old':['3526','1049','2214'],'oldParts':{'1049':'T02','3526':'P01'}},'validate',['valid']*3),
 ('vr-linked-existing','CSC1001 L01 (2214) T02',{'old':['1049'],'separateRows':True,'oldParts':{'1049':'T02'},'vr':'normal'},'validate',['valid']),
 ('vr-wrong-child','CSC1001 L01 T02',{'old':['1049'],'separateRows':True,'oldParts':{'1049':'T01'},'vr':'normal'},'validate',['review']),
 ('vr-bad-number','CSC1001 L01 T02',{'separateRows':True,'wrongChild':True,'vr':'normal'},'validate',['review']),
 ('vr-count',multiple,{'old':['1049','3526','2214'],'separateRows':True,'oldParts':{'1049':'T02','3526':'P01'}},'inspect',['pending']*3),
 ('vr-missing',multiple,{'vr':'missing'},'validate',['review']*3),
 ('vr-extra',multiple,{'vr':'extra'},'validate',['review']*3),
 ('vr-duplicate',multiple,{'vr':'duplicate'},'register',['review']*3),
 ('vr-different',multiple,{'vr':'different'},'register',['review']*3),
 ('vr-negative','ENG1001 L01',{'vr':'negative'},'register',['invalid']),
 ('vr-unknown','ENG1001 L01',{'vr':'unknown'},'validate',['review']),
 ('delayed',multiple,{'slow':22},'validate',['valid']*3),
 ('not-added','2214',{'notAdded':True},'cart',['skipped']),
 ('no-response','2214',{'noResponse':True},'validate',['added']),
 ('iframe','ACT2111 L01',{'frame':True},'validate',['valid']),
 ('recover','CSC1001 L01 T88\nMAT1011H L03',{},'validate',['skipped','valid']),
 ('old-verified','CSC1001 L01 T02',{'old':['1049'],'oldDetail':'T02'},'validate',['valid']),
 ('old-unverified','CSC1001 L01 T02',{'old':['1049']},'validate',['review']),
 ('old-contradiction','CSC1001 L01 T02',{'old':['1049'],'oldDetail':'T01'},'validate',['review']),
 ('wrong-nbr','MAT1011H L03 (2214)',{'wrongNbr':True},'validate',['skipped']),
 ('term-drift','2214',{'currentTermChanged':True},'cart',['review']),
 ('career-banner','2214',{'banner':'Undergraduate'},'validate',['valid']),
 ('wrong-career','2214',{'banner':'Research Postgraduate'},'validate',['pending']),
 ('empty-cart-placeholder','2214',{'emptyRow':True},'validate',['valid']),
 ('rogue-checkbox','2214',{'extraBox':True},'validate',['pending']),
 ('do-not-join-wait','2214',{'waitDefault':True},'cart',['added']),
 ('wait-denied','code,section,wait\nGEB2500,L01,是',{'noWait':True},'cart',['skipped']),
 ('no-default-permission','2214',{'extraRequired':True},'cart',['skipped']),
 ('revalidate','MAT1011H L03',{'old':['2214'],'validBefore':True},'prepare',['prepared']),
 ('bad-extra-summary','CSC1001 L02',{'old':['1050'],'extraFinal':True},'register',['valid'])
]
js="""async ([text,flags,mode])=>{
 const doc=flags.frame?document.querySelector('iframe').contentDocument:document;
 const f=fakeSchool(doc,flags);
 const log=[];let scans=0,captcha=0;
 const task=new SisRun(async (op,data)=>{
  if(op==='open'||op==='navigate'){f.start();return {}}
  if(op==='focus'){
   if(doc.querySelector('#human')){captcha++;doc.querySelector('#human').click()}
   if(flags.manual&&doc.getElementById('imgCaptcha')){captcha++;doc.getElementById('DERIVED_REGFRM1_LINK_ADD_ENRL').click()}
   return {};
  }
  if(op==='scan')scans++;
  if(op==='act'&&data.key==='returnCart'&&flags.staleReturn)doc.querySelector('.SSSKEYTEXT').textContent='2026-27 Term 1';
  if(op==='act'&&flags.changeTeacher&&data.key==='pick1')doc.getElementById('MTG_INSTR$8').innerText='临时变更';
  const r=sisPage({op,...data});
  if(op==='act'||(log.length<38&&JSON.stringify(log.at(-1))!==JSON.stringify(r)))log.push(op==='act'?data:r);
  return r;
 },()=>{}, {timeout:430,login:550,challenge:520,pace:2,pause:2,poll:7});
 const parsed=Plan.parse(text);
 const result=await task.execute(parsed.items,{term:flags.noTerm?'':'2620',career:'UG',mode,consent:true});
 return {result,actions:f.state.actions,log,scans,captcha,added:f.state.log,validated:f.state.validated,registered:f.state.finalCount};
}"""
def run():
 with sync_playwright() as pl:
  b=pl.chromium.launch(channel='msedge',headless=True,args=['--disable-background-networking','--disable-sync','--disable-component-update','--no-first-run'])
  ctx=b.new_context(service_workers='block')
  def handle(r):
   if r.request.url in [portal,other_portal]:r.fulfill(content_type='text/html',body='<html><body><a href="#signout">Sign out</a><iframe id="ptifrmtgtframe" name="TargetContent" src="'+(cart if r.request.url==portal else search_frame)+'" style="width:900px;height:630px"></iframe></body></html>')
   elif r.request.url in [cart,search_frame]:r.fulfill(content_type='text/html; charset=utf-8',body='<!doctype html><html><body></body></html>')
   else:r.abort()
  ctx.route('**/*',handle)
  page=ctx.new_page();errors=[]
  page.on('pageerror',lambda err:errors.append(str(err)))
  ok=0
  for name,text,flags,mode,expected in cases:
   if len(sys.argv)>1 and name not in sys.argv[1:]:continue
   page.goto(other_portal if flags.get('searchFrame') else portal if flags.get('frame') else cart)
   for file in [src/'plan.js',src/'sis-page.js',src/'runner.js',root/'tests'/'site.js']:page.add_script_tag(content=read(file))
   data=page.evaluate(js,[text,flags,mode]);result=data['result'];actual=[r['status'] for r in result['states']]
   verified=actual==expected and data['registered']==int(name in ['formally','actual-enroll']) and data['actions'].count('DERIVED_REGFRM1_SSR_PB_DELETE')==0 and not errors
   if name.startswith('instructor-'):
    if name in ['instructor-only','instructor-team']:verified &= data['added']==[['1050','',False]]
    else:verified &= not data['added']
    if expected==['valid']:verified &= data['validated']==['1050']
    else:verified &= not data['validated']
    if name in ['instructor-wrong','instructor-missing','instructor-ambiguous','instructor-changed','instructor-no-tutorial']:
     verified &= '老师' in result['states'][0]['detail'] and not any('PB_SELECT' in act for act in data['actions'])
    if name=='instructor-return':verified &= data['actions'].count('CLASS_SRCH_WRK2_SSR_PB_CLOSE')==1
    if name=='instructor-race':verified &= '页面已变化' in result['message']
   if name.startswith('actual-'):
    verified &= 'PRIVATE_TEST_ONLY' not in json.dumps(data) and not any(x.get('key')=='enroll' for x in data['log'])
    verified &= data['actions'].count('DERIVED_REGFRM1_LINK_ADD_ENRL')==int(name=='actual-enroll')
    if name=='actual-prepare':verified &= result['kind']=='manual'
    if name=='actual-timeout':verified &= not result['ok'] and '验证超时' in result['message']
    if name=='actual-other-challenge':verified &= not data['actions'] and not data['added']
    if name=='actual-landing':verified &= data['validated']==['2214'] and data['actions'].count('CLASS_SRCH_WRK2_SSR_PB_CLOSE')==1
   if mode=='inspect':
    verified &= not data['added'] and not data['validated'] and not data['registered']
    verified &= all(x in ('DERIVED_SSS_SCT_SSR_PB_GO','CLASS_SRCH_WRK2_SSR_PB_CLOSE') for x in data['actions'])
    verified &= all('key' not in x or x['key'] in ('returnCart','go','term1') for x in data['log'])
    if name=='inspect-empty':verified &= result['ok'] and '购物车为空' in result['message'] and '可输入班号' in result['message']
    if name=='inspect-existing':verified &= result['ok'] and '匹配 1 门' in result['message']
    if name=='inspect-mismatch':verified &= not result['ok'] and '不符' in result['message']
   if name=='old+new':verified &= len(data['added'])==1 and data['validated']==['1050','4610']
   if name=='multi':verified &= data['added']==[['1049','T02',False],['2214','',False],['3526','P01',False]]
   if name.startswith('cart-search') or name=='search-already-open':
    back=data['actions'].count('CLASS_SRCH_WRK2_SSR_PB_CLOSE')+data['actions'].count('DERIVED_SSS_CRT_LINK_ADD_ENRL')
    verify_back=name not in ['cart-search-wrong-term','cart-search-missing','cart-search-ambiguous','cart-search-bad-link','cart-search-stale-page']
    verified &= back==int(verify_back) and 'DERIVED_REGFRM1_LINK_ADD_ENRL' not in data['actions']
    if name=='cart-search-old':verified &= not data['added'] and data['validated']==['2214']
    if expected==['pending']:verified &= not data['added'] and not data['validated'] and '没有进入注册购物车' not in result['message']
    if name in ['cart-search-bad-link','cart-search-ambiguous','cart-search-missing','cart-search-stuck','cart-search-bounce']:verified &= '购物车' in result['message'] and '登录' in result['message']
    if name=='cart-search-stale-page':verified &= '页面已变化' in result['message']
    if name=='cart-search':verified &= data['actions'].count('CLASS_SRCH_WRK2_SSR_PB_CLASS_SRCH')==1 and data['validated']==['2214']
    if name=='cart-search-after-add':verified &= len(data['added'])==1
   if name=='wait':verified &= data['added']==[['4142','',True]]
   if name=='do-not-join-wait':verified &= data['added']==[['2214','',False]]
   if name.startswith('old-') or name=='revalidate':verified &= not data['added']
   if name=='captcha':verified &= data['captcha']==1
   if name=='stalled':verified &= data['actions'].count('DERIVED_CLS_DTL_NEXT_PB$280$')==1
   if name=='final-extra':verified &= not result['ok'] and '确认页' in result['message']
   if name in ['ambig','unresolved-no-section','unresolved-no-target','bad-detail','wrong-heading','closed','noclue','bad-tut','same-different','wrong-term','two-terms','wrong-section','closed-related','related-mismatch','unsaved-warning']:verified &= not data['added']
   if name in ['mismatch','stale-unrelated-in-cart','stale-guard']:
    verified &= data['added']==[['1050','',False]] and result['states'][0]['actual']['nbr']=='1050'
    verified &= not any('ADDTOLIST' in x for x in data['actions'])
   if name=='stale-guard':verified &= 'DERIVED_REGFRM1_LINK_ADD_ENRL' not in data['actions'] and not result['ok']
   if name=='correct-existing':verified &= not data['added'] and data['validated']==['1050']
   if name=='stale-unrelated-in-cart':verified &= data['validated']==['1050']
   if name=='noisy-details':verified &= data['added']==[['1049','T02',False]]
   if name.startswith('vr-'):
    verified &= 'DERIVED_REGFRM1_LINK_ADD_ENRL' not in data['actions'] and 'DERIVED_REGFRM1_SSR_PB_SUBMIT' not in data['actions']
    if name=='vr-count':verified &= '车内 3 门，匹配 3 门' in result['message']
    if name=='vr-mixed':
     verified &= '验证通过 2 门，未通过 1 门' in result['message'] and 'Enrollment Requisites' in result['states'][1]['detail']
     verified &= [r['actual'].get('tutNbr') or r['actual'].get('labNbr') for r in result['states']]==['1053',None,'3528']
    if name=='vr-old':verified &= not data['added'] and set(data['validated'])=={'1049','2214','3526'}
    if name=='vr-linked-existing':verified &= not data['added'] and data['validated']==['1049'] and result['states'][0]['actual']['tutNbr']=='1053'
    if name in ['vr-wrong-child','vr-bad-number']:verified &= not data['validated']
   if name=='over-50':verified &= data['actions'].count('#ICSave')==1
   if name=='unsaved-warning':verified &= not set(data['actions'])&{'#ICSave','#ICCancel'}
   if name=='ambig':verified &= result['message'].startswith('0 / 1')
   if name=='catalog-only':
    verified &= result['ok'] and not data['added'] and not data['validated'] and [x['actual']['nbr'] for x in result['states']]==['4610','2214']
    verified &= not any('PB_SELECT' in x for x in data['actions'])
   if not verified:
    print('FAIL',name,actual,result['message'],[x['detail'] for x in result['states']][:2],errors[:1],flush=True)
    (root/'qa'/('failed-'+name+'.json')).write_text(json.dumps(data,ensure_ascii=False,indent=1),encoding='utf-8')
   else:ok+=1
   errors.clear()
  print(ok,'passed of',len(sys.argv)-1 or len(cases),flush=True)
  b.close()
  return ok==(len(sys.argv)-1 or len(cases))
if __name__=='__main__':sys.exit(0 if run() else 1)
