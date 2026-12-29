// Seed only the planner. Existing in-progress choices always win unless
// the student explicitly accepts an updated set from the Alice cards.
let pageFingerprint = ''
function receivePage(state, openNow) {
  if (live || current().busy) return
  const section = () => {
    if (!active()) {
      $('intake').hidden = true
      $('planner').hidden = false
      $('dropMask').hidden = true
      window.scrollTo(0, 0)
    }
    if (!result) { showSettings(); render() }
  }
  if (!state) {
    if (openNow && !active()) enter().catch(e => problem(e.message))
    return
  }
  const draft = root.AliceKeXu.pageSettings(state)
  const fingerprint = JSON.stringify(draft)
  if (fingerprint === pageFingerprint) {
    if (openNow) section()
    return
  }
  const install = () => {
    close()
    resetSource()
    major = null
    started = true
    const {year:cohort,term:code} = draft
    if (![...$('qpYear').options].some(o => Number(o.value) === cohort))
      $('qpYear').add(new Option(cohort + ' 级', String(cohort)))
    if (![...$('qpTerm').options].some(o => o.value === code))
      $('qpTerm').add(new Option(P.termName(code) + ' · ' + code, code))
    $('qpMajor').value = draft.major
    $('qpTerm').value = code
    $('qpYear').value = String(cohort)
    filters = draft.filters
    extra = draft.codes.slice()
    manual = extra.length > 0
    formKey = queryKey()
    pageFingerprint = fingerprint
    hideSuggestions()
    clearError()
    invalid()
    render()
    if (openNow) {
      section()
      if (draft.incomplete) toast('Alice 的选课还没选完，已带入专业和偏好。请在这里读取修读计划。')
      else if (manual) toast('已带入 Alice 的 ' + extra.length + ' 门课程和时间偏好。')
    }
  }
  if (started) {
    if (!openNow) return
    section()
    modal('使用新的 Alice 设置', '<p>' + H(draft.major) + ' · ' + H(P.termName(draft.term)) +
      ' · ' + (draft.codes.length ? draft.codes.length + ' 门' : '仅专业和排课偏好') +
      '</p><p>带入后会替换快速排课中的选择。预选课表和 SIS 购物车保持原样。</p>',
      [['保留当前设置', close], ['带入新设置', install, 'button primary']])
  } else install()
}
