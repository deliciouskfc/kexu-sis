(function(){
'use strict';
const $=s=>document.getElementById(s);
const H=s=>String(s??'').replace(/[&<>"]/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[x]));
const icons={
 calendar:'M3 5h18v16H3zM3 10h18M8 3v4m8-4v4M7 14h2m3 0h2m3 0h.1M7 17h2m3 0h2',
 back:'M20 12H4m6-6-6 6 6 6',refresh:'M20 5v6h-6m-10 8v-6h6M5 9a8 8 0 0 1 15 1M4 14a8 8 0 0 0 15 1',
 pin:'M8 3h8M9 3v6l-4 5v1h14v-1l-4-5V3M12 15v6',
 right:'m9 6 6 6-6 6',ball:'M3 12a9 9 0 1 0 18 0 9 9 0 0 0-18 0M6 6l12 12M6 18 18 6M3 11a8 8 0 0 1 10 10M11 3a8 8 0 0 0 10 10',
 book:'M12 6Q8 3 3 5v14q5-2 9 1 4-3 9-1V5q-5-2-9 1v14',
 grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
 external:'M13 4h7v7m0-7-10 10M9 5H5a1 1 0 0 0-1 1v13a1 1 0 0 0 1 1h13a1 1 0 0 0 1-1v-4',
 play:'M8 4 20 12 8 20z', download:'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',
 folder:'M3 18V6a1 1 0 0 1 1-1h6l2 3h7a1 1 0 0 1 1 1v2M3 19l2-8h17l-2 8z',
 paste:'M9 5H6a2 2 0 0 0-2 2v13h7M15 5h3a2 2 0 0 1 2 2M9 3h6v4H9zM10 11h11v11H10zM13 15h5M13 18h3',
 plus:'M4 12h16M12 4v16', bulb:'M9 18h6M10 21h4M8 15c-.5-2-3-2.5-3-6a7 7 0 0 1 14 0c0 3.5-2.5 4-3 6m-4 0v-5m-2-1 2 1 2-1',
 settings:'M3 6h3m4 0h11M3 12h11m4 0h3M3 18h6m4 0h8M8 4a2 2 0 1 0 .01 4A2 2 0 0 0 8 4M16 10a2 2 0 1 0 .01 4A2 2 0 0 0 16 10M11 16a2 2 0 1 0 .01 4A2 2 0 0 0 11 16',
 down:'m6 9 6 6 6-6', cart:'M2 4h3l3 12h11l3-9H6m4 13a1 1 0 1 0-.01 0m8 0a1 1 0 1 0-.01 0',
 lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3m-4 5v2',close:'M6 6l12 12M6 18 18 6',
 save:'M4 3h13l4 4v13H4zM8 3v6h8V3M8 20v-7h9v7',trash:'M3 6h18m-12 0V3h6v3M6 6l1 15h10l1-15m-8 4v7m4-7v7',
 edit:'M4 16 16 4a2 2 0 0 1 3 0l1 1a2 2 0 0 1 0 3L8 20l-5 1zM14 6l4 4',
 info:'M12 2a10 10 0 1 0 .01 0M12 11v6M12 7v.5',
 check:'M4 12l6 6L20 6',wait:'M12 2a10 10 0 1 0 .01 0M12 6v6l4 2'
};
function icon(name){return '<i aria-hidden="true"><svg viewBox="0 0 24 24"><path d="'+icons[name]+'"/></svg></i>'}
document.querySelectorAll('[data-i]').forEach(el=>el.outerHTML=icon(el.dataset.i));
const host=window.chrome?.webview,queue=new Map();let serial=0;
function call(op,data={}){
 if(!host)return Promise.reject(Error('请从 Windows 版课序打开此功能。'));
 return new Promise((resolve,reject)=>{
  let id=String(++serial);
  const timer=setTimeout(()=>{if(queue.delete(id))reject(Error('本机窗口未响应，请查看 SIS 当前页面。'))},op==='save'||op==='import'?180000:35000);
  queue.set(id,{resolve,reject,timer});
  host.postMessage({id,op,...data});
 });
}
host?.addEventListener('message',msg=>{
 const m=msg.data;
 if(m.signal==='stop'){if(late?.working())late.stop();else if(planner?.active())planner.stop();else cancel();return}
 if(m.signal==='connection'){$('connect').classList.toggle('live',m.connected);$('connectLabel').textContent=m.connected?'SIS 已连接':'打开 SIS';return}
 let id=String(m.id),entry=queue.get(id);if(!entry)return;
 clearTimeout(entry.timer);queue.delete(id);
 if(m.error)entry.reject(Error(m.error));else entry.resolve(m.result);
});
let task=null,busy=false,loading=false,demo=false,record=null,progress=[],result=null,initial=true,epoch=0,guardTime=0,toastTimer=0,notes=[],termOptions=[],timer=null,manualTerm='',manualCareer='';
let planner,late;
const statusLabels={pending:['待处理',''],working:['核对中','work'],existing:['已在车内','good'],skipped:['已跳过','warn'],review:['待核对','warn'],added:['已加车','good'],valid:['验证通过','good'],invalid:['未通过','bad'],prepared:['待确认','work'],enrolled:['注册成功','good'],wait:['已候补','warn'],resolved:['已核对','good']};
const modeLabels={inspect:'只检查购物车',validate:'加入购物车并验证',cart:'加入购物车',prepare:'前往选课确认',register:'开始选课并注册'};
const modeTips={inspect:'只核对学期、已有班次和加车入口，不填班号、不验证、不注册。',validate:'检查先修条件、名额和时间冲突。验证通过后仍需注册。',cart:'添加本次班次，保留购物车里原有的课程。',prepare:'所有课程验证通过后，进入选课确认页或停在校方的验证码步骤。由你完成注册。',register:'验证码由你在学校窗口填写。确认页与课表逐项一致时，只点击一次「完成注册」。'};
modeLabels.catalog='核对当期班号';
modeTips.catalog='按课程代码和班次查当期 SIS 目录。核对后可保存，购物车不会改变。';
modeTips.validate='先按课程代码和班次核对当期班号，再加车、验证。不会自动注册。';
const titlePrefix=()=>demo?'示例 · ':'';
function toast(s){clearTimeout(toastTimer);$('toast').textContent=s;$('toast').hidden=false;toastTimer=setTimeout(()=>$('toast').hidden=true,4200)}
function fail(e){toast(e.message||String(e))}
function on(id,fn){$(id).addEventListener('click',e=>{try{Promise.resolve(fn(e)).catch(fail)}catch(err){fail(err)}})}
function el(tag,html,cls=''){let node=document.createElement(tag);node.className=cls;node.innerHTML=html;return node}
function close(){if($('dialog').open)$('dialog').close()}
function modal(title,body,actions=[]){
 if(timer)cancel();
 close();$('dialogBody').onkeydown=null;$('dialogTitle').textContent=title;$('dialogBody').innerHTML=body;$('dialogActions').innerHTML='';
 for(const [s,fn,c='outline'] of actions){
  let btn=el('button',s,c);btn.onclick=async()=>{try{await fn()}catch(err){const error=$('dialogError');if(error)error.textContent=err.message;else toast(err.message)}};$('dialogActions').appendChild(btn);
 }
 $('dialog').showModal();
}
on('close',close);
$('dialog').addEventListener('click',e=>{if(e.target===$('dialog')){const r=e.target.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close()}});
function ensureTerm(t){
 if(t&&![...$('term').options].some(o=>o.value===t))$('term').add(new Option(Plan.termName(t)+'  ('+t+')',t));
}
const year=new Date().getFullYear();for(let y=year-2;y<=year+2;y++)for(let p of ['10','20','50'])ensureTerm(String(y).slice(-2)+p);
function termValue(t){ensureTerm(t);$('term').value=t||''}
function resetMode(){
 if(['register','prepare'].includes($('mode').value))$('mode').value='validate';
 $('consent').checked=false;
}
function issues(){
 if(!record)return [];
 let a=record.issues.concat(Plan.check(record.items));
 if(record.term&&$('term').value&&$('term').value!==record.term)a.push('文件中的学期是 '+Plan.termName(record.term)+'，请先修正目标学期。');
 if(record.career&&$('career').value!==record.career)a.push('文件中的课程层次与所选项不一致。');
 return [...new Set(a)];
}
function risky(){return ['prepare','register'].includes($('mode').value)}
function alertBox(text,type='info',btn){
 const a=el('div',icon('info')+'<div>'+text+'</div>','alert '+type);
 $('alerts').appendChild(a);if(btn)a.querySelector('button').onclick=btn;
}
function render(){
 const view=!!record,active=busy||!!timer||loading,mode=$('mode').value;
 $('title').textContent=demo?'示例课表':'我的预选课表';
 $('empty').hidden=view;$('loaded').hidden=!view;$('tip').hidden=view;
 $('sample').innerHTML=icon(demo?'close':'play')+(demo?'退出示例':'试用示例');
 $('sample').disabled=active;$('template').disabled=busy||loading;
 $('quickPlan').disabled=busy||loading||demo;
 $('lateOpen').disabled=busy||loading||demo;
 late?.render();
 $('quickPlan').title=demo?'先退出示例，再用真实课程排课':'按专业、学期与时间偏好生成课表';
 $('connect').disabled=demo;$('connect').title=demo?'退出示例后可连接 SIS':'打开校方窗口';
 $('modeNote').textContent=demo?'示例只使用本机模拟页面，不会连接 SIS。':modeTips[mode];
 for(const s of ['term','career','mode'])$(s).disabled=busy||loading||demo;
 $('autoBlock').hidden=risky()||demo;$('auto').disabled=busy||loading;
 $('consentBox').hidden=!risky();$('consent').disabled=active;
 $('consentText').textContent=mode==='register'?'我已核对本次课表，允许工具代表我完成注册。':'我已核对目标学期和课表，允许进入 SIS 选课确认页。';
 $('run').hidden=busy||!!timer;$('stop').hidden=!busy&&!timer;$('stop').textContent=timer?'取消自动开始':'停止执行';
 const problem=issues();
 $('run').disabled=active||!view||!record.items.length||problem.length>0||risky()&&(!$('consent').checked||!$('term').value);
 $('run').classList.toggle('register',mode==='register');
 $('run').innerHTML=icon(demo?'play':risky()?'check':'cart')+(demo?(result?'再演示一次':'运行离线示例'):modeLabels[mode]);
 $('progress').hidden=!busy&&!result&&!timer&&!loading;
 $('see').hidden=demo||!view||!!timer||loading;
 $('bottomNote').innerHTML=icon('lock')+'<span>'+(demo?'演示数据与真实课表分开处理':risky()&&!$('term').value?'进入选课前请先指定学期':'课表在本机处理，仅向 SIS 提交选课内容')+'</span>';
 if(!view)return;
 $('fileName').textContent=record.name;$('fileName').title=record.name;
 $('count').textContent=record.items.length+' 门';
 for(let x of ['replace','reset','addRow','raw','save'])$(x).disabled=busy||loading;
 $('raw').hidden=!record.raw;$('save').hidden=demo||!!problem.length;
 $('reset').hidden=demo;$('addRow').hidden=demo;
 $('export').hidden=!result||demo||result.kind==='inspect';$('cards').innerHTML='';$('alerts').innerHTML='';
 if(demo)alertBox('这是一份演示课表。数字班号和处理结果均为模拟数据。');
 if(record.dupes)alertBox('已合并 '+record.dupes+' 条重复记录。');
 if(problem.length){
  alertBox(problem.slice(0,5).map(H).join('<br>')+(record.issues.length&&record.raw?' <button>修正原文</button>':''),'error',record.issues.length&&record.raw?()=>pasteDialog(record.raw,true):null);
 }
 if(record.review.length&&!busy&&!result)alertBox('<strong>请核对后再开始</strong><br>'+H(record.review.at(-1))+(record.review.length>1?' <button>查看 '+record.review.length+' 条提示</button>':''),'',record.review.length>1?showNotes:null);
 if(result?.kind==='term'&&termOptions.length){
  alertBox('请按 SIS 的可选项设置目标学期。<div id="pickTerm"></div>','');
  for(const option of termOptions){
   const pill=el('button',H(option.label)+' '+H(option.career),'termChoice');
   pill.disabled=!option.term||!Plan.career(option.career)&&!!option.career;
   pill.onclick=()=>{termValue(option.term);manualTerm=option.term;if(option.career){manualCareer=Plan.career(option.career);$('career').value=manualCareer}invalidate();render()};
   $('pickTerm').appendChild(pill);
  }
 }
 if(result?.kind==='halt'&&notes.length)alertBox('未识别的页面。<button>查看页面诊断</button>','',diagnose);
 if(timer)alertBox(($('term').value?'已识别学期和班次，稍后自动开始。':'将从 SIS 核对学期，有多个选项时会暂停。')+'<button>先核对</button>','info',cancel);
 for(let [i,c] of record.items.entries()){
  let pr=progress[i]||{},a=pr.actual||{},code=c.code||a.code||'',num=a.nbr||c.nbr||'',sec=c.section||a.section||'';
  const label=code||'班号 '+num;
  const tag=code.replace(/\d.*$/,'').slice(0,3)||'#';
  const state=pr.status||'pending';let [mark,cl]=statusLabels[state]||statusLabels.pending;
  const fields=[sec?'讲课 '+sec:!num?'搜索唯一讲课班':'按班号匹配'];
  for(const [k,label] of [['tut','辅导'],['lab','实验']]){
   const v=a[k+'Section']||a[k]||c[k],id=a[k+'Nbr'];
   if(v)fields.push(label+' '+v+(id&&id!==v?' ('+id+')':''));
  }
   for(const [k,label] of [['teacher','讲课老师'],['tutTeacher','辅导老师'],['labTeacher','实验老师']]){
    if(c[k])fields.push(label+' '+c[k]);
   }
  if(c.wait)fields.push('允许候补');
  if(pr.resolved&&c.nbr&&num!==c.nbr)fields.push('原表班号 '+c.nbr);
  const node=el('div','<div class="tag c'+(i%5)+'">'+H(tag)+'</div><div class="rowMain"><div class="itemInfo"><div class="courseTitle">'+H(label)+(num&&code?'<small>Class Nbr '+H(num)+'</small>':'')+'</div><div class="infoLine">'+fields.map(H).join(' &nbsp;·&nbsp; ')+'</div>'+(pr.detail?'<div class="detail">'+H(pr.detail)+'</div>':'')+'</div><span class="chip '+cl+'">'+(demo&&pr.status?'模拟 · ':'')+H(mark)+'</span></div>','course'+(state==='working'?' active':''));
  if(['valid','added','existing'].includes(state))node.querySelector('.detail')?.remove();
  if(!busy&&!demo){
   const b=el('button',icon('edit'),'edit icon');b.type='button';b.title='编辑 '+label;b.setAttribute('aria-label',b.title);b.onclick=()=>edit(i);node.appendChild(b);
  }
  $('cards').appendChild(node);
 }
}
function invalidate(){progress=[];result=null;notes=[];termOptions=[];$('consent').checked=false}
function clear(){
 cancel();late?.clearRoster();record=null;demo=false;invalidate();resetMode();manualTerm='';manualCareer='';termValue('');$('career').value='UG';$('file').value='';render();
}
function adopt(data,name,source,asDemo=false){
 if(busy)return;
 cancel();invalidate();resetMode();demo=asDemo;record={...data,name};
 if(!asDemo){
  oldPlan=null;
  if(manualTerm&&data.term&&data.term!==manualTerm)record.review.push('文件中的学期与刚才的手动设置不同，请核对。');
  if(manualCareer&&data.career&&data.career!==manualCareer)record.review.push('文件中的课程层次与刚才的手动设置不同，请核对。');
 }
 if(asDemo)$('mode').value='validate';
 if(data.term||source!=='manual')termValue(data.term||manualTerm);
 $('career').value=data.career||manualCareer||'UG';
 if(!data.items.length)record.review=[];
 render();
 const clean=record.items.length>0&&record.items.every(x=>(x.nbr||x.code&&x.section)&&!x.wait)&&!issues().length&&!record.review.length;
 if(!late?.active()&&$('auto').checked&&!demo&&clean&&['import','paste'].includes(source)&&!risky()&&record.kind!=='ocr'&&record.kind!=='ics'&&record.kind!=='grid')schedule();
}
function schedule(){
 guardTime=Date.now()+6000;
 const tick=()=>{
  const seconds=Math.ceil((guardTime-Date.now())/1000);
  $('bar').style.width=Math.min(100,100*(1-(guardTime-Date.now())/6000))+'%';
  $('stage').textContent=seconds+' 秒后自动开始 · '+(Plan.termName($('term').value)||'从 SIS 识别学期');
  if(seconds<=0){clearInterval(timer);timer=null;start().catch(fail)}
 };
 timer=setInterval(tick,120);tick();render();
}
function cancel(){
 if(timer){clearInterval(timer);timer=null;render();return}
 if(task){task.stop();$('stage').textContent='正在停止后续步骤…';$('stop').disabled=true}
}
on('stop',cancel);
function showNotes(){modal('导入提示','<ol>'+record.review.map(x=>'<li>'+H(x)+'</li>').join('')+'</ol>',[['知道了',close,'button primary']])}
function diagnose(){modal('页面诊断','<p>仅列出未识别页面上的按钮和字段名称。没有账号、课表或验证码。</p><pre>'+H(notes.join('\n'))+'</pre>',[['关闭',close]])}

function edit(index=-1){
 if(busy||demo)return;cancel();
 const item=record?.items[index]||Plan.blank();
 let fields=[['code','课程代码','CSC1001'],['section','讲课班','L01'],['nbr','数字班号 · Class Nbr','1049'],['tut','辅导班或班号','T02'],['lab','实验班或班号','P01']];
 const teacherFields=[['teacher','讲课老师'],['tutTeacher','辅导老师'],['labTeacher','实验老师']];
 const teacherEditor='<details class="qpTeacherEditor" '+(window.AliceKeXu.teachers.hasTeacher(item)?'open':'')+'><summary>指定老师（可选）</summary><p>填写 SIS 所示完整姓名。也可在「快速排课」直接选老师。</p><div class="formGrid">'+teacherFields.map(([k,label])=>'<label>'+label+'<input autocomplete="off" maxlength="132" id="f_'+k+'" value="'+H(item[k])+'" placeholder="不限老师"></label>').join('')+'</div></details>';
 const html='<p>可以只填数字班号，或者填写课程代码与讲课班。</p><div class="formGrid">'+fields.map(([key,t,s])=>'<label>'+t+'<input autocomplete="off" maxlength="18" id="f_'+key+'" value="'+H(item[key])+'" placeholder="'+s+'"></label>').join('')+'</div>'+teacherEditor+'<label class="check"><input type="checkbox" id="f_wait" '+(item.wait?'checked':'')+'>满班时允许候补</label><div role="alert" class="invalid" id="dialogError"></div>';
 const done=()=>{
  let data={wait:$('f_wait').checked};for(const k of [...Plan.fields,...window.AliceKeXu.teachers.teacherKeys])data[k]=$('f_'+k).value;
  const normalized=Plan.normal(data);
  const problems=Plan.errors(normalized);
  if(problems.length)throw Error(problems.join('。'));
  let list=record?[...record.items]:[];if(index<0)list.push(normalized);else list[index]=normalized;
  if(list.length>40)throw Error('最多导入 40 门课。');
  if(!record)record={items:[],issues:[],review:[],term:'',name:'手动课表',kind:'manual',dupes:0,raw:''};
  record.items=list;resetMode();invalidate();close();render();
 };
 const actions=[['取消',close],['保存课程',done,'button primary']];
 if(index>=0)actions.unshift(['移除本行',()=>{record.items.splice(index,1);resetMode();invalidate();close();if(!record.items.length&&!record.issues.length)clear();else render()},'ghost remove']);
 modal(index<0?'添加课程':'编辑课程',html,actions);
 $('f_code').focus();
 $('dialogBody').onkeydown=e=>{if(e.key==='Enter'&&e.target.tagName==='INPUT'){e.preventDefault();try{done()}catch(err){$('dialogError').textContent=err.message}}};
}
function pasteDialog(text='',fromRaw=false){
 if(busy)return;
 const isRead=fromRaw&&demo;
 modal(fromRaw?'导入原文':'粘贴课表','<p>'+(fromRaw?'这是导入时的原文。重新识别会替换后续的手动修改。':'每行一门课，也可以直接粘贴 Excel 表格。')+'</p><textarea rows="8" id="clip" spellcheck="false" placeholder="2026-27 Term 2&#10;CSC1001 L01 T02&#10;MAT1011H-L03 (2214)&#10;ENG1001 L01" '+(isRead?'readonly':'')+'></textarea><div id="dialogError" class="invalid"></div>',
  isRead?[['关闭',close]]:[['取消',close],[fromRaw?'重新识别':'识别课表',()=>{
   const s=$('clip').value;if(!s.trim())throw Error('请先粘贴课表。');
   const plan=Plan.parse(s);
   if(plan.items.length===0)throw Error(plan.issues[0]);
   close();adopt(plan,'粘贴的课表',fromRaw?'manual':'paste');
  },'button primary']]);
 $('dialogBody').onkeydown=null;$('clip').value=text;$('clip').focus();
}
function fromImport(file,name,idx=-1){
 if(late.restoreFile(file,name))return;
 if(file.kind==='xlsx'&&file.sheets.length>1&&idx<0){
  modal('选择一份课表','<p>工作簿中有多张表，只处理选定的一张。</p><div class="select"><select id="sheets">'+file.sheets.map((s,i)=>'<option value="'+i+'">'+H(s.name)+'</option>').join('')+'</select>'+icon('down')+'</div>',
   [['取消',close],['读取课表',()=>{let i=+$('sheets').value;close();fromImport(file,name,i)},'button primary']]);return;
 }
 let part=file.sheets?.[Math.max(0,idx)],plan=Plan.parse(part?part.rows:file.text,file.kind);
 if(part?.formulas)plan.review.push('检测到公式，仅读取上次保存的计算结果。请核对数字班号。');
 if(part?.hidden)plan.review.push('已跳过隐藏的行。请核对导入的课程。');
 if(idx>=0)plan.review.push('只读取了工作表「'+part.name+'」。');
 if(plan.items.length>40)throw Error('识别到超过 40 门课程。请只导入选定的班次。');
 if(!plan.items.length&&record){modal('未替换当前课表','<p>'+H(plan.issues[0])+'</p>',[['关闭',close],['查看原文',()=>pasteDialog(plan.raw,true),'button primary']]);return}
 adopt(plan,name,'import');
}
async function importFile(f){
 if(!f||busy||loading||late?.working())return;
 if(f.size>16777216){toast('文件最大为 16 MB。');return}
 cancel();let token=++epoch;loading=true;
 $('stage').textContent='正在本机读取课表…';$('bar').style.width='22%';render();
 try{
  let r=await new Promise((resolve,reject)=>{
   const reader=new FileReader();
   reader.onerror=()=>reject(Error('文件读取失败。'));
   reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.readAsDataURL(f);
  });
  const data=await call('import',{name:f.name,data:r});
  if(token!==epoch)return;loading=false;fromImport(data,f.name);
 }catch(e){fail(e)}finally{if(token===epoch){loading=false;render()}$('file').value=''}
}
function autoPaste(s){
 if(!s.trim()||busy||loading)return;
 try{
  const plan=Plan.parse(s);
  if(!plan.items.length||record&&!demo){pasteDialog(s);return}
  if(plan.items.length>40)throw Error('请只粘贴计划选修的班次。');
  adopt(plan,'粘贴的课表','paste');
 }catch(e){pasteDialog(s);$('dialogError').textContent=e.message}
}
function choose(){if(busy||loading)return;cancel();$('file').click()}
$('file').addEventListener('change',()=>importFile($('file').files[0]));
$('dropzone').addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();choose()}});
on('dropzone',choose);on('replace',choose);on('new',()=>edit());on('addRow',()=>edit());on('paste',()=>pasteDialog());on('raw',()=>pasteDialog(record.raw,true));
document.addEventListener('dragover',e=>{
 e.preventDefault();if(!planner.active()&&!late.working()&&!busy&&!loading&&!$('dialog').open&&e.dataTransfer.types.includes('Files')){$('dropMask').hidden=false;e.dataTransfer.dropEffect='copy'}
});
document.addEventListener('dragleave',e=>{if(!e.relatedTarget||e.clientX<1||e.clientY<1)$('dropMask').hidden=true});
document.addEventListener('drop',e=>{
 e.preventDefault();$('dropMask').hidden=true;
 if(planner.active()){toast('请返回「我的预选课表」导入文件，排课设置会保留。');return}
 if(late.working()||busy||loading||$('dialog').open)return;
 if(e.dataTransfer.files.length===1)importFile(e.dataTransfer.files[0]);
 else if(e.dataTransfer.files.length>1)toast('每次请只拖入一份预选课表。');
 else autoPaste(e.dataTransfer.getData('text/plain'));
});
document.addEventListener('paste',e=>{
 if(planner.active())return;
 if(late.working()||busy||loading||$('dialog').open)return;
 e.preventDefault();let t=e.clipboardData?.getData('text/plain')||'';
 if(late.active()&&record&&t.trim()){
  $('latePaste').click();if($('lateClip'))$('lateClip').value=t;return
 }
 if(t.trim())autoPaste(t);else if(e.clipboardData?.files[0])importFile(e.clipboardData.files[0]);
});
document.addEventListener('keydown',e=>{
 if(planner.active())return;
 if(e.key==='Escape'&&!$('dialog').open&&(timer||busy)){e.preventDefault();cancel()}
});
on('reset',()=>{
 cancel();
 modal('清空本地课表','<p>这会移除助手中显示的课程。SIS 购物车和选课记录不会改变。</p>',[['取消',close],['清空本地列表',()=>{close();clear()},'button primary']]);
});
let oldPlan=null;
function sample(){
 if(busy||loading)return;cancel();
 if(demo){
  const data=oldPlan;oldPlan=null;clear();
  if(data){record=data.record;termValue(data.term);$('career').value=data.career;manualTerm=data.manualTerm;manualCareer=data.manualCareer;progress=data.progress;result=data.result;if(result)showResult(result);render()}return;
 }
 oldPlan={record,term:$('term').value,career:$('career').value,manualTerm,manualCareer,progress,result};
 const data=Plan.parse('2026-27 Term 2\nCSC1001 L01 T02\nMAT1011H L03 (2214)\nDDA2001 L02 P01\nENG1001 L01');
 adopt(data,'示例 · 春季课表','sample',true);
}
on('sample',sample);
async function save(tag,content=''){
 if(timer)cancel();const r=await call('save',{tag,content});if(r.saved)toast('已保存到本机。');
}
on('save',()=>{
 const saved=record.items.map((o,i)=>{
  const r=progress[i],a=r?.actual;
  return r?.resolved&&a?.nbr&&a.code===o.code&&a.section===o.section?{...o,nbr:a.nbr}:o;
 });
 const invalid=Plan.check(saved);if(invalid.length)throw Error(invalid.join('。'));
 return save('plan',Plan.stringify(saved,$('term').value,$('career').value));
});
on('template',()=>save('template'));
function csvValue(v){let t=String(v??'').replace(/[\u0000-\u001f]/g,' ');if(/^\s*[=+@-]/.test(t))t="'"+t;return '"'+t.replaceAll('"','""')+'"'}
on('export',()=>{
 if(!result||demo)return;
 let table=[['学期','课程代码','讲课班','Class Nbr','辅导班','实验班','允许候补','结果','说明','原表主班号','辅导班数字编号','实验班数字编号','讲课老师','辅导老师','实验老师']];
 for(const r of result.states){
  const a=r.actual||r.item;
  table.push([result.term,a.code,a.section,a.nbr,a.tut,a.lab,r.item.wait?'是':'否',statusLabels[r.status]?.[0]||'待处理',r.detail,r.item.nbr,a.tutNbr||'',a.labNbr||'',r.item.teacher||'',r.item.tutTeacher||'',r.item.labTeacher||'']);
 }
 return save('result',table.map(row=>row.map(csvValue).join(',')).join('\r\n'));
});
function showResult(res){
 $('stage').textContent=titlePrefix()+res.message;
 $('bar').style.width=(res.ok?100:Math.max(4,100*res.states.filter(x=>x.status!=='pending').length/res.states.length))+'%';
 $('bar').style.background=res.ok?'#27876B':'#C68B46';
}
async function start(checkOnly=false){
 if(late?.active()||busy||!record||!record.items.length||loading||issues().length)return;
 if(timer){clearInterval(timer);timer=null}
 let consent=$('consent').checked,mode=checkOnly===true?'inspect':$('mode').value;
 if(risky()&&(!consent||!$('term').value))return;
 const config={mode,consent,term:$('term').value,career:$('career').value};
 const items=record.items.map(Plan.normal);
 busy=true;invalidate();$('stop').disabled=false;$('stage').textContent='准备执行…';$('bar').style.background='';$('bar').style.width='4%';render();
 let sandbox=null;
 try{
  let rpc=call,opts={};
  if(demo){
   sandbox=document.createElement('iframe');sandbox.id='previewSandbox';sandbox.title='离线模拟';sandbox.setAttribute('aria-hidden','true');document.body.appendChild(sandbox);
   rpc=makeDemo(sandbox.contentDocument);opts={pause:65,pace:130,poll:24,timeout:1900};
  }
  task=new SisRun(rpc,(kind,data)=>{
   if(kind==='stage'){
    $('stage').textContent=titlePrefix()+data.text;
    if(!demo)call('stage',{text:data.text}).catch(()=>{});
   }
   if(kind==='row'){
    progress[data.index]=data;render();
    let completed=progress.filter(x=>x&&x.status!=='pending'&&x.status!=='working').length;
    $('bar').style.width=Math.max(6,(completed/items.length)*90)+'%';
   }
   if(kind==='term')termValue(data.term);
   if(kind==='choices')termOptions=data.terms;
   if(kind==='unknown')notes=data.ids;
  },opts);
  if(!demo)await call('arm',{mode,consent});
  result=await task.execute(items,config);progress=result.states;
 }catch(e){
  result={ok:false,kind:'halt',message:e.message,term:config.term,states:task?.states?.length?task.states:items.map(item=>({item,status:'pending'}))};progress=result.states;
 }finally{
  sandbox?.remove();
  if(!demo)try{await call('disarm',{stage:result?.message||'本次任务已结束',returnToPlan:result?.kind==='term'||result?.kind==='partial'||result?.ok&&!['prepare','register'].includes(mode)})}catch{}
  busy=false;task=null;$('stop').disabled=false;resetMode();if(result)showResult(result);render();
 }
}
on('run',()=>start());
for(const k of ['term','career','mode','consent','auto'])$(k).addEventListener('change',()=>{
 if(timer)cancel();
 if(k==='term')manualTerm=$('term').value;
 if(k==='career')manualCareer=$('career').value;
 if(k!=='auto'&&k!=='consent'){$('consent').checked=false;if(k!=='mode'){invalidate()}}
 render();
});
on('connect',()=>{if(timer)cancel();return call('view')});on('see',()=>call('view'));
on('help',()=>{
 modal('使用指南','<div class="guide"><h3>加退课周补选 · Late Add</h3><p>先打开「Late Add 补选」，再导入原预选课表。指定学期和课程层次，点「读取 SIS 正式课表」。已选其他班、候补中和已标记申请中的课自动跳过。退过的课须单独勾选。首次只加车并验证，需要注册时另选执行方式。满班或受限课程可按学院要求提交申请。截止后请依教务处逾期加课规定办理。</p><p>保存进度可在下次恢复原清单、暂不补选的课和本机申请标记。不会保存登录信息、正式课表或注册授权。</p><h3>按专业快速排课</h3><p>打开「快速排课」，输入专业或缩写、入学年份、目标学期，点「读取修读计划」。按官网原文选择方向、替代课、选修和体育项目。英语与通识等课程按个人进度补充。</p><p>勾选时间限制，点击「生成课表」。不要早八会排除 10 点前的课，不要晚课会排除 18 点后结束的课。点课程旁的「选老师 / 班次」或课表中的课程，分别选择讲课、辅导和实验老师。只选老师会自动搭配其班次。老师临时变更、未公布或无法唯一核对时，工具会保留购物车原样并提示。选择「采用此方案」只更新本机预选清单，确认后再加车和验证。</p><h3>1　导入本学期的计划</h3><p>拖入 Excel、CSV、TXT、TSV、JSON、ICS、截图或 PDF，也可粘贴多行文字。一次只处理一个学期。表格可加「讲课老师」「辅导老师」「实验老师」列，填写 SIS 的完整姓名。截图和 PDF 用本机 OCR 提取，须先核对。</p><p><code>CSC1001 L01 T02</code> 指定课程、讲课班和辅导班。<br><code>MAT1011H L03 (2214)</code> 额外指定数字班号。<br>只有班号时，一行写一个。示例数字仅供演示。</p><p>学期可写 <code>2026-27 Term 2</code> 或 <code>学期 2620</code>。把学期放在文本首行，或在 Excel 的学期列填写。未指定时只有 SIS 提供唯一匹配项才会继续。</p><h3>2　在校方窗口登录</h3><p>学校使用统一认证。已有有效会话时直接继续，首次登录或会话过期时请在学校窗口完成验证。打开正式选课前，请按教务处邮件确认开放时间。</p><h3>3　查看每门课的处理结果</h3><p>同时填写代码和讲课班时，优先用当期 SIS 目录核对并更新旧班号。可先选「只核对当期班号」再保存新课表。只填数字班号时请确保它属于目标学期。</p><p>已有相同班次会跳过。工具只验证本次确认的班次，保留车内其他课程。「未满足选课条件」来自学校验证报告，具体限制请看该课下方的原文。</p><h3>4　需要注册时单独开启</h3><p>加入购物车和验证通过都不代表完成注册。选课模式要求明确指定学期并一次性授权。验证码由你在 SIS 输入。如果需要人工完成最后一步，请在学校窗口核对后提交。最终结果以 SIS 的「我的课程表」列表为准。</p><p><button id="readFaq">教务处 SIS 常见问题</button>　<button id="readGuide">选课和改选说明</button></p></div>',[['知道了',close,'button primary']]);
 on('readFaq',()=>call('source',{name:'faq'}));on('readGuide',()=>call('source',{name:'guide'}));
});
on('privacy',()=>{
 modal('登录数据与隐私','<div class="guide"><p>课表由本机处理，当前清单和排课条件保留在本次窗口中。需要下次继续时，可主动保存为 JSON。截图或 PDF 不会上传到识别服务。</p><p>快速排课向教务处官网读取公开的本科生手册和修读计划，用本机 PDF.js 提取文字。课程查询通过学校 SIS 页面进行。公开文件、上课时间、教室和班次关联会在 D 盘单独缓存。清除登录数据不会删除这些课程资料。</p><p>学校登录使用独立的 Edge WebView2 窗口。助手不会读取密码、验证码或导出登录令牌。登录会话由浏览器管理，关闭窗口后可能仍然有效。</p><p>清除登录数据将关闭本工具的学校窗口，清除其缓存、Cookie 和站点存储，不改动外部浏览器或 SIS 课程记录。</p><p id="privacyStatus" role="status"></p><details><summary>组件许可</summary><pre id="notices"></pre></details></div>',[['清除本工具登录数据',async()=>{
  if(busy||planner.working()||late.working()){$('privacyStatus').textContent='请先停止执行。';return}
  await call('clearSession');late.clearRoster();$('privacyStatus').textContent='已清除本工具的登录数据。';
 },'ghost remove'],['关闭',close,'outline']]);
 call('license').then(x=>{if($('notices'))$('notices').textContent=x.license}).catch(()=>{});
});
planner=PlannerUI.mount({$,H,icon,call,modal,close,on,toast,save,
 current:()=>({record,busy:busy||loading||demo,term:$('term').value,career:$('career').value}),
 pause:cancel,
 apply:(data,name)=>{
  manualTerm=data.term;manualCareer='UG';
  $('mode').value='validate';adopt(data,name,'manual');
  toast('已放入预选课表。确认后可加车并验证。');
 }});
late=LateAddUI.mount({$,H,icon,on,call,modal,close,toast,save,edit,choose,csvValue,pause:cancel,resume:render,
 current:()=>({record,busy:busy||loading,demo,issues:issues(),term:$('term').value,career:$('career').value}),
 pastePlan:()=>pasteDialog(),
 adopt:(data,name)=>{manualTerm=data.term;manualCareer=data.career;adopt(data,name,'manual')}
});
window.addEventListener('focus',()=>{
 if(host&&!$('olderApp').hidden)call('writerStatus').then(x=>{$('olderApp').hidden=!x.older}).catch(()=>{});
});
if(host)call('ready').then(async x=>{
 $('olderApp').hidden=!x?.older;
 if(x?.late&&initial&&!record&&!planner.active())late.open();
 if(x?.quick&&initial&&!record&&!planner.active()){$('quickPlan').click();return}
 if(!x?.data||!initial||record||planner.active())return;
 if(!x.checkCart){fromImport(x.data,x.name);return}
 // Resume a saved plan without starting a write or scheduling a later action.
 const auto=$('auto').checked;
 $('auto').checked=false;
 try{fromImport(x.data,x.name)}finally{$('auto').checked=auto}
 if(record?.items.length&&!record.review.length&&!issues().length)await start(true);
}).catch(fail).finally(()=>{initial=false});
render();
})();
