// Offline tests. No live SIS account, browser, school downloads or Alice install.
import { test } from 'node:test'
import { CartTask } from './cart.mjs'
import assert from 'node:assert/strict'
import { createPlugin } from './index.mjs'
import { example, prefix } from './board.mjs'
import { createDraft, parseSelection } from './draft.mjs'
import { createRegistry, handbook, published, query } from './registry.mjs'
import { selectCourses, planSelection } from './choices.mjs'
import { parsePlan, schedule, compareCart, preferences } from './planner.mjs'
import { parse } from './plan.mjs'
import { slots, clash } from './schedule.mjs'

const term = '2620'
const records = () => example(term)
const sample = { code: 'AAA1001', section: 'L01', nbr: '9001' }
const course = (code, nbr, time, period = '') => ({
  code,
  term,
  rows: [{ code, nbr, section: 'L01', status: 'Open', meetings: [{ time, period }] }],
})
const testInput = { term, year: 2026, major: '测试专业' }
const selectedStudy = {
  ...testInput,
  sources: [],
  warnings: [],
  sports: Array.from({ length: 6 }, (_, i) => ({
    key: String(i),
    name: '项目' + i,
    codes: i === 4 ? ['TST1205F', 'TST1205M'] : ['TST120' + (i + 1)],
  })),
  streams: [
    {
      name: '测试方向',
      page: 1,
      required: ['AAA1001'],
      alternatives: [['BBB1002', 'BBB1003']],
      pools: [
        { take: 1, max: 2, options: ['CCC3001', 'CCC3002', 'CCC3003'], exclusive: [['CCC3001', 'CCC3002']] },
      ],
    },
  ],
}

function host(withUi = false) {
  const effects = [],
    routes = new Map(),
    cards = new Map()
  const ctx = {
    effect(fn) {
      effects.push(fn())
    },
    provide(key, api) {
      ctx[key] = api
      return () => {
        delete ctx[key]
      }
    },
  }
  if (withUi) {
    ctx.http = {
      route(method, path, handler, meta) {
        assert.equal(meta.auth, 'admin')
        assert.equal(meta.owner, 'kexu-sis')
        assert(path.startsWith(prefix + '/'))
        const key = method + ' ' + path
        assert(!routes.has(key))
        routes.set(key, handler)
        return () => routes.delete(key)
      },
    }
    ctx.ui = {
      registerCard(c) {
        assert.ok(c.actions.length <= 4 && c.fields.length <= 16)
        cards.set(c.id, c)
        return () => {
          if (cards.get(c.id) === c) cards.delete(c.id)
        }
      },
    }
  }
  const plugin = createPlugin()
  plugin.apply(ctx)
  const run = async (name, body = {}, method = 'POST') => {
    const handler = routes.get(method + ' ' + prefix + '/' + name)
    assert(handler)
    return JSON.parse(await handler({ body }))
  }
  return {
    api: ctx.kexuSis,
    plugin,
    ctx,
    cards,
    routes,
    run,
    stop() {
      while (effects.length) effects.pop()?.()
    },
  }
}

test('import text, structured rows and linked tutorials without guessing the target term', () => {
  const plan = parsePlan('学期 2620\nAAA1001 L01 T01\nAAA1001 L01 T01')
  assert.equal(plan.term, term)
  assert.equal(plan.items.length, 1)
  assert.equal(plan.duplicates, 1)
  assert.equal(plan.items[0].tut, 'T01')
  assert.equal(parsePlan({ items: [sample, { code: sample.code, section: 'T02' }] }).items[0].tut, 'T02')
  assert.equal(parsePlan({ text: '课程代码,讲课班,班号\nAAA1001,L01,9001' }).items[0].nbr, '9001')
  assert.throws(() => parsePlan({ term: '2610', text: '学期 2620\nAAA1001 L01' }))
  assert.throws(() => parsePlan({ items: [sample], text: 'AAA1001 L01' }))
  assert.throws(() => parsePlan({ items: [sample, { ...sample, code: 'BBB1002' }] }))
})

