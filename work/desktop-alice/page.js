// WebView2 messages originate only in KeXu's local MainForm. No web route
// exposes the school adapter or calls into the school window.
function pageMode(mode){
  const on = mode?.available === true
  $('alicePageTools').hidden = !on
  document.body.classList.toggle('alicePage', on)
  if (!on) return
  const button = $('aliceWindow')
  const title = mode.docked ? '独立窗口' : '贴回 Alice'
  button.dataset.mode = mode.docked ? 'float' : 'dock'
  button.title = title
  button.setAttribute('aria-label', title)
  button.querySelector('span').textContent = title
}
const occupied = () => busy || loading || planner.working() || late.working()
function suspendAlicePage(){
  if (timer) cancel()
  resetMode()
  $('lateConsent').checked = false
  $('lateMode').value = 'validate'
  render()
}
async function changeAlicePage(action) {
  if (occupied()) { toast('请先完成或停止当前操作。'); return }
  if (timer) cancel()
  if (action === 'back') suspendAlicePage()
  pageMode(await call('pageMode', {action}))
}
on('aliceBack', () => changeAlicePage('back'))
on('aliceWindow', () => changeAlicePage($('aliceWindow').dataset.mode))
async function openAlicePage(page) {
  if (!Number.isSafeInteger(page.seq) || !['home','planner','late'].includes(page.screen)) return
  pageMode(page)
  try {
    if (occupied() || $('dialog').open || demo) {
      toast('已返回当前工作台。请先结束正在进行的操作。')
      return
    }
    if (timer) cancel()
    clearTimeout(toastTimer)
    $('toast').hidden = true
    if (page.screen === 'planner') {
      if (late.active()) $('lateBack').click()
      planner.receivePage(page.state, true)
    } else {
      // Re-opening the page resumes the in-memory draft, including scroll.
      if (page.screen === 'late' && planner.active()) $('qpBack').click()
      if (!planner.active()) planner.receivePage(page.state, false)
      if (page.screen === 'late' && !late.active()) {
        if (!record && !manualTerm && page.state?.term) {
          const preset = window.AliceKeXu.pageSettings(page.state)
          termValue(preset.term)
          manualTerm = preset.term
        }
        late.open()
      }
    }
  } catch (e) {
    if (page.screen === 'planner' && !planner.active()) $('quickPlan').click()
    toast('Alice 配置需要核对，请在「快速排课」中填写专业与学期。')
  } finally {
    await call('pageReady', {seq:page.seq})
  }
}
