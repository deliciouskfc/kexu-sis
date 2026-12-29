(function(root){
'use strict';
const C=root.Curriculum,S=root.CourseSchedule,P=root.Plan;
const safeTime=(s,n=150)=>String(s||'').slice(0,n);
let reader;
async function pdfText(call,file){
 if(!reader){
  const factory=await call('pdfReader');
  const asUrl=s=>URL.createObjectURL(new Blob([s],{type:'text/javascript'}));
  const src=asUrl(factory.main);
  try{
   reader=await import(src);
   reader.GlobalWorkerOptions.workerSrc=asUrl(factory.worker);
  }finally{URL.revokeObjectURL(src)}
 }
 const data=Uint8Array.from(atob(file.data),c=>c.charCodeAt(0)),result=[];
 const request=reader.getDocument({data,isEvalSupported:false,disableFontFace:true,useSystemFonts:false,useWasm:false,verbosity:0});
 try{
  const pdf=await request.promise;
  if(pdf.numPages>90)throw Error('修读计划页数异常，请打开教务处原文核对。');
  for(let i=1;i<=pdf.numPages;i++){
   const p=await pdf.getPage(i);
   const content=(await p.getTextContent()).items;
   if(content.length>18000)throw Error('该页排版异常，请打开教务处原文。');
   result.push(content.filter(t=>t.str?.trim()&&Math.abs(t.transform[0])>.1)
    .map(t=>[+t.transform[4].toFixed(1),+(p.view[3]-t.transform[5]).toFixed(1),t.str.trim(),+t.width.toFixed(1),+t.height.toFixed(1)]));
   p.cleanup();
  }
 }finally{await request.destroy()}
 return result;
}
const empty=/search returns no results|no results|no classes|not returned any|搜索没有|未找到|未返回|没有.*搜索/i;
function codeError(err){
 return empty.test(err.message)?'本学期 SIS 未查到开课记录':String(err.message||err).slice(0,130);
}
function cleanRecord(term,code,listing,cart=[],prev=null){
 const inCart=cart.find(x=>x.code===code),links={};
 const rows=listing.results.filter(s=>s.code===code&&s.section&&s.nbr).map(s=>({
   code,section:s.section,nbr:s.nbr,kind:safeTime(s.kind,20),status:safeTime(s.status,32),label:safeTime(s.label,130),
   selectable:!!s.key||inCart?.nbr===s.nbr||S.kind(s)!=='main'&&s.status==='Open',
   meetings:(s.meetings||[]).map(m=>({time:safeTime(m.time,120),period:safeTime(m.period,120),teacher:safeTime(m.teacher,512),room:safeTime(m.room)}))
 }));
 if(rows.length>500||listing.partial)throw Error(code+' 的目录尚未展开完整。');
 if(!rows.length)throw Error(code+' 没有匹配的班次。');
 const same=prev?.rows?.length===rows.length&&rows.every((r,i)=>r.nbr===prev.rows[i].nbr&&r.section===prev.rows[i].section);
 if(same)for(const [nbr,g] of Object.entries(prev.links||{}))if(g.source==='SIS'&&g.at>Date.now()-8*3600000)links[nbr]=g;
 if(inCart?.linkedClasses?.length&&rows.some(r=>r.nbr===inCart.nbr&&r.section===inCart.section)&&!links[inCart.nbr]){
  const cs=inCart.linkedClasses.filter(x=>rows.some(r=>x.nbr===r.nbr&&x.section===r.section&&x.code===r.code));
  if(cs.length===inCart.linkedClasses.length)links[inCart.nbr]={tut:cs.filter(s=>S.kind(s)==='tut').map(s=>s.nbr),lab:cs.filter(s=>S.kind(s)==='lab').map(s=>s.nbr),source:'cart',at:Date.now()};
 }
 return {v:2,code,term,rows,links,at:Date.now()};
}
function association(record,main,detail){
 const o={tut:[],lab:[],source:'SIS',at:Date.now()};
 if(detail.type!=='related'||detail.partial||!detail.related?.length||detail.codes.length!==1||detail.codes[0]!==main.code||
   !detail.sections.includes(main.section)&&!detail.numbers.includes(main.nbr))
  return {...o,blocked:'SIS 没有返回明确的关联班清单'};
 const seen=new Set();
 for(const group of detail.related){
  if(group.optional)return {...o,blocked:'可选关联班请在 SIS 核对'};
  const list=group.rows.map(row=>({row,entry:record.rows.find(x=>x.nbr===row.nbr&&x.section===row.section&&x.code===main.code)}));
  const types=[...new Set(list.filter(v=>v.entry).map(v=>S.kind(v.entry)))];
  if(types.length!==1||!['tut','lab'].includes(types[0])||seen.has(types[0]))return {...o,blocked:'无法唯一辨认关联班类型'};
  const k=types[0];seen.add(k);
  for(const {row,entry} of list)if(entry&&row.toggle?.key&&S.open(entry)&&(!row.status||S.open(row)))o[k].push(row.nbr);
  if(!o[k].length)return {...o,blocked:'关联班暂无可选项'};
 }
 return o;
}
class QuickService{
 constructor(call,notify=()=>{}){
  this.call=call;this.notify=notify;this.cache=new Map();this.docs=new Map();this.run=null;this.stopFlag=false;this.opened=false;
 }
 async majors(refresh=false){
  const f=await this.call('registry',{url:C.page(22),refresh});
  this.indexFile=f;return C.handbook(f.data);
 }
 async document(id,year,refresh=false,variant=''){
  const key=id+'/'+year+'/'+variant;
  if(this.docs.has(key)&&!refresh&&Date.now()-this.docs.get(key).readAt<6*3600000)return this.docs.get(key);
  const info=await this.call('registry',{url:C.page(id),refresh});
  const picked=C.choose(C.published(info.data).filter(f=>!variant||f.label.startsWith(variant)),year);
  const doc=await this.call('registry',{url:picked.url,refresh});
  const pages=await pdfText(this.call,doc);
  const result={pages,label:picked.label,url:picked.url,stale:doc.stale||info.stale,cached:doc.cached,at:doc.at,readAt:Date.now()};
  this.docs.set(key,result);return result;
 }
 async study(major,year,term,refresh=false){
  const studyYear=2000+Number(term.slice(0,2))-year+1,semester=+term[2];
  if(studyYear<1||studyYear>7||![1,2].includes(semester))throw Error('请选择入学后的第一或第二学期。');
  this.notify('正在读取'+major.name+'修读计划');
  const majorDoc=await this.document(major.id,year,refresh,major.variant);
  const spec=C.read(majorDoc.pages);
  const index=(studyYear-1)*2+semester;
  const streams=spec.patterns.filter(x=>x.terms[index]);
  if(!streams.length)throw Error('这份文件未提供可确认的分学期推荐表。可查看官网，或用已有课表按时间排班。');
  let sports=[],peDoc=null,peError='';
  if(studyYear===1){
   this.notify('正在核对体育与健康课程规定');
   try{
    peDoc=await this.document('367',year,refresh);
    sports=C.sports(peDoc.pages,semester);
    if(!sports.length&&year<2025)sports=[{key:'PED100'+semester,name:semester===1?'体育':'适能与健康',codes:['PED100'+semester]}];
   }catch(e){peError=e.message}
  }
  return {...spec,major,term,year,semester,studyYear,index,majorDoc,peDoc,sports,peError,streams};
 }
 async cached(term,code){
  const key=term+'/'+code;
  if(this.cache.has(key))return this.cache.get(key);
  let r;
  try{const t=await this.call('timeCache',{term,code});if(!t)return null;r=JSON.parse(t)}catch{return null}
  if(r?.v!==2||r.term!==term||r.code!==code||!Array.isArray(r.rows)||r.rows.length>500||!Number.isFinite(r.at)||r.at>Date.now()+60000||
    r.rows.some(x=>x.code!==code||!x.section||!/^\d{1,5}$/.test(x.nbr)||!Array.isArray(x.meetings)))return null;
  this.cache.set(key,r);return r;
 }
 async save(r){
  this.cache.set(r.term+'/'+r.code,r);
  try{await this.call('timeCache',{term:r.term,code:r.code,write:true,text:JSON.stringify(r)})}catch{this.saveError=true}
 }
 guard(){if(this.stopFlag)throw Error('已停止读取班次，所有选择已保留。')}
 stop(){this.stopFlag=true;this.run?.stop()}
 async connect(term){
  this.guard();
  if(this.run)return this.run;
  await this.call('arm',{mode:'planner',consent:false});this.opened=true;
  this.guard();
  const r=this.run=new root.SisRun(this.call,(k,value)=>{if(k==='stage')this.notify(value.text)});
  r.boundCareer='UG';r.term=r.requestedTerm=term;r.states=Array(40).fill(null);
  this.p=await r.openCart(true);this.cart=this.p.cart;
  await this.call('planFocus');return r;
 }
 async query(term,code){
  const r=await this.connect(term);this.guard();
  if(!this.p||!['cart','search','results'].includes(this.p.type)||this.p.type==='results'&&!this.p.controls.modify){
   this.p=await r.openCart();this.cart=this.p.cart;
  }
  let listing;
  try{listing=await r.queryClasses(this.p,{code})}catch(e){this.p=null;throw e}
  if(!r.termBound||(P.term(listing.term)?P.term(listing.term)!==term:r.pickedTerm!==term))throw Error('搜索结果未能确认目标学期，已停止。');
  r.checkTerm(listing);
  this.p=listing;return listing;
 }
 async catalogue(term,codes,force=false){
  if(!P.term(term)||!codes.length||codes.length>30||codes.some(x=>!S.codeRe.test(x)))throw Error('请保留 1–30 门有效的课程。');
  const data=[];
  for(const [i,code] of codes.entries()){
   this.guard();
   this.notify('核对 '+code+' 的上课时间 · '+(i+1)+' / '+codes.length);
   let v=await this.cached(term,code);
   if(!force&&v&&(Date.now()-v.at<(v.error?1:8)*3600000)){data.push(v);continue}
   try{
    const p=await this.query(term,code);
    v=cleanRecord(term,code,p,this.cart,force?null:v);
   }catch(e){
    this.guard();
    if(!empty.test(e.message))throw Error(code+' · '+codeError(e));
    v={v:2,term,code,rows:[],links:{},error:codeError(e),at:Date.now()};
   }
   await this.save(v);data.push(v);
  }
  return data;
 }
 async verifyMain(record,main){
  this.guard();
  const {term,code}=record;
  this.notify('核对 '+code+' '+main.section+' 可搭配的辅导班和实验班');
  const p=await this.query(term,code);
  const fresh=cleanRecord(term,code,p,this.cart,record);
  if(fresh.rows.length!==record.rows.length||fresh.rows.some((v,i)=>v.nbr!==record.rows[i].nbr||v.section!==record.rows[i].section)){
   await this.save(fresh);throw Error(code+' 的开课目录已变化，请重新生成。');
  }
  Object.assign(record,fresh);
  if(record.links[main.nbr]){await this.save(record);return}
  const hit=p.results.filter(x=>x.code===code&&x.nbr===main.nbr&&x.section===main.section);
  if(hit.length!==1||!hit[0].key||!S.open(hit[0])){record.links[main.nbr]={blocked:'SIS 未提供班次详情'};await this.save(record);return}
  try{
   this.p=await this.run.act(p,hit[0].key);
   this.p=await this.run.full(this.p);
   const view=this.p;
   if(!['related','options'].includes(view.type))throw Error('没有到达可核对的课程详情。');
   this.run.verifyIdentity(view,main,true,true);
   record.links[main.nbr]=association(record,main,view);
   await this.save(record);
  }finally{this.p=null}
 }
 async confirm(records,filters,locks,more=false){
  // Unverified pairs are used only to decide which lecture to look up next.
  // An unverified combination can never leave the planner.
  const attempted=new Set();let best;
  for(let step=0;step<24;step++){
   this.guard();
   best=S.solve(records,filters,locks,{known:true});
   if(best.plans.length&&!more)return best;
   const draft=S.solve(records,filters,locks,{known:false,keep:16,needUnverified:more&&best.plans.length>0});
   if(!draft.plans.length)return best.plans.length?{...best,exhausted:!draft.truncated,incomplete:draft.truncated}:draft;
   const first=draft.plans.find(p=>p.uncertain>0);
   const pending=first?.choices.filter(x=>!x.proven&&!attempted.has(x.item.nbr))||[];
   if(!pending.length)return best;
   for(const x of pending){
    if(attempted.size>=24)return {...best,incomplete:true};
    attempted.add(x.item.nbr);
    await this.verifyMain(records[x.order],x.parts[0]);
   }
   more=false;
  }
  return {...best,incomplete:true};
 }
 async prepare(term,codes,filters,locks,{force=false,more=false,listOnly=false,onData=()=>{}}={}){
  if(this.running)throw Error('已有排课任务正在进行。');
  this.running=true;this.stopFlag=false;this.saveError=false;this.cart=[];
  try{
   const data=await this.catalogue(term,codes,force);this.guard();onData(data);
   if(listOnly)return {data,saveError:this.saveError};
   const result=await this.confirm(data,filters,locks,more);this.guard();
   return {data,result,cart:this.cart,saveError:this.saveError};
  }finally{
   if(this.opened)try{await this.call('disarm',{stage:'快速排课读取结束。没有修改购物车。',returnToPlan:true})}catch{}
   this.opened=false;this.run=null;this.p=null;this.running=false;
  }
 }
}
root.QuickPlanning={QuickService,cleanRecord,association,pdfText};
})(globalThis);
