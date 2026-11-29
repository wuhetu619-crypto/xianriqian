import { isValidDate } from './dates.js'

const DATE = /((?:19|20)\d{2})(?:\s*[年./-]\s*(\d{1,2})\s*[月./-]\s*(\d{1,2})日?|(\d{2})(\d{2}))(?!\d)/g
const EXPIRY = /(?:保质期(?:截止日期|截止日|截止|至)?|保质期限至?|到期(?:日期|时间|日)?|有效(?:日期|期)(?:至)?|失效日期|限期使用日期|限用日期|截止日期|食用期限|赏味期限|best\s*before(?:\s*end)?|best\s*by|use\s*by|BBE|EXP(?:IRY|IRATION)?(?:\s*DATE)?)(?:\s*[:：至为])?\s*$/i
const MADE = /(?:生产日期|制造日期|生产时间|生产日|MFG(?:\s*DATE)?)\s*[:：]?\s*$/i
const NAME = /(?:食品名称|产品名称|商品名称|品名|product\s*name)\s*[:：]?\s*/i
const META = /(?:配料|成分|净含量|生产日期|制造日期|保质期|有效期|到期日|贮存|储存|食用方法|营养|厂家|地址|电话|批号|产地|规格|许可证|执行标准|EXP\b|MFG\b)/i
const FOOD = /(?:牛奶|酸奶|面包|吐司|饼干|奶酪|巧克力|麦片|果汁|咖啡|红茶|绿茶|酱油|豆腐|黄油|蜂蜜|麦粉|挂面|罐头|蛋糕|火腿|鸡蛋|奶粉|奶油|燕麦|布丁|大米|豆奶|豆乳)$/

const COMMON_NAME = /^(?:全脂|低脂|脱脂|纯|鲜|有机|高钙|原味|无糖|全麦|黑麦|希腊式|巴氏)*(?:牛奶|酸奶|酸牛奶|面包|吐司|奶酪|果汁|鸡蛋|黄油|奶粉|燕麦片|豆奶|豆乳|大米)$/

function datesIn(line) {
  const found = []
  DATE.lastIndex = 0
  let match
  while ((match = DATE.exec(line))) {
    if (match.index && /\d/.test(line[match.index - 1])) continue
    const month = (match[2] || match[4]).padStart(2, '0')
    const day = (match[3] || match[5]).padStart(2, '0')
    const value = [match[1], month, day].join('-')
    if (isValidDate(value)) found.push({ value, index: match.index })
  }
  return found
}

function one(values) {
  const unique = [...new Set(values.filter(Boolean))]
  return unique.length === 1 ? unique[0] : ''
}

function estimateExpiry(produced, periods) {
  if (!produced || !periods) return ''
  const [count, unit] = periods.split(':')
  const amount = Number(count)
  if (amount < 1 || amount > 999) return ''
  const date = new Date(produced + 'T00:00:00Z')
  if (/天|日/.test(unit)) {
    date.setUTCDate(date.getUTCDate() + amount)
  } else {
    const day = date.getUTCDate()
    date.setUTCDate(1)
    date.setUTCMonth(date.getUTCMonth() + amount * (unit === '年' ? 12 : 1))
    const last = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0))
    date.setUTCDate(Math.min(day, last.getUTCDate()))
  }
  return date.toISOString().slice(0, 10)
}

function parsePackageLabel(raw) {
  const lines = raw.replace(/[！-～]/g, c => String.fromCharCode(c.charCodeAt(0) - 65248))
    .split(/[\n\r;；|]+/).map(s => s.trim()).filter(Boolean)
  const names = [], guesses = [], expires = [], made = [], periods = [], unknownDates = []
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const previous = lines[i - 1] || ''
    const label = NAME.exec(line)
    if (label) {
      const candidate = (line.slice(label.index + label[0].length).trim() || lines[i + 1] || '')
        .split(META)[0].replace(/[，,。:\s]+$/, '').trim()
      if (candidate.length >= 2 && candidate.length <= 60 && !datesIn(candidate).length) names.push(candidate)
    } else if (FOOD.test(line) && line.length <= 20 && !META.test(line)) {
      guesses.push(line)
    }
    for (const item of datesIn(line)) {
      const prefix = line.slice(0, item.index).trim() || previous
      if (EXPIRY.test(prefix)) expires.push(item.value)
      else if (MADE.test(prefix)) made.push(item.value)
      else unknownDates.push(item.value)
    }
    const duration = /保质期\s*[:：为]?\s*(\d{1,3})\s*(天|日|个月|月|年)/.exec(line + ' ' + (lines[i + 1] || ''))
    if (duration) periods.push(duration[1] + ':' + duration[2])
  }
  const name = one(names) || (!names.length && one(guesses)) || ''
  const labeledDate = one(expires)
  const explicitDate = made.some(date => date > labeledDate) ? '' : labeledDate
  const derived = expires.length ? '' : estimateExpiry(one(made), one(periods))
  const period = one(periods)
  let shelfBand = ''
  if (period) {
    const [count, unit] = period.split(':')
    if (/天|日/.test(unit) && +count >= 1 && +count <= 15) shelfBand = 'short'
    if (unit.includes('月') && +count >= 1 && +count <= 3) shelfBand = 'medium'
    if ((unit.includes('月') && +count === 12) || (unit === '年' && +count === 1)) shelfBand = 'year'
    if (!shelfBand) shelfBand = 'other'
  }
  return { name, shelfBand, expiryDate: explicitDate || derived, derived: Boolean(derived),
    autoSave: Boolean(name && (one(names) || COMMON_NAME.test(name)) && explicitDate &&
      unknownDates.every(date => date === explicitDate || made.includes(date))) }
}

export { parsePackageLabel }

