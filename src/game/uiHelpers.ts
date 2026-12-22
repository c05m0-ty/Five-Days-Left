import { equipped } from './combat'
import { isDevice } from './devices'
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

export type Footprint = readonly [w: number, h: number]

const FOOTPRINT_3X2 = new Set<string>(['bike', 'T01', 'T06', 'P05'])
const FOOTPRINT_3X1 = new Set<string>(['bow', 'chainsaw', 'solar'])
const FOOTPRINT_2X3 = new Set<string>(['riotSuit', 'trekPack'])
const FOOTPRINT_2X2 = new Set<string>([
  'aid',
  'medicine',
  'satchel',
  'schoolbag',
  'backpack',
  'hoodie',
  'denim',
  'coverall',
  'motoSuit',
  'rescueSuit',
  'helmet',
  'shield',
  'rice',
  'flour',
  'grain',
  'cereal',
  'potato',
  'jug',
  'carton',
  'pouch',
  'bucket',
  'fuel',
  'brick',
  'cement',
  'iron',
  'wire',
  'cloth',
  'foam',
  'mesh',
  'sandbag',
  'blanket',
  'pillow',
  'puzzle',
  'stove',
  'generator',
  'drone',
  'P01',
  'P02',
  'W01',
  'W03',
  'W06',
  'A04',
  'A05',
  'A06',
  'F01',
  'F02',
  'F05',
  'S06',
  'T03',
  'H01',
  'H03',
  'H04',
])
const FOOTPRINT_1X2 = new Set<string>([
  'bottle',
  'spring',
  'sport',
  'soda',
  'tea',
  'sparkling',
  'blackTea',
  'orangeJuice',
  'sourPlum',
  'freshMilk',
  'appleJuice',
  'milk',
  'coconut',
  'soy',
  'cocoa',
  'dishSoap',
  'shampoo',
  'toothpaste',
  'candles',
  'filter',
  'sealant',
  'led',
  'iodine',
  'alcohol',
  'glucose',
  'W04',
  'S01',
])
const FOOTPRINT_2X1 = new Set<string>([
  'crowbar',
  'bat',
  'axe',
  'wrench',
  'shovel',
  'hammer',
  'mallet',
  'baton',
  'racket',
  'pan',
  'wood',
  'timber',
  'pipe',
  'cable',
  'rope',
  'bracket',
  'bread',
  'cookies',
  'noodles',
  'beef',
  'beans',
  'fish',
  'lunchMeat',
  'tuna',
  'selfRice',
  'jerky',
  'crackers',
  'vermicelli',
  'corn',
  'peanut',
  'banana',
  'book',
  'magazine',
  'journal',
  'headphones',
  'towel',
  'wetWipes',
  'tissue',
  'liners',
  'powerbank',
  'radio',
  'camera',
  'manuscript',
  'P04',
  'W02',
  'W05',
  'A01',
  'F03',
  'F06',
  'S02',
  'S04',
  'S05',
  'M01',
  'M02',
  'M03',
  'M05',
  'M06',
  'T02',
  'T05',
  'H02',
])

/** 4A-G: Physical multi-cell spatial footprint [width, height] inspired by Delta Force / Tarkov.
 *  Ready for 4B data rule hookup without altering 4A gameplay capacity constraints. */
export function getItemFootprint(id: ItemId): Footprint {
  if (FOOTPRINT_3X2.has(id)) return [3, 2]
  if (FOOTPRINT_3X1.has(id)) return [3, 1]
  if (FOOTPRINT_2X3.has(id)) return [2, 3]
  if (FOOTPRINT_2X2.has(id)) return [2, 2]
  if (FOOTPRINT_1X2.has(id)) return [1, 2]
  if (FOOTPRINT_2X1.has(id)) return [2, 1]
  if (isDevice(id)) return [2, 1]
  return [1, 1]
}

export interface PlacedGridItem<T> {
  item: T
  index: number
  x: number
  y: number
  w: number
  h: number
}

export interface PackedGridPage<T> {
  placements: PlacedGridItem<T>[]
  emptyCoords: { x: number; y: number }[]
  lockedCoords: { x: number; y: number }[]
  usedSlots: number
  capacitySlots: number
}