test('cart comparison flags another section, missing components, and ambiguous snapshots', () => {
  const plan = { term, items: [sample] }
  const compare = (cart) => compareCart({ term, plan, cart })
  assert.equal(compare([]).pending.length, 1)
  assert.equal(compare([sample]).existing.length, 1)
  assert.equal(compare([{ ...sample, section: 'L02' }]).review.length, 1)
  assert.equal(compare([sample, sample]).review.length, 1)
  assert.equal(
    compareCart({ term, plan: { term, items: [{ ...sample, tut: 'T01' }] }, cart: [sample] }).review.length,
    1,
  )
  assert.throws(() => compareCart({ term: '2610', plan, cart: [] }))
})

test('avoid early classes and Friday, respect pins, keep linked classes, omit private data', () => {
  const input = {
    term,
    records: records(),
    filters: { early: true, friday: true },
    locks: { AAA1001: { main: 'L02' } },
  }
  input.records[0].rows[1].meetings[0].teacher = 'PRIVATE_SENTINEL'
  const { plans } = schedule(input)
  assert.ok(plans.length > 0 && plans.length <= 6)
  for (const p of plans) {
    assert(p.times.every((t) => t.start >= 600 && t.day !== 4))
    assert.equal(p.items[0].section, 'L02')
    assert.equal(p.items[0].tut, 'T01')
    assert(!JSON.stringify(p).includes('PRIVATE_SENTINEL'))
    assert.deepEqual(parsePlan(p).items, p.items)
  }
  input.locks.AAA1001.main = 'L01'
  assert.equal(schedule(input).plans.length, 0)
  delete input.records[0].links
  assert.equal(schedule({ ...input, locks: {} }).plans.length, 0)
})

test('no invented classes for incomplete catalogues, overlaps, unknown times, or closed sections', () => {
  const a = course('AAA1001', '123', '周一 10:00-11:00')
  const b = course('BBB1002', '456', 'Mon 10:30 am - 11:50 am')
  assert.equal(schedule({ term, records: [a, b] }).plans.length, 0)
  assert.equal(
    schedule({ term, records: [a], filters: { blocks: [{ day: -1, start: 650, end: 690 }] } }).plans.length,
    0,
  )
  assert.throws(() => schedule({ term, records: [a, { ...b, partial: true }] }))
  assert.throws(() => schedule({ term, records: [a, { ...b, term: '2610' }] }))
  assert.throws(() => schedule({ term, records: [a, a] }))
  assert.throws(() => schedule({ term, records: [a], filters: { friday: 'false' } }))
  b.rows[0].status = 'Closed'
  assert.equal(schedule({ term, records: [b] }).plans.length, 0)
  a.rows[0].meetings[0].time = 'TBA'
  assert.equal(schedule({ term, records: [a] }).plans.length, 0)
})

test('date ranges distinguish consecutive modules and reject invalid dates', () => {
  const get = (period) => slots({ meetings: [{ time: 'MoWe 10:00-11:50', period }] })
  const p = get('2027-01-01 - 2027-02-01')
  assert.equal(p.length, 2)
  assert(!clash(p, get('2027-02-02 - 2027-03-01')))
  assert(clash(p, get('2027-02-01 - 2027-03-01')))
  assert.equal(get('2027-02-30 - 2027-03-01').length, 0)
})

test('choose alternatives, one PE section and explicit electives before scheduling', () => {
  const selection = { alternatives: ['BBB1002'], electives: [['CCC3001']], sport: 'TST1205F' }
  const result = selectCourses(selectedStudy, selection)
  assert.deepEqual(result.codes, ['AAA1001', 'BBB1002', 'CCC3001', 'TST1205F'])
  for (const part of [
    { sport: undefined },
    { electives: [['CCC3001', 'CCC3002']] },
    { alternatives: ['CCC3002'] },
    { extra: ['TST1205M'] },
  ]) {
    assert.throws(() => selectCourses(selectedStudy, { ...selection, ...part }))
  }
  const rows = result.codes.map((code, i) =>
    course(code, String(9000 + i), ['Mo', 'Tu', 'We', 'Th'][i] + ' 10:00-11:00'),
  )
  assert.equal(planSelection(selectedStudy, { selection, records: rows }).plans.length, 1)
  assert.throws(() => planSelection(selectedStudy, { selection, records: rows.slice(1) }))
})

