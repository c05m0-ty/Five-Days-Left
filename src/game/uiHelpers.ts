import { equipped } from './combat'
import { condition, shelfLife } from './homestead'
import { items, type ItemId } from './items'
import { bestBefore } from './nutrition'
import { dayText } from './rules'
import type { Game } from './state'
import { PREP_DAYS } from './world'

export interface DeliveryInfo {
  text: string
  lost: boolean
  arrival: number
}

/** UI-05: Unified delivery time wording across shop, cart, and orders. */
export function orderArrivalLabel(arrival: number): DeliveryInfo {
  if (arrival >= PREP_DAYS) {
    return { text: '爆发后到达，会遗失', lost: true, arrival }
  }
  return { text: dayText(arrival) + '送达', lost: false, arrival }
}

export function deliveryLabel(day: number, wait: number): DeliveryInfo {
  return orderArrivalLabel(day + wait)
}

export interface StatGainDetail {
  nominal: number
  actual: number
  current: number
  max: number
  full: boolean
}

export interface RestGainSummary {
  stamina: StatGainDetail
  mind: StatGainDetail
}

/** UI-04: Compute nominal vs actual capped recovery for resting. */
export function restActualGain(g: Game, gain: { stamina: number; mind: number }): RestGainSummary {
  const maxStamina = g.nutrition.maxStamina
  const maxMind = g.nutrition.maxMind
  const actualStamina = Math.max(0, Math.min(maxStamina, g.hero.stamina + gain.stamina) - g.hero.stamina)
  const actualMind = Math.max(0, Math.min(maxMind, g.hero.mind + gain.mind) - g.hero.mind)
  return {
    stamina: {
      nominal: gain.stamina,
      actual: actualStamina,
      current: g.hero.stamina,
      max: maxStamina,
      full: g.hero.stamina >= maxStamina,
    },
    mind: {
      nominal: gain.mind,
      actual: actualMind,
      current: g.hero.mind,
      max: maxMind,
      full: g.hero.mind >= maxMind,
    },
  }
}

export interface ItemStatusMeta {
  minDays: number | null
  expiring: boolean
  opened: boolean
  openedAmount: number
  durability: number | null
  lowDurability: boolean
  equippedSlot: 'suit' | 'bag' | null
  badgeText: string | null
  badgeTone: 'danger' | 'warn' | 'good' | 'info' | null
  warningBanner: string | null
}

/** UI-10 & 4A-G: Compute corner badge and top tooltip warning for any item in inventory. */
export function itemStatusMeta(g: Game, id: ItemId): ItemStatusMeta {
  const item = items[id]
  const life = shelfLife(id)
  const openedState = g.nutrition.open[id]
  const opened = !!openedState && openedState.amount > 0
  const openedAmount = openedState ? openedState.amount : 0
  const minDays = life ? bestBefore(g, id) : null
  const expiring = minDays !== null && minDays <= 2
  const hasDurability = !!(item.power || item.armor || item.slots)
  const durability = hasDurability ? condition(g, id) : null
  const lowDurability = durability !== null && durability < 40
  const equippedSlot = equipped(g, 'suit') === id ? 'suit' : equipped(g, 'bag') === id ? 'bag' : null

  let badgeText: string | null = null
  let badgeTone: ItemStatusMeta['badgeTone'] = null
  let warningBanner: string | null = null

  if (expiring && minDays !== null) {
    badgeText = minDays <= 1 ? '临期 1天' : `临期 ${minDays}天`
    badgeTone = 'danger'
    warningBanner =
      minDays <= 1
        ? `临期预警：最早仅剩 ${minDays} 天保质期，建议优先食用或冷藏`
        : `临期提醒：最早剩余 ${minDays} 天保质期`
  } else if (lowDurability && durability !== null) {
    badgeText = durability === 0 ? '已损坏' : `耐久 ${durability}%`
    badgeTone = 'danger'
    warningBanner = durability === 0 ? '装备已损坏，需更换备用或前往工坊修复' : `耐久偏低（${durability}%），建议尽快检修`
  } else if (opened) {
    badgeText = '已开封'
    badgeTone = 'warn'
    warningBanner = `已开封（余 ${openedAmount} 份）${minDays !== null ? ` · 剩余 ${minDays} 天` : ''}`
  } else if (equippedSlot) {
    badgeText = '已装备'
    badgeTone = 'good'
  } else if (minDays !== null && minDays <= 5) {
    badgeText = `剩${minDays}天`
    badgeTone = 'info'
  }

  return {
    minDays,
    expiring,
    opened,
    openedAmount,
    durability,
    lowDurability,
    equippedSlot,
    badgeText,
    badgeTone,
    warningBanner,
  }
}

