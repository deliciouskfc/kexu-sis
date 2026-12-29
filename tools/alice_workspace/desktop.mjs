// Optional Windows desktop distribution only. Not included in the Marketplace ZIP.
// This adapter owns a single fixed, digest-pinned application. No shell, PATH
// lookup, arbitrary arguments, local listener, Alice token or SIS writes.
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { lstat, readFile, realpath } from 'node:fs/promises'
import { win32 } from 'node:path'
import { createPlugin } from './index.mjs'
import { id, prefix } from './board.mjs'
import { version, executable, digest } from './workspace-build.mjs'

const screens = new Map([
  ['home', '打开工作台'],
  ['planner', '快速排课'],
  ['late', 'Late Add 补选'],
])
const actions = [...screens].map(([key, label]) => ({
  id: 'workspace-' + key, label: key === 'late' ? '补选' : label,
  method: 'POST', endpoint: prefix + '/workspace/' + key,
}))
const waitMessage = '工作台未响应，请检查 D 盘上的课序是否完整，或重新安装 Windows 独立页版。'
function environment() {
  const allowed = new Set(['SystemRoot', 'WINDIR', 'SystemDrive', 'USERPROFILE', 'LOCALAPPDATA', 'APPDATA',
    'ProgramFiles', 'ProgramFiles(x86)', 'ProgramW6432', 'CommonProgramFiles', 'CommonProgramFiles(x86)',
    'ALLUSERSPROFILE', 'PROGRAMDATA', 'SESSIONNAME', 'USERDOMAIN', 'USERNAME',
    'COMPUTERNAME', 'HOMEDRIVE', 'HOMEPATH', 'PROCESSOR_ARCHITECTURE', 'TEMP', 'TMP'].map(k => k.toUpperCase()))
  return Object.fromEntries(Object.entries(process.env).filter(([key]) => allowed.has(key.toUpperCase())))
}

