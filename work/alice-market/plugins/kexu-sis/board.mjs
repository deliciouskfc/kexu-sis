import { findMajor } from './curriculum.mjs'
import { prepareSchedule, solvePrepared, preferences, ensure } from './planner.mjs'
import { days, hm, kind, open, slots, reason } from './schedule.mjs'
import * as T from './teachers.mjs'
import { createDraft } from './draft.mjs'
import { termName } from './plan.mjs'

export const id = 'kexu-sis'
export const prefix = '/__alice/ext/' + id
const field = (label, value, tone = 'muted') => ({ label, value: String(value), tone })
const action = (key, label) => ({ id: key, label, method: 'POST', endpoint: prefix + '/' + key })
const sports = ['羽毛球', '网球', '游泳']

// Fictional, deterministic classes. Not tied to a live student, teacher or term.
export function example(term, sport = 0) {
  const course = (code, base, times) => ({
    code,
    term,
    rows: times.map((time, i) => ({
      code,
      section: 'L0' + (i + 1),
      nbr: String(base + i),
      status: 'Open',
      meetings: [
        {
          time,
          teacher: (base === 9001
            ? ['叶青', '叶青', '林知夏']
            : base === 9011
              ? ['陆遥', '何川', '程云']
              : ['陈澄', '周岚'])[i],
        },
      ],
    })),
  })
  const math = course('AAA1001', 9001, ['MoWe 08:30-09:50', 'MoWe 10:30-11:50', 'TuTh 13:30-14:50'])
  math.rows.push({
    code: math.code,
    section: 'T01',
    nbr: '9004',
    status: 'Open',
    meetings: [{ time: 'We 15:30-16:20', teacher: '吴桐' }],
  })
  math.links = Object.fromEntries(['9001', '9002', '9003'].map((n) => [n, { tut: ['9004'], lab: [] }]))
  return [
    math,
    course('BBB1002', 9011, ['Fr 11:00-12:20', 'Tu 10:30-11:50', 'Th 13:00-14:20']),
    course(
      'TST120' + (sport + 1),
      9021 + sport * 2,
      [
        ['Tu 14:30-16:20', 'Th 15:30-17:20'],
        ['Mo 14:00-15:50', 'Th 10:30-12:20'],
        ['We 12:30-14:20', 'Fr 10:30-12:20'],
      ][sport],
    ),
  ]
}

function idle(config) {
  return {
    title: '课序 · 快速排课',
    badge: '待选课',
    badgeTone: 'muted',
    subtitle: '试排使用虚构班次。读取官网仅访问教务处公开的本科生手册。',
    fields: [
      field('专业', config.major, 'accent'),
      field('入学年份', config.year),
      field('目标学期', termName(config.term)),
      field('排课', '选择方向、替代课和体育项目'),
      field('购物车', '需连接本机 SIS 窗口'),
      field('Late Add', '工作台 → 加退课补选 → 读取正式课表'),
    ],
    actions: [
      action('demo', '试排示例'),
      action('handbook', '读取修读计划'),
      action('term', '下一学期'),
      action('majors', '专业与年级'),
    ],
  }
}

