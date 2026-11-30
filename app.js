import { formatLocalDate, isValidDate, getExpiryStatus, getReminder, SHELF_BANDS, LEAD_OPTIONS } from './dates.js'
import { parsePackageLabel } from './package-label.js'

import { startTrialStats, recordSaved } from './trial-stats.js'

const $ = id => document.getElementById(id)
const storageKey = 'xianriqian.web.foods.v1'
const filters = [['all', '全部食品'], ['soon', '需要提醒'], ['expired', '已过期']]
let active = 'all'
let editing = ''
let draftPhoto = ''
let midnightTimer

function elem(tag, className, text) {
  const node = document.createElement(tag)
  node.className = className
  if (text !== undefined) node.textContent = text
  return node
}

function read() {
  const raw = localStorage.getItem(storageKey)
  const data = raw === null ? [] : JSON.parse(raw)
  if (!Array.isArray(data) || data.some(item => !item || typeof item.id !== 'string' || typeof item.name !== 'string' || !isValidDate(item.expiryDate))) throw new Error('无法读取')
  return data
}

function row(item) {
  const button = elem('button', 'row')
  const stamp = elem('span', 'stamp')
  stamp.append(elem('b', '', item.expiryDate.slice(8)), elem('small', '', Number(item.expiryDate.slice(5, 7)) + '月'))
  const details = elem('span', 'details')
  details.append(elem('strong', '', item.name), elem('span', 'info', item.expiryDate + ' 到期'))
  button.append(stamp, details, elem('span', 'tag ' + item.status.id, item.status.label))
  button.addEventListener('click', () => { location.hash = 'edit/' + encodeURIComponent(item.id) })
  return button
}

function renderList() {
  const now = new Date()
  $('today').textContent = (now.getMonth() + 1) + ' 月 ' + now.getDate() + ' 日 · 周' + '日一二三四五六'[now.getDay()]
  let all
  try {
    all = read().sort((a, b) => a.expiryDate.localeCompare(b.expiryDate)).map(item => {
      const reminder = getReminder(item.expiryDate, item.shelfBand, item.otherLead)
      return { ...item, status: getExpiryStatus(item.expiryDate, formatLocalDate(now), reminder.date) }
    })
  } catch {
    $('filters').replaceChildren()
    $('records').replaceChildren(elem('p','empty','暂时无法读取本机清单，请重新打开页面再试。'))
    return
  }
  const groups = { all, soon: all.filter(item => ['soon', 'today'].includes(item.status.id)), expired: all.filter(item => item.status.id === 'expired') }
  $('filters').replaceChildren(...filters.map(([key, label]) => {
    const button = elem('button','stat')
    button.append(elem('strong','',groups[key].length), document.createTextNode(label))
    button.setAttribute('aria-pressed', String(active === key))
    button.onclick = () => { active = key; renderList() }
    return button
  }))
  $('listTitle').textContent = { all:'食品清单', soon:'需要提醒的食品', expired:'已过期食品' }[active]
  const entries = groups[active].map(row)
  if (!entries.length) {
    const empty = elem('div','empty')
    empty.append(elem('b','', {all:'保鲜柜还是空的',soon:'暂时没有需要提醒的食品',expired:'没有已过期食品'}[active]))
    if (active === 'all') empty.append(elem('span','','点「记保质期」，记下第一件食品。'))
    entries.push(empty)
  }
  $('records').replaceChildren(...entries)
}

function preview() {
  const band = $('form').elements.band.value
  $('custom').hidden = band !== 'other'
  const { label, date } = getReminder($('expiry').value, band, $('lead').value)
  $('reminder').textContent = date ? label + ' · ' + date + ' 起在清单中提醒' : label + '在清单中提醒'
}

function clearPhoto() {
  if (draftPhoto) URL.revokeObjectURL(draftPhoto)
  draftPhoto = ''
  $('photoPreview').removeAttribute('src')
  $('cameraFeedback').hidden = true
  $('photo').value = ''
}

