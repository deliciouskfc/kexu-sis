// node tools/alice_plugin/check-runtime.mjs path/to/THZH-Alice [path/to/unzipped/kexu-sis]
// Run the official 24.1 loader with isolated test state. Never uses a real Alice profile.
import assert from 'node:assert/strict'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
if (!process.argv[2]) throw Error('Provide a local checkout of THZH-Alice 24.1.0.')
const alice = resolve(process.argv[2])
const root = fileURLToPath(new URL('../../', import.meta.url))
const id = 'kexu-sis'
const source = process.argv[3] || join(root, 'work/alice-market/plugins', id)
const tmp = join(root, 'work/tmp')
mkdirSync(tmp, { recursive: true })
for (const key of ['TEMP', 'TMP', 'TMPDIR']) process.env[key] = tmp
const stateDir = mkdtempSync(join(tmp, 'alice-check-'))
const pluginsDir = join(stateDir, 'plugins')
const get = (file) => import(pathToFileURL(join(alice, 'src', file + '.mjs')))
const { createAliceKernel } = await get('kernel/cordis')
const { createUiRegistry } = await get('kernel/ui-registry')
const { createHttpRouter } = await get('core/control-plane/http-router')
const { createPluginLoader } = await get('kernel/plugin-loader')
const manifest = JSON.parse(readFileSync(join(source, 'alice-plugin.json'), 'utf8'))
const oldFetch = globalThis.fetch
let requests = 0
globalThis.fetch = async () => {
  requests++
  throw Error('Unexpected network request')
}
function mount() {
  const kernel = createAliceKernel()
  const ui = createUiRegistry()
  const http = createHttpRouter()
  kernel.root.provide('ui', ui, { sealed: true })
  kernel.root.provide('http', http, { sealed: true })
  const loader = createPluginLoader({ kernel, stateDir, pluginsDir })
  const snapshot = () => ui.getManifest(kernel.revision)
  const info = () => loader.listPlugins().find((p) => p.id === id)
  return { kernel, ui, http, loader, snapshot, info }
}
let h
try {
  cpSync(source, join(pluginsDir, id), { recursive: true })
  h = mount()
  const scan = await h.loader.rescanExternal()
  assert.ok(scan.ok, JSON.stringify(scan.errors))
  assert.equal(h.info().version, manifest.version)
  assert.equal(h.info().loaded, false)
  assert.equal(h.info().hasIcon, true)
  assert.equal(h.info().configSchema.fields.length, 5)
  assert.equal(h.http.listRoutes().length, 0)
  assert.equal((await h.loader.startPlugin(id)).runtimeState, 'active')
  assert.equal(h.snapshot().tabs[0].id, id)
  assert.equal(h.snapshot().commands[0].tab, id)
  const routes = h.http.listRoutes()
  const windows = manifest.entry === './desktop.mjs'
  assert.equal(routes.length, windows ? 35 : 32)
  if (windows) {
    assert.equal(h.snapshot().commands.length, 3)
    assert.deepEqual(h.snapshot().cards[0].actions.map(x=>x.label), ['打开工作台','快速排课','补选'])
    assert.ok(h.snapshot().commands.every(x => x.method === 'POST' && x.endpoint.startsWith('/__alice/ext/kexu-sis/workspace/')))
    assert.equal(h.snapshot().cards[0].tab, id)
  }
  assert.ok(routes.every(r => r.owner === id && r.auth === 'admin' && r.pathPattern.startsWith('/__alice/ext/kexu-sis/')))
  const changed = await h.loader.reloadPlugin(id, { early: true, friday: true, term: '2610' })
  assert.equal(changed.applied, 'live')
  assert.equal((await h.loader.reloadPlugin(id, { friday: 'false' })).ok, false)
  assert.equal((await h.loader.reloadPlugin(id, { unknown: 1 })).ok, false)
  const rejected = await h.loader.reloadPlugin(id, { year: 2027 })
  assert.equal(rejected.ok, false)
  assert.equal(h.info().config.year, 2026)
  assert.equal((await h.loader.reloadPlugin(id, { term: '2620' })).ok, true)
  assert.ok((await h.loader.reloadPlugin(id)).ok)
  assert.equal(h.snapshot().tabs.length, 1)
  assert.equal(h.http.listRoutes().length, routes.length)
  assert.ok(h.loader.stopPlugin(id).ok)
  for (const key of ['tabs', 'commands', 'statusPills', 'cards']) assert.equal(h.snapshot()[key].length, 0)
  assert.equal(h.http.listRoutes().length, 0)
  assert.equal(h.kernel.hasService('kexuSis'),false)
  h.kernel.dispose()
  h = mount()
  assert.ok((await h.loader.rescanExternal()).ok)
  assert.equal(h.info().desiredEnabled, false)
  assert.equal((await h.loader.startPlugin(id)).runtimeState, 'active')
  const fields = h.snapshot().cards.find(c => c.id === id + '.0').fields
  assert.ok(fields.some(f => f.value === '10 点后 · 周五休息'))
  assert.ok(fields.some(f => f.value.includes('2620')))
  assert.ok(h.loader.stopPlugin(id).ok)
  assert.equal(requests, 0)
  console.log('PASS KeXu '+manifest.version+' - icon, lifecycle, permissions, navigation, hot update, rollback and restart')
} finally {
  h?.kernel.dispose()
  globalThis.fetch = oldFetch
  rmSync(stateDir, { recursive: true, force: true })
}
