import { tenths, clueIds } from './items'
import { atlasFor } from './map'
import { PREP_DAYS, RESCUE_NIGHTS } from './world'
import { rationNeed, mealPlan } from './rules'
import type { Game, Tone } from './state'

export const SPECIAL_NIGHTS = 50
export const STREAK = 7
export const MIN_GUARD = 55
export const MIN_MIND = 65
export const cityStats = { hp: 70, stamina: 45, mind: MIN_MIND, explored: 12 }
export const endings = {
  independent: {
    title: '长久的家 · 自给自足',
    cause: '第七个丰收的早晨，水缸满了，门也很牢靠。我把第一篮多出来的蔬菜放在了邻居门口。',
  },
  serum: {
    title: '黎明计划 · 血清问世',
    cause:
      '医生留下的最后一页终于有了下文。医疗队传回消息，第一批血清已经送往避难所。广播里，越来越多的人报出自己的名字。',
  },
  century: {
    title: '百日生还 · 救援抵达',
    cause: '第一百个清晨，救援车队的喇叭声穿过街区。我提起早就收好的背包，第一次从正门走了出去。',
  },
} as const
export type Ending = keyof typeof endings
export interface Campaign {
  streak: number
  peak: number
  firstSurplus: number
  lastNet: { food: number; water: number }
  retained: number
  sharedWater: number
  traded: boolean
  ending: Ending | null
}
export const newCampaign = (): Campaign => ({
  streak: 0,
  peak: 0,
  firstSurplus: 0,
  lastNet: { food: 0, water: 0 },
  retained: 0,
  sharedWater: 0,
  traded: false,
  ending: null,
})
export const routeGoal = (g: Game) => (g.config.region === 'city' ? 'serum' : 'independent')
export const routeName = (g: Game) => (g.config.region === 'city' ? '黎明计划' : '自给自足')
export const discoveries = (g: Game) => clueIds.filter((id) => !!g.inventory[id])
export const enoughDays = (g: Game) => g.stats.nights >= SPECIAL_NIGHTS
export function readyToFinish(g: Game) {
  if (g.end || !enoughDays(g) || g.hero.hp <= 0 || g.hero.mind < MIN_MIND) return false
  if (routeGoal(g) === 'independent') return g.guard >= MIN_GUARD && g.campaign.streak >= STREAK
  return (
    g.hero.hp >= cityStats.hp &&
    g.hero.stamina >= cityStats.stamina &&
    g.stats.explored >= cityStats.explored &&
    discoveries(g).length === clueIds.length
  )
}
export function finish(g: Game, ending: Ending) {
  g.end = 'won'
  g.campaign.ending = ending
  g.cause = endings[ending].cause
}
type SupplyBudget = Pick<ReturnType<typeof mealPlan>, 'need' | 'gain'>
export function balanceTonight(g: Game, meal: SupplyBudget = mealPlan(g, g.ration, g.dinner)) {
  const full = rationNeed(g, 'full')
  return {
    food: tenths(meal.gain.food - Math.max(full.food, meal.need.food) - g.campaign.retained),
    water: tenths(meal.gain.water - Math.max(full.water, meal.need.water) - g.campaign.sharedWater),
  }
}

export function recordNight(g: Game, meal: SupplyBudget, line: (text: string, tone?: Tone) => void) {
  const c = g.campaign
  c.lastNet = balanceTonight(g, meal)
  if (routeGoal(g) === 'independent') {
    const good = c.lastNet.food > 0 && c.lastNet.water > 0 && g.guard >= MIN_GUARD && g.hero.mind >= MIN_MIND
    if (good) {
      c.streak++
      if (!c.firstSurplus) c.firstSurplus = g.stats.nights
      c.peak = Math.max(c.peak, c.streak)
      line('自给达标 ' + c.streak + ' 夜 · 余粮 +' + c.lastNet.food + '，饮水 +' + c.lastNet.water + '。', 'good')
    } else {
      if (c.streak) line('自给记录中断，检查产出、夜后防御和精神。', 'gold')
      c.streak = 0
    }
  }
  if (g.stats.nights === SPECIAL_NIGHTS) line('已守满五十夜。现在可在「生存目标」完成地区结局。', 'gold')
  if (g.stats.nights >= RESCUE_NIGHTS) finish(g, 'century')
}
// More of the same site becomes accessible each week. The map, familiar routes,
// scouted state and size of a location are unchanged. The house never restocks.
export function newWeek(g: Game, line: (text: string, tone?: Tone) => void) {
  const n = g.day - PREP_DAYS
  if (n <= 0 || n % 7) return
  const base = atlasFor(g.world)
  let count = 0
  for (const s of g.world.sites) {
    if (s.id === 'home') continue
    const limit = base.sites.find((site) => site.id === s.id)!.rooms
    const opened = Math.min(
      limit - s.rooms,
      s.large || s.id === 'hospital' ? 4 : s.id === 'hardware' || s.id === 'market' ? 3 : 2
    )
    if (opened > 0) {
      s.rooms += opened
      count += opened
    }
  }
  if (count) line('街区通道重新开放，附近新发现 ' + count + ' 处可搜索空间。', 'good')
}
