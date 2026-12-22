import { items, put, armorIds, packIds, type ItemId } from './items'
import { condition, wear } from './homestead'
import { clamp, type Random } from './random'
import type { Game } from './state'
import type { PlaceId } from './world'

export const infected = {
  drifter: {
    name: '游荡者',
    hp: 28,
    armor: 0,
    hits: [7, 9, 13],
    risk: 18,
    escape: 85,
    color: '#77927a',
    hint: '步履迟缓，第三次扑击最重。',
    drops: ['bottle', 'tissue', 'towel', 'cookies'],
  },
  sprinter: {
    name: '疾行者',
    hp: 24,
    armor: 0,
    hits: [13, 12, 4],
    risk: 26,
    escape: 48,
    color: '#c07649',
    hint: '连续突袭两次后会短暂喘息。',
    drops: ['sport', 'satchel', 'hoodie', 'bottle'],
  },
  worker: {
    name: '工装感染者',
    hp: 42,
    armor: 4,
    hits: [6, 18, 7],
    risk: 22,
    escape: 70,
    color: '#e4ac45',
    hint: '粗厚工作服减伤，留意第二回合。',
    drops: ['parts', 'tape', 'nails', 'coverall'],
  },
  orderly: {
    name: '病区游尸',
    hp: 32,
    armor: 1,
    hits: [8, 10, 9],
    risk: 42,
    escape: 74,
    color: '#81b9bd',
    hint: '伤口暴露时感染风险较高。',
    drops: ['bandage', 'alcohol', 'antibiotics', 'plaster'],
  },
  sentinel: {
    name: '重装游尸',
    hp: 54,
    armor: 6,
    hits: [5, 8, 22],
    risk: 28,
    escape: 64,
    color: '#70809e',
    hint: '防护层厚，蓄力攻击可以穿透部分防护。',
    drops: ['battery', 'helmet', 'denim', 'riotSuit'],
  },
} satisfies Record<
  string,
  {
    name: string
    hp: number
    armor: number
    hits: number[]
    risk: number
    escape: number
    color: string
    hint: string
    drops: ItemId[]
  }
>
export type Enemy = keyof typeof infected
export type Command = 'strike' | 'heavy' | 'guard' | 'flee' | 'bandage'
export type Battle = {
  enemy: Enemy
  hp: number
  round: number
  weapon: ItemId | null
  place: PlaceId
  lines: string[]
  last: Command | null
}
export type Infection = { left: number; clean: boolean; treated: boolean }
export type Loadout = { suit?: ItemId | null; bag?: ItemId | null }
export function equipped(g: Game, slot: keyof Loadout) {
  const pick = g.gear[slot]
  if (pick !== undefined) return pick && g.inventory[pick] ? pick : null
  const options = slot === 'suit' ? armorIds : packIds
  return (
    options.filter((k) => g.inventory[k] && condition(g, k) > 0).sort((a, b) => items[b].level! - items[a].level!)[0] ||
    null
  )
}
export function armorPoints(g: Game, id = equipped(g, 'suit')) {
  return id ? Math.round(((items[id].armor || 0) * condition(g, id)) / 100) : 0
}
export function startBattle(g: Game, r: Random, place: PlaceId, weapon: ItemId | null) {
  const deck: Enemy[] = ['drifter', 'sprinter', 'worker']
  if (['hospital', 'school'].includes(place)) deck.push('orderly', 'orderly')
  if (['office', 'warehouse', 'terminal', 'home'].includes(place)) deck.push('sentinel')
  if (['market', 'housing', 'park'].includes(place)) deck.push('drifter')
  const enemy = r.pick(deck)
  const suit = equipped(g, 'suit')
  if (suit) g.gear.suit = suit
  g.battle = {
    place,
    enemy,
    hp: infected[enemy].hp,
    weapon,
    round: 1,
    last: null,
    lines: [place === 'home' ? '防线被突破，守住屋门！' : '脚步突然逼近，退路被堵住了。'],
  }
}
export const infectionRisk = (g: Game) =>
  clamp(
    10 +
      g.wounds * 12 +
      Math.round((100 - g.hero.stamina) * 0.45) -
      (g.infection?.clean ? 18 : 0) -
      (g.infection?.treated ? 18 : 0),
    3,
    98
  )