function openEntry(item) {
  $('form').reset()
  editing = item?.id || ''
  $('entryTitle').textContent = item ? '编辑食品' : '记一件食品'
  $('name').value = item?.name || ''
  $('expiry').value = item?.expiryDate || ''
  $('form').elements.band.value = item?.shelfBand || 'short'
  $('lead').value = item?.otherLead || 'threeDays'
  $('home').hidden = true
  $('entry').hidden = false
  $('message').textContent = ''
  preview()
  window.scrollTo(0, 0)
}

function route() {
  const hash = location.hash.slice(1)
  if (hash === 'new') {
    openEntry()
    return
  }
  if (hash.startsWith('edit/')) {
    try {
      const item = read().find(record => record.id === decodeURIComponent(hash.slice(5)))
      if (item) { openEntry(item); return }
    } catch { /* 清单会显示读取状态 */ }
  }
  editing = ''
  clearPhoto()
  $('entry').hidden = true
  $('home').hidden = false
  renderList()
  window.scrollTo(0, 0)
}

for (const option of LEAD_OPTIONS) $('lead').add(new Option(option.label, option.id))
for (const band of SHELF_BANDS) {
  const label = elem('label', 'band')
  const input = document.createElement('input')
  input.type = 'radio'
  input.name = 'band'
  input.value = band.id
  label.append(input, elem('span', '', band.label))
  $('bands').append(label)
}
$('form').addEventListener('input', preview)
$('form').addEventListener('change', preview)
$('create').onclick = () => { location.hash = 'new' }
$('back').onclick = () => { location.hash = ''; $('message').textContent = '' }

$('form').onsubmit = event => {
  event.preventDefault()
  const name = $('name').value.trim()
  const expiryDate = $('expiry').value
  if (!name || !isValidDate(expiryDate)) {
    $('message').textContent = '请填写食品名称和有效的到期日。'
    return
  }
  try {
    const all = read()
    const id = editing || (globalThis.crypto?.randomUUID?.() || Date.now() + '-' + Math.random().toString(36).slice(2))
    const record = { id, name, expiryDate, shelfBand: $('form').elements.band.value, otherLead: $('lead').value }
    const index = all.findIndex(item => item.id === id)
    if (index === -1) all.push(record)
    else all[index] = record
    localStorage.setItem(storageKey, JSON.stringify(all))
    recordSaved()
    active = 'all'
    $('message').textContent = '已保存「' + name + '」'
    location.hash = ''
  } catch {
    $('message').textContent = '保存失败，请检查浏览器是否允许本地存储，然后重试。'
  }
}

$('photo').onchange = async event => {
  const file = event.target.files[0]
  if (!file) return
  clearPhoto()
  const url = URL.createObjectURL(file)
  draftPhoto = url
  $('photoPreview').src = url
  $('cameraFeedback').hidden = false
  location.hash = 'new'
  const status = $('ocrStatus')
  if (typeof window.TextDetector !== 'function') {
    status.textContent = '请对照上方包装，填写食品名称和到期日。当前浏览器不支持自动识字。'
    return
  }
  status.textContent = '正在读取包装文字，也可以直接手动填写。'
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    const lines = await new window.TextDetector().detect(image)
    if (draftPhoto !== url || location.hash !== '#new') return
    const result = parsePackageLabel(lines.map(line => line.rawValue).join('\n'))
    if (!$('name').value) $('name').value = result.name
    if (!$('expiry').value) $('expiry').value = result.expiryDate
    status.textContent = '请对照包装核对品名、到期日和总保质期后保存。'
    preview()
  } catch {
    if (draftPhoto === url) status.textContent = '未能识别，请对照包装填写品名和到期日。'
  }
}
function scheduleDateRefresh() {
  clearTimeout(midnightTimer)
  const next = new Date()
  next.setHours(24, 0, 0, 0)
  midnightTimer = setTimeout(() => { renderList(); scheduleDateRefresh() }, Math.max(1, next - Date.now()))
}
window.addEventListener('hashchange', route)
window.addEventListener('storage', () => { if (!$('home').hidden) renderList() })
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && !$('home').hidden) { renderList(); scheduleDateRefresh() }
})
route()
scheduleDateRefresh()
startTrialStats()