export function createBoard(ctx, haveHttp) {
  let config,
    unmount = () => {},
    pane = 'home',
    request,
    result,
    study,
    draft,
    majors = [],
    ix = 0,
    sport = 0,
    focus = 0,
    revision = 0

  // Each page corresponds to one course component. Cycling a lecturer keeps
  // the other courses, their instructors and the time filters intact.
  function pages() {
    return request.records.flatMap((record) =>
      T.components.flatMap((type) => {
        const rows = record.rows.filter((row) => kind(row) === type)
        const people = T.byTeacher(rows)
        const key = T.teacherKey(type)
        const selected = request.locks[record.code]?.[key] || ''
        if (!people.length && !selected) return []
        return [{ record, type, key, people, selected }]
      }),
    )
  }
  function instructorCard(p) {
    const groups = pages()
    if (!groups.length) return null
    const { record, type, people, selected } = groups[focus % groups.length]
    const { code } = record
    const chosen = people.findIndex((v) => T.keyOf(v.name) === T.keyOf(selected))
    const item = p?.items.find((v) => v.code === code)
    const actual = record.rows.find(
      (v) => v.section === item?.[type === 'main' ? 'section' : type] && kind(v) === type,
    )
    function describe(row) {
      const times = slots(row)
      const issue = !open(row)
        ? '不可选'
        : !times.length
          ? '时间待定'
          : times.map((t) => reason(t, request.filters)).find(Boolean) || ''
      const first = times[0]
      const same = first ? times.filter((t) => t.start === first.start && t.end === first.end) : []
      const weekday = same.length ? '周' + [...new Set(same.map((t) => days[t.day].slice(1)))].join('、') : ''
      const hour = first
        ? weekday + ' ' + hm(first.start) + '–' + hm(first.end) + (same.length < times.length ? ' 等' : '')
        : ''
      return { summary: [row.section, hour, issue].filter(Boolean).join(' '), issue }
    }
    const pageSize = 9
    const start = Math.floor(Math.max(0, chosen) / pageSize) * pageSize
    const fields = [field('老师限制', selected || '不限老师', selected ? 'accent' : 'muted')]
    if (actual)
      fields.push(
        field('本方案', actual.section + ' · ' + (T.teachers(actual).join('、') || '老师待定'), 'ok'),
      )
    if (selected && chosen < 0) fields.push(field('待核对', '未在当前目录找到这位老师。', 'warn'))
    for (const { name, rows } of people.slice(start, start + pageSize)) {
      const matches = rows.map(describe)
      const active = T.keyOf(name) === T.keyOf(selected)
      const details =
        matches
          .slice(0, 3)
          .map((v) => v.summary)
          .join(' · ') + (rows.length > 3 ? ' 等 ' + rows.length + ' 班' : '')
      const number = String(people.findIndex((v) => v.name === name) + 1).padStart(2, '0')
      fields.push(
        field(
          number,
          (active ? '✓ ' : '') + name + ' · ' + details,
          active ? 'accent' : matches.every((v) => v.issue) ? 'warn' : 'muted',
        ),
      )
    }
    return {
      title: '选老师 · ' + code + ' ' + T.componentLabel[type],
      subtitle:
        (focus % groups.length) +
        1 +
        ' / ' +
        groups.length +
        ' 组 · ' +
        people.length +
        ' 位老师。切换后按当前时间条件重排，同一老师的班次自动搭配。',
      badge: selected ? '已指定' : '不限老师',
      badgeTone: selected ? 'accent' : 'muted',
      fields,
      actions: [
        ...(groups.length > 1 ? [action('teacherGroup', '换课程或课型')] : []),
        ...(people.length ? [action('teacherPrev', '上一位'), action('teacherNext', '下一位')] : []),
        action('teacherAny', '不限老师'),
      ],
    }
  }

  function paint() {
    if (!ctx.ui?.registerCard) return
    let card = idle(config)
    const extra = []
    if (pane === 'majors') {
      const group = majors.filter((m) => m.school === majors[ix].school)
      card = {
        title: '课序 · ' + majors[ix].school,
        subtitle: termName(config.term) + ' · 可切换专业和入学年。选择会保留到本次插件停用或重载。',
        badge: config.year + ' 级',
        badgeTone: 'accent',
        fields: group.map((m, i) =>
          field(
            String(i + 1).padStart(2, '0'),
            (m === majors[ix] ? '✓ ' : '') + m.name,
            m === majors[ix] ? 'accent' : 'muted',
          ),
        ),
        actions: [
          action('school', '下一学院'),
          action('major', '下一专业'),
          action('year', '切换入学年'),
          action('home', '采用并返回'),
        ],
      }
    } else if (pane === 'study') {
      const [main, ...choices] = draft.cards({ field, action })
      card = {
        ...main,
        title: '课序 · ' + study.major,
        subtitle: study.year + ' 级 · ' + termName(study.term) + ' · 仅为修读建议',
      }
      extra.push(...choices)
    } else if (pane === 'demo' || pane === 'schedule') {
      const demo = pane === 'demo',
        p = result.plans[ix],
        filters = result.filters
      const fields = [
        field(
          '排课条件',
          [filters.early ? '10 点后' : '允许早课', filters.days.includes(4) ? '周五休息' : '允许周五'].join(
            ' · ',
          ),
        ),
      ]
      if (demo) fields.push(field('体育示例', sports[sport], 'accent'))
      if (p) {
        fields.push(field('上课时间', p.days + ' 天 · ' + p.first + '–' + p.last, 'ok'))
        for (const [i, d] of days.entries()) {
          const lessons = p.times.filter((t) => t.day === i)
          if (i >= 5 && !lessons.length) continue
          fields.push(
            field(
              d,
              lessons.map((t) => hm(t.start) + ' ' + t.code + ' ' + t.section).join(' · ') || '无课',
              lessons.length ? 'muted' : 'ok',
            ),
          )
        }
      } else fields.push(field('待调整', result.errors[0], 'warn'))
      if (result.incomplete) fields.push(field('关联班', '部分关联班未核实，仅展示已核实的组合。', 'warn'))
      if (result.truncated) fields.push(field('搜索范围', '仅展示本次找到的方案', 'warn'))
      card = {
        title: demo ? '课序 · 示例课表' : '课序 · 我的方案',
        subtitle: demo
          ? '以下班次均为虚构，不可用于 SIS。'
          : termName(result.term) + ' · ' + result.summary + ' · 未写入购物车',
        badge: p ? '方案 ' + (ix + 1) + ' / ' + result.plans.length : '无可用组合',
        badgeTone: p ? 'accent' : 'warn',
        fields,
        actions: [
          action('early', filters.early ? '允许早课' : '不要早八'),
          action('friday', filters.days.includes(4) ? '允许周五' : '周五没课'),
          ...(result.plans.length > 1 ? [action('next', '下一方案')] : []),
          action('home', '返回'),
        ],
      }
    }
    const cards = [card, ...extra]
    if (pane === 'demo')
      cards.push({
        title: '体育项目 · 示例',
        subtitle: '切换项目后保留排课偏好，重新检查所有班次。',
        badge: sports[sport],
        badgeTone: 'accent',
        fields: sports.map((name, i) =>
          field(
            name,
            ['周二下午 / 周四下午', '周一下午 / 周四上午', '周三中午 / 周五上午'][i],
            i === sport ? 'accent' : 'muted',
          ),
        ),
        actions: sports.map((name, i) => action('pick' + i, name)),
      })
    if (pane === 'demo' || pane === 'schedule') {
      const instructors = instructorCard(result.plans[ix])
      if (instructors) cards.push(instructors)
    }
    const disposers = []
    try {
      for (const [i, c] of cards.entries()) {
        disposers.push(
          ctx.ui.registerCard(
            { ...c, id: id + '.' + i, owner: id, order: 94 + i, actions: haveHttp ? c.actions : [] },
            id,
          ),
        )
      }
    } catch (e) {
      for (const dispose of disposers.reverse()) dispose()
      throw e
    }
    const previous = unmount
    unmount = () => {
      for (const dispose of disposers) dispose()
    }
    previous()
  }
  const home = () => {
    revision++
    pane = 'home'
    request = result = study = draft = undefined
    ix = sport = 0
    paint()
    return { summary: config.major + ' · ' + termName(config.term) }
  }
  function show(input, demo = false, incomplete = false, selectedGroup = 0) {
    const checked = prepareSchedule(input)
    const next = solvePrepared(checked)
    revision++
    request = checked
    focus = selectedGroup
    study = draft = undefined
    result = structuredClone({ ...next, incomplete })
    pane = demo ? 'demo' : 'schedule'
    ix = 0
    paint()
    return next
  }
  return {
    configure(options) {
      config = { ...options }
      return home()
    },
    show,
    async act(name, api) {
      if (name === 'majors') {
        const current = ++revision
        const list = await api.majors()
        ensure(current === revision, '排课条件已变化，请重试。')
        majors = list
        ix = Math.max(0, majors.indexOf(findMajor(majors, config.major)))
        config.major = majors[ix].name
        request = result = study = draft = undefined
        pane = 'majors'
        paint()
        return { summary: config.major + ' · ' + config.year + ' 级' }
      }
      if (['school', 'major', 'year'].includes(name)) {
        ensure(pane === 'majors' && majors.length, '请打开专业与年级卡片。')
        const school = majors[ix].school
        if (name === 'school') {
          const schools = [...new Set(majors.map((m) => m.school))]
          const next = schools[(schools.indexOf(school) + 1) % schools.length]
          ix = majors.findIndex((m) => m.school === next)
        } else if (name === 'major') {
          const group = majors.filter((m) => m.school === school)
          ix = majors.indexOf(group[(group.indexOf(majors[ix]) + 1) % group.length])
        } else {
          const year = 2000 + Number(config.term.slice(0, 2))
          config.year = config.year > year - 5 ? config.year - 1 : year
        }
        revision++
        config.major = majors[ix].name
        paint()
        return { summary: config.major + ' · ' + config.year + ' 级' }
      }
      if (name === 'home') return home()
      if (name === 'term') {
        const n = Number(config.term.slice(0, 2)),
          second = config.term.endsWith('20')
        const next = 2000 + n + (second ? 1 : 0) - config.year
        config.term =
          next >= 6
            ? String(config.year).slice(-2) + '10'
            : String(100 + n + (second ? 1 : 0)).slice(-2) + (second ? '10' : '20')
        return home()
      }
      if (name === 'handbook') {
        const current = ++revision
        const loaded = await api.study({ ...config })
        ensure(current === revision, '排课条件已变化，请重试。')
        pane = 'study'
        request = result = undefined
        study = loaded
        draft = createDraft(study, config.filters)
        ix = sport = 0
        paint()
        return { summary: study.summary }
      }
      if (name === 'demo') {
        sport = 0
        const next = show({ term: config.term, records: example(config.term), filters: config.filters }, true)
        return { summary: next.summary }
      }
      if (pane === 'study') {
        revision++
        const summary = draft.act(name)
        paint()
        return { summary }
      }
      ensure(result, '请先生成课表。')
      const demo = pane === 'demo'
      if (name === 'next' && result.plans.length) {
        revision++
        ix = (ix + 1) % result.plans.length
        paint()
        return { summary: '方案 ' + (ix + 1) + ' / ' + result.plans.length }
      }
      if (['teacherGroup', 'teacherPrev', 'teacherNext', 'teacherAny'].includes(name)) {
        const groups = pages()
        ensure(groups.length, '本次班次没有公布老师。')
        if (name === 'teacherGroup') {
          revision++
          focus = (focus + 1) % groups.length
          paint()
          return {
            summary: groups[focus].record.code + ' · ' + T.componentLabel[groups[focus].type] + '老师',
          }
        }
        const { record, type, key, selected, people } = groups[focus % groups.length]
        const locks = structuredClone(request.locks)
        const pinned = (locks[record.code] ??= {})
        let notice = ''
        if (name === 'teacherAny') delete pinned[key]
        else {
          ensure(people.length, '这门课未公布老师。')
          const i = people.findIndex((v) => T.keyOf(v.name) === T.keyOf(selected))
          const step = name === 'teacherNext' ? 1 : -1
          const next = people[((i === -1 && step < 0 ? 0 : i) + step + people.length) % people.length]
          if (pinned[type] && !next.rows.some((x) => x.section === pinned[type])) {
            notice = '已解除 ' + pinned[type] + ' 的班次限制。'
            delete pinned[type]
          }
          pinned[key] = next.name
        }
        const output = show({ ...request, locks }, demo, result.incomplete, focus)
        return {
          summary: notice + record.code + ' · ' + (pinned[key] || '不限老师') + ' · ' + output.summary,
        }
      }
      const f = preferences(result.filters)
      let records = request.records
      if (name === 'early') f.early = !f.early
      else if (name === 'friday') f.days = f.days.includes(4) ? f.days.filter((d) => d !== 4) : [...f.days, 4]
      else if (/^pick[0-2]$/.test(name) && demo) {
        sport = Number(name.at(-1))
        records = example(request.term, sport)
      } else throw Error('请刷新当前卡片。')
      // Switching sports can remove a course code. Do not apply its teacher
      // lock to a different sport or drop constraints for unrelated courses.
      const locks = Object.fromEntries(
        Object.entries(request.locks).filter(([code]) => records.some((r) => r.code === code)),
      )
      const next = show({ ...request, records, filters: f, locks }, demo, result.incomplete, focus)
      return { summary: next.summary }
    },
    exportDraft() {
      ensure(pane === 'study' && draft, '请先读取修读计划。')
      return draft.exportDraft()
    },
    exportPlan() {
      ensure(pane === 'schedule' && result?.plans[ix], '没有可导出的正式方案。')
      const { term, career, items } = result.plans[ix]
      return structuredClone({ term, career, items })
    },
    dispose() {
      revision++
      request = result = study = draft = undefined
      unmount()
    },
  }
}
