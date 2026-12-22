import { integrity } from './defense'
export { maxGuard } from './defense'
import { surveyed, onsite } from './areas'
import { supply } from './nutrition'
export { mealPlan, rationNeed, supply } from './nutrition'
import { riskDiscount } from './jobs'
import { energyLeft, farmPlan, nightLoads, livingConditions, condition, active } from './homestead'
import { items, projects, units, weaponIds, type ItemId, type PlanId } from './items'
import type { Game, Ration, Route } from './state'
import { clamp } from './random'
import { PREP_DAYS, WATER_RATION, PREP_TIME, SURVIVAL_TIME, RESCUE_NIGHTS, swarmFactor, type Site } from './world'
import { energyCost, journeyFor, type Way } from './navigation'

export const inCrisis = (g: Game) => g.day >= PREP_DAYS
export const dayText = (day: number) =>
  day < PREP_DAYS ? `灾前 ${PREP_DAYS - day} 天` : `灾后第 ${day - PREP_DAYS + 1} 天`
export const timeLimit = (g: Game) => (inCrisis(g) ? SURVIVAL_TIME : PREP_TIME)
export { timeText } from './time'
export const incoming = (g: Game, kind: 'food' | 'water') =>
  g.orders.filter((p) => p.arrival < PREP_DAYS).reduce((n, p) => n + units(p.goods, kind), 0)
export const has = (g: Game, key: PlanId) => g.built.includes(key)
export const powered = (g: Game) => g.day < PREP_DAYS || energyLeft(g) > 0
export const isActive = (g: Game, key: PlanId) =>
  integrity(g, key) > 0 && (!projects[key].powered || (key === 'camera' ? nightLoads(g).camera : nightLoads(g).radio))
export const buildSeconds = (g: Game, time: number) =>
  Math.max(10, Math.round((time - (g.inventory.hammer ? 15 : 0)) * (g.hero.perk === 'craft' ? 0.7 : 1)))
export function workCost(g: Game, plan: PlanId | 'repair', part?: ItemId) {
  const repair = plan === 'repair'
  const base = repair ? 30 : projects[plan].time
  const drill =
    g.home.workMode === 'drill' &&
    g.inventory.M01 &&
    g.home.drill > 0 &&
    condition(g, 'M01') > 0 &&
    (repair ? part === 'wood' : !['wall', 'curtains', 'garden', 'rain'].includes(plan))
  const rivet =
    g.home.workMode === 'rivet' && g.inventory.M06 && g.home.rivets > 0 && (repair ? part === 'iron' : plan === 'door')
  const by = drill ? '电钻' : rivet ? '铆接' : g.inventory.hammer ? '羊角锤' : '手工'
  const time =
    drill || rivet
      ? Math.max(10, Math.round((base - (drill ? 30 : 15)) * (g.hero.perk === 'craft' ? 0.7 : 1)))
      : buildSeconds(g, base)
  return {
    time,
    by,
    energy: repair ? 5 : buildEnergy(plan),
    noise: !inCrisis(g) ? 0 : rivet ? 0 : (repair ? 1 : 2) + (drill ? 3 : 0),
  }
}
export const repairAmounts: Partial<Record<ItemId, number>> = { wood: 15, tape: 9, brick: 18, iron: 29 }
export const buildEnergy = (plan: PlanId) => Math.ceil(projects[plan].time / 8)
export const restLimit = 2
export const restGain = (g: Game) => ({
  stamina: 34 + (has(g, 'bed') && condition(g, 'blanket') > 0 ? 18 : 0),
  mind: 6 + (g.inventory.pillow ? 8 : 0),
  hp: has(g, 'bed') && condition(g, 'blanket') > 0 ? 5 : 0,
})
export const itemHealth = (g: Game, k: ItemId) => Math.round((items[k].hp || 0) * (g.hero.perk === 'medic' ? 1.5 : 1))

export const rationInfo: Record<Ration, { name: string; text: string }> = {
  save: { name: '节省', text: '食物减半向上取整，水少 1。健康 -4、精神 -6。' },
  full: { name: '正常', text: '吃饱喝足时，健康 +3、精神 +2。' },
  feast: { name: '加餐', text: '多吃 1 份食物。足量时健康 +9、精神 +12。' },
}
export function production(g: Game) {
  const { food, water } = farmPlan(g)
  return { food, water }
}
export function readiness(g: Game) {
  const food = supply(g, 'food'),
    water = supply(g, 'water')
  const days = Math.min(Math.floor(food / g.hero.food), Math.floor(water / WATER_RATION))
  const nights = Math.min(7, RESCUE_NIGHTS - g.stats.nights)
  const gain = inCrisis(g) ? production(g) : { food: 0, water: 0 }
  const reserve = Math.min(2, nights)
  const goal = {
    food: Math.max(g.hero.food * reserve, (g.hero.food - gain.food) * nights),
    water: Math.max(WATER_RATION * reserve, (WATER_RATION - gain.water) * nights),
    guard: Math.max(55, Math.round(75 * swarmFactor(g.config))),
  }
  return { food, water, days, nights, goal }
}
export const weapons = (g: Game) =>
  weaponIds.filter((id) => g.inventory[id] && condition(g, id) > 0).sort((a, b) => items[b].power! - items[a].power!)
