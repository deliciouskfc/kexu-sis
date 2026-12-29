(function(root){
'use strict';
const P=root.Plan,S=root.CourseSchedule,C=root.Curriculum,T=root.AliceKeXu.teachers;
const core={
 ENG1002:'学术英语 I',GFH1000:'与人文对话',GFN1000:'与自然对话',DAI1000:'数字与人工智能素养',CHI1000:'中文',CEC2000:'马克思主义概论',ENG1001:'英语衔接课程',ENG2001:'学术英语 II'
};
const types={main:'讲课',tut:'辅导',lab:'实验'};
const uniq=xs=>[...new Set(xs.filter(Boolean))];
const dateLabel=ms=>new Date(ms).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false});
const yearName=n=>['','大一','大二','大三','大四','大五','大六','大七'][n]||'';
const nice=s=>String(s||'').replace(/Teaching Complex /gi,'教学楼 ').replace(/Teaching ([A-Z]) Bldg /gi,'教学楼 $1').replace(/Teaching Building /gi,'教学楼 ').replace(/Lecture Hall /gi,'阶梯教室 ');
const choiceName=(x,code)=>x.name+(/F$/.test(code)?' · 女子':/M$/.test(code)?' · 男子':x.codes.length>1?' · 混合':'');
const fresh=r=>r&&Date.now()-r.at<(r.error?1:8)*3600000;
const mergeSlots=slots=>{
 const all=[];
 for(const x of slots){
  let prev=all.find(s=>x.day===s.day&&x.start===s.start&&x.end===s.end&&x.code===s.code&&x.section===s.section);
  if(!prev)all.push({...x});else if(prev.room!==x.room)prev.room='多间教室';
 }
 return all;
};
function mount({$,H,icon,call,modal,close,on,toast,save,current,pause,apply}){
 const active=()=>!$('planner').hidden, term=()=>$('qpTerm').value, year=()=>+$('qpYear').value;
 let started=false,live=false,turn=0,stopped=false,study=null,majors=[],major=null,stream=0,manual=false,formKey='';
 let groups=[],pools=[],pe='',exclude='',extra=[],locks={},filters={days:[],blocks:[],pref:'compact'};
 let data=new Map(),result=null,which=0,found=[],alternate=-1;
 const queryKey=()=>[$('qpMajor').value.trim(),year(),term()].join('/');
 const stale=()=>formKey!==queryKey();
 const readURL=url=>call('openRegistry',{url});
 const service=new root.QuickPlanning.QuickService(call,s=>{
  if(!stopped)$('qpStage').textContent=s;
  if(service.opened&&!stopped)call('stage',{text:s}).catch(()=>{});
 });
 const yearNow=new Date().getFullYear(),month=new Date().getMonth();
 const upcoming=yearNow-(month<5?1:0),defaultTerm=String(upcoming).slice(-2)+(month<5||month>=10?'20':'10');
 const btn=(id,label,style='link')=>'<button class="'+style+'" id="'+id+'">'+label+'</button>';
 const option=(v,s,sel)=>'<option value="'+H(v)+'"'+(sel?' selected':'')+'>'+H(s)+'</option>';
 const select=(id,title,values)=>'<div class="select"><select id="'+id+'" aria-label="'+H(title)+'">'+values+'</select>'+icon('down')+'</div>';
 const tip=(x,warn=false)=>'<div class="qpTip'+(warn?' warn':'')+'">'+icon('info')+'<div>'+x+'</div></div>';
 const noMode=()=>!manual&&!study;
 const piece=()=>study?.streams[stream]?.terms[study.index];
 const selected=()=>uniq([...groups.map(x=>x.use?x.pick:''),...pools.flatMap(x=>x.chosen),pe,...extra]);
 const names=c=>study?.names[c]||physical(c)||core[c]||data.get(c)?.rows[0]?.label||'';
 function physical(c){
  const x=study?.sports.find(x=>x.codes.includes(c));return x?choiceName(x,c):'';
 }
 function knownUnit(c){return study?.units[c]||(/^PED1[12]\d\d[FM]?$/.test(c)?1:0)}
 function pending(){
  let a=[];
  if(study?.sports.length&&!pe)a.push('体育待选');
  if(study?.peError)a.push('体育要求未核对');
  const count=pools.reduce((n,p)=>n+Math.max(0,p.take-p.chosen.length),0);
  if(count)a.push(count+' 门选修待选');
  const off=groups.filter(g=>!g.use);
  if(off.length&&!piece()?.annual&&!piece()?.cross)a.push(off.length+' 组推荐课未勾选');
  if(piece()?.cross)a.push('跨校区课程须另核对');
  if(piece()?.annual)a.push('官网只列学年课程');
  return a;
 }
 function inLock(code){
  const value=locks[code]||{};
  return T.components.flatMap(k=>{
   const teacher=value[T.teacherKey(k)];
   return [teacher&&(k==='main'?'':types[k]+' ')+teacher,value[k]].filter(Boolean);
  });
 }
 function clearError(){$('qpFailure').hidden=true;$('qpFailure').innerHTML=''}
 function problem(msg,body=''){
  $('qpFailure').innerHTML=icon('info')+'<div><b>'+H(msg)+'</b>'+body+'</div>';
  $('qpFailure').hidden=false;
  $('qpFailure').scrollIntoView({block:'nearest'});
 }
 function busy(on,txt='',sis=false){
  live=on;$('qpNotice').hidden=!on;
  $('qpBody').inert=on;$('qpBody').setAttribute('aria-busy',String(on));
  $('qpCancel').disabled=false;$('qpView').hidden=!sis;
  $('qpSources').inert=on;$('qpChange').inert=on;
  $('qpStage').textContent=txt;
  if(on){clearError();stopped=false;$('qpNotice').scrollIntoView({block:'nearest'})}
 }
 function stop(){
  if(!live||stopped)return;stopped=true;service.stop();$('qpCancel').disabled=true;
  $('qpStage').textContent='正在停止，本次选择会保留…';
  if(!service.running){++turn;busy(false);render();toast('读取已停止。')}
 }
 async function job(text,sis,fn){
  if(live)return;
  const token=++turn;busy(true,text,sis);
  const guard=()=>{if(token!==turn||stopped)throw Error('已停止，排课条件已保留。')};
  try{await fn(guard);guard()}
  catch(e){if(token===turn){if(stopped)toast('已停止，排课条件已保留。');else problem(e.message||'读取失败，请稍后重试。')}}
  finally{if(token===turn){busy(false);render()}}
 }
 function showSettings(keep=false){
  $('qpSettings').hidden=false;$('qpResults').hidden=true;
  $('qpSources').hidden=false;$('qpChange').hidden=true;
  $('qpTitle').textContent='快速排课';if(!keep)window.scrollTo(0,0);
 }
 function invalid(){
  result=null;which=0;clearError();if($('qpSettings').hidden)showSettings();
  for(const k of Object.keys(locks))if(!selected().includes(k))delete locks[k];
  totals();
 }
 function totals(){
  const set=selected(),sum=set.reduce((a,c)=>a+knownUnit(c),0);
  const unknown=set.some(c=>!knownUnit(c));
  $('qpTotal').textContent='已选 '+set.length+' 门'+(sum?' · '+(unknown?'已知 ':'')+sum+' 学分':'');
  $('qpPending').textContent=stale()&&!manual?'专业或学期有变化，请重新读取。':pending().join(' · ');
  $('qpResetLocks').hidden=!Object.keys(locks).some(k=>inLock(k).length);
  $('qpGenerate').disabled=live||stale()||!set.length||noMode();
  $('qpReuse').hidden=!result?.plans?.length||stale();
  $('qpImport').disabled=!current().record?.items?.length;
  $('qpImport').title=$('qpImport').disabled?'可先在主界面导入预选课表':'按课程代码带入，可选保留原班次';
  $('qpLoad').classList.toggle('needed',stale()||noMode());
 }
 async function warm(codes,guard){
  const t=term(),pairs=[];
  for(let code of uniq(codes)){
   guard();const entry=await service.cached(t,code);
   if(entry)pairs.push([code,entry]);
  }
  guard();return new Map(pairs);
 }
 function setStream(i){
  const prev=groups;stream=i;
  const b=piece();
  groups=(b?.groups||[]).map(v=>{
   const old=prev.find(g=>v.includes(g.pick));
   return {options:v,pick:old?.pick||v[0],use:old?.use??!(b.annual||b.cross)};
  });
  pools=(b?.pools||[]).map(x=>({...x,chosen:[]}));
  extra=extra.filter(c=>!groups.some(g=>g.pick===c&&g.use));
 }
 function resetSource(){
  groups=[];pools=[];extra=[];pe='';exclude='';locks={};manual=false;stream=0;study=null;data=new Map();
  formKey='';result=null;which=0;
 }
 async function loadStudy(refresh=false){
  if(live)return;
  hideSuggestions();
  const input=$('qpMajor').value;
  if(!input.trim()){problem('输入专业名或缩写，例如金融工程或 FE。');return}
  const request=turn+1;
  await job('正在读取教务处本科生手册',false,async guard=>{
   if(!majors.length||refresh){const a=await service.majors(refresh);guard();majors=a}
   const chosen=C.findMajor(majors,input);
   if(!chosen)throw Error('未找到「'+input+'」。请从本科生手册的专业列表选择。');
   major=chosen;
   const next=await service.study(chosen,year(),term(),refresh);guard();
   const memo=await warm([...next.sports.flatMap(x=>x.codes),...next.streams.flatMap(x=>x.terms[next.index].groups.flat()),...Object.keys(core)],guard);
   const same=study&&study.major.id===next.major.id&&study.major.name===next.major.name&&study.year===next.year&&study.term===next.term;
   const oldPools=same?pools:[];
   if(!same)resetSource();
   study=next;data=memo;$('qpMajor').value=major.name;formKey=queryKey();manual=false;
   setStream(Math.min(stream,study.streams.length-1));
   for(const p of pools){
    const old=oldPools.find(x=>x.note===p.note);
    if(old)p.chosen=old.chosen.filter(c=>(p.options.length?p.options:study.electives).includes(c));
   }
   if(!physical(pe))pe='';
   invalid();showSettings(true);
  });
  if(turn===request&&!stopped&&!$('qpFailure').hidden){
   const match=C.findMajor(majors,input);
   $('qpFailure').lastElementChild.insertAdjacentHTML('beforeend','<div class="qpChips">'+btn('qpProblemSource',match?'查看该专业官网':'查看本科生手册','outline')+btn('qpBlankPlan','改用自选课程排班','outline')+'</div>');
   on('qpProblemSource',()=>readURL(C.page(match?.id||22)));
   on('qpBlankPlan',()=>{
    resetSource();manual=true;formKey=queryKey();invalid();render();
    if(current().record?.items?.length)importDialog();else extraDialog();
   });
  }
 }
 function showSuggestions(all=false){
  if(!majors.length||live)return;
  let s=$('qpMajor').value.toLowerCase().trim(),first=C.findMajor(majors,s);
  found=(all||!s?majors:majors.filter(m=>m===first||m.name.toLowerCase().includes(s)||m.school.includes(s)||C.matches(m,s)));
  alternate=-1;
  $('qpSuggestions').innerHTML=found.map((m,i)=>'<button type="button" id="qpOpt'+i+'" role="option" aria-selected="false" data-pos="'+i+'"><span>'+H(m.name)+'</span><small>'+H(m.school)+'</small></button>').join('')||'<p class="subtle">未找到匹配项</p>';
  $('qpSuggestions').hidden=false;$('qpMajor').setAttribute('aria-expanded','true');
 }
 function hideSuggestions(){
  $('qpSuggestions').hidden=true;$('qpMajor').setAttribute('aria-expanded','false');$('qpMajor').removeAttribute('aria-activedescendant');alternate=-1;
 }
 function chooseMajor(i){if(!found[i])return;$('qpMajor').value=found[i].name;hideSuggestions();totals();clearError()}
 function leave(){
  if(live){stop();return}
  hideSuggestions();$('intake').hidden=false;$('planner').hidden=true;window.scrollTo(0,0);
  $('quickPlan').focus({preventScroll:true});
 }
 async function enter(){
  const ctx=current();if(ctx.busy||live)return;
  pause();$('intake').hidden=true;$('planner').hidden=false;window.scrollTo(0,0);
  $('dropMask').hidden=true;
  if(!started){
   started=true;const t=ctx.term||ctx.record?.term||defaultTerm;
   $('qpTerm').value=/^\d\d(?:10|20)$/.test(t)&&[...$('qpTerm').options].some(o=>o.value===t)?t:defaultTerm;
   $('qpYear').value=String(2000+Number(term().slice(0,2)));
   render();await loadStudy();
  }else render();
 }

 function rowControl(c){
  const lock=inLock(c),d=data.get(c);
  let n='';
  if(lock.length)n=icon('pin')+'<span>'+H(lock.join(' / '))+'</span>';
  else if(d&&fresh(d)){
   const main=d.rows.filter(x=>S.kind(x)==='main'&&S.open(x));
   const fit=main.filter(x=>{const ar=S.slots(x);return ar.length&&ar.every(t=>!S.reason(t,filters))});
   n=!d.rows.length?'未查到班次':fit.length?(T.byTeacher(main).length?T.byTeacher(main).length+' 位老师':'选老师')+' · '+fit.length+' 班':'无符合班次';
  }else n='选老师 / 班次';
  return '<button class="link qpLock'+(lock.length?' pinned':'')+'" data-lock="'+H(c)+'" aria-label="'+H(c)+' 选择老师与班次" title="查看或固定 '+H(c)+' 的老师和班次">'+n+icon('right')+'</button>';
 }
 function label(c){
  const n=names(c),u=knownUnit(c);
  return '<span class="qpName"><strong>'+H(c)+'</strong>'+(n?'<span title="'+H(n)+'">'+H(n)+'</span>':'')+'</span>'+(u?'<small class="qpUnits">'+H(u)+' 学分</small>':'');
 }
 function line(c,idx=-1){
  const item=groups[idx],alts=item?.options||[],checked=!item||item.use;
  let body='<div class="qpRow'+(!checked?' off':'')+'"><label><input type="checkbox" '+(checked?'checked ':'')+(item?'data-use="'+idx+'"':'data-remove="'+H(c)+'"')+' aria-label="'+H(c)+'">'+label(c)+'</label>';
  if(alts.length>1)body+='<div class="select qpAlt"><select aria-label="'+H(c)+' 二选一或多选一" data-alt="'+idx+'">'+alts.map(a=>option(a,a+(data.get(a)?.error&&fresh(data.get(a))?' · 未开出':''),a===c)).join('')+'</select>'+icon('down')+'</div>';
  return body+(checked?rowControl(c):'<span class="subtle">已跳过</span>')+'</div>';
 }
 function render(){
  const b=piece(),s=study;
  $('qpSummary').hidden=!s;$('qpSource').hidden=!s;
  $('qpCourseTitle').textContent=manual?'自选课程':s?(stale()?'上次读取 · ':'')+yearName(s.studyYear)+(s.semester===1?'上':'下')+' · '+(b.annual?'学年课程':'修读计划'):'本学期课程';
  if(s){
   let html='<div class="qpMeta"><span title="'+H(s.majorDoc.label)+'">'+H(s.year)+' 级 · '+H(s.major.name)+' · 第 '+b.page+' 页</span>';
   if(s.streams.length>1)html+=select('qpStream','专业方向',s.streams.map((v,i)=>option(i,v.name,i===stream)).join(''));
   html+='</div>';
   $('qpSummary').innerHTML=html;
  }else $('qpSummary').innerHTML='';
  const sections=[];
  if(s){
   if(b.annual||b.cross)sections.push(tip(b.cross?H(b.notes[0]):'官网只列出全学年安排。请勾选本学期修读的课程。',true));
   sections.push(groups.map((g,i)=>line(g.pick,i)).join(''));
   for(const [i,p] of pools.entries()){
    const pool=p.options.length?p.options:p.columnOnly?[]:s.electives;
    const title=p.streamElective?s.streams[stream].name+'选修':p.options.length?'课程选择':'专业选修';
    sections.push('<div class="qpPool"><div class="qpLine"><strong>'+H(title)+' · 已选 '+p.chosen.length+' / '+p.take+(p.max>p.take?'–'+p.max:'')+'</strong><button class="link" data-pool="'+i+'">'+(pool.length?pool.length+' 门可查':'填写课程')+icon('right')+'</button></div><div class="subtle">'+H(p.note)+'</div>'+p.chosen.map(c=>'<div class="qpLine qpPicked">'+label(c)+rowControl(c)+'</div>').join('')+'</div>');
   }
   if(b.notes.length&&!b.annual&&!b.cross)sections.push(tip(b.notes.map(H).join('<br>')));
   if(!groups.length&&!pools.length&&!b.notes.length)sections.push(tip('本学期没有可直接识别的推荐课号，可查看原文并补充课程。',true));
   if(s.sports.length){
    const count=s.sports.filter(x=>x.codes.some(c=>data.get(c)?.rows.length)).length;
    const any=s.sports.some(x=>x.codes.some(c=>data.has(c)));
    const msg=pe?physical(pe)+' · '+pe:s.sports.length+' 个项目'+(any?' · '+count+' 个已查到班次':'')+' · 每学期选一项';
    sections.push('<div class="qpSport"><div class="qpSportIcon">'+icon('ball')+'</div><div><strong>体育与健康</strong><p>'+H(msg)+'</p></div><button id="qpSport" class="outline">'+(pe?'更换项目':'选择项目')+icon('right')+'</button></div>');
    if(pe)sections.push('<div class="qpPEInfo"><button id="qpRemovePE" class="link">暂不排体育</button>'+rowControl(pe)+'</div>');
   }else if(s.studyYear===1)sections.push(tip('体育计划未解析。'+H(s.peError||'请查看教务处的体育与健康规定。')+' '+btn('qpReadPE','查看规定'),true));
  }else if(!manual){
   sections.push('<div class="qpBlank">'+icon('book')+'<b>'+(live?'正在读取教务处修读计划…':'读取专业与学期，获取推荐课程')+'</b><span>也可直接补充课号或沿用预选课程，按时间排班。</span></div>');
  }
  $('qpCurriculum').innerHTML=sections.join('');
  if($('qpStream'))$('qpStream').onchange=e=>{setStream(+e.target.value);invalid();render()};
  if($('qpSport'))on('qpSport',()=>sportDialog());
  if($('qpRemovePE'))on('qpRemovePE',()=>{pe='';invalid();render()});
  if($('qpReadPE'))on('qpReadPE',()=>readURL(C.page(367)));
  $('qpOther').innerHTML=(extra.length?'<div class="qpSectionLabel">补充课程</div>'+extra.map(c=>line(c)).join(''):'')+
    (study||manual?'<div class="qpCore"><div class="qpLine"><b>英语、通识与其他课程</b><small>按个人进度补充</small></div><div class="qpChips">'+Object.keys(core).filter(c=>!groups.some(g=>g.options.includes(c))&&!pools.some(p=>p.chosen.includes(c))).map(c=>'<button data-core="'+c+'" title="'+H(core[c])+'" aria-pressed="'+extra.includes(c)+'">'+icon(extra.includes(c)?'check':'plus')+c+'</button>').join('')+'</div></div>':'');
  let note='';
  if(s){
   const offline=service.indexFile?.stale||s.majorDoc.stale||s.peDoc?.stale;
   note+=tip((offline?'教务处暂时无法连接，已使用本机保存的原文。':'教务处修读计划 · '+H(s.majorDoc.at)+'　')+btn('qpRaw','查看推荐表摘录')+(s.peDoc?'　'+btn('qpPEPolicy','体育规定'):'')+'<br>专业推荐表可能未列出全部大学核心课。请按个人进度、豁免和先修要求补充。',offline);
  }else if(!live)note=tip('可从 '+btn('qpMajorSite',major?H(major.name)+'官网':'本科生手册')+' 核对原文。');
  $('qpCaveats').innerHTML=note;
  if($('qpRaw'))on('qpRaw',()=>modal('推荐表摘录','<p>'+H(s.majorDoc.label)+' · 第 '+b.page+' 页</p><p>'+H(s.streams[stream].name)+'</p><pre>'+H(b.raw)+'</pre><p>按原文标记的方向、脚注和先修条件核对。课程名称和学分仅展示能在文件中对应到的部分。</p>',[['打开原文',()=>readURL(s.majorDoc.url)],['关闭',close,'button primary']]));
  if($('qpPEPolicy'))on('qpPEPolicy',()=>readURL(s.peDoc.url));
  if($('qpMajorSite'))on('qpMajorSite',()=>readURL(C.page(major?.id||22)));
  renderFilters();totals();
 }
 function renderFilters(){
  $('qpEarly').checked=!!filters.early;$('qpLate').checked=!!filters.late;$('qpWeekend').checked=!!filters.weekend;$('qpFriday').checked=filters.days.includes(4);$('qpOrder').value=filters.pref;
  $('qpFree').innerHTML=S.days.map((d,i)=>'<button data-day="'+i+'" aria-label="'+d+'不排课" aria-pressed="'+(filters.days.includes(i)||filters.weekend&&i>=5)+'" '+(filters.weekend&&i>=5?'disabled':'')+'>'+d[1]+'</button>').join('');
  $('qpBlocks').innerHTML=filters.blocks.map((x,i)=>'<button data-block="'+i+'" aria-label="删除禁排时段 '+i+'">'+(S.days[x.day]||'每天')+' '+S.hm(x.start)+'–'+S.hm(x.end)+icon('close')+'</button>').join('');
 }
 function changeDay(i){
  if(filters.days.includes(i))filters.days=filters.days.filter(d=>d!==i);else filters.days.push(i);
  invalid();render();
 }
 function blockDialog(){
  const day=select('qpBlockDay','禁排日期',option(-1,'每天')+S.days.map((q,i)=>option(i,q)).join(''));
  modal('指定不排课时段','<div class="formGrid"><label>星期'+day+'</label><label>开始时间<input id="qpFrom" type="time" value="12:00"></label><label>结束时间<input id="qpTo" type="time" value="14:00"></label></div><div id="dialogError" role="alert" class="invalid"></div>',[['取消',close],['添加时段',()=>{
   const minutes=s=>{const [h,m]=s.split(':');return +h*60+(+m)};
   const day=+$('qpBlockDay').value,start=minutes($('qpFrom').value),end=minutes($('qpTo').value);
   if(!(start>=0&&end>start&&end<=1440))throw Error('结束时间应晚于开始时间。');
   if(!filters.blocks.some(x=>x.day===day&&x.start===start&&x.end===end))filters.blocks.push({day,start,end});
   close();invalid();render();
  },'button primary']]);
 }

 function extraDialog(){
  if(stale()&&!noMode()){problem('请先读取新的学期和专业，再补充课程。');return}
  modal('补充课程','<p>可填多个课程代码，空格、逗号或换行分隔。班次会按排课偏好查找。</p><textarea id="qpCodes" rows="3" maxlength="600" placeholder="ENG1002 GFH1000 CEC2000"></textarea><div id="dialogError" class="invalid"></div>',[['取消',close],['加入排课',()=>{
   const codes=uniq(P.up($('qpCodes').value).split(/[\s,，、;；]+/));
   if(!codes.length||codes.find(c=>!S.codeRe.test(c)))throw Error('请只输入有效课号，例如 MAT1002。');
   addExisting(codes.map(code=>({code})),false);close();
  },'button primary']]);
  $('qpCodes').focus();
 }
 function addExisting(items,pin,only=false){
  const codes=uniq(items.map(x=>x.code));
  if(codes.length!==items.length||!codes.length||codes.some(c=>!S.codeRe.test(c)))throw Error('每行需有一个唯一的课程代码。请在原课表中补全课程代码。');
  if(uniq([...codes,...only?[]:selected()]).length>30)throw Error('一次最多排 30 门。');
  const sports=codes.filter(c=>/^PED1[12]\d{2}[FM]?$/.test(c));
  if(sports.length>1)throw Error('本学期只能选一个体育项目。');
  if(sports.length&&study?.sports.length&&(!physical(sports[0])||sports[0].slice(0,7)===exclude))throw Error('体育代码与当前学期不符，或已选过同一运动。请在体育项目里选择。');
  if(!only&&sports.length&&!study?.sports.length&&selected().some(c=>/^PED1[12]\d{2}[FM]?$/.test(c)&&!sports.includes(c)))throw Error('请先取消另一门体育。');
  for(const g of groups)if(g.options.filter(c=>codes.includes(c)).length>1)throw Error('同一组替代课只能选一门，涉及 '+g.options.join('、')+'。');
  if(noMode()){manual=true;formKey=queryKey()}
  if(only){
   groups.forEach(g=>g.use=false);pools.forEach(p=>p.chosen=[]);
   pe='';extra=[];locks={};
  }
  for(const x of items){
   const c=x.code,g=groups.find(g=>g.options.includes(c));
   if(physical(c))pe=c;
   else if(g){g.use=true;g.pick=c}
   else if(!selected().includes(c))extra.push(c);
   if(pin)locks[c]={main:x.section||'',tut:x.tut||'',lab:x.lab||'',...T.teacherPins(x)};
   else if(T.hasTeacher(x))locks[c]=T.teacherPins(x);
  }
  invalid();render();
 }
 function importDialog(){
  const {record,term:t,career}=current();
  if(!record?.items?.length)return;
  if((record.term||t)&&(record.term||t)!==term()||(record.career||career)!=='UG'||!noMode()&&stale()){problem('请先选择与预选课程一致的本科学期并读取计划。');return}
  modal('沿用预选课程','<p>将「'+H(record.name)+'」的课程代码并入当前清单。同一替代组优先沿用预选课程，原文件不变。已指定的老师会一并保留，可在课程旁更改。</p><p class="qpChips">'+record.items.map(v=>'<span>'+H(v.code||'班号 '+v.nbr)+'</span>').join('')+'</p><label class="check"><input type="checkbox" id="qpOldOnly">只排预选课表中的课程</label><label class="check"><input type="checkbox" id="qpPinOld">固定原讲课、辅导和实验班别</label><div id="dialogError" class="invalid"></div>',[['取消',close],['并入清单',()=>{
   const pin=$('qpPinOld').checked;
   if(pin&&record.items.some(x=>!x.section||/^\d+$/.test(x.tut)||/^\d+$/.test(x.lab)))throw Error('固定时需填写班别，例如 L01、T02。只有数字班号时请取消固定。');
   const only=$('qpOldOnly').checked;
   addExisting(record.items,pin,only);close();
  },'button primary']]);
 }
 function poolDialog(i){
  const item=pools[i],options=uniq(item.options.length?item.options:item.columnOnly?[]:study.electives),max=item.max||item.take;
  const chosen=new Set(item.chosen);
  const used=selected().filter(c=>!chosen.has(c));
  const intro='按方向和先修要求选择，最多 '+max+' 门。'+(!item.options.length?'下列候选来自官网课程目录，各方向适用范围以原文为准。':'');
  modal('选择课程','<div class="qpWide"><p>'+H(item.note)+'</p><p>'+H(intro)+'</p>'+(options.length?'<input id="qpElectiveSearch" placeholder="搜索课程名称或代码" aria-label="搜索候选课程"><div id="qpElectives"></div>':'<input id="qpElectiveCodes" placeholder="输入官网规定范围内的课号" value="'+H(item.chosen.join(' '))+'">')+'<div class="invalid" id="dialogError" role="alert"></div></div>',[['查看原文',()=>readURL(study.majorDoc.url)],['确定',()=>{
   const values=options.length?[...chosen]:uniq(P.up($('qpElectiveCodes').value).split(/[\s,，、]+/));
   if(values.length>max||values.some(c=>!S.codeRe.test(c)||used.includes(c)))throw Error('请选不重复的有效课号，最多 '+max+' 门。');
   const bad=item.exclusive?.find(g=>g.filter(c=>values.includes(c)||used.includes(c)).length>1);
   if(bad)throw Error('官网将 '+bad.join('、')+' 列为替代课，请只选一门。');
   item.chosen=values;close();invalid();render();
  },'button primary']]);
  if(!options.length)return;
  function list(){
   const q=$('qpElectiveSearch').value.trim().toUpperCase();
   $('qpElectives').innerHTML=options.filter(c=>(c+' '+names(c)).toUpperCase().includes(q)).map(c=>'<label class="qpChoice"><input type="checkbox" data-value="'+H(c)+'" '+(chosen.has(c)?'checked ':'')+(used.includes(c)?'disabled':'')+'>'+label(c)+(used.includes(c)?'<small>已在清单</small>':'')+'</label>').join('')||'<p>没有符合的课号。</p>';
  }
  $('qpElectiveSearch').oninput=list;
  $('qpElectives').onchange=e=>{
   const c=e.target.dataset.value;
   if(e.target.checked&&chosen.size>=max){$('dialogError').textContent='最多可选 '+max+' 门，请先取消一门。';e.target.checked=false;return}
   $('dialogError').textContent='';
   if(e.target.checked)chosen.add(c);else chosen.delete(c);
  };
  list();
 }
 async function readOnly(codes,force,then){
  let ok=false;
  await job('正在读取 SIS 班次',true,async guard=>{
   await service.prepare(term(),codes,filters,locks,{force,listOnly:true,onData:list=>{guard();list.forEach(x=>data.set(x.code,x))}});
   guard();ok=true;invalid();
  });
  if(ok&&active())then();
 }
 function sportDialog(){
  if(stale()){problem('请先重新读取专业和学期。');return}
  const sports=study.sports,all=sports.flatMap(x=>x.codes);
  let draft=pe,prev=exclude;
  const msg=study.year>=2025?'每学期选一项，两个学期不能重复同一运动。':'请按所在年级的体育课程规定选择。';
  const prevMenu=study.semester===2&&sports.length>1?'<label>上学期学过'+select('qpLastSport','上学期运动',option('','未指定')+sports.map(x=>option(x.key,x.name,x.key===prev)).join(''))+'</label>':'';
  modal('选择体育项目','<div class="qpWide"><p>'+H(msg)+'</p><div class="qpSportSearch"><input id="qpSportQuery" placeholder="按运动名称或代码搜索" aria-label="搜索运动">'+prevMenu+'</div><div class="qpLine qpSportStats"><span class="subtle" id="qpSportStatus"></span>'+btn('qpReloadSports',icon('refresh')+'查询全部班次')+'</div><div id="qpSportOptions" role="group" aria-label="体育项目"></div><div class="invalid" id="dialogError"></div><p class="subtle">班数已过滤禁排时段。实际名额、分班资格和与其他课程的冲突将在后续核对。</p></div>',[['暂不选',()=>{draft='';confirmPE()}],['选定项目',()=>{if(!draft)throw Error('请选择一项运动。');confirmPE()},'button primary']]);
  function confirmPE(){pe=draft;exclude=prev;close();invalid();render()}
  function list(){
   const query=$('qpSportQuery').value.trim().toUpperCase();let count=0,total=0,known=0,html='';
   for(const x of sports){
    let has=false;
    for(const code of x.codes){
     const r=data.get(code),n=choiceName(x,code);
     if(r){known++;has=has||!!r.rows.length;total+=r.rows.length}
     if(!(n+code).toUpperCase().includes(query))continue;
     const can=r?.rows.filter(o=>S.kind(o)==='main'&&S.open(o)&&S.slots(o).length&&S.slots(o).every(t=>!S.reason(t,filters))).length;
     const banned=x.key===prev;
     const msg=banned?'上学期已修':!r?'尚未查询':!r.rows.length?'未查到开课':!can?'无符合班次':can+' 班符合';
     html+='<button data-sport="'+H(code)+'" aria-pressed="'+(code===draft)+'" '+(banned?'disabled':'')+' class="qpPE'+(banned||r&&!can?' muted':'')+'"><strong>'+H(n)+'</strong><small>'+H(code)+' · '+H(msg)+(!banned&&r&&!fresh(r)?'（旧）':'')+'</small>'+(code===draft?icon('check'):'')+'</button>';
    }
    if(has)count++;
   }
   $('qpSportStatus').textContent=sports.length+' 个项目'+(known?' · '+count+' 项有记录，共 '+total+' 班':' · '+all.length+' 个课号');
   $('qpSportOptions').innerHTML=html||'<p>没有匹配的运动。</p>';
  }
  $('qpSportQuery').oninput=list;
  if($('qpLastSport'))$('qpLastSport').onchange=e=>{prev=e.target.value;if(prev&&draft.startsWith(prev))draft='';list()};
  $('qpSportOptions').onclick=e=>{
   const target=e.target.closest('button[data-sport]');if(!target||target.disabled)return;
   draft=target.dataset.sport;$('dialogError').textContent='';list();$('qpSportOptions').querySelector('[aria-pressed=true]')?.focus({preventScroll:true});
  };
  on('qpReloadSports',async()=>{
   const needs=all.filter(c=>!fresh(data.get(c)));close();
   await readOnly(needs.length?needs:all,!needs.length,()=>sportDialog());
  });
  list();
 }

 function prettyTimes(x){
  const lines=mergeSlots(x.times||S.slots(x)),m=new Map();
  for(const z of lines){
   const k=S.hm(z.start)+'–'+S.hm(z.end)+(z.room?' · '+nice(z.room):'');
   m.set(k,[...m.get(k)||[],S.days[z.day]]);
  }
  return [...m].map(([k,days])=>days.join('、')+' '+k).join(' / ');
 }
 async function chooseClass(code){
  if(stale()){problem('请先读取新条件对应的修读计划。');return}
  if(!fresh(data.get(code))&&!(result&&$('qpSettings').hidden)){
   await readOnly([code],false,()=>showClass(code));return;
  }
  showClass(code);
 }
 function showClass(code,previous){
  const rec=data.get(code);
  if(!rec)return;
  const src=S.optionsFor(rec,filters),cur=result?.plans[which]?.choices.find(c=>c.item.code===code);
  const kept={...locks[code]},pending={...kept};
  const tabs=T.components.filter(k=>src.groups[k].length||kept[k]||kept[T.teacherKey(k)]);
  const teacherPools={};
  const title=v=>T.teachers(v).join('、')||'老师待定';
  const details=v=>[v.section,prettyTimes(v)||'时间待定',v.problem].filter(Boolean).join(' · ');
  const current=cur?cur.parts.map(v=>'<div class="qpCurrentLine"><b>'+H(types[v.type]+' '+S.showName(v))+'</b><span>'+H(title(v))+'</span></div>').join(''):'';
  function group(k){
   const list=src.groups[k],key=T.teacherKey(k),people=T.byTeacher(list);
   const selected=people.find(x=>T.keyOf(x.name)===T.keyOf(kept[key]));
   if(selected)pending[key]=selected.name;
   else if(kept[key])people.unshift({name:kept[key],rows:[],stale:true});
   teacherPools[k]=people;
   const choices=[{name:'',rows:list},...people];
   const chips=choices.map(({name,rows,stale},i)=>{
    const usable=rows.filter(x=>!x.problem),sections=rows.map(x=>x.section);
    const text=stale?'本次未查到':!rows.length?'未查到班次':!usable.length?'暂无可选班次':
       name?sections.slice(0,3).join(' / ')+(rows.length>3?' 等 '+rows.length+' 班':''):usable.length+' 个可选班次';
    return '<button type="button" class="qpInstructor'+(!usable.length?' unavailable':'')+'" data-teacher="'+k+'" data-choice="'+i+'" aria-pressed="'+((pending[key]||'')===name)+'" title="'+H([name||'不限老师',...rows.map(details)].join('\n'))+'"><span>'+H(name||'不限老师')+'</span><small>'+H(text)+'</small></button>';
   }).join('');
   const search=people.length>6?'<input type="search" id="qpFind'+k+'" aria-label="搜索'+types[k]+'老师" placeholder="搜索老师姓名" autocomplete="off">':'';
   return '<section class="qpTeaching"><div class="qpTeachHead"><h3>'+types[k]+'老师</h3><small id="qpCount'+k+'"></small>'+search+'</div>'+
    (people.length?'<div class="qpPeople" id="qpPeople'+k+'" role="group" aria-label="'+types[k]+'老师">'+chips+'</div>':'<div class="subtle">SIS 暂未公布老师，可以按班次安排。</div>')+
    '<label class="qpLockField"><span>'+types[k]+'班</span>'+select('qpL'+k,types[k]+'班','')+'</label>'+
    '<div class="qpMeetings" id="qpMeet'+k+'"></div></section>';
  }
  const top=cur?'<div class="qpCurrent"><div class="qpLine"><strong>本方案</strong>'+btn('qpPinCurrent',icon('pin')+'固定本方案班次')+'</div>'+current+'</div>':'';
  const intro=tabs.length?'<div class="qpTeachIntro"><span>只选老师时，自动搭配这位老师的班次。</span>'+btn('qpFreeCourse','全部不限')+'</div>':tip(H(rec.error||'未查到可用班次。'),true);
  const view='<div class="qpWide qpTeacherPicker">'+(names(code)?'<div class="qpCourseCaption">'+H(names(code))+'</div>':'')+top+intro+tabs.map(group).join('')+'<div class="subtle" id="qpLockInfo" aria-live="polite"></div><div id="dialogError" role="alert" class="invalid"></div></div>';
  function settings(){
   return Object.fromEntries(Object.entries(pending).filter(([k,v])=>!!v));
  }
  function saveLock(){
   const next=settings();
   const test=S.optionsFor(rec,filters,next);
   if(Object.keys(next).length&&!test.items.length)throw Error(test.reason||'所选老师和班次不能搭配，请调整选择。');
   if(Object.keys(next).length)locks[code]=next;else delete locks[code];
   close();invalid();render();
   if(cur||previous)return generate();
  }
  const actions=[['刷新班次',()=>{close();return readOnly([code],true,()=>showClass(code,!!cur||previous))},'ghost'],['关闭',close]];
  if(tabs.length)actions.push([cur||previous?'更新并重排':'保存选择',saveLock,'button primary']);
  modal(code+' · 老师与班次',view,actions);
  function update(note=''){
   $('dialogError').textContent='';
   const next=settings(),valid=S.optionsFor(rec,filters,next);
   const teacherIssues=valid.items.length?'':valid.reason;
   const n=src.groups.main.find(r=>r.section===pending.main),g=n&&rec.links?.[n.nbr];
   const links=g?['tut','lab'].flatMap(k=>src.groups[k].filter(v=>g[k]?.includes(v.nbr)).map(v=>v.section)):[];
   const hint=teacherIssues||g?.blocked||(links.length?'已核对的关联班 · '+links.join(' / '):valid.items.some(x=>!x.proven)?'生成课表时将从 SIS 核对关联班。':'');
   $('qpLockInfo').textContent=[note,hint].filter(Boolean).join(' ');
   $('qpLockInfo').classList.toggle('qpWarn',!!teacherIssues);
  }
  function renderGroup(k){
   const list=src.groups[k],key=T.teacherKey(k),name=pending[key]||'';
   const rows=list.filter(x=>T.teaches(x,name)),available=rows.filter(x=>!x.problem);
   const missing=pending[k]&&!rows.some(v=>v.section===pending[k]);
   $('qpCount'+k).textContent=(name?name+' · ':'')+available.length+' 班符合时间';
   const holder=$('qpPeople'+k);
   if(holder)for(const b of holder.children){
    const value=teacherPools[k][+b.dataset.choice-1]?.name||'';
    b.setAttribute('aria-pressed',String(value===name));
   }
   $('qpL'+k).innerHTML=option('','自动安排',!pending[k])+
     (missing?option(pending[k],pending[k]+' · 当前不可用',true):'')+
     rows.map(x=>option(x.section, S.showName(x)+' · '+title(x)+' · '+(prettyTimes(x)||'时间待定')+(x.problem?' · '+x.problem:''),pending[k]===x.section)).join('');
   const display=pending[k]?rows.filter(x=>x.section===pending[k]):rows;
   $('qpMeet'+k).innerHTML=display.map(x=>'<div class="qpMeetRow'+(x.problem?' qpWarn':'')+'"><strong>'+H(x.section)+'</strong><div><span>'+H(title(x))+'</span><small>'+H(prettyTimes(x)||'时间待定')+'</small>'+
     (x.meetings.some(m=>m.period)?'<small>'+H(uniq(x.meetings.map(m=>m.period)).join(' / '))+'</small>':'')+'</div>'+(x.problem?'<em>'+H(x.problem)+'</em>':'')+'</div>').join('');
  }
  for(const k of tabs){
   const search=$('qpFind'+k),holder=$('qpPeople'+k),key=T.teacherKey(k);
   if(search)search.oninput=()=>{
    const q=search.value.normalize('NFKC').trim().toLowerCase();
    for(const b of holder.children){
     const person=teacherPools[k][+b.dataset.choice-1];
     b.hidden=!!person&&!!q&&!T.keyOf(person.name).includes(q)&&pending[key]!==person.name;
    }
   };
   if(holder)holder.onclick=e=>{
    const b=e.target.closest('button[data-teacher]');
    if(!b)return;
    const name=teacherPools[k][+b.dataset.choice-1]?.name||'';
    pending[key]=name;
    let note='';
    if(name&&pending[k]&&!src.groups[k].some(r=>r.section===pending[k]&&T.teaches(r,name))){
     note='原固定班次 '+pending[k]+' 不由该老师授课，已改为自动安排。';
     pending[k]='';
    }
    renderGroup(k);update(note);
   };
   $('qpL'+k).onchange=e=>{pending[k]=e.target.value;renderGroup(k);update()};
   renderGroup(k);
  }
  function reset(usePlan){
   for(const k of tabs){
    const selected=usePlan&&cur.parts.find(r=>r.type===k),tk=T.teacherKey(k);
    pending[k]=selected?.section||'';
    if(!selected||!T.teaches(selected,pending[tk]))pending[tk]='';
    const search=$('qpFind'+k);if(search){search.value='';search.oninput()}
    renderGroup(k);
   }
   update();
  }
  if(tabs.length)on('qpFreeCourse',()=>reset(false));
  if(cur)on('qpPinCurrent',()=>reset(true));
  update();
 }
 function failed(res,records){
  showSettings();
  const edits=S.relax(records,filters,locks);
  const tips=[];
  for(const b of res.blocks||[]){
   const alt=groups.find(g=>g.pick===b.code)?.options.filter(x=>x!==b.code)||[];
   for(const x of alt)if(!data.get(x)?.error)tips.push({name:'改选 '+x,code:b.code,next:x});
  }
  if(Object.keys(locks).length&&S.solve(records,filters,{},{known:false,first:true,budget:5000}).plans.length)tips.push({name:'取消老师与班次限制',clear:true});
  const suggestions=[...tips,...edits];
  let html='<p>'+res.errors.map(H).join('<br>')+'</p>';
  if(suggestions.length)html+='<p>可以尝试调整，所选课程会保留。变更后会重新核对班次。</p><div class="qpChips">'+suggestions.map((s,i)=>btn('qpSuggest'+i,H(s.name),'outline')).join('')+'</div>';
  problem(res.incomplete?'仍有部分关联班未核对，可继续生成。':res.truncated?'还没搜完全部组合。':'未找到符合条件的完整课表',html);
  suggestions.forEach((s,i)=>on('qpSuggest'+i,()=>{
   if(s.clear)locks={};else if(s.next)groups.find(g=>g.pick===s.code).pick=s.next;else filters=s.filters;
   invalid();render();return generate();
  }));
 }
 async function generate(more=false){
  if(live||stale()||noMode())return;
  const codes=selected();
  if(!codes.length||codes.length>30){problem('请保留 1–30 门课程。');return}
  const force=$('qpRefresh').checked;
  clearError();
  await job('准备读取班次与上课时间',true,async guard=>{
   const out=await service.prepare(term(),codes,filters,locks,{more,force,onData:rows=>{guard();for(const r of rows)data.set(r.code,r)}});
   guard();$('qpRefresh').checked=false;
   if(!out.result.plans.length){result=null;failed(out.result,out.data);return}
   if(!out.result.plans.every(p=>p.choices.length===codes.length&&p.choices.every((x,i)=>x.item.code===codes[i])&&S.verify(p,filters,locks)))throw Error('课程与班次复核未通过，请刷新后重试。');
   result={...out.result,records:out.data,term:term(),codes,saveError:out.saveError,cart:out.cart};which=0;showPlan();
  });
 }
 function showPlan(){
  if(!result?.plans.length||stale())return;
  clearError();$('qpSettings').hidden=true;$('qpResults').hidden=false;$('qpSources').hidden=true;$('qpChange').hidden=false;
  $('qpTitle').textContent='课表方案';
  const prefs=[];
  const teacherCount=selected().filter(c=>T.hasTeacher(locks[c])).length;
  if(teacherCount)prefs.push(teacherCount+' 门已选老师');
  if(filters.early)prefs.push('无早八');if(filters.late)prefs.push('无晚课');if(filters.weekend)prefs.push('周末无课');
  if(filters.days.length)prefs.push(filters.days.map(i=>S.days[i]).join('、')+'无课');
  if(filters.blocks.length)prefs.push(filters.blocks.length+' 个禁排时段');
  $('qpResultHead').innerHTML='<span>'+H([study?study.major.name:'自选课程',P.termName(term()),result.codes.length+' 门'].join(' · '))+'</span>'+prefs.map(x=>'<small>'+H(x)+'</small>').join('');
  $('qpPlans').innerHTML=result.plans.map((p,i)=>'<button data-which="'+i+'" aria-pressed="false"><b>方案 '+(i+1)+'</b><span>'+p.count+' 天 · '+S.hm(p.earliest)+'–'+S.hm(p.latest)+'</span></button>').join('');
  draw();window.scrollTo(0,0);
 }
 function draw(){
  const plan=result.plans[which],items=plan.choices;
  const changes=items.flatMap((x,i)=>{
   const base=result.plans[0].choices[i];
   if(x.key===base.key)return [];
   const label=['section','tut','lab'].filter(k=>x.item[k]!==base.item[k]).map(k=>(base.item[k]||'无')+' → '+(x.item[k]||'无'));
   const before=T.teachers(base.parts[0]).join('、'),after=T.teachers(x.parts[0]).join('、');
   if(before!==after)label.push((before||'待定')+' → '+(after||'待定'));
   return ['<button data-lock="'+H(x.item.code)+'">'+H(x.item.code+' '+(label.join('、')||x.parts[0].nbr))+'</button>'];
  });
  $('qpCompare').hidden=!which||!changes.length;
  $('qpCompare').innerHTML='<b>相比方案 1</b>'+changes.join('');
  for(const b of $('qpPlans').children)b.setAttribute('aria-pressed',String(+b.dataset.which===which));
  $('qpWeekTitle').textContent='方案 '+(which+1)+' · 每周课表';
  $('qpMetrics').textContent=plan.count+' 天有课　'+S.hm(plan.earliest)+' 最早　'+S.hm(plan.latest)+' 最晚';
  const slots=mergeSlots(items.flatMap((v,i)=>v.times.map(t=>({...t,color:i%8}))));
  const first=Math.min(9,Math.floor(plan.earliest/60)),last=Math.max(18,Math.ceil(plan.latest/60));
  const days=Math.max(5,...slots.map(x=>x.day+1)),hours=last-first;
  const rowHeight=slots.some(s=>s.end-s.start<45)?71:57;
  const blockHeight=hours*rowHeight;
  let marks='';
  for(let j=0;j<hours;j++)marks+='<span style="height:'+rowHeight+'px">'+S.hm((first+j)*60)+'</span>';
  let html='<div class="qpGrid" style="--n:'+days+';--tick:'+rowHeight+'px"><div class="qpGridHead"><span>时间</span>'+S.days.slice(0,days).map((s,i)=>'<strong class="'+(!slots.some(t=>t.day===i)?'free':'')+'">'+s+'</strong>').join('')+'</div><div class="qpGridBody"><div class="qpHours">'+marks+'</div>';
  for(let d=0;d<days;d++){
   const day=slots.filter(x=>x.day===d).sort((a,b)=>a.start-b.start);
   html+='<div class="qpDay'+(!day.length?' rest':'')+'" style="height:'+blockHeight+'px" data-column="'+d+'">';
   if(!day.length)html+='<span>无课</span>';
   const runs=[];
   for(const s of day){
    let line=runs.at(-1);
    if(!line||line.end<=s.start){line={end:s.end,group:[]};runs.push(line)}
    line.group.push(s);line.end=Math.max(line.end,s.end);
   }
   for(const line of runs)for(const [pos,s] of line.group.entries()){
    const y=(s.start/60-first)*rowHeight,h=(s.end-s.start)*rowHeight/60;
    const time=S.hm(s.start)+'–'+S.hm(s.end);
    const title=[s.code,names(s.code),s.section,S.days[d],time,s.room,s.teacher,s.period].filter(Boolean).join(' · ');
    const cls=h<43?' tiny':h<66?' short':'';
    const count=line.group.length;
    html+='<button class="qpEvent qpTint'+s.color+cls+'" data-lock="'+H(s.code)+'" aria-label="'+H(title)+'" title="'+H(title)+'" style="top:'+(y+1)+'px;height:'+(Math.max(7,h-2))+'px;left:calc('+pos*100/count+'% + 2px);width:calc('+100/count+'% - 4px)"><b>'+H(s.code)+' <em>'+H(s.section)+'</em></b><small>'+time+'</small>'+(h>65?'<small>'+H(nice(s.room)||'教室待定')+'</small>':'')+'</button>';
   }
   html+='</div>';
  }
  $('qpWeek').innerHTML=html+'</div></div><div class="qpAgenda">'+S.days.map((s,d)=>{
   const t=slots.filter(x=>x.day===d).sort((a,b)=>a.start-b.start);
   if(!t.length&&d>4)return '';
   return '<div class="qpAgDay"><b>'+s+'</b><div>'+(t.map(x=>'<button class="qpTint'+x.color+'" data-lock="'+H(x.code)+'"><strong>'+H(x.code)+' '+H(x.section)+'</strong><span>'+S.hm(x.start)+'–'+S.hm(x.end)+' '+H([nice(x.room),T.teachers(x).join('、')].filter(Boolean).join(' · '))+'</span></button>').join('')||'<span class="subtle">无课</span>')+'</div></div>';
  }).join('')+'</div>';
  $('qpClasses').innerHTML=items.map((v,i)=>{
   const x=v.item,lock=inLock(x.code);
   return '<button data-lock="'+H(x.code)+'" class="qpClassItem"><span class="qpSwatch qpTint'+i%8+'"></span><span><strong>'+H(x.code)+(lock.length?icon('pin'):'')+'</strong><span>'+H(names(x.code)||v.label)+'</span><span class="qpTeacherLine">'+H(T.teachers(v.parts[0]).join('、')||'讲课老师待定')+'</span><small>'+v.parts.map(p=>H(S.showName(p)+(p.type!=='main'&&T.teachers(p).length?' '+T.teachers(p).join('、'):''))).join(' · ')+'</small></span>'+icon('right')+'</button>';
  }).join('');
  $('qpUnlock').hidden=!Object.keys(locks).some(k=>inLock(k).length);
  $('qpMore').hidden=!!result.exhausted||!result.records.some(r=>r.rows.some(x=>S.kind(x)!=='main')&&r.rows.some(x=>S.kind(x)==='main'&&!r.links[x.nbr]&&S.open(x)));
  let text='SIS 班次 · '+dateLabel(Math.min(...result.records.map(r=>r.at)))+' 起查询。点击课程可选老师、固定班次或查看教室和日期。';
  if(result.truncated)text+=' 组合较多，本次展示已找到的优选方案。';
  if(result.incomplete)text+=' 部分班次仍待核对。';
  if(result.exhausted)text+=' 当前条件下没有更多可核对的搭配。';
  if(result.saveError)text+=' 本次数据未能保存到本机。';
  const left=pending();
  $('qpFootnote').innerHTML=(left.length?tip(H(left.join(' · '))+'。本次只排勾选的课程。',true):'')+'<p>'+H(text)+'</p><p>只核对上课时间与已识别的关联班。名额、先修条件和选课资格以 SIS 验证为准。已有同课不同班不会自动替换。</p>';
 }

 function payload(){
  const p=result?.plans[which];
  if(!p||stale()||result.term!==term()||!S.verify(p,filters,locks)||result.codes.join()!==selected().join())throw Error('条件已变化，请重新排课。');
  const data=P.parse(P.stringify(p.choices.map(x=>x.item),term(),'UG'),'json');
  const issues=data.issues.concat(P.check(data.items));
  if(issues.length||data.items.length!==p.choices.length)throw Error(issues[0]||'未能完整导入班次。');
  return data;
 }
 function applyPlan(){
  const x=payload(),before=current().record,skips=pending(),name=(study?study.major.name:'快速排课')+' · 方案 '+(which+1)+' · '+term();
  const done=()=>{
   if(current().busy)return;
   if(skips.length)x.review.push('快速排课只带入已选课程。'+skips.join(' · ')+'。');
   close();leave();apply(x,name);
  };
  if(!before&&!skips.length){done();return}
  let changed='';
  if(before){
   const different=x.items.filter(b=>before.items.some(a=>a.code===b.code&&['section','tut','lab',...T.teacherKeys].some(k=>(a[k]||'')!==(b[k]||''))));
   const removed=before.items.filter(a=>!x.items.some(b=>a.code&&a.code===b.code));
   changed='<p>将用新方案替换本机当前的 '+before.items.length+' 门预选课。'+(different.length?'班次或老师变化涉及 '+H(different.map(a=>a.code).join('、'))+'。':'')+(removed.length?'本方案未排入 '+H(removed.map(a=>a.code||a.nbr).join('、'))+'。':'')+'</p>';
  }
  modal('采用方案 '+(which+1),'<p>'+H(P.termName(term()))+' · '+x.items.length+' 门课</p>'+changed+(skips.length?tip(H(skips.join(' · ')),true):'')+'<p>只更新本机清单。已有购物车保持原样，同课不同班不会自动替换。</p>',[['继续调整',close],['采用此方案',done,'button primary']]);
 }
 function action(fn){return e=>{try{Promise.resolve(fn(e)).catch(ex=>problem(ex.message))}catch(ex){problem(ex.message)}}}
 function bind(){
  for(let y=yearNow+1;y>=Math.max(2014,yearNow-10);y--)$('qpYear').add(new Option(y+' 级',y));
  for(let y=yearNow+4;y>=Math.max(2014,yearNow-10);y--)for(const d of ['20','10']){
   const t=String(y).slice(-2)+d;$('qpTerm').add(new Option(P.termName(t)+' · '+t,t));
  }
  on('quickPlan',enter);on('qpBack',leave);on('qpView',()=>call('view'));on('qpCancel',stop);
  on('qpLoad',()=>loadStudy());on('qpFresh',()=>loadStudy(true));
  on('qpHandbook',()=>readURL(C.page(22)));on('qpSource',()=>readURL(study.majorDoc.url));
  on('qpAdd',extraDialog);on('qpImport',importDialog);on('qpBlock',blockDialog);
  on('qpGenerate',()=>generate());on('qpMore',()=>generate(true));on('qpReuse',showPlan);on('qpEdit',()=>{showSettings();render()});
  on('qpResetLocks',()=>{locks={};invalid();render()});
  on('qpUnlock',()=>{locks={};invalid();render();return generate()});
  on('qpApply',applyPlan);
  on('qpSave',()=>{const x=payload();return save('plan',P.stringify(x.items,x.term,x.career))});
  $('qpMajor').onfocus=()=>{$('qpMajor').select();showSuggestions(true)};
  $('qpMajor').onclick=()=>{if($('qpSuggestions').hidden)showSuggestions(true)};
  $('qpMajor').oninput=()=>{showSuggestions();totals();clearError()};
  $('qpSuggestions').onmousedown=e=>e.preventDefault();
  $('qpSuggestions').onclick=e=>{const t=e.target.closest('button');if(t)chooseMajor(+t.dataset.pos)};
  $('qpMajor').onblur=hideSuggestions;
  $('qpMajor').onkeydown=action(e=>{
   if(e.key==='Escape'&&!$('qpSuggestions').hidden){e.stopPropagation();hideSuggestions();return}
   if(e.key==='Enter'){
    e.preventDefault();if(alternate>=0)chooseMajor(alternate);
    else if(!$('qpSuggestions').hidden&&found.length===1)chooseMajor(0);
    return loadStudy();
   }
   if(!['ArrowDown','ArrowUp'].includes(e.key))return;
   e.preventDefault();if($('qpSuggestions').hidden)showSuggestions(true);if(!found.length)return;
   alternate=Math.max(0,Math.min(found.length-1,alternate+(e.key==='ArrowDown'?1:-1)));
   for(const b of $('qpSuggestions').children)b.setAttribute('aria-selected',String(+b.dataset.pos===alternate));
   const id='qpOpt'+alternate;$('qpMajor').setAttribute('aria-activedescendant',id);$(id).scrollIntoView({block:'nearest'});
  });
  for(const id of ['qpYear','qpTerm'])$(id).onchange=()=>{
   clearError();if(manual){formKey=queryKey();locks={};data.clear();invalid();render()}else totals();
  };
  for(const k of ['early','late','weekend'])$('qp'+k[0].toUpperCase()+k.slice(1)).onchange=e=>{filters[k]=e.target.checked;invalid();render()};
  $('qpFriday').onchange=()=>changeDay(4);
  $('qpOrder').onchange=e=>{filters.pref=e.target.value;invalid();render()};
  $('qpFree').onclick=e=>{const t=e.target.closest('[data-day]');if(t)changeDay(+t.dataset.day)};
  $('qpBlocks').onclick=e=>{const t=e.target.closest('[data-block]');if(t){filters.blocks.splice(+t.dataset.block,1);invalid();render()}};
  $('qpPlans').onclick=e=>{const t=e.target.closest('[data-which]');if(t){which=+t.dataset.which;draw()}};
  $('qpBody').addEventListener('change',e=>{
   const t=e.target,d=t.dataset;
   if(d.use!=null)groups[+d.use].use=t.checked;
   else if(d.alt!=null){const g=groups[+d.alt];g.pick=t.value;g.use=true;extra=extra.filter(c=>c!==g.pick)}
   else if(d.remove)extra=extra.filter(c=>c!==d.remove);else return;
   invalid();render();
  });
  $('qpBody').addEventListener('click',action(e=>{
   const t=e.target.closest('button');if(!t||live)return;
   const d=t.dataset;
   if(d.lock)return chooseClass(d.lock);
   if(d.pool!=null)return poolDialog(+d.pool);
   if(d.core){if(extra.includes(d.core))extra=extra.filter(c=>c!==d.core);else extra.push(d.core);invalid();render()}
  }));
  document.addEventListener('keydown',e=>{
   if(!active()||$('dialog').open||e.key!=='Escape'||e.defaultPrevented)return;
   e.preventDefault();if(live)stop();else if(!$('qpResults').hidden)showSettings();else leave();
  });
 }
 bind();return {active,stop,working:()=>live};
}
root.PlannerUI={mount};
})(globalThis);