test('native study card keeps selections across option pages, never preselects a PE variant', () => {
  const draft = createDraft(selectedStudy, preferences())
  draft.act('nextPage')
  draft.act('pick0')
  draft.act('nextItem')
  draft.act('pick0')
  draft.act('nextItem')
  draft.act('pick2')
  assert.throws(() => draft.exportDraft(), /体育/)
  draft.act('prevItem')
  draft.act('prevItem')
  draft.act('pick1')
  draft.act('early')
  draft.act('friday')
  const current = draft.exportDraft()
  assert.deepEqual(current.codes, ['AAA1001', 'BBB1002', 'CCC3003', 'TST1205M'])
  assert.deepEqual(current.filters.days, [4])
  const cards = draft.cards({ field: (label, value) => label + ' ' + value, action: () => null })
  const text = cards.at(-1).fields.join('\n')
  assert.deepEqual(parseSelection(text), { ...testInput, codes: current.codes, filters: current.filters })
  assert.deepEqual(parseSelection(text.replaceAll('\n', '')), parseSelection(text))
  assert.throws(() => parseSelection(text.replace('CCC3003', '')))
  assert.throws(() => parseSelection(text + text))
  assert.throws(() => parseSelection(text.slice(0, -3)))
  current.filters.days.length = 0
  assert.deepEqual(draft.exportDraft().filters.days, [4])
})

const book = '<div class="list-body-title">主修课程规定</div><h3>学院</h3><a href="/page/123">测试专业</a>'
const link = (href) =>
  '<div class="list-content"><a href="' + href + '">下载</a><b class="list-title">2026 级</b></div>'
const pdf = '/sites/default/files/2026-01/demo.pdf'
const encode = (text) => new TextEncoder().encode(text)

test('registry only accepts the same origin, allowed paths, a matching cohort and a known PDF', async () => {
  assert.equal(query(testInput).semester, 2)
  assert.throws(() => query({ ...testInput, term: '2650' }))
  assert.equal(handbook(book)[0].id, '123')
  assert.equal(published(link(pdf)).length, 1)
  for (const path of [
    'https://example.org' + pdf,
    '//example.org' + pdf,
    pdf + '?data=1',
    pdf.replace('demo', 'a%2Fb'),
    '/demo.pdf',
  ]) {
    assert.deepEqual(published(link(path)), [])
  }
  const hits = []
  const registry = createRegistry(
    {},
    {
      load: async (url) => {
        const path = new URL(url).pathname
        hits.push(path)
        return encode(path === '/page/22' ? book : path === '/page/123' ? link(pdf) : '%PDF-1.7\nsynthetic')
      },
    },
  )
  await assert.rejects(registry.study(testInput), /未收录或已更新/)
  assert.deepEqual(hits, ['/page/22', '/page/123', pdf])
  registry.dispose()
  await assert.rejects(registry.majors())
})

test('Cordis mounts with admin-only endpoints, no write route, clean reload and disposal', async () => {
  const h = host(true)
  assert.equal((await h.run('status', {}, 'GET')).ok, true)
  assert(![...h.routes.keys()].some((k) => /\/(cart|validate|enroll|register)$/.test(k)))
  assert.equal((await h.run('demo')).ok, true)
  assert.equal(h.cards.size, 3)
  assert.equal((await h.run('export', {}, 'GET')).ok, false)
  assert.equal((await h.run('draft', {}, 'GET')).ok, false)
  assert.equal((await h.run('schedule', { term, records: records(), present: true })).ok, true)
  await h.run('early')
  await h.run('friday')
  assert.equal((await h.run('export', {}, 'GET')).items.length, 3)
  assert.equal((await h.run('parse', '{')).ok, false)
  assert.equal((await h.run('parse', { text: 'x'.repeat(530000) })).ok, false)
  h.plugin.onConfigUpdate({ term, year: 2026, major: '测试专业' })
  assert.equal(h.cards.size, 1)
  h.stop()
  assert.equal(h.ctx.kexuSis, undefined)
  assert.equal(h.routes.size + h.cards.size, 0)
  assert.throws(() => h.api.schedule({ term, records: records() }), /停用/)
})

