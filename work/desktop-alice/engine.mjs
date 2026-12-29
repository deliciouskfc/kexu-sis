// Local desktop only. Same Cordis kernel as the installed desktop release.
// The embedded host has no HTTP service, no control token and no listening port.
import { createAliceKernel } from '../alice-23/src/kernel/cordis.mjs'
import * as teachers from '../alice-market/plugins/kexu-sis/teachers.mjs'
import * as plan from '../alice-market/plugins/kexu-sis/plan.mjs'
import { query } from '../alice-market/plugins/kexu-sis/registry.mjs'
import { preferences } from '../alice-market/plugins/kexu-sis/planner.mjs'
import { codeRe } from '../alice-market/plugins/kexu-sis/schedule.mjs'
import plugin from '../alice-market/plugins/kexu-sis/index.mjs'

const kernel = createAliceKernel()
const fork = kernel.root.plugin(plugin,{}, {id:plugin.name,desiredEnabled:true,autoStart:true})
kernel.trackFork(fork)
kernel.flush()
const api = kernel.getService('kexuSis')
if(!api || fork.runtimeState!=='active')throw Error('课序 Cordis 服务无法加载。')
addEventListener('pagehide',()=>kernel.dispose(),{once:true})

function solve(records,filters,locks) {
  const S = window.CourseSchedule
  const term=records[0]?.term
  const result=api.schedule({records,filters,locks,term})
  if(!result.plans.length)return result
  // Resolve the selected row identifiers back to the original local catalogue.
  // Only explicitly selected instructors are included in exported plans.
  const domains=records.map(record=>S.optionsFor(record,filters,locks[record.code]||{}).items.filter(c=>c.proven))
  const plans=result.plans.map(row=>{
    const choices=row.items.map((item,i)=>{
      const selected=domains[i].filter(c=>['code','section','nbr','tut','lab'].every(k=>c.item[k]===item[k])&&teachers.samePins(c.item,item))
      if(selected.length!==1)throw Error('班次信息发生变化，请重新读取。')
      return {...selected[0],order:i}
    })
    const plan={choices,...S.evaluate(choices,filters.pref),uncertain:0}
    if(!S.verify(plan,filters,locks))throw Error('本机班次复核未通过。')
    return plan
  })
  return {...result,plans}
}

function cart(rpc, notify, opts, mode, demo) {
  // Enrollment is still handled separately by the original explicit-consent
  // flow in the desktop host and is never exposed over a plugin route.
  if(mode==='prepare'||mode==='register')return new window.SisRun(rpc,notify,opts)
  const task=api.createCartTask(rpc, notify, demo ? opts : {})
  return {
    stop:task.stop,
    async execute(items,config){
      const normalized=api.parsePlan({items,term:config.term,career:config.career})
      const writes=['cart','validate'].includes(mode)
      if(writes && !normalized.term) {
        // The legacy importer can also bind a unique eligible SIS term. Use
        // the read-only path first. The write still verifies it independently.
        const scan=api.createCartTask(rpc,notify)
        this.stop=()=>{scan.stop();task.stop()}
        const inspected=await scan.execute(items,{...config,mode:'inspect',consent:false})
        if(!inspected.ok||!inspected.term)return inspected
        config={...config,term:inspected.term}
        notify('term',{term:inspected.term})
      }
      return task.execute(items,{...config,consent:writes})
    }
  }
}

function pageSettings(source) {
  const { major, year, term } = query(source)
  const codes = source.codes
  if (/[<>\u0000-\u001f]/.test(major) || !Array.isArray(codes) || codes.length > 30 ||
      new Set(codes).size !== codes.length ||
      !codes.every(c => typeof c === 'string' && codeRe.test(c)) ||
      codes.filter(c => /^PED1[12]\d\d[FM]?$/.test(c)).length > 1 ||
      (source.incomplete && codes.length)) throw Error('请检查 Alice 的选课清单。')
  return { major, year, term, codes: codes.slice(), filters: preferences(source.filters),
    incomplete: source.incomplete === true }
}

window.AliceKeXu=Object.freeze({
  api,teachers,plan,solve,cart,pageSettings,info(){
    return {...api.metrics(),id:plugin.name,kernel:'AL-1S Cordis 23.1.0',state:fork.runtimeState}
  },
})
