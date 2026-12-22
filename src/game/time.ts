// Store both countdown and action costs in real seconds at 1×. One day is 16 simulated hours.
export const DAY_SECONDS = 20 * 60
export const GAME_RATE = (16 * 60 * 60) / DAY_SECONDS
export const clockSeconds = (remaining: number) =>
  6 * 3600 + (DAY_SECONDS - Math.max(0, Math.min(DAY_SECONDS, remaining))) * GAME_RATE
const two = (n: number) => String(Math.floor(n)).padStart(2, '0')
export function timeText(remaining: number, showSeconds = false) {
  const t = clockSeconds(remaining)
  return two(t / 3600) + ':' + two((t / 60) % 60) + (showSeconds ? ':' + two(t % 60) : '')
}
export function duration(seconds: number) {
  const t = Math.round(Math.max(0, seconds) * GAME_RATE)
  if (t < 60) return t + '秒'
  const minutes = Math.round(t / 60)
  return (minutes >= 60 ? Math.floor(minutes / 60) + '小时' : '') + (minutes % 60 ? (minutes % 60) + '分' : '')
}
export const weekday = (day: number) => '周' + '四五六日一二三'[day % 7]
export const isWeekday = (day: number) => ![2, 3].includes(day % 7)
