import { yuan } from './currency'
import { entryBlock, onsite } from './areas'
import { PREP_DAYS, type PlaceId, type Site, type Perk } from './world'
import { journeyFor, energyCost, type Way } from './navigation'
import { travelBlock, recordOuting } from './transport'
import type { Game } from './state'
import type { Random } from './random'
import { items, packSize, type ItemId } from './items'
import { receive } from './homestead'

export type Workplace = Exclude<PlaceId, 'home'>
export interface Shift {
  day: number
  site: Workplace
  pay: number
  gift: ItemId | null
}
interface Vacancy {
  name: string
  pay: number
  time: number
  energy: number
  chance: number
  gifts: ItemId[]
  perk: Perk
  outdoors?: boolean
}
export const vacancies: Record<Workplace, Vacancy> = {
  market: {
    name: '帮摊主理货',
    pay: 152,
    time: 62,
    energy: 13,
    chance: 38,
    gifts: ['bread', 'cookies', 'apple', 'noodles', 'beans'],
    perk: 'sales',
  },
  hardware: {
    name: '仓库搬砖卸货',
    pay: 223,
    time: 77,
    energy: 24,
    chance: 30,
    gifts: ['nails', 'wood', 'tape', 'parts'],
    perk: 'craft',
  },
  hospital: {
    name: '登记物资清单',
    pay: 159,
    time: 72,
    energy: 10,
    chance: 25,
    gifts: ['bandage', 'plaster', 'patch'],
    perk: 'medic',
  },
  housing: {
    name: '替物业派件',
    pay: 161,
    time: 66,
    energy: 16,
    chance: 30,
    gifts: ['bottle', 'liners', 'tape', 'coffee'],
    perk: 'runner',
  },
  park: {
    name: '修剪绿篱',
    pay: 146,
    time: 61,
    energy: 14,
    chance: 35,
    gifts: ['seeds', 'bottle', 'rope'],
    perk: 'craft',
    outdoors: true,
  },
  farm: {
    name: '粮仓装袋',
    pay: 199,
    time: 76,
    energy: 21,
    chance: 44,
    gifts: ['seeds', 'grain', 'potato', 'apple'],
    perk: 'craft',
    outdoors: true,
  },
  school: {
    name: '食堂备餐',
    pay: 155,
    time: 59,
    energy: 13,
    chance: 39,
    gifts: ['bread', 'milk', 'cookies', 'noodles'],
    perk: 'chef',
  },
  office: {
    name: '整理纸质档案',
    pay: 192,
    time: 83,
    energy: 9,
    chance: 23,
    gifts: ['coffee', 'battery', 'book', 'cookies'],
    perk: 'sales',
  },
  woods: {
    name: '林场巡查',
    pay: 185,
    time: 68,
    energy: 17,
    chance: 30,
    gifts: ['wood', 'rope', 'bottle'],
    perk: 'scout',
    outdoors: true,
  },
  cave: {
    name: '景区检票',
    pay: 137,
    time: 54,
    energy: 11,
    chance: 24,
    gifts: ['bottle', 'battery', 'bread'],
    perk: 'night',
  },
  orchard: {
    name: '挑选装箱鲜果',
    pay: 174,
    time: 70,
    energy: 17,
    chance: 48,
    gifts: ['apple', 'seeds', 'bottle'],
    perk: 'chef',
    outdoors: true,
  },
  warehouse: {
    name: '包裹分拣',
    pay: 212,
    time: 76,
    energy: 20,
    chance: 28,
    gifts: ['tape', 'rope', 'wood', 'liners'],
    perk: 'runner',
  },
  garage: {
    name: '汽修间清点零件',
    pay: 186,
    time: 73,
    energy: 15,
    chance: 36,
    gifts: ['parts', 'nails', 'tape', 'battery'],
    perk: 'craft',
  },
  terminal: {
    name: '站台引导',
    pay: 181,
    time: 69,
    energy: 16,
    chance: 30,
    gifts: ['bottle', 'bandage', 'cookies', 'tea'],
    perk: 'night',
    outdoors: true,
  },
}
export const shiftLimit = 2
export const shiftsToday = (g: Game) => g.jobs.filter((row) => row.day === g.day)
export const earned = (g: Game) => g.jobs.reduce((n, row) => n + row.pay, 0)
export const familiarity = (g: Game, place: PlaceId) => g.jobs.filter((row) => row.site === place).length
export const riskDiscount = (g: Game, place: PlaceId) => 2 * familiarity(g, place)
export function jobPlan(g: Game, site: Site, way?: Way) {
  const id = site.id
  if (id === 'home' || g.day >= PREP_DAYS) return null
  const job = vacancies[id]
  const journey = journeyFor(g, site, way)
  const level = familiarity(g, id)
  const worked = shiftsToday(g)
  const factor = g.config.region === 'city' ? 1.18 : g.config.region === 'rural' ? 0.84 : 1
  const experienced = g.hero.perk === job.perk
  const weather = !!job.outdoors && ['rain', 'heat'].includes(g.weather)
  const pay = Math.round(job.pay * factor * (1 + level * 0.08 + (experienced ? 0.1 : 0) + (weather ? 0.1 : 0)))
  const chance = Math.min(85, job.chance + level * 9)
  const gifts = job.gifts.filter((k) => g.pool.includes(k))
  const duration = job.time - level * 3,
    effort = job.energy + (weather ? 3 : 0)
  const time = (onsite(g, id) ? 0 : journey.time) + duration,
    energy = (onsite(g, id) ? 0 : energyCost(g, journey.energy)) + effort
  const block = worked.some((row) => row.site === id)
    ? '今日已做过'
    : worked.length >= shiftLimit
      ? '今日已满两班'
      : entryBlock(g, site) ||
        travelBlock(g, journey) ||
        (time > g.seconds ? '时间不足' : energy > g.hero.stamina ? '体力不足' : '')
  return {
    id,
    job,
    level,
    pay,
    chance: gifts.length ? chance : 0,
    gifts,
    experienced,
    weather,
    journey,
    duration,
    effort,
    time,
    energy,
    block,
  }
}
export function doShift(g: Game, id: PlaceId, r: Random, way?: Way) {
  const site = g.world.sites.find((s) => s.id === id)
  const plan = site && jobPlan(g, site, way)
  if (!plan || plan.block) return { error: plan?.block || '当前没有可接的零工', text: '' }
  const gift = plan.chance && r.chance(plan.chance / 100) ? r.pick(plan.gifts) : null
  g.seconds -= plan.time
  g.hero.stamina -= plan.energy
  g.money = yuan(g.money + plan.pay)
  if (gift) receive(g, { [gift]: packSize(gift) })
  g.jobs.push({ day: g.day, site: plan.id, pay: plan.pay, gift })
  g.home.contact = true
  if (!onsite(g, id)) recordOuting(g, id, plan.journey)
  const text =
    site!.name +
    ' · ' +
    plan.job.name +
    '，入账 ¥' +
    plan.pay +
    '，熟悉度 ' +
    (plan.level + 1) +
    '/5。' +
    (gift ? '雇主赠送' + items[gift].name + ' ×1。' : '')
  return { text, error: '' }
}
