const site = 'https://xianriqian-pantry.glad-ghost-3679.chatgpt.site'
const github = 'https://wuhetu619-crypto.github.io'
const prefix = 'xianriqian.trial.v1.'
const pending = new Set()
let retryTimer

function chinaDay() {
  return new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10)
}

function browserId() {
  let id = localStorage.getItem(prefix + 'id')
  if (!id) {
    id = Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('')
    localStorage.setItem(prefix + 'id', id)
  }
  return id
}

async function send(event) {
  if (pending.has(event)) return
  pending.add(event)
  try {
    const key = prefix + event
    const stamp = event === 'open' ? chinaDay() : 'sent'
    if (localStorage.getItem(key) === stamp) return
    const url = location.origin === github ? site + '/api/trial' : '/api/trial'
    const response = await fetch(url, {
      method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer', keepalive: true,
      body: JSON.stringify({ event, id: browserId() })
    })
    if (response.status !== 204) throw new Error('统计暂未送达')
    localStorage.setItem(key, stamp)
  } catch {
    if (!retryTimer) retryTimer = setTimeout(() => { retryTimer = null; flush() }, 60000)
  } finally {
    pending.delete(event)
  }
}

function flush() {
  if (document.hidden) return
  void send('open')
  try {
    if (localStorage.getItem(prefix + 'saved') === 'pending') void send('saved')
  } catch { /* 统计不可用时仍可试用。 */ }
}

export function recordSaved() {
  try {
    const key = prefix + 'saved'
    if (localStorage.getItem(key) === 'sent') return
    localStorage.setItem(key, 'pending')
    void send('saved')
  } catch { /* 食品已由主程序保存。 */ }
}

export function startTrialStats() {
  window.addEventListener('online', flush)
  document.addEventListener('visibilitychange', flush)
  flush()
}
