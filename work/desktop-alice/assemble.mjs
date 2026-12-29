import { build } from '../format/node_modules/esbuild/lib/main.js'
import {readFileSync, writeFileSync, mkdirSync, copyFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {join} from 'node:path'

const root=fileURLToPath(new URL('../',import.meta.url))
const dir=join(root,'alice-desktop-build')
const read=f=>readFileSync(join(root,f),'utf8').replaceAll('\r\n','\n')
const write=(f,v)=>writeFileSync(join(dir,f),v,'utf8')
const edit=(t,from,to)=>{
  if (!t.includes(from))throw Error('找不到构建锚点 '+from.slice(0,80))
  return t.replace(from,()=>to)
}

for(const sub of ['src/ui','tests','deps','build','tmp','qa'])mkdirSync(join(dir,sub),{recursive:true})
const copy=[
'build.ps1','src/Start.cs','src/Import.cs','src/MainForm.cs','src/AlicePage.cs','src/School.cs','src/Registry.cs','src/app.ico','src/app.manifest','src/plan.xlsx',
'tests/site.js','tests/Acceptance.cs','tests/planner_browser.py','tests/ui_test.py','tests/browser_test.py',
...['app.js','index.html','ui.css','curriculum.js','schedule.js','plan.js','planner-ui.js','planning.js','planner.css','planner.html','late.css','late.html','late.js','runner.js','sis-page.js'].map(x=>'src/ui/'+x),
...['Microsoft.Web.WebView2.Core.dll','Microsoft.Web.WebView2.WinForms.dll','WebView2Loader.dll','LICENSE.txt','NOTICE.txt','pdf.min.mjs','pdf.worker.min.mjs','pdfjs-LICENSE.txt'].map(x=>'deps/'+x)]
for(const f of copy)copyFileSync(join(root,f),join(dir,f))
const result=await build({entryPoints:[join(root,'desktop-alice','engine.mjs')],bundle:true,platform:'browser',format:'iife',target:'es2022',write:false,legalComments:'inline',charset:'utf8',sourcemap:false})
const compiled=result.outputFiles[0].text
if (compiled.toLowerCase().includes('</script>'))throw Error('非法脚本边界')
write('build/engine.js',compiled)
const listModule=read('alice-market/plugins/kexu-sis/schedule-page.mjs')
const listReader=listModule.slice(listModule.indexOf('export function schedulePage(')).replace(/^export /,'').trim()
if(!listReader.startsWith('function schedulePage('))throw Error('Missing standalone schedule adapter')
write('src/ui/list-page.js',listReader)
let start=read('src/Start.cs').replaceAll('1.3.0','1.7.0')
write('src/Start.cs',start)
write('src/MainForm.cs',edit(read('src/MainForm.cs'),'课序 1.3.0  ·  港中深 SIS 选课助手','课序  ·  AL-1S Cordis  ·  港中深 SIS 选课助手'))
let html=edit(read('src/ui/index.html'),'课序 1.3.0','课序 1.7.0')
html=edit(html,'<div class="brand">','<div class="brand">'+read('desktop-alice/page.html'))
html=edit(html,'<nav><button id="connect"', '<nav><button id="aliceCore" class="link" title="查看课序插件状态" aria-label="AL-1S 插件状态">AL-1S</button><span class="vline"></span><button id="connect"')
write('src/ui/index.html',html)
write('src/ui/ui.css',read('src/ui/ui.css')+'\n'+read('desktop-alice/status.css')+'\n'+read('desktop-alice/page.css'))
let q=read('src/ui/planning.js')
q=edit(q,'const spec=C.read(majorDoc.pages);','const spec=window.AliceKeXu.api.readCurriculum(majorDoc.pages);')
q=edit(q,'sports=C.sports(peDoc.pages,semester);','sports=window.AliceKeXu.api.readSports(peDoc.pages,semester);')
q=edit(q,'best=S.solve(records,filters,locks,{known:true});','best=window.AliceKeXu.solve(records,filters,locks);')
write('src/ui/planning.js',q)
let planner=read('src/ui/planner-ui.js')
planner=edit(planner,' bind();return {active,stop,working:()=>live};',read('desktop-alice/receive.js')+'\n'+read('desktop-alice/page-planner.js')+'\n bind();return {active,stop,receiveCard,receivePage,working:()=>live};')
write('src/ui/planner-ui.js',planner)
let curriculum=read('src/ui/curriculum.js')
curriculum=edit(curriculum," const s=clean(q).toLowerCase().replace(/专业$/,'').trim();", " const exact=majors.find(m=>m.name.toLowerCase()===clean(q).toLowerCase());if(exact)return exact;\n const s=clean(q).toLowerCase().replace(/专业$/,'').trim();")
write('src/ui/curriculum.js',curriculum)
let app=read('src/ui/app.js')
app=edit(app," const m=msg.data;", ` const m=msg.data;
 if(m.signal==='pageMode'){pageMode(m);return}
 if(m.signal==='pageSuspend'){suspendAlicePage();return}
 if(m.signal==='pageOpen'){openAlicePage(m.page).catch(fail);return}`)
app=edit(app,'if(host)call(\'ready\').then(async x=>{',read('desktop-alice/page.js')+'\nif(host)call(\'ready\').then(async x=>{')
app=edit(app," $('olderApp').hidden=!x?.older;", " $('olderApp').hidden=!x?.older;\n if(x?.page){await openAlicePage(x.page);return}")
app=edit(app,"  const plan=Plan.parse(s);\n  if(!plan.items.length||record", "  if(!late.active()&&planner.receiveCard(s))return;\n  const plan=Plan.parse(s);\n  if(!plan.items.length||record")
app=edit(app,"   const plan=Plan.parse(s);\n   if(plan.items.length===0)", "   if(!late.active()&&planner.receiveCard(s))return;\n   const plan=Plan.parse(s);\n   if(plan.items.length===0)")
app=edit(app,'也可粘贴多行文字。','也可粘贴多行文字。Alice 武装舱选好课后，可复制整张「本学期清单」到主界面按 Ctrl + V，直接带入课号和时间偏好。')
app=edit(app,'task=new SisRun(rpc,(kind,data)=>{','task=window.AliceKeXu.cart(rpc,(kind,data)=>{')
app=edit(app,'  },opts);','  },opts,mode,demo);')
app=edit(app,"on('help',()=>{",read('desktop-alice/status.js')+"\non('help',()=>{")
write('src/ui/plan.js',compiled+'\n'+read('src/ui/plan.js'))
write('src/ui/app.js',app)
let test=read('tests/ui_test.py')
test=edit(test,' page.goto(target)', ` page.goto(target)
 assert page.evaluate("AliceKeXu.info().state==='active' && !AliceKeXu.info().http")
 page.locator('#aliceCore').click()
 assert 'kexu-sis' in page.locator('#dialogBody').inner_text()
 page.screenshot(path=str(qa/'plugin-info.png'),full_page=True)
 page.locator('#dialogActions button').last.click()`)
write('tests/ui_test.py',test)
let plannerTest=read('tests/planner_browser.py')
plannerTest=edit(plannerTest,'  assert not errors and not web,(errors,web)',`  assert not errors and not web,(errors,web)
  assert p.evaluate('AliceKeXu.info().studied>0 && AliceKeXu.info().scheduled>0')
  print('Cordis service',p.evaluate('AliceKeXu.info()'))`)
plannerTest=edit(plannerTest,"  click('[data-which=\"1\"]');",`  p.screenshot(path=str(w/'qa'/'plugin-planner.png'),full_page=True)
  click('[data-which="1"]');`)
write('tests/planner_browser.py',plannerTest)
console.log('Embedded plugin and kernel:', Buffer.byteLength(compiled),'bytes')