test('write modes require a target term and explicit consent, and registration is unavailable', async () => {
  const h = host()
  let called = 0
  const task = h.api.createCartTask(async () => {
    called++
  })
  for (const options of [
    { term, mode: 'cart' },
    { mode: 'validate', consent: true },
    { term, mode: 'register', consent: true },
  ])
    await assert.rejects(task.execute([sample], options))
  assert.equal(called, 0)
  h.stop()
})

const fast = { pause: 0, poll: 1, pace: 0, timeout: 40 }
test('signed-in search page returns to cart without asking for a second login or adding an existing class', async () => {
  const h = host()
  let search = true
  const actions = []
  const bridge = async (op, data) => {
    if (op === 'open') return true
    if (op === 'act') {
      actions.push(data.key)
      search = false
      return { ok: true }
    }
    if (op === 'scan')
      return search
        ? { type: 'search', stamp: 'search', term, controls: { returnCart: 'returnCart' } }
        : { type: 'cart', stamp: 'cart', term, controls: {}, cart: [sample] }
    throw Error('unexpected browser operation')
  }
  const result = await h.api
    .createCartTask(bridge, undefined, fast)
    .execute([sample], { mode: 'cart', term, consent: true })
  assert.equal(result.states[0].status, 'existing')
  assert.deepEqual(actions, ['returnCart'])
  h.stop()
})

test('uncertain cart response is not retried', async () => {
  const h = host()
  const log = []
  let state = {
    type: 'cart',
    term,
    stamp: 'cart',
    cart: [],
    entry: { key: 'nbr', value: sample.nbr },
    controls: { enter: 'enter' },
  }
  const bridge = async (op, args) => {
    if (op === 'open') return true
    if (op === 'scan') return state
    log.push(args.key)
    if (args.key === 'enter') {
      state = {
        type: 'options',
        stamp: 'review',
        term,
        codes: [sample.code],
        numbers: [sample.nbr],
        sections: [sample.section],
        identities: [sample],
        controls: { next: 'next' },
      }
      return { ok: true }
    }
    return { error: 'stale' }
  }
  const result = await h.api
    .createCartTask(bridge, undefined, fast)
    .execute([{ nbr: sample.nbr }], { mode: 'cart', consent: true, term })
  assert(!result.ok)
  assert.deepEqual(log, ['enter', 'next'])
  h.stop()
})

test('only one browser task per instance and disposal stops subsequent clicks', async () => {
  const h = host()
  let release
  const pending = new Promise((r) => {
    release = r
  })
  const ops = []
  const bridge = async (op) => {
    ops.push(op)
    return pending
  }
  const task = h.api.createCartTask(bridge, undefined, fast)
  const result = task.execute([sample], { term })
  await assert.rejects(h.api.createCartTask(bridge).execute([sample], { term }), /进行中/)
  h.stop()
  release(true)
  assert.equal((await result).kind, 'stopped')
  assert.deepEqual(ops, ['open'])
})

test('browser adapter never evaluates the school login page or an unrelated site', async () => {
  const h = host()
  let url = 'https://sis.cuhk.edu.cn/sso/login_en.html'
  const denied = () => assert.fail('unexpected navigation or script')
  const bridge = h.api.browserBridge({
    url: () => url,
    isClosed: () => false,
    goto: denied,
    evaluate: denied,
    bringToFront: denied,
  })
  assert.equal((await bridge('scan')).type, 'login')
  url = 'https://example.org/'
  assert.equal((await bridge('scan')).type, 'blocked')
  await assert.rejects(bridge('open'))
  h.stop()
})