export async function verifyPage() {
  if (process.platform !== 'win32' || !/^[a-f0-9]{64}$/.test(digest)
    || !/^D:\\Codex\\(?:[^\\/:*?"<>|]+\\)*outputs\\alice-page\\[a-f0-9]{16}\\KeXu-Alice\.exe$/i.test(executable)
    || win32.normalize(executable) !== executable
    || win32.basename(win32.dirname(executable)) !== digest.slice(0,16)) throw Error(waitMessage)
  const stat = await lstat(executable)
  if (!stat.isFile() || stat.isSymbolicLink() || stat.size > 32*1024*1024
      || (await realpath(executable)).toLowerCase() !== executable.toLowerCase()) throw Error(waitMessage)
  const actual = createHash('sha256').update(await readFile(executable)).digest('hex')
  if (actual !== digest) throw Error(waitMessage)
}

function controller() {
  let app, pending, launching = false, disposed = false, seq = 0
  const finish = (child, ok) => {
    if (!pending || child !== app) return
    const slot = pending
    pending = null
    clearTimeout(slot.timer)
    ok === true ? slot.resolve() : slot.reject(Error(ok === 'busy' ? '请先保存并关闭已经打开的独立版课序。' : waitMessage))
  }
  async function open(screen, state) {
    if (disposed || !screens.has(screen)) throw Error(waitMessage)
    if (launching) throw Error('工作台正在打开，请稍候。')
    launching = true
    try {
      if (!app || app.exitCode !== null || !app.stdin.writable) {
        await verifyPage()
        if (disposed) throw Error(waitMessage)
        const child = app = spawn(executable, ['--alice-page'], {
          cwd: win32.dirname(executable), shell: false, windowsHide: false,
          env: environment(), stdio: ['pipe', 'pipe', 'ignore'],
        })
        let line = ''
        const closed = () => {
          finish(child, false)
          if (child === app) app = null
        }
        child.once('exit', closed)
        child.once('error', closed)
        child.stdin.on('error', closed)
        child.stdout.on('error', closed)
        child.stdout.setEncoding('utf8')
        child.stdout.on('data', (chunk) => {
          line += chunk
          if (line.length > 2048) { line = ''; return }
          const lines = line.split('\n')
          line = lines.pop()
          for (const value of lines) {
            if (value.trim() === 'busy') finish(child, 'busy')
            if (pending && value.trim() === 'ready ' + pending.seq) finish(child, true)
          }
        })
      }
      // Only the controlled board state is passed over the private pipe. An Alice
      // POST body cannot supply a URL, file, course list or executable name.
      const child = app
      const packet = JSON.stringify({ v: 1, seq: ++seq, screen, state })
      if (Buffer.byteLength(packet) > 12288) throw Error(waitMessage)
      await new Promise((resolve, reject) => {
        pending = { seq, resolve, reject, timer: setTimeout(() => finish(child, false), 14500) }
        child.stdin.write(packet + '\n', 'utf8', (error) => { if (error) finish(child, false) })
      })
    } finally {
      launching = false
    }
  }
  return {
    open,
    close() {
      disposed = true
      if (!app) return
      finish(app, false)
      app.stdin.end()
      // A visible page keeps its current draft if Alice is upgraded.
      app = null
    },
  }
}

export function mountPage(ctx, board, client = controller()) {
  let gone = false
  const register = (factory) => ctx.effect(factory)
  register(() => () => { gone = true; client.close() })
  let clearCard
  function draw(warning = '') {
    const old = clearCard
    clearCard = ctx.ui.registerCard({
      id: id + '.workspace', owner: id, order: 1, tab: id,
      title: '课序工作台', badge: warning ? '请检查' : '独立页面',
      badgeTone: warning ? 'warn' : 'accent',
      subtitle: warning || '拖入预选课表，或按专业排课。可在页面内选老师、核对购物车和补选。',
      actions,
    }, id)
    old?.()
  }
  register(() => { draw(); return () => clearCard?.() })
  for (const [screen, label] of screens) {
    const endpoint = prefix + '/workspace/' + screen
    if (ctx.ui.registerCommand) register(() => ctx.ui.registerCommand({
      id: id + '.workspace-' + screen, tab: id, title: '课序 · ' + label,
      subtitle: screen === 'home' ? '拖入课表、选老师和加车' : '在课序工作台中打开',
      owner: id, endpoint, method: 'POST',
    }))
    register(() => ctx.http.route('POST', endpoint, async ({ req, res, readBody, sendJson }) => {
      const reply = (status, fields) => {
        res.setHeader('Cache-Control', 'no-store')
        return sendJson(req, res, status, fields, false)
      }
      const ip = req.socket?.remoteAddress || ''
      if (!['127.0.0.1', '::ffff:127.0.0.1', '::1'].includes(ip) || !req.headers?.host?.match(/^(?:127\.0\.0\.1|localhost|\[::1\])(?::\d+)?$/i))
        return reply(403, { ok:false, error:'loopback-only' })
      if (gone) return reply(409, { ok:false, error:'plugin-stopped' })
      try {
        const data = JSON.parse(String(await readBody(req, 1024) || '{}'))
        if (!data || typeof data !== 'object' || Array.isArray(data)
          || Object.keys(data).some(k=>k!=='expectedRevision')
          || (data.expectedRevision !== undefined && !Number.isSafeInteger(data.expectedRevision))) throw Error()
      } catch { return reply(400, { ok:false, error:'invalid-workspace-request' }) }
      try {
        if (gone) throw Error()
        await client.open(screen, board.workspaceInput())
        if (!gone) draw()
        return reply(200, { ok:true, screen })
      } catch (error) {
        const message = ['工作台正在打开，请稍候。', '请先保存并关闭已经打开的独立版课序。'].includes(error?.message) ? error.message : waitMessage
        if (!gone && !message.includes('请稍候')) draw(message)
        return reply(503, { ok:false, error:message })
      }
    }, { owner:id, auth:'admin' }))
  }
}

const plugin = createPlugin(mountPage)
plugin.version = version
plugin.description = '在 Alice 中打开独立课序工作台，按修读计划排课、选老师、加车和补选。'
export default plugin
