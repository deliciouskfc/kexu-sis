/* All matching and scoring runs locally. Minutes are campus local time. */
(function(root){
'use strict';
const T=root.AliceKeXu.teachers;
const days=['周一','周二','周三','周四','周五','周六','周日'];
const dayKeys=['Mo','Tu','We','Th','Fr','Sa','Su'];
const codeRe=/^[A-Z]{2,6}\d{3,5}[A-Z]{0,2}$/;
const pad=x=>String(x).padStart(2,'0');
const hm=m=>pad(Math.floor(m/60))+':'+pad(m%60);
const label=x=>days[x.day]+' '+hm(x.start)+'–'+hm(x.end);
const noOverlap=(a,b)=>a.day!==b.day||a.start>=b.end||a.end<=b.start||a.last<b.first||b.last<a.first;
const clash=(a,b)=>a.some(x=>b.some(y=>!noOverlap(x,y)));
const strictOverlap=(a,b)=>a.day===b.day&&a.start<b.end&&a.end>b.start;
function slots(row){
 const all=[];
 for(const m of row.meetings||[]){
  const text=String(m.time||'').normalize('NFKC').replace(/[–—−]/g,'-').trim();
  const match=text.match(/^(.+?)\s*(\d{1,2}):(\d\d)\s*(am|pm)?\s*(?:-|至|to)\s*(\d{1,2}):(\d\d)\s*(am|pm)?$/i);
  if(!match)return [];
  let names=match[1].replace(/(?:周|星期|礼拜)([一二三四五六日天])/g,(_,v)=>v==='天'?'Su':dayKeys['一二三四五六日'.indexOf(v)])
   .replace(/Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|Mon|Tue|Wed|Thu|Fri|Sat|Sun/gi,v=>v.slice(0,2))
   .replace(/[,\s、/]+/g,'');
  if(!/^(?:Mo|Tu|We|Th|Fr|Sa|Su)+$/i.test(names))return [];
  const minutes=(h,m,p)=>{
   if(+m>59||(!p&&+h>23)||(p&&(+h>12||+h<1)))return -1;
   return (p?(+h%12)+(/pm/i.test(p)?12:0):+h)*60+(+m);
  };
  const start=minutes(match[2],match[3],match[4]),end=minutes(match[5],match[6],match[7]);
  if(start<0||start>=end)return [];
  const dates=Array.from(String(m.period||'').matchAll(/\b(20\d\d)[/.-](\d{1,2})[/.-](\d{1,2})\b/g),v=>+v[1]*10000+(+v[2])*100+(+v[3]));
  for(const key of names.match(/../g)){
   const day=dayKeys.findIndex(x=>x.toLowerCase()===key.toLowerCase());
   const s={day,start,end,first:dates.length===2?dates[0]:0,last:dates.length===2?dates[1]:99999999,room:m.room||'',teacher:m.teacher||'',period:m.period||'',code:row.code,section:row.section,nbr:row.nbr};
   if(s.last<s.first)return [];
   if(!all.some(x=>x.day===day&&x.start===start&&x.end===end&&x.first===s.first&&x.last===s.last))all.push(s);
  }
 }
 return all;
}
function kind(r){
 if(/TUT|tutorial|辅导|指导教学/i.test(r.kind)||/^T\d/.test(r.section))return 'tut';
 if(/laboratory|LAB|PRA|实验/i.test(r.kind)||/^(?:P|B|LAB|LA)\d/.test(r.section))return 'lab';
 return 'main';
}
function reason(s,filters={}){
 if(filters.early&&s.start<600)return '早课';
 if(filters.late&&s.end>1080)return '晚课';
 if(filters.weekend&&s.day>4)return '周末';
 if(filters.days?.includes(s.day))return days[s.day];
 if(filters.blocks?.some(b=>(b.day===-1||b.day===s.day)&&b.start<s.end&&s.start<b.end))return '自定义时段';
 return '';
}
const open=r=>/^(?:open|开放|开放中|可选|開放|有空位)$/i.test((r.status||'').trim())&&r.selectable!==false;
const showName=r=>r.section+' ('+r.nbr+')';
function optionsFor(record,filters={},locks={}){
 const groups={main:[],tut:[],lab:[]},items=[],problems=new Set(),entries=[];
 if(!record?.rows?.length)return {items,groups,entries,reason:record?.error||'当期 SIS 没有返回这门课'};
 const seen=new Set();
 for(const row of record.rows){
  if(row.code!==record.code||!row.nbr||!row.section||seen.has(row.nbr))return {items:[],groups,entries,reason:'目录班号重复或不完整，请刷新班次'};
  seen.add(row.nbr);
  const type=kind(row),times=slots(row);
  const problem=!open(row)?(row.status&&!/^open$/i.test(row.status)?row.status:'暂不可选'):!times.length?'上课时间待定':times.map(s=>reason(s,filters)).find(Boolean)||'';
  const v={...row,times,type,problem};
  groups[type].push(v);entries.push(v);
 }
 const pick=(x,t)=>!x.problem&&(!locks[t]||x.section===locks[t])&&T.teaches(x,locks[T.teacherKey(t)]);
 for(const main of groups.main){
  if(!pick(main,'main')){if(main.problem)problems.add(main.problem);continue}
  const links=record.links?.[main.nbr];
  if(links?.blocked){problems.add(links.blocked);continue}
  const hasParts=groups.tut.length>0||groups.lab.length>0;
  if(hasParts&&links&&!['tut','lab'].some(k=>Array.isArray(links[k])&&links[k].length)){
   problems.add('尚未确认关联班');continue;
  }
  let choices=[[main]];
  for(const type of ['tut','lab']){
   const list=groups[type],permitted=links?.[type];
   if(links&&Array.isArray(permitted)&&!permitted.length){
    if(locks[type]||locks[T.teacherKey(type)])choices=[];
    continue;
   }
   if(!list.length){if(locks[type]||locks[T.teacherKey(type)]||permitted?.length)choices=[];continue}
   const allowed=list.filter(x=>pick(x,type)&&(!links||permitted?.includes(x.nbr)));
   if(!allowed.length){
    list.filter(x=>!links||permitted?.includes(x.nbr)).forEach(x=>{if(x.problem)problems.add(x.problem)});
    problems.add(type==='tut'?'没有匹配的辅导班':'没有匹配的实验班');
   }
   const next=[];
   for(const arr of choices)for(const candidate of allowed){
    if(arr.every(a=>!clash(a.times,candidate.times)))next.push([...arr,candidate]);
    if(next.length>5000)throw Error('关联班过多，请先固定一门讲课班。');
   }
   choices=next;
  }
  for(const parts of choices){
   const times=parts.flatMap(r=>r.times);
   const item={code:record.code,nbr:main.nbr,section:main.section,tut:parts.find(p=>p.type==='tut')?.section||'',lab:parts.find(p=>p.type==='lab')?.section||'',wait:false,...T.teacherPins(locks)};
   const proven=!hasParts||!!links&&['tut','lab'].every(k=>Array.isArray(links[k]))&&parts.length>1;
   items.push({item,times,parts,proven,variant:T.teacherVariant(parts),key:parts.map(x=>x.nbr).join('/'),label:main.label||''});
  }
 }
 const desc=Array.from(problems).join('、');
 return {items,groups,entries,reason:items.length?'':!groups.main.length?'未找到可识别的讲课班':T.hasTeacher(locks)?T.teacherIssue(groups,locks):Object.values(locks).some(Boolean)?'固定班次与当前条件不兼容':desc||'班次时间或关联要求无法匹配'};
}
function evaluate(choices,pref='compact'){
 const days=Array.from({length:7},()=>[]);let earliest=1440,latest=0,early=0,night=0;
 for(const o of choices)for(const s of o.times){days[s.day].push(s);earliest=Math.min(earliest,s.start);latest=Math.max(latest,s.end);if(s.start<600)early++;if(s.end>1080)night++}
 let gaps=0,count=0,longest=0,firsts=0,adj=0;
 for(const day of days){
  if(!day.length)continue;
  count++;day.sort((a,b)=>a.start-b.start);
  firsts+=Math.max(0,750-day[0].start);
  let end=day[0].end;
  for(const x of day.slice(1)){
   const diff=x.start-end;
   if(diff>30)gaps+=diff-30;
   if(diff>=0&&diff<10)adj++;
   end=Math.max(x.end,end);
  }
  longest=Math.max(longest,end-day[0].start);
 }
 const weights={compact:[1,70,0.3,0.18],few:[0.44,1600,0.1,0.05],sleep:[0.3,45,3,0.12],balanced:[0.4,10,0.35,2]}[pref]||[1,70,0.3,0.18];
 const score=gaps*weights[0]+count*weights[1]+firsts*weights[2]+longest*weights[3]+adj*8+night*25+early*25;
 return {score,count,gaps,earliest,latest,early,night};
}
function solve(records,filters={},locks={},opts={}){
 const onlyKnown=opts.known!==false,keep=opts.keep||6;
 const errors=[],blocks=[],domains=[];
 const count=records.length;
 if(!count)return {plans:[],errors:['请至少勾选一门课。'],blocks,visits:0};
 if(new Set(records.map(x=>x.code)).size!==count)return {plans:[],errors:['同一门课只能保留一次。'],blocks,visits:0};
 for(const [i,r] of records.entries()){
  const source=optionsFor(r,filters,locks[r.code]||{});
  let values=source.items.filter(o=>!onlyKnown||o.proven);
  if(!values.length){
   const why=source.reason||'关联班尚未核对';
   errors.push(r.code+' · '+why);blocks.push({code:r.code,reason:why});
  }
  values=values.map(o=>({...o,order:i,cost:evaluate([o],filters.pref).score+(o.proven?0:100)})).sort((a,b)=>a.cost-b.cost||a.key.localeCompare(b.key));
  domains.push({code:r.code,values});
 }
 const state={plans:[],errors,blocks,visits:0,checked:0,truncated:false};
 if(errors.length)return state;
 domains.sort((a,b)=>a.values.length-b.values.length);
 const picks=new Array(count),plans=state.plans,stopAfter=opts.budget||60000,opsLimit=opts.opsLimit||3500000;
 const seen=new Set(),pairFailures=new Map();
 function accept(){
  const uncertain=picks.filter(x=>!x.proven).length;
  if(opts.needUnverified&&!uncertain)return;
  const grades=evaluate(picks,filters.pref);
  const key=JSON.stringify(picks.map(x=>x.variant))+'#'+picks.map(x=>x.times.map(t=>t.day+'.'+t.start+'.'+t.end+'.'+t.first+'.'+t.last).sort().join('/')).join('-');
  if(seen.has(key))return;
  const rank=grades.score+(onlyKnown?0:uncertain*55);
  if(plans.length>=keep&&rank>=plans.at(-1).rank)return;
  const value={choices:picks.slice(),...grades,key,rank,uncertain};
  const n=plans.findIndex(x=>x.rank>rank);
  if(n<0)plans.push(value);else plans.splice(n,0,value);
  seen.add(key);if(plans.length>keep)seen.delete(plans.pop().key);
 }
 function walk(todo){
  if(state.truncated)return;
  if(!todo.length){accept();return}
  const [head,...tail]=todo;
  for(const x of head.values){
   if(++state.visits>stopAfter||state.checked>opsLimit){state.truncated=true;return}
   const next=[];
   let ok=true;
   for(const q of tail){
    const arr=[];
    for(const o of q.values){
     state.checked++;
     if(!clash(o.times,x.times))arr.push(o);
    }
    if(!arr.length){
     ok=false;
     const key=[head.code,q.code].sort().join(' / ');
     pairFailures.set(key,(pairFailures.get(key)||0)+1);break;
    }
    next.push({code:q.code,values:arr});
   }
   if(!ok)continue;
   picks[x.order]=x;walk(next.sort((a,b)=>a.values.length-b.values.length));
   if(state.truncated||opts.first&&plans.length)return;
  }
 }
 walk(domains);
 if(!plans.length){
  if(state.truncated)errors.push('组合很多，尚未搜完。固定部分班次后可继续。');
  else{
   const bottleneck=Array.from(pairFailures).sort((a,b)=>b[1]-a[1])[0]?.[0]||'';
   errors.push('这些课程在现有条件下没有无冲突组合。'+(bottleneck?'可先调整 '+bottleneck+' 的上课时间。':''));
  }
 }
 return state;
}
function relax(records,filters,locks){
 const edits=[];
 for(const k of ['early','late','weekend'])if(filters[k])edits.push({name:{early:'允许早课',late:'允许晚课',weekend:'允许周末上课'}[k],filters:{...filters,[k]:false}});
 for(const d of filters.days||[])edits.push({name:'允许'+days[d]+'上课',filters:{...filters,days:filters.days.filter(k=>k!==d)}});
 if(filters.blocks?.length)edits.push({name:'移除自定义时段',filters:{...filters,blocks:[]}});
 return edits.filter(e=>solve(records,e.filters,locks,{known:false,first:true,budget:6500,opsLimit:450000}).plans.length).slice(0,4);
}
function verify(plan,filters,locks={}){
 if(!plan?.choices?.length||new Set(plan.choices.map(c=>c.item.code)).size!==plan.choices.length)return false;
 if(!plan.choices.every(c=>T.samePins(c.item,locks[c.item.code]||{})&&T.meetsPins(c.parts,locks[c.item.code])&&c.proven&&c.times.length&&c.times.every(s=>!reason(s,filters))))return false;
 if(!plan.choices.every(c=>c.parts[0]?.type==='main'&&c.parts[0].nbr===c.item.nbr&&c.parts[0].section===c.item.section&&
   c.parts.every((part,i)=>open(part)&&part.code===c.item.code&&part.times.length&&(part.type==='main'||c.item[part.type]===part.section)&&
    c.parts.slice(i+1).every(other=>!clash(part.times,other.times)))))return false;
 return plan.choices.every((a,i)=>plan.choices.slice(i+1).every(b=>!clash(a.times,b.times)));
}
const api={slots,days,hm,label,kind,clash,strictOverlap,reason,open,optionsFor,solve,relax,verify,evaluate,codeRe,showName};
root.CourseSchedule=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
