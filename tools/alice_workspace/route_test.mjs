// Test only the local adapter using a fake page receiver. It must never launch an executable.
import { strict as assert } from 'node:assert'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const dir=resolve(process.argv[2])
const { mountPage } = await import(pathToFileURL(join(dir,'desktop.mjs')))
const { createPlugin } = await import(pathToFileURL(join(dir,'index.mjs')))
const ready=[], records=new Map(), cards=new Map(), commands=new Map(), stops=[]
let stopped = false
function add(map,key,entry){
  map.set(key,entry)
  return ()=>{if(map.get(key)===entry)map.delete(key)}
}
const ctx={
  effect(fn){stops.push(fn())},
  provide(k,v){ctx[k]=v;return ()=>delete ctx[k]},
  ui:{
    registerTab(){return ()=>{}},registerStatusPill(){return ()=>{}},
    registerCard(c){return add(cards,c.id,c)},
    registerCommand(c){return add(commands,c.id,c)}
  },
  http:{route(method,path,fn,opts){return add(records,path,{method,fn,opts})}}
}
const page={open(key,data){ready.push({key,data})},close(){stopped=true}}
const p=createPlugin((ctx,board)=>mountPage(ctx,board,page))
p.apply(ctx,{major:'金融工程',year:2026,term:'2620',early:true,friday:true})
const card=cards.get('kexu-sis.workspace')
assert.equal(card.actions.length,3)
assert.equal(commands.size,3)
const call=async(key, body={expectedRevision:3}, ip='127.0.0.1',host='127.0.0.1:50100')=>{
  const link=records.get('/__alice/ext/kexu-sis/workspace/'+key)
  assert.equal(link.method,'POST');assert.equal(link.opts.auth,'admin')
  return link.fn({req:{socket:{remoteAddress:ip},headers:{host}},res:{setHeader(){}},readBody:()=>Buffer.from(JSON.stringify(body)),sendJson:(req,res,status,out)=>({status,out})})
}
for(const key of ['home','planner','late']){
  assert.equal((await call(key)).status,200)
  assert.equal(ready.at(-1).key,key)
  const state=ready.at(-1).data
  assert.deepEqual([state.major,state.term,state.year,state.filters.early,state.filters.days],['金融工程','2620',2026,true,[4]])
  assert.deepEqual(state.codes,[])
}
for (const body of [{program:'x'}, {mode:'register'}, {screen:'other'}, {args:[]}, {consent:true}, null, [], {expectedRevision:'x'}]) {
  assert.equal((await call('home',body)).status,400)
}
assert.equal((await call('late',{},'192.0.2.3')).status,403)
assert.equal((await call('late',{},'127.0.0.1','invalid.example')).status,403)
assert.equal(ready.length,3)
p.onConfigUpdate({major:'FE',year:2025,term:'2610',friday:false,early:false})
assert.equal((await call('planner')).status,200)
const snap=ready.at(-1).data
assert.deepEqual([snap.major,snap.term,snap.year,snap.filters.early,snap.filters.days],['FE','2610',2025,false,[]])
for(const stop of stops.reverse())stop()
assert.equal(records.size+commands.size+cards.size,0)
assert(stopped)
console.log('PASS 3 commands, admin-only local POST, no arbitrary inputs, preference updates and complete unload.')
