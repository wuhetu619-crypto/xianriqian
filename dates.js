const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000

function formatLocalDate(date = new Date()) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function calendarDayNumber(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return NaN
  }

  const [year, month, day] = value.split('-').map(Number)
  const timestamp = Date.UTC(year, month - 1, day)
  const date = new Date(timestamp)
  if (date.getUTCFullYear() !== year ||
      date.getUTCMonth() !== month - 1 ||
      date.getUTCDate() !== day) {
    return NaN
  }

  return timestamp / MILLISECONDS_PER_DAY
}

function isValidDate(value) {
  return Number.isFinite(calendarDayNumber(value))
}

const SHELF_BANDS = [
  { id: 'short', label: '15天以内', lead: 'threeDays' },
  { id: 'medium', label: '1～3个月', lead: 'week' },
  { id: 'year', label: '12个月', lead: 'month' },
  { id: 'other', label: '其他', lead: '' }
]
const LEAD_OPTIONS = [
  { id: 'threeDays', label: '提前3天' },
  { id: 'week', label: '提前1周' },
  { id: 'month', label: '提前1个月' }
]

function getReminder(expiryDate, shelfBand, otherLead) {
  const band = SHELF_BANDS.find(item => item.id === shelfBand)
  const lead = (band && band.lead) || (shelfBand === 'other' && otherLead)
  const option = LEAD_OPTIONS.find(item => item.id === lead) || LEAD_OPTIONS[0]
  if (!isValidDate(expiryDate)) return { label: option.label, date: '' }
  const date = new Date(calendarDayNumber(expiryDate) * MILLISECONDS_PER_DAY)
  if (option.id === 'month') {
    const day = date.getUTCDate()
    date.setUTCDate(0) // 上个月的最后一天，兼顾闰年和跨年。
    date.setUTCDate(Math.min(day, date.getUTCDate()))
  } else {
    date.setUTCDate(date.getUTCDate() - (option.id === 'week' ? 7 : 3))
  }
  return { label: option.label, date: date.toISOString().slice(0, 10) }
}

function getExpiryStatus(expiryDate, today, reminderDate = getReminder(expiryDate).date) {
  // 用日历日期相减，跨月、跨年和夏令时都按自然日计算。
  const daysRemaining = calendarDayNumber(expiryDate) - calendarDayNumber(today)
  if (daysRemaining < 0) return { id: 'expired', label: '已过期' }
  if (daysRemaining === 0) return { id: 'today', label: '今天到期' }
  if (today >= reminderDate) return { id: 'soon', label: '临期' }
  return { id: 'fresh', label: '未到期' }
}

export { formatLocalDate, isValidDate, getExpiryStatus, getReminder, SHELF_BANDS, LEAD_OPTIONS }