test('teacher selection keeps different instructors at identical times, but not repeated offerings', () => {
  const rec = course('AAA1001', '9001', 'Mo 10:30-11:50')
  const row = rec.rows[0]
  row.meetings[0].teacher = '林知夏'
  rec.rows.push(
    { ...row, section: 'L02', nbr: '9002', meetings: [{ time: 'Mo 10:30-11:50', teacher: '叶青' }] },
    { ...row, section: 'L03', nbr: '9003' },
  )
  const raw = schedule({ term, records: [rec] })
  assert.equal(raw.plans.length, 2)
  assert(!JSON.stringify(raw).includes('林知夏'))
  assert.deepEqual(
    raw.plans.map((p) => p.items[0].section),
    ['L01', 'L02'],
  )
  const selected = schedule({ term, records: [rec], locks: { AAA1001: { teacher: '叶青' } } })
  assert.equal(selected.plans.length, 1)
  assert.equal(selected.plans[0].items[0].teacher, '叶青')
  assert.equal(selected.plans[0].items[0].section, 'L02')
  assert.deepEqual(parsePlan(selected.plans[0]).items, selected.plans[0].items)
})
test('whole SIS names, co-teaching, placeholders and disambiguation', () => {
  const h = host()
  const row = {
    teacher: 'WANG, Mei',
    meetings: [{ teacher: 'Wang,   MEI\n李青；王小明 / TBA & Staff | N/A' }, { teacher: '待定、李青' }],
  }
  assert.deepEqual(h.api.teachers(row), ['WANG, Mei', '李青', '王小明'])
  const r = course('AAA1001', '9001', 'Mo 12:00-13:20')
  r.rows[0].meetings[0].teacher = 'WANG, Mei\n李青'
  const options = (teacher) => schedule({ term, records: [r], locks: { AAA1001: { teacher } } })
  assert.equal(options('Wang，MEI').plans.length, 1)
  assert.equal(options('李青').plans.length, 1)
  assert.equal(options('王').plans.length, 0)
  assert.equal(options('Wang').plans.length, 0)
  assert.equal(options('李').plans.length, 0)
  assert.equal(options('WANG, Mei').plans[0].items[0].teacher, 'WANG, Mei')
  for (const bad of [
    '待定',
    'TBA',
    'TBD',
    'Staff',
    'N/A',
    '李青 / 周岚',
    '王\n林',
    '<script>',
    '2',
    ' '.repeat(3),
    ['李青'],
    true,
  ]) {
    assert.throws(() => options(bad), /老师/)
  }
  h.stop()
})
test('a lecturer can teach several groups and cannot override incompatible sections or time filters', () => {
  const solve = (locks, filters = {}) =>
    schedule({ term, records: records().slice(0, 1), locks: { AAA1001: locks }, filters })
  const both = solve({ teacher: '叶青' })
  assert.equal(both.plans.length, 2)
  assert.equal(solve({ teacher: '叶青' }, { early: true, friday: true }).plans[0].items[0].section, 'L02')
  assert.equal(solve({ teacher: '叶青', main: 'L03' }).plans.length, 0)
  assert.match(solve({ teacher: '叶青', main: 'L03' }).errors[0], /固定班次/)
  assert.match(solve({ teacher: '叶青' }, { days: [0] }).errors[0], /周一/)
  assert.equal(solve({ teacher: '未公布姓名' }).plans.length, 0)
  assert.equal(solve({ teacher: '吴桐' }).plans.length, 0)
  assert.equal(solve({ tutTeacher: '叶青' }).plans.length, 0)
  assert.equal(solve({ labTeacher: '吴桐' }).plans.length, 0)
  assert.equal(solve({ teacher: '林知夏', tutTeacher: '吴桐' }).plans[0].items[0].tutTeacher, '吴桐')
})
test('independent tutorial and laboratory teachers must be linked to the chosen lecture', () => {
  const r = records()[0]
  r.rows.push(
    {
      code: r.code,
      nbr: '9005',
      section: 'T02',
      status: 'Open',
      meetings: [{ time: 'Tu 15:00-16:20', teacher: 'Tina Yu' }],
    },
    {
      code: r.code,
      nbr: '9006',
      section: 'P01',
      status: 'Open',
      meetings: [{ time: 'Fr 15:00-16:20', teacher: 'Lee, Al' }],
    },
  )
  r.links['9002'] = { tut: ['9004', '9005'], lab: ['9006'] }
  const solve = (locks) => schedule({ term, records: [r], locks: { AAA1001: locks } })
  const item = solve({ teacher: '叶青', tutTeacher: 'Tina Yu', labTeacher: 'Lee, Al' }).plans[0].items[0]
  assert.deepEqual([item.section, item.tut, item.lab], ['L02', 'T02', 'P01'])
  assert.deepEqual(parsePlan({ term, items: [item] }).items[0], item)
  assert.equal(solve({ teacher: '林知夏', tutTeacher: 'Tina Yu' }).plans.length, 0)
  assert.equal(solve({ teacher: '林知夏', labTeacher: 'Lee, Al' }).plans.length, 0)
  assert.equal(solve({ main: 'L02', labTeacher: 'Tina Yu' }).plans.length, 0)
})
test('CSV, TSV and structured import preserve explicit instructor constraints and reject conflicting pins', () => {
  const csv = '课程代码,班次,任课老师\nAAA1001,L01,"Wong, May"\nAAA1001,T01,陈青\nAAA1001,P01,周红'
  const { items } = parsePlan(csv)
  assert.equal(items[0].teacher, 'Wong, May')
  assert.equal(items[0].tutTeacher, '陈青')
  assert.equal(items[0].labTeacher, '周红')
  assert.deepEqual(parsePlan({ items, term }).items, items)
  assert.deepEqual(
    parsePlan(
      'Course\tSection\tInstructor\tTutor\tLabTeacher\tTut\tLab\nAAA1001\tL01\tWong, May\t陈青\t周红\tT01\tP01',
    ).items,
    items,
  )
  assert.throws(() => parsePlan(csv + '\nAAA1001,T01,张天'), /不一致/)
  assert.throws(() => parsePlan('code,teacher\nAAA1001,Wong, May'), /双引号/)
  for (const wrong of [
    { ...sample, teacher: 'TBA' },
    { ...sample, tutTeacher: '李青' },
    { nbr: '9001', teacher: '李青' },
    { ...sample, teacher: ['李青'] },
  ]) {
    assert.throws(() => parsePlan({ items: [wrong] }))
  }
  const a = { ...sample, teacher: 'Li Li' }
  assert.equal(parsePlan({ items: [a, { ...a, teacher: 'LI  LI' }] }).duplicates, 1)
  assert.throws(() => parsePlan({ items: [a, { ...a, teacher: 'Li Ling' }] }), /多个条目/)
})
test('cart comparison requires independent proof of any requested instructor', () => {
  const item = { ...sample, teacher: 'Wang, Mei', tut: 'T02', tutTeacher: '张同' }
  const compare = (row) => compareCart({ term, plan: { term, items: [item] }, cart: [row] })
  assert.equal(compare({ ...item, teacher: 'WANG, Mei' }).existing.length, 1)
  assert.equal(compare({ ...item, teacher: '' }).review.length, 1)
  assert.equal(compare({ ...item, teacher: 'TBA' }).review.length, 1)
  assert.equal(compare({ ...item, teacher: 'Li Qi / Wang, Mei' }).existing.length, 1)
  assert.equal(compare({ ...item, tutTeacher: '张二' }).review.length, 1)
  assert.equal(compare({ ...item, teacher: 'Wang, Mei Lin' }).review.length, 1)
})
test('cart search checks the exact main, tutorial and lab instructors before any Select action', () => {
  const task = new CartTask(() => {
    throw Error('must not act')
  })
  task.termBound = true
  task.term = term
  const main = { ...sample, meetings: [{ teacher: '林知夏\n陆遥' }], key: 'pick0', status: 'Open' }
  const other = { ...main, nbr: '9002', section: 'L02', key: 'pick1', teacher: '赵荔', meetings: [] }
  const tut = { ...main, nbr: '9004', section: 'T01', key: '', kind: 'TUT', meetings: [{ teacher: '吴桐' }] }
  const lab = { ...main, nbr: '9006', section: 'P01', key: '', kind: 'LAB', meetings: [{ teacher: '沈秋' }] }
  const match = (pins, rows = [main, other, tut, lab]) =>
    task.matchListing({ type: 'results', term, results: rows }, { code: sample.code, ...pins })
  assert.equal(match({ teacher: '赵荔' }).target.nbr, '9002')
  const pins = { ...sample, teacher: '陆遥', tut: 'T01', lab: 'P01', tutTeacher: '吴桐', labTeacher: '沈秋' }
  assert.equal(match(pins).target.tutNbr, '9004')
  for (const bad of [
    { teacher: '赵荔' },
    { teacher: '陆' },
    { tutTeacher: '陆遥' },
    { labTeacher: '吴桐' },
    { tut: 'P01', tutTeacher: '沈秋' },
  ]) {
    assert.throws(() => match({ ...pins, ...bad }), /老师/)
  }
  assert.throws(() => match(pins, [main, other, tut]), /实验班老师/)
  assert.throws(() => match(pins, [{ ...main, meetings: [] }, other, tut, lab]), /讲课老师/)
  assert.throws(() => match({ teacher: '陆遥' }, [main, { ...other, teacher: '陆遥' }]), /多个讲课班/)
})
test('existing cart entry without a visible instructor or a search is review only', async () => {
  const h = host()
  const actions = []
  const result = await h.api
    .createCartTask(
      async (op, opts) => {
        actions.push(op)
        if (op === 'open') return true
        if (op === 'scan') {
          assert.equal(opts.checkTeachers, true)
          return { type: 'cart', stamp: 'cart', term, controls: {}, cart: [sample] }
        }
        throw Error('unexpected click')
      },
      undefined,
      fast,
    )
    .execute([{ ...sample, teacher: '叶青' }], { mode: 'validate', term, consent: true })
  assert.equal(result.ok, false)
  assert.equal(result.states[0].status, 'review')
  assert.match(result.states[0].detail, /老师/)
  assert(!actions.includes('act'))
  h.stop()
})
test('Armory instructor card keeps other constraints, recovers from no solution, and clears one lock', async () => {
  const h = host(true)
  const action = async (name, body) => {
    const r = await h.run(name, body)
    assert.ok(r.ok, r.error)
    return r
  }
  await action('schedule', {
    term,
    records: records(),
    present: true,
    filters: { early: true, friday: true },
  })
  await action('teacherNext')
  assert.equal(h.api.currentPlan().items[0].teacher, '叶青')
  assert.equal(h.api.currentPlan().items[0].section, 'L02')
  await action('teacherGroup')
  await action('teacherNext')
  assert.equal(h.api.currentPlan().items[0].tutTeacher, '吴桐')
  assert.equal(h.api.currentPlan().items[0].teacher, '叶青')
  await action('teacherAny')
  assert(!('tutTeacher' in h.api.currentPlan().items[0]))
  assert.equal(h.api.currentPlan().items[0].teacher, '叶青')
  await action('teacherGroup')
  await action('teacherNext')
  assert.throws(() => h.api.currentPlan(), /没有可导出/)
  await action('teacherNext')
  const picked = h.api.currentPlan()
  assert.equal(picked.items[1].teacher, '何川')
  assert.equal(picked.items[0].teacher, '叶青')
  assert.equal(picked.items[0].section, 'L02')
  await action('teacherPrev')
  assert.throws(() => h.api.currentPlan(), /没有可导出/)
  await action('teacherAny')
  assert.equal(h.api.currentPlan().items[0].teacher, '叶青')
  assert(!JSON.stringify(h.api.metrics()).includes('叶青'))
  await action('home')
  assert.equal(h.cards.size, 1)
  assert.equal((await h.run('teacherNext')).ok, false)
  h.stop()
})

test('local OCR keeps its mandatory review and does not infer an instructor from free text', () => {
  const parsed = parse(
    '2026-27 Term 2\nMATIOIIH - LO 3 （ 2214 ）\nENG 1001 - L01\nTA 101\nTB 202\nCSC1001 L01 T02',
    'ocr',
  )
  assert.equal(parsed.items.length, 3)
  assert.equal(parsed.items[0].code, 'MAT1011H')
  assert.equal(parsed.items[0].section, 'L03')
  assert.equal(parsed.items[0].nbr, '2214')
  assert(parsed.raw.includes('MATIOIIH'))
  assert(parsed.review.some((x) => x.includes('识别')))
  assert(parsed.items.every((x) => !x.teacher))
})
