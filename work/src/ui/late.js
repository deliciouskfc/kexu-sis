(function (root) {
'use strict'
const kind = 'kexu.late-add.v1'
const display = { enrolled:'已选上', wait:'候补中', pending:'申请中', dropped:'已退选', missing:'待补选', review:'待核对' }
const stateLabel = { working:'正在核对', review:'需核对', existing:'已在车内', skipped:'已跳过', added:'已加车', valid:'验证通过',
  invalid:'未通过', prepared:'待确认', enrolled:'注册成功', wait:'已候补' }
const names = { validate:'补加并验证', prepare:'前往补选确认', register:'正式补选' }

function mount(ctx) {
 const { $, H, icon, on, call, modal, close, current, save, csvValue } = ctx
 const api = root.AliceKeXu.api
 const active = () => !$('lateSpace').hidden
 // Local SIS directory entries are presentation hints only. Never copy
 // them into a plan, an enrollment result, or an instructor preference.
 let directory = new Map()
 const S = root.CourseSchedule
 async function loadHints(data,key) {
   directory=new Map()
   if (!data.term || data.career!=='UG' || !data.items.length || data.items.length>40) return
   const lookup = new root.QuickPlanning.QuickService(call)
   const hints = new Map()
   await Promise.all(data.items.map(async (item)=>{
     if (!item.code || !S.codeRe.test(item.code))return
     try {
       const entry=await lookup.cached(data.term,item.code)
       if (!entry || entry.error || entry.at<1 || entry.term!==data.term || entry.code!==item.code)return
       const rows=entry.rows.filter((r)=>S.kind(r)==='main' && (item.section||item.nbr) &&
         (!item.section||r.section===item.section) && (!item.nbr||r.nbr===item.nbr))
       if (rows.length!==1)return
       const row=rows[0]
       const label=typeof row.label==='string'?row.label.trim().slice(0,130):''
       const teachers=api.teachers(row).join('、').slice(0,270)
       const times=new Map()
       for(const slot of S.slots(row)){
         const t=S.hm(slot.start)+'–'+S.hm(slot.end)
         if (!times.has(t))times.set(t,new Set())
         times.get(t).add(S.days[slot.day])
       }
       const when=[...times].map(([t,days])=>[...days].join('、')+' '+t).join(' / ')
       const date=new Date(entry.at)
       const stamp=date.getFullYear()+'/'+(date.getMonth()+1)+'/'+date.getDate()
       const desc=[teachers||'目录暂无老师信息',when].filter(Boolean).join(' · ')
       if (label||desc) hints.set(item.code,{label,desc,stamp})
     } catch { /* A missing or malformed directory must not block a read. */ }
   }))
   if (key!==planKey)return
   directory=hints
   // Fill the reserved text slots without replacing focused controls.
   for(const node of $('lateRows').querySelectorAll('[data-la-hint]')){
     const r=data.items[+node.dataset.laHint]
     if (r)node.innerHTML=hintMarkup(r)
   }
   $('lateBottom').hidden=!directory.size
 }
 function hintMarkup(item) {
   const hint=directory.get(item.code)
   if (!hint)return ''
   return (hint.label?'<span class="laClassName">'+H(hint.label)+'</span>':'')+
     (hint.desc?'<span class="laCache">'+H(hint.desc)+' <time>· '+H(hint.stamp)+' 目录</time></span>':'')
 }
 let planKey = '', scope = '', source = '', received = '', snapshot = null, match = null
 let skipped = new Set(), pending = new Set(), readd = new Set()
 let work = null, report = new Map(), beforeRun = new Map(), tab = 'all', blocked = false, needCurrent = false
 const plan = () => {
   const data = current()
   return { term:data.term, career:data.career, items:(data.record?.items || []).map(Plan.normal) }
 }
 const fmt = (x) => [x.code || '班号 '+x.nbr, x.section||x.code&&x.nbr&&'班号 '+x.nbr, x.tut && '辅导 '+x.tut, x.lab && '实验 '+x.lab,
   x.teacher, x.tutTeacher && '辅导 '+x.tutTeacher, x.labTeacher && '实验 '+x.labTeacher, x.wait && '允许候补'].filter(Boolean).join(' · ')
 const recentlyAdded = (code) => ['enrolled','wait','prepared'].includes(report.get(code)?.status)
 const eligible = (r) => r.selectable && !recentlyAdded(r.item.code)
 const checked = (r) => eligible(r) && (r.checked ? !skipped.has(r.item.code) : readd.has(r.item.code))
 const chosen = () => (match?.rows || []).filter(checked)
 const codes = () => chosen().map((r) => r.item.code)
 const defaults = () => {
   $('lateMode').value = 'validate'
   $('lateConsent').checked = false
 }
 function message(text='', type='') {
   $('lateStatus').hidden = !text
   $('lateStatus').className = type
   $('lateStatus').textContent = text
 }
 function discard() {
   snapshot = null
   match = null
   source = received = ''
   report.clear()
   beforeRun.clear()
   tab = 'all'
   blocked = needCurrent = false
   readd.clear()
   defaults()
   message()
 }
 function reset() {
   discard()
   directory.clear()
   planKey = scope = ''
   skipped.clear()
   pending.clear()
 }
 function watchPlan() {
   const data = plan()
   const key = JSON.stringify(data)
   if (key === planKey) return
   const currentScope = data.term + '-' + data.career
   if (scope !== currentScope) reset()
   else {
     const available = new Set(data.items.map((r) => r.code))
     for (const set of [skipped,pending]) for (const c of set) if (!available.has(c)) set.delete(c)
     discard()
   }
   planKey = key
   scope = currentScope
   loadHints(data,key).catch(()=>{})
 }
 function compare() {
   match = api.compareLateAdd({ plan:plan(), roster:snapshot, pending:[...pending] })
   for (const r of match.rows) if (r.status === 'enrolled') pending.delete(r.item.code)
 }
 function accept(roster, origin) {
   const old = snapshot
   snapshot = roster
   try { compare() } catch (e) { snapshot = old; throw e }
   source = origin
   received = new Date().toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',hour12:false})
   report.clear()
   beforeRun.clear()
   readd.clear()
   defaults()
   blocked = needCurrent = false
   tab = 'all'
   message(match.counts.enrolled === match.rows.length ? '预选课程都已选上，无需补加。' :
     roster.empty ? '正式课表为空，请先核对 SIS 中的学期和选课结果。' : '', roster.empty ? 'warn' : 'ok')
 }
 function open() {
   if (current().busy || current().demo || work) return
   ctx.pause()
   $('consent').checked = false
   $('intake').hidden = true
   $('lateSpace').hidden = false
   defaults()
   render()
   window.scrollTo(0,0)
   $('lateTitle').focus({preventScroll:true})
 }
 function back() {
   if (work || current().busy) return
   defaults()
   $('lateSpace').hidden = true
   $('intake').hidden = false
   ctx.resume()
   $('lateOpen').focus()
 }
 function setCheck(r, value) {
   if (!eligible(r)) return
   const code = r.item.code
   if (r.status === 'dropped') {
     if (value) readd.add(code)
     else readd.delete(code)
   } else if (value) skipped.delete(code)
   else skipped.add(code)
   $('lateConsent').checked = false
 }
 function tone(r) {
   if (r.status==='enrolled') return 'enrolled'
   if (r.status==='missing') return 'missing'
   if (r.status==='dropped') return 'dropped'
   return 'hold'
 }
 function rowMarkup(r, locked) {
   const { item, index, status } = r
   const code = item.code
   const can = eligible(r)
   const outcome = report.get(code)
   const details = [
     item.section && !r.different ? '讲课 '+item.section : '',
     item.tut ? '辅导 '+item.tut : '',
     item.lab ? '实验 '+item.lab : '',
     item.nbr && '班号 '+item.nbr, item.wait && '允许候补'
   ].filter(Boolean)
   const pins = [item.teacher, item.tutTeacher && '辅导 '+item.tutTeacher, item.labTeacher && '实验 '+item.labTeacher].filter(Boolean)
   const name = code || '班号 '+item.nbr
   const disable = locked ? ' disabled' : ''
   const mark = can ? '<input type="checkbox" aria-label="补选 '+H(name)+'" data-la-pick="'+index+'" '+(checked(r)?'checked':'')+disable+'>' :
     '<span class="laIcon">'+icon(status === 'enrolled' ? 'check' : status === 'planned' ? 'book' : 'wait')+'</span>'
   const why = status !== 'missing' && r.detail && !outcome ? '<small'+(r.different?' class="laDifferent"':'')+'>'+H(r.detail)+'</small>' : ''
   const editable = !recentlyAdded(code) && !['enrolled','wait','pending'].includes(status)
   const canMark = code && (can || pending.has(code)) && !['enrolled','wait'].includes(status)
   const showStatus = statusLabelFor(r, outcome)
   return '<article class="laRow '+tone(r)+(checked(r)?' taking':'')+'" data-la-code="'+H(code)+'">'+
      '<label class="laPick">'+mark+'<span class="laBody"><span class="laTop"><strong>'+H(name)+'</strong>'+
      '<span class="laChip '+showStatus[1]+'">'+H(showStatus[0])+'</span></span>'+
      (details.length?'<span class="laInfo">'+(status==='enrolled'?'原计划 · ':'')+H(details.join(' · '))+'</span>':'')+
      '<span class="laHintSlot" data-la-hint="'+index+'">'+hintMarkup(item)+'</span>'+
      (pins.length ? '<span class="laPins">指定老师 · '+H(pins.join(' · '))+'</span>' : '')+why+'</span></label>'+
      (outcome?.detail ? '<p class="laDetail '+showStatus[1]+'">'+H(outcome.detail)+'</p>' : '')+
      ((editable||canMark)?'<div class="laLinks">'+
        (canMark ? '<button data-la-apply="'+index+'"'+disable+'>'+(pending.has(code)?'移除本机申请标记':'加课申请')+'</button>' : '')+
        (editable ? '<button title="编辑 '+H(name)+'" aria-label="编辑 '+H(name)+'" data-la-edit="'+index+'"'+disable+'>'+icon('edit')+'修改班次</button>' : '')+
        '</div>' : '')+'</article>'
 }
 function statusLabelFor(r, outcome) {
   if (outcome && stateLabel[outcome.status]) {
     return [stateLabel[outcome.status],['valid','enrolled','added','existing'].includes(outcome.status)?'good':
       ['working','prepared'].includes(outcome.status)?'take':'warn']
   }
   return [display[r.status] || '预选', r.status==='enrolled'?'good':r.status==='missing'?'take':r.status==='planned'?'':'warn']
 }
 function drawList(locked) {
   const data = plan()
   $('lateSummary').hidden = !match
   $('lateBottom').hidden = !directory.size
   $('lateTools').hidden = !match || locked
   $('lateValid').hidden = blocked || !match?.rows.some((r) => eligible(r) && report.get(r.item.code)?.status === 'valid')
   $('lateValid').disabled = locked || blocked
   $('lateReport').disabled = locked
   const rows = match ? match.rows : data.items.map((item,index)=>({item,index,status:'planned'}))
   if (!match) {
     $('lateRows').innerHTML = rows.map((r) => rowMarkup(r,locked)).join('')
     return
   }
   const count = match.counts
   const hold = rows.length - count.enrolled - count.missing
   const filters = [['all','全部',rows.length],['missing','待补选',count.missing],['enrolled','已选上',count.enrolled],['other','其他',hold]]
   $('lateStrip').innerHTML = [['missing',count.missing],['enrolled',count.enrolled],['other',hold]]
     .filter(([,n])=>n).map(([k,n])=>'<span class="'+k+'" style="flex:'+n+'"></span>').join('')
   $('lateTabs').innerHTML = filters.map(([key,name,n])=>'<button data-la-tab="'+key+'" aria-pressed="'+(key===tab)+'">'+name+' <b>'+n+'</b></button>').join('')
   const sorted = rows.slice().sort((a,b)=>Number(eligible(b))-Number(eligible(a)))
   const visible = sorted.filter((r)=>tab==='all'||(tab==='other'?!['missing','enrolled'].includes(r.status):r.status===tab))
   const selectable = rows.filter((r)=>eligible(r)&&r.status==='missing')
   $('lateSelect').hidden = !selectable.length||!['all','missing'].includes(tab)
   $('lateSelect').textContent = selectable.every(checked)?'取消全选':'全选待补'
   $('lateSelect').disabled = locked
   $('lateRows').innerHTML = visible.map((r) => rowMarkup(r,locked)).join('') ||
      '<div class="laNoRows">'+icon('check')+'本组没有课程</div>'
 }
 function drawActions(locked) {
   const list = chosen(), mode = $('lateMode').value
   const validMode = ['validate','prepare','register'].includes(mode)
   const text = source === 'manual' ? '已粘贴的课表' : 'SIS 正式课表'
   $('lateSource').textContent = snapshot ? text+' · '+received+' 核对' :
    !current().record?.items.length ? '先导入原预选清单，再读取同学期的已选课和候补。' :
    '从「我的课程表」读取已选和候补。加车或验证通过的课仍需核对。'
   $('lateSource').classList.toggle('checked', !!snapshot)
   $('lateActions').hidden = !match
   $('lateRead').querySelector('span').textContent = snapshot?'刷新 SIS 正式课表':'读取 SIS 正式课表'
   $('lateRead').classList.toggle('primary',!snapshot)
   $('lateRead').classList.toggle('outline',!!snapshot)
   $('lateCount').textContent = list.length+' 门'
   $('lateChosen').innerHTML = list.map((r)=>'<span>'+H(fmt(r.item))+'</span>').join('')||'未选择课程'
   $('lateMode').disabled = locked || blocked || !list.length
   const register = mode === 'register', write = mode !== 'validate'
   const requireConsent = write || snapshot?.empty
   $('lateHint').textContent = blocked?'如需继续操作，请先刷新正式课表。':
    '执行前会重新读取 SIS 正式课表。'+
    (register?'全部验证通过且确认页一致时，只提交一次注册。':write?'停在验证码或选课确认页，由你完成注册。':'只加车并验证，尚未注册。')
   $('lateConsentBox').hidden = !requireConsent || !list.length || blocked
   $('lateConsent').disabled = locked
   $('lateConsentText').textContent = (snapshot?.empty?'我确认本学期正式课表为空。':'')+
    (register?'我已核对上方班次，允许本次正式注册这 '+list.length+' 门课。':write?'我允许进入这 '+list.length+' 门课的补选确认页。':'')
   $('lateRun').disabled = locked || !validMode || !list.length || blocked || (requireConsent&&!$('lateConsent').checked)
   $('lateRun').innerHTML = icon(write?'check':'cart')+names[mode]+(list.length?' · '+list.length+' 门':'')
   $('lateRun').classList.toggle('register',register)
 }
 function render() {
   if (!active()) return
   watchPlan()
   const data = current()
   const record = data.record
   const locked = !!work || data.busy
   const issues = data.issues
   const has = !!record?.items.length
   const ready = has && !issues.length && !!data.term && !!data.career
   $('lateName').textContent = record?.name || '原预选清单'
   $('lateN').textContent = has?record.items.length+' 门':''
   $('lateEmpty').hidden = has
   $('lateWarning').hidden = !issues.length && !record?.review?.length
   $('lateWarning').textContent = issues.length?issues.slice(0,3).join('。'):record?.review?.join('。')||''
   for (const k of ['term','career']) {
     const select = $(k==='term'?'lateTerm':'lateCareer')
     select.innerHTML = $(k).innerHTML
     if (k==='term')select.options[0].textContent='请选择学期'
     select.value = $(k).value
     select.disabled = locked
   }
   for (const k of ['lateChoose','latePlanPaste','lateFirstPaste','lateFirstFile','lateAddRow','lateBack','lateGuide']) $(k).disabled=locked
   for (const k of ['lateRead','latePaste','lateSave','lateCurrent']) $(k).disabled = locked||!ready
   $('lateCurrent').hidden = !needCurrent
   $('lateWork').hidden = !work
   $('lateShow').hidden = !work && !needCurrent && !blocked
   $('lateIntro').textContent = has&&!data.term ? '请选择目标学期，再读取正式课表。' : '对照正式课表，只补加还没选上的课程。'
   drawList(locked)
   drawActions(locked)
 }
 function restoreFile(file, filename) {
   if (!file || typeof file.text!=='string' || !/^\s*\{/.test(file.text)) return false
   let data
   try { data = JSON.parse(file.text) } catch { return false }
   if (data?.format !== kind) return false
   if (!data.plan?.term || !Array.isArray(data.plan.items) || !data.plan.items.length) throw Error('补选文件缺少学期或原计划。')
   const normalized = api.parsePlan({term:data.plan.term,career:data.plan.career,items:data.plan.items})
   if (normalized.duplicates || normalized.items.length!==data.plan.items.length) throw Error('补选文件中存在重复条目。')
   const valid = (set) => Array.isArray(set) && set.length<=40 && set.every((c)=>c&&normalized.items.some((r)=>c===r.code))
   if (!valid(data.skipped)||!valid(data.pending)) throw Error('补选文件里的标记与课程不匹配。')
   reset()
   if (!active()) open()
   ctx.adopt(Plan.parse(Plan.stringify(normalized.items,normalized.term,normalized.career),'json'),filename)
   watchPlan()
   skipped = new Set(data.skipped)
   pending = new Set(data.pending)
   message('已恢复预选清单与本机标记。请重新读取正式课表。','ok')
   render()
   return true
 }
 function clearRoster() { reset(); if(active())render() }
 function sync(field) {
   if (work) return
   const input = $(field)
   input.value = $(field==='term'?'lateTerm':'lateCareer').value
   input.dispatchEvent(new Event('change'))
 }
 function paste() {
   const config=plan()
   let preview=null, previewText=''
   const run = () => {
     const raw=$('lateClip').value
     const empty=$('lateEmptyConfirm').checked
     if (empty && raw.trim()) throw Error('请核对课表，不能同时填写课程并声明为空。')
     if (!preview || raw!==previewText || preview.empty!==empty) {
       const roster=empty ? api.rosterSnapshot({term:config.term,career:config.career,complete:true,empty:true,rows:[]}) :
         api.parseRoster({text:raw,term:config.term,career:config.career})
       const cmp=api.compareLateAdd({plan:config,roster,pending:[...pending]})
       const unique=[...new Set(roster.rows.map((i)=>i.code+' '+(display[i.status]||'待核对')))]
       $('latePreview').textContent=(empty?'本学期正式课表为空。':'已读到 '+unique.join('、')+'。')+' 预选清单中有 '+cmp.counts.missing+' 门待补选。'
       $('latePreview').hidden=false
       $('lateFullBox').hidden=false
       $('lateFull').checked=false
       $('dialogActions').lastElementChild.textContent='确认比对'
       $('dialogError').textContent=''
       preview=roster; previewText=raw
       return
     }
     if (!$('lateFull').checked)throw Error('请核对上方已选、候补和申请中的课程。')
     accept(preview,'manual')
     close(); render()
   }
   modal('粘贴正式课表','<p>'+H(Plan.termName(config.term))+' · '+H(config.career)+'。复制 SIS「我的课程表 → 列表查看」的完整内容，也可以每行粘贴一个已选课号。候补、申请中或已退选的课，请在课号后注明状态。</p>'+
     '<textarea id="lateClip" rows="6" maxlength="100000" spellcheck="false" placeholder="粘贴已选课程，保留候补状态"></textarea>'+
     '<label class="check"><input id="lateEmptyConfirm" type="checkbox">我已确认本学期没有已选、候补或申请中的课</label>'+
     '<p class="laBanner" id="latePreview" hidden></p><label id="lateFullBox" class="check" hidden><input id="lateFull" type="checkbox">我确认学期一致，清单完整，状态正确</label>'+
     '<div role="alert" id="dialogError" class="invalid"></div>',
     [['取消',close],['识别已选课程',run,'button primary']])
   const dirty=()=>{preview=null;$('latePreview').hidden=$('lateFullBox').hidden=true;$('dialogActions').lastElementChild.textContent='识别已选课程';$('dialogError').textContent=''}
   $('lateClip').oninput=$('lateEmptyConfirm').onchange=dirty
   $('lateClip').focus()
 }
 function applyGuide(row) {
   const course = row?.item, code = course?.code
   const saved = pending.has(code)
   const pre = course ? '<p class="laApplyCourse">'+H(Plan.termName(plan().term))+' · '+H(fmt(course))+'</p>' : ''
   const body = pre+'<div class="guide laGuide"><h3>加退课周内</h3><p>遇到满班、先修限制或只能申请的课，按学院通知处理。进入 SIS 的「学生中心 → 我的申请 → 加课」，核对班次，按要求附上非正式成绩单和其他材料，提交后可在 SIS 跟进审批。</p>'+
    '<p>本机标记仅用于下次比对时跳过这门课，不会替你提交或撤销申请。学院批准后，刷新正式课表即可核对。</p>'+
    '<h3>加退课截止后</h3><p>逾期加选须按教务处规定另行申请。补选工具不延长学校开放时间。</p>'+
    '<p><button id="lateFaq">加课申请说明</button>　<button id="latePolicy">选课与改选规定</button></p></div>'
   const actions=[['关闭',close],['打开 SIS',async()=>{await call('view');close()},'outline']]
   if (course)actions.push([saved?'移除本机标记':'标记为已申请',()=>{
     if (saved) pending.delete(code)
     else pending.add(code)
     readd.delete(code)
     report.delete(code)
     compare();defaults();tab='all';close()
     message(saved?'已移除本机标记，SIS 申请未变。':'已标记申请中。保存进度后，下次还能继续跟进。','ok')
     render()
   },'button primary'])
   modal(course?code+' · 加课申请':'学院加课申请',body,actions)
   on('lateFaq',()=>call('source',{name:'add'}))
   on('latePolicy',()=>call('source',{name:'guide'}))
 }
 function output() {
   const table=[['学期','课程代码','预选讲课班','已选讲课班','辅导班','实验班','讲课老师','辅导老师','实验老师','原课表状态','本次处理','说明']]
   for (const r of match.rows) {
     const x=r.item, a=report.get(x.code), old=beforeRun.get(x.code)
     table.push([match.term,x.code,x.section,r.sections.join(' / '),x.tut,x.lab,x.teacher,x.tutTeacher,x.labTeacher,
       display[old?.status||r.status],stateLabel[a?.status]||'未执行',a?.detail||r.detail])
   }
   return save('result',table.map((a)=>a.map(csvValue).join(',')).join('\r\n'))
 }
 const stop = () => {
   if (!work) return
   work.cancelled = true
   work.task?.stop()
   message('正在停止，已经提交的操作请在 SIS 核对。','warn')
   $('lateStop').disabled = true
 }
 function guard() {
   if (!work || work.cancelled) throw Error('已停止。已提交的操作请在 SIS 核对。')
 }
 function callback(type, data) {
   if (!work || work.cancelled) return
   if (type === 'stage') {
     message(data.text)
     call('stage',{text:data.text}).catch(()=>{})
   }
   if (type === 'row' && data.item?.code) {
     report.set(data.item.code, data)
     drawList(true)
   }
 }
 async function step(mode, consent, fn, returnToPlan=true) {
   guard()
   await call('arm',{mode,consent})
   let value
   try {
     guard()
     value = await fn()
     guard()
     return value
   } finally {
     const keep = (mode==='roster' && !returnToPlan && !!value) || value?.kind==='manual' ||
       value?.states?.some((r)=>r.status==='prepared')
     await call('disarm',{stage:value?.message||'本次核对结束',returnToPlan:!keep})
   }
 }
 async function readRoster(data, useCurrent, beforeWrite, returnToPlan=!beforeWrite) {
   const task=api.createRosterTask(call,callback)
   work.task=task
   return step('roster',false,()=>task.execute({term:data.term,career:data.career,current:useCurrent,
     requireSession:beforeWrite}),returnToPlan)
 }
 function startWork() {
   ctx.pause()
   work={cancelled:false,task:null}
   $('lateStop').disabled=false
   $('lateConsent').checked=false
   render()
 }
 async function refresh(useCurrent=false) {
   if (work||current().busy||current().issues.length||!active()||!plan().term||!plan().items.length)return
   discard()
   startWork()
   try {
     const roster=await readRoster(plan(),useCurrent,false)
     guard()
     accept(roster,'live')
   } catch(e) {
     needCurrent=true
     message(e.message,'warn')
   } finally {
     work=null
     render()
   }
 }
 function validOnly() {
   if (work || blocked || !match) return
   for (const r of match.rows) setCheck(r,report.get(r.item.code)?.status==='valid')
   tab='all'
   defaults()
   render()
   message('已只勾选本次验证通过的课。需要注册时，另选补选方式。','ok')
 }
 async function run() {
   if (work || !match || !active() || blocked || current().busy || current().issues.length || !codes().length) return
   const data=plan(), mode=$('lateMode').value
   const consent=$('lateConsent').checked
   if (!Object.hasOwn(names,mode) || (mode!=='validate'||snapshot.empty)&&!consent) return
   const selected=codes()
   const items=api.selectedLateAdd(match,selected)
   let started=false, checking=false
   tab='all'
   report.clear()
   beforeRun.clear()
   startWork()
   try {
     checking=true
     const fresh=await readRoster(data,false,true)
     guard()
     const next=api.compareLateAdd({plan:data,roster:fresh,pending:[...pending]})
     const changed=next.rows.some((r,i)=>match.rows[i].status!==r.status||
       (selected.includes(r.item.code)&&!r.selectable)) || fresh.empty!==snapshot.empty
     if (changed) {
       accept(fresh,'live')
       message('执行前发现选课状态变化，已更新清单。请重新核对，本次未加车。','warn')
       await call('lateFocus')
       return
     }
     api.selectedLateAdd(next,selected)
     snapshot=fresh;match=next;source='live'
     received=new Date().toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',hour12:false})
     beforeRun=new Map(next.rows.map((r)=>[r.item.code,r]))
     checking=false
     guard()
     // Keep the read and its write in one sign-in. A school CAPTCHA can
     // still be completed by the student during the registration step.
     const boundCall=async(op,args)=>{
       guard()
       const response=await call(op,args)
       guard()
       if (['login','expired'].includes(response?.type))
         throw Error('SIS 登录状态已变化。请重新登录并刷新正式课表。')
       return response
     }
     const task=root.AliceKeXu.cart(boundCall,callback,{},mode,false)
     work.task=task
     const result=await step(mode,consent,()=>{
       started=true
       return task.execute(items,{term:data.term,career:data.career,mode,consent,lateAdd:true})
     },mode==='validate')
     guard()
     for (const state of result.states) if (state.item?.code) report.set(state.item.code,state)
     const count=result.states.filter((r)=>r.status==='valid').length
     const partial=count>0&&count<items.length
     if ((mode!=='validate' && result.kind!=='validation') || ['halt','stopped','expired','closed','network','blocked','dialog'].includes(result.kind)) blocked=true
     if (mode==='register' && result.kind==='done' && result.states.length===items.length &&
         result.states.every((r)=>r.status==='enrolled')) {
       // Only a definitive response may leave the final SIS page automatically.
       // Read back once. Never retry the registration, even if the list lags.
       const n=result.states.length
       try {
         message('SIS 返回注册成功，正在核对正式课表。')
         const after=await readRoster(data,false,true,true)
         guard()
         const confirmed=api.compareLateAdd({plan:data,roster:after,pending:[...pending]})
         const complete=selected.every((code)=>confirmed.rows.some((r)=>r.item.code===code&&r.status==='enrolled'))
         if (complete) {
           snapshot=after
           match=confirmed
           received=new Date().toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',hour12:false})
           message('正式课表已确认本次补选的 '+n+' 门课。'+(confirmed.counts.missing?'其余课程可刷新后继续。':'退出前可导出结果。'),'ok')
         } else message('SIS 返回注册成功，正式课表暂未确认全部课程。请稍后刷新，不会重复提交。','warn')
       } catch (error) {
         message('SIS 返回注册成功，未完成课表复核。'+error.message+' 请在 SIS 核对，不会重复提交。','warn')
       }
     } else message(result.message+(partial&&!blocked?' 可只选验证通过的课继续。':'')+
       (blocked?' 请核对 SIS 并刷新正式课表。':''), result.ok?'ok':'warn')
   } catch(e) {
     if (checking) {
       discard()
       needCurrent=true
     } else if (started) blocked=true
     message(e.message+(started?' 请先在 SIS 查验结果，工具不会重复提交。':''),'warn')
   } finally {
     defaults()
     work=null
     render()
   }
 }
 on('lateOpen',open)
 on('lateBack',back)
 on('lateStop',stop)
 on('lateGuide',()=>applyGuide())
 on('lateShow',()=>call('view'))
 on('lateRead',()=>refresh(false))
 on('lateCurrent',()=>refresh(true))
 on('latePaste',paste)
 on('lateRun',run)
 on('lateValid',validOnly)
 on('lateReport',output)
 on('lateSave',()=>save('late',JSON.stringify({format:kind,plan:plan(),skipped:[...skipped],pending:[...pending]},null,2)))
 for (const k of ['lateChoose','lateFirstFile'])on(k,ctx.choose)
 for (const k of ['latePlanPaste','lateFirstPaste'])on(k,()=>ctx.pastePlan())
 on('lateAddRow',()=>ctx.edit())
 $('lateTerm').onchange=()=>sync('term')
 $('lateCareer').onchange=()=>sync('career')
 $('lateMode').onchange=()=>{$('lateConsent').checked=false; drawActions(!!work)}
 $('lateConsent').onchange=()=>drawActions(!!work)
 $('lateRows').addEventListener('change',(e)=>{
   if (!match || work || !e.target.matches('[data-la-pick]'))return
   const r=match.rows[+e.target.dataset.laPick]
   setCheck(r,e.target.checked)
   e.target.closest('article').classList.toggle('taking',e.target.checked)
   $('lateSelect').textContent=match.rows.filter((a)=>eligible(a)&&a.status==='missing').every(checked)?'取消全选':'全选待补'
   drawActions(false)
 })
 $('lateRows').addEventListener('click',(e)=>{
   if (work || current().busy)return
   const btn=e.target.closest('button')
   if (!btn)return
   if (btn.dataset.laEdit!==undefined)ctx.edit(+btn.dataset.laEdit)
   if (btn.dataset.laApply!==undefined && match)applyGuide(match.rows[+btn.dataset.laApply])
 })
 $('lateTabs').addEventListener('click',(e)=>{
   const key=e.target.closest('[data-la-tab]')?.dataset.laTab
   if (!key || !match)return
   tab=key
   drawList(!!work)
   $('lateTabs').querySelector('[aria-pressed=true]').focus({preventScroll:true})
 })
 on('lateSelect',()=>{
   if (!match || work) return
   const options=match.rows.filter((r)=>eligible(r)&&r.status==='missing')
   const yes=!options.every(checked)
   options.forEach((r)=>setCheck(r,yes))
   render()
 })
 document.addEventListener('keydown',(e)=>{
   if (active()&&e.key==='Escape'&&work&&!$('dialog').open) {e.preventDefault();stop()}
 })
 return { active, open, render, stop, restoreFile, clearRoster, working:()=>!!work }
}
root.LateAddUI={mount}
})(globalThis);