export function expose(g: Game, r: Random, risk: number) {
  g.wounds++
  if (g.infection) {
    g.infection.clean = false
    return '伤口再次暴露。'
  }
  if (!r.chance(risk / 100)) return ''
  g.infection = { left: 300, clean: false, treated: false }
  return '出现感染！需完成两项处置。'
}
export function treat(g: Game, id: ItemId) {
  const incident = g.infection
  if (!incident || !g.inventory[id]) return ''
  if (id === 'alcohol' && !incident.clean) incident.clean = true
  else if (id === 'antibiotics' && !incident.treated) incident.treated = true
  else return ''
  put(g.inventory, id, -1)
  if (incident.clean && incident.treated) {
    g.infection = null
    g.wounds = 0
    return '已完成两项处置，感染状态解除。'
  }
  return '已使用' + items[id].name + '。还需' + items[incident.clean ? 'antibiotics' : 'alcohol'].name + '。'
}
export function infectionTick(g: Game, r: Random, seconds: number) {
  if (!g.infection || g.end || seconds <= 0) return ''
  g.infection.left = Math.max(0, g.infection.left - seconds)
  if (g.infection.left > 0) return ''
  const risk = infectionRisk(g)
  g.infection = null
  if (r.chance(risk / 100)) {
    g.end = 'lost'
    g.cause = '感染未能及时控制。第 ' + g.wounds + ' 次受伤后，我也成了窗外游荡的身影。'
    g.event = null
    g.trip = null
    g.visit = null
    g.battle = null
    g.awaitingMeal = false
    return g.cause
  }
  g.wounds = 0
  return '感染危机过去了，我撑了下来。'
}
export function intent(b: Battle) {
  const foe = infected[b.enemy]
  return foe.hits[(b.round - 1) % foe.hits.length]
}
export const costs: Record<Command, number> = { strike: 0, heavy: 8, guard: 0, flee: 0, bandage: 0 }
export function damageRange(g: Game, heavy = false) {
  const b = g.battle!
  const power = b.weapon ? items[b.weapon].power || 0 : 0
  const shield = infected[b.enemy].armor
  const hit = Math.max(2, 6 + power - (heavy ? Math.floor(shield / 2) : shield))
  const base = heavy ? Math.ceil(hit * 1.6) : hit
  return [Math.max(1, base - 2), base + 2]
}
export function damageHero(g: Game, damage: number, r: Random, risk: number) {
  const suit = equipped(g, 'suit')
  const points = armorPoints(g, suit)
  const absorbed = Math.min(points, damage)
  if (suit && absorbed) g.home.wear[suit] = Math.round((100 * (points - absorbed)) / items[suit].armor!)
  const harm = damage - absorbed
  const infection = harm ? expose(g, r, risk) : ''
  g.hero.hp = Math.max(0, g.hero.hp - harm)
  return [absorbed && '护甲 −' + absorbed, harm && '健康 −' + harm, !damage && '挡下攻击', infection]
    .filter(Boolean)
    .join(' · ')
}
export function takeTurn(g: Game, action: Command, r: Random) {
  const b = g.battle!
  const foe = infected[b.enemy]
  if (!Object.hasOwn(costs, action) || g.hero.stamina < costs[action]) return
  const line = (s: string) => {
    b.lines = [...b.lines.slice(-5), s]
  }
  if (action === 'flee') {
    if (b.place === 'home') return
    if (r.chance(foe.escape / 100)) return { retreat: true as const }
    line('去路被堵，撤离失败。')
  } else if (action === 'bandage') {
    if (!g.inventory.bandage || g.hero.hp >= 100) return
    put(g.inventory, 'bandage', -1)
    g.hero.hp = Math.min(100, g.hero.hp + (g.hero.perk === 'medic' ? 18 : 12))
    line('消耗绷带，恢复健康。')
  } else if (action === 'guard') {
    g.hero.stamina = Math.min(g.nutrition.maxStamina, g.hero.stamina + 6)
    line('架势防守，恢复体力。')
  } else {
    const heavy = action === 'heavy'
    const [min, max] = damageRange(g, heavy)
    const hit = r.int(min, max)
    b.hp = Math.max(0, b.hp - hit)
    g.hero.stamina -= costs[action]
    line((heavy ? '蓄力攻击' : '快速攻击') + ' · 造成 ' + hit + ' 点伤害。')
    const k = b.weapon
    if (k) {
      wear(g, k, (items[k].wear || 0) * (heavy ? 2 : 1))
      if (!condition(g, k)) {
        b.weapon = null
        if (g.trip) g.trip.weapon = null
        line(items[k].name + '耐久耗尽，只能空手应战。')
      }
    }
    if (!b.hp) {
      const possible = foe.drops.filter((k) => g.pool.includes(k))
      const drop: ItemId = r.pick(possible.length ? possible : ['bandage'])
      return { drop }
    }
  }
  const reduction = (g.inventory.helmet ? 3 : 0) + (g.inventory.shield ? 5 : 0)
  const incoming = Math.max(1, intent(b) - reduction)
  const impact = action === 'guard' ? Math.floor(incoming * 0.25) : incoming
  line('第 ' + b.round + ' 回合 · ' + damageHero(g, impact, r, foe.risk))
  b.last = action
  b.round++
}
