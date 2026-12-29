import {build} from '../format/node_modules/esbuild/lib/main.js'
import {fileURLToPath} from 'node:url'
import {readFileSync,writeFileSync} from 'node:fs'
const w=fileURLToPath(new URL('../',import.meta.url))
const base=w+'alice-desktop-build/'
const body=[
  "import {CartTask} from './alice-market/plugins/kexu-sis/cart.mjs'",
  "import {sisPage} from './alice-market/plugins/kexu-sis/sis-page.mjs'",
  "import * as Plan from './alice-market/plugins/kexu-sis/plan.mjs'",
  "import './desktop-alice/engine.mjs'",
  'Object.assign(window,{CartTask,sisPage,Plan})',
].join('\n')
await build({stdin:{contents:body,resolveDir:w},bundle:true,platform:'browser',format:'iife',target:'es2022',outfile:base+'build/cart-browser.js',charset:'utf8'})
let s=readFileSync(w+'tests/browser_test.py','utf8')
s=s.replace("def run():","cases=[c for c in cases if c[3] in ('inspect','catalog','cart','validate')]\ndef run():")
s=s.replace("for file in [src/'plan.js',src/'sis-page.js',src/'runner.js',root/'tests'/'site.js']", "for file in [root/'build'/'cart-browser.js',root/'tests'/'site.js']")
s=s.replace("const task=new SisRun(async", "const create=flags.noTerm?(...a)=>new CartTask(...a):AliceKeXu.api.createCartTask;const task=create(async")
writeFileSync(base+'tests/cart-browser.py',s)