export function nightThreat(g: Game) {
  const night = Math.max(1, g.day - PREP_DAYS + 1)
  const noise = Math.max(g.noise - (isActive(g, 'curtains') ? 6 : 0), 0) + livingConditions(g).noise
  const wave = night === 3 || night % 10 === 0
  const strength =
    Math.round((6 + Math.floor(night / 16) + (wave ? 6 + Math.floor(night / 25) : 0)) * swarmFactor(g.config)) + noise
  const structural =
    Number(isActive(g, 'boards')) +
    2 * Number(isActive(g, 'door')) +
    2 * Number(isActive(g, 'fence')) +
    2 * Number(isActive(g, 'wall'))
  const passive =
    structural +
    (active(g, 'S03') && nightLoads(g).light ? 3 : 0) +
    (g.hero.perk === 'night' ? 5 : 0) +
    (isActive(g, 'camera') ? 8 : 0) +
    (isActive(g, 'barricade') ? 3 : 0)
  const arm = weapons(g)[0]
  const combat = arm ? Math.floor((items[arm].power || 0) / 4) : 0
  const predicted = Math.max(0, strength - passive - combat)
  return { predicted, passive, combat, wave, noise, low: Math.max(0, predicted - 3), high: predicted + 4 }
}
export const routeInfo: Record<
  Route,
  { name: string; text: string; time: number; stamina: number; risk: number; gain: number; noise: number }
> = {
  sneak: { name: '潜行', text: '轻装慢行，避开尸群', time: 36, stamina: 11, risk: -12, gain: 1, noise: 0 },
  rush: { name: '快搜', text: '迅速搜查常用物资', time: 21, stamina: 14, risk: 0, gain: 2, noise: 2 },
  deep: { name: '强闯', text: '打开封锁区域，收获更多', time: 26, stamina: 20, risk: 16, gain: 3, noise: 5 },
}
export { capacity } from './transport'
export function tripPlan(
  g: Game,
  site: Site,
  route: Route,
  weapon: ItemId | null,
  depth = 0,
  way?: Way,
  focus = g.trip?.focus
) {
  const style = routeInfo[route],
    arm = weapon && items[weapon]
  const travel = journeyFor(g, site, way ?? g.trip?.way)
  const weather = g.weather === 'fog' && !g.inventory.led ? 8 : g.weather === 'rain' ? -6 : 0
  const skill =
    (depth ? 0 : g.home.intel[site.id] || 0) +
    (g.hero.perk === 'scout' ? 9 : 0) +
    (g.inventory.led ? 3 : 0) +
    (g.inventory.drone ? 8 : 0) +
    (isActive(g, 'camera') ? 5 : 0)
  const risk = clamp(
    Math.round(
      (22 + site.danger + Math.min(13, Math.max(0, g.day - PREP_DAYS) * 0.16)) * swarmFactor(g.config) ** 0.74
    ) +
      style.risk +
      weather +
      depth * 11 +
      (depth ? 0 : travel.exposure) -
      (arm?.power || 0) -
      skill -
      riskDiscount(g, site.id) -
      (surveyed(g, site) ? 12 : 0) +
      (g.hero.mind < 30 ? 10 : 0),
    4,
    94
  )
  return {
    risk,
    noise: style.noise + (arm?.noise || 0) + (depth ? 0 : travel.noise),
    time: style.time + (focus ? 22 : 0) + (depth || onsite(g, site.id) ? 0 : travel.time),
    stamina:
      energyCost(g, style.stamina + (focus ? 5 : 0)) + (depth || onsite(g, site.id) ? 0 : energyCost(g, travel.energy)),
    gain: style.gain + (surveyed(g, site) && depth === 0 ? 1 : 0),
  }
}
export const roomLabels: Record<Site['id'], string[]> = {
  woods: ['护林站', '林间营地', '林缘小屋', '木料堆', '巡山亭'],
  cave: ['洞口', '石阶', '勘探营地', '储物箱'],
  orchard: ['果棚', '水井旁', '工具间', '果筐堆', '仓房'],
  garage: ['维修车间', '工具车', '配件柜', '后院'],
  warehouse: ['包裹架', '卸货平台', '分拣线', '备货区', '仓管室', '传达室'],
  terminal: ['候车厅', '行李寄存处', '小卖部', '售票窗口', '长途客车', '休息室', '站台'],
  home: ['储藏间'],
  market: ['冷柜旁', '粮油区', '收银台', '卸货台', '仓库', '杂货架'],
  hardware: ['样品架', '后院', '木工台', '角落的货箱', '老板的工具房'],
  housing: ['储藏室', '二楼厨房', '天台', '地下车库', '客厅'],
  park: ['管理站', '河岸小屋', '饮料摊', '露营地'],
  hospital: ['护士站', '急诊大厅', '药品仓库', '配药室', '值班室'],
  office: ['茶水间', '设备间', '会议室', '开放工位', '机房', '经理室', '前台'],
  farm: ['粮仓', '温室', '农具棚', '菜地', '地窖', '畜棚'],
  school: ['器材室', '食堂', '保健室', '图书馆', '实验室', '宿舍', '小超市'],
}
