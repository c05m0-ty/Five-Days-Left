import type { Game } from './state'
import type { Hero } from './world'

export const fields = ['hp', 'stamina', 'mind', 'guard'] as const
export const statLabels = { hp: '健康', stamina: '体力', mind: '精神', guard: '防御' }
export type Vitals = Record<(typeof fields)[number], number>
export function vitals({ hero, guard }: { hero: Hero; guard: number }): Vitals {
  return { hp: hero.hp, stamina: hero.stamina, mind: hero.mind, guard }
}
export type ChangeLog = { start: Vitals; dusk: Vitals; night: Vitals; final: Vitals }
export const initialChange = (g: Game): ChangeLog => ({
  start: { ...g.dayStart },
  dusk: vitals(g),
  night: vitals(g),
  final: vitals(g),
})
// A fictional summer calendar. UTC keeps dates independent of daylight saving.
export function calendar(day: number) {
  const date = new Date(Date.UTC(2026, 5, 4 + day))
  return date.getUTCMonth() + 1 + ' 月 ' + date.getUTCDate() + ' 日'
}