export interface PerishableEntry<T extends { days: number[] }> {
  entry: T
  minDays: number
}

/** UI-10: Sort kitchen perishables ascending by minimum remaining days. */
export function sortPerishables<T extends { days: number[] }>(list: T[]): PerishableEntry<T>[] {
  return list
    .map((entry) => ({
      entry,
      minDays: entry.days.length ? Math.min(...entry.days) : 999,
    }))
    .sort((a, b) => a.minDays - b.minDays)
}

export interface WarehouseTierInfo {
  level: 1 | 2 | 3
  title: string
  subtitle: string
  theme: 'tier-1' | 'tier-2' | 'tier-3'
}

/** 4A-G: Visual warehouse tier presentation (ready for 4B capacity rules without changing gameplay). */
export function warehouseTier(g: Game): WarehouseTierInfo {
  const builtCount = g.built.length
  const hasGarage = g.home.garage
  if (builtCount >= 6 || (hasGarage && builtCount >= 4)) {
    return {
      level: 3,
      title: 'Lv.3 战术物资仓',
      subtitle: '多区整备架 · 分类清晰',
      theme: 'tier-3',
    }
  }
  if (builtCount >= 2 || hasGarage) {
    return {
      level: 2,
      title: 'Lv.2 加固储物架',
      subtitle: '承重货架 · 便于检索',
      theme: 'tier-2',
    }
  }
  return {
    level: 1,
    title: 'Lv.1 基础储物架',
    subtitle: '家用层架 · 常规收纳',
    theme: 'tier-1',
  }
}

export interface RichFeedback {
  isRich: boolean
  kind: 'loot' | 'trade' | 'build' | 'stat' | 'warn' | 'info'
  tags: string[]
  durationMs: number
}

/** UI-06: Classify key outcome notices into richer icon-equipped feedback cards with longer duration. */
export function classifyFeedback(text: string, tone: 'good' | 'bad' | 'info' | 'gold', speed = 1): RichFeedback {
  const isBuild = /建成|加固|修缮|保养|修复|安装/.test(text)
  const isTrade = /下单|已入库|买下|采购|讲价|送达|到货|花去|省下/.test(text)
  const isLoot = /带回|找到|搜到|装入|收获|翻出|拾取/.test(text)
  const isStat = /[+＋−-]\d+|防御|健康|体力|精神|感染/.test(text)
  const isRich = tone !== 'info' || isBuild || isTrade || isLoot || isStat

  const kind: RichFeedback['kind'] =
    tone === 'bad'
      ? 'warn'
      : isBuild
        ? 'build'
        : isTrade
          ? 'trade'
          : isLoot
            ? 'loot'
            : isStat
              ? 'stat'
              : 'info'

  const tags: string[] = []
  const matches = text.match(/(?:防御|健康|体力|精神|护甲|噪声)\s*[+＋−-]\d+|[^\s，。；：、]+×\d+/g)
  if (matches) {
    for (const m of matches) {
      if (!tags.includes(m) && tags.length < 4) tags.push(m)
    }
  }

  const baseMs = isRich ? 4800 : 3000
  const speedBonus = isRich && speed > 1 ? 1400 : 0
  return { isRich, kind, tags, durationMs: baseMs + speedBonus }
}