/** 4A-G: Deterministic 2D spatial matrix packer producing gap-free coordinate pages. */
export function packGridPages<T extends { id: ItemId; footprint?: Footprint }>(
  list: T[],
  cols: number,
  rows: number,
  lockedSlots = 0
): { pages: PackedGridPage<T>[]; totalUsedSlots: number } {
  const safeCols = Math.max(2, cols)
  const safeRows = Math.max(2, rows)
  const usableCap = Math.max(1, safeCols * safeRows - Math.max(0, lockedSlots))

  interface WorkingPage {
    occ: boolean[][]
    placements: PlacedGridItem<T>[]
    used: number
  }

  const makePage = (lockCount: number): WorkingPage => {
    const occ = Array.from({ length: safeRows }, () => Array(safeCols).fill(false))
    let remLock = Math.max(0, Math.min(safeCols * safeRows - 1, lockCount))
    for (let y = safeRows - 1; y >= 0 && remLock > 0; y--) {
      for (let x = safeCols - 1; x >= 0 && remLock > 0; x--) {
        occ[y][x] = true
        remLock--
      }
    }
    return { occ, placements: [], used: 0 }
  }

  const canFit = (occ: boolean[][], x: number, y: number, w: number, h: number) => {
    if (x + w > safeCols || y + h > safeRows) return false
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        if (occ[y + dy][x + dx]) return false
      }
    }
    return true
  }

  const mark = (occ: boolean[][], x: number, y: number, w: number, h: number) => {
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        occ[y + dy][x + dx] = true
      }
    }
  }

  const pages: WorkingPage[] = [makePage(lockedSlots)]
  let totalUsedSlots = 0

  list.forEach((entry, index) => {
    const [rawW, rawH] = entry.footprint || getItemFootprint(entry.id)
    let w = Math.min(rawW, safeCols)
    let h = Math.min(rawH, safeRows)
    if (w * h > usableCap) {
      w = 1
      h = 1
    }

    let placed = false
    const tryPlaceOn = (pg: WorkingPage): boolean => {
      for (let y = 0; y <= safeRows - h; y++) {
        for (let x = 0; x <= safeCols - w; x++) {
          if (canFit(pg.occ, x, y, w, h)) {
            mark(pg.occ, x, y, w, h)
            pg.placements.push({ item: entry, index, x, y, w, h })
            pg.used += w * h
            totalUsedSlots += w * h
            return true
          }
        }
      }
      return false
    }

    // Try current last page first (preserves pagination flow while filling 2D gaps cleanly)
    if (tryPlaceOn(pages[pages.length - 1])) {
      placed = true
    }
    if (!placed) {
      const nextPg = makePage(0)
      if (!tryPlaceOn(nextPg)) {
        // Fallback 1x1 if locked geometry prevented fit
        mark(nextPg.occ, 0, 0, 1, 1)
        nextPg.placements.push({ item: entry, index, x: 0, y: 0, w: 1, h: 1 })
        nextPg.used += 1
        totalUsedSlots += 1
      }
      pages.push(nextPg)
    }
  })

  const finalized: PackedGridPage<T>[] = pages.map((pg, pageIdx) => {
    const lockCount = pageIdx === 0 ? Math.max(0, Math.min(safeCols * safeRows - 1, lockedSlots)) : 0
    const lockedSet = new Set<string>()
    let rem = lockCount
    for (let y = safeRows - 1; y >= 0 && rem > 0; y--) {
      for (let x = safeCols - 1; x >= 0 && rem > 0; x--) {
        lockedSet.add(`${x},${y}`)
        rem--
      }
    }
    const occupiedByItems = new Set<string>()
    for (const p of pg.placements) {
      for (let dy = 0; dy < p.h; dy++) {
        for (let dx = 0; dx < p.w; dx++) {
          occupiedByItems.add(`${p.x + dx},${p.y + dy}`)
        }
      }
    }
    const emptyCoords: { x: number; y: number }[] = []
    const lockedCoords: { x: number; y: number }[] = []
    for (let y = 0; y < safeRows; y++) {
      for (let x = 0; x < safeCols; x++) {
        const key = `${x},${y}`
        if (occupiedByItems.has(key)) continue
        if (lockedSet.has(key)) lockedCoords.push({ x, y })
        else emptyCoords.push({ x, y })
      }
    }
    return {
      placements: pg.placements,
      emptyCoords,
      lockedCoords,
      usedSlots: pg.used,
      capacitySlots: safeCols * safeRows - lockCount,
    }
  })

  return { pages: finalized, totalUsedSlots }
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
  code: string
  upgradeHint: string
  cols: number
  rows: number
  theme: 'tier-1' | 'tier-2' | 'tier-3'
}

/** 4A-G: Visual warehouse tier presentation (distinct schematics & matrix grids, ready for 4B capacity rules). */
export function warehouseTier(g: Game): WarehouseTierInfo {
  const builtCount = g.built.length
  const hasGarage = g.home.garage
  if (builtCount >= 6 || (hasGarage && builtCount >= 4)) {
    return {
      level: 3,
      title: 'Lv.3 战备地下物资仓',
      subtitle: '重型钢构防潮分区 · 9×5 战术整备矩阵',
      code: 'VAULT // SEC-LV3',
      upgradeHint: '已达最高整备等级 · 恒温防潮储物层已启用',
      cols: 9,
      rows: 5,
      theme: 'tier-3',
    }
  }
  if (builtCount >= 2 || hasGarage) {
    return {
      level: 2,
      title: 'Lv.2 加固防潮储物间',
      subtitle: '承重金属货架 · 8×5 分区坐标网格',
      code: 'FACILITY // REINFORCED-LV2',
      upgradeHint: `再完成 ${Math.max(1, (hasGarage ? 4 : 6) - builtCount)} 项工程可升级至 Lv.3 战备地下物资仓`,
      cols: 8,
      rows: 5,
      theme: 'tier-2',
    }
  }
  return {
    level: 1,
    title: 'Lv.1 家用应急储物架',
    subtitle: '木质临时层架 · 7×4 基础收纳矩阵',
    code: 'STASH // BASIC-LV1',
    upgradeHint: `再完成 ${Math.max(1, 2 - builtCount)} 项加固工程可升级至 Lv.2 加固防潮储物间`,
    cols: 7,
    rows: 4,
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
