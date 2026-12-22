import { devices, isDevice } from './devices'
import { property } from './homestead'
import {
  armorIds,
  packIds,
  allItems,
  categories,
  clueIds,
  entries,
  items,
  put,
  type Inventory,
  type ItemId,
  type Category,
} from './items'
import { Random } from './random'
import { type Config, type Hero, difficulties } from './world'

export const quota = (size: number, cat?: Category) =>
  cat === 'armor' || cat === 'pack' ? size : Math.round(size * 0.6)
export const essentials: ItemId[] = [
  'bread',
  'rice',
  'cookies',
  'bottle',
  'jug',
  'bandage',
  'antibiotics',
  'alcohol',
  'pan',
  'bat',
  'wood',
  'nails',
  'tape',
  'iron',
  'brick',
  'wire',
  'cloth',
  'rope',
  'pipe',
  'cement',
  'cable',
  'battery',
  'filter',
  'bucket',
  'seeds',
  'blanket',
  'bell',
  'stove',
  'generator',
  'solar',
  'camera',
  'radio',
  'parts',
  'book',
  'magazine',
  ...armorIds,
  ...packIds,
]
export const jointGroups: ItemId[][] = [
  ['P02', 'P03', 'solar'],
  ['F03', 'F04'],
]
const toolNeeds: Partial<Record<ItemId, ItemId[]>> = {
  P04: ['P02'],
  P06: ['H02'],
  A03: ['A01'],
  F06: ['stove'],
  S06: ['camera', 'generator'],
  T02: ['bike'],
  T03: ['T02'],
  T04: ['bike'],
  T05: ['T04', 'bike'],
}
const crossNeeds: Partial<Record<ItemId, ItemId>> = {
  solar: 'wire',
  stove: 'brick',
  P05: 'fuel',
  F06: 'grain',
  M05: 'rope',
  M06: 'iron',
  H03: 'liners',
  H06: 'cloth',
}
export function eligible(c: Config, id: ItemId) {
  const lot = property(c)
  if (items[id].rare) return c.region === 'city'
  if (id === 'A06') return lot.field
  if (id === 'W04') return lot.well
  if (id === 'W02') return lot.roof
  if (id === 'T06' || id === 'P05' || id === 'fuel') return lot.parking
  if (id === 'A04' || id === 'A05') return lot.outdoor
  return !isDevice(id) || !!(devices[id].buy[c.region] + devices[id].buy.online + devices[id].find[c.region])
}
export function categoryCount(c: Config, category: Category) {
  return allItems.filter((id) => items[id].cat === category && eligible(c, id)).length
}
// Consume the quota with whole dependency closures. A directed prerequisite
// never pulls its optional accessories into the pool.
export function supplyPool(c: Config) {
  const r = new Random(c.seed ^ (c.region === 'city' ? 0x51fc : c.region === 'rural' ? 0xae7f : 0x6759))
  const allowed = allItems.filter((k) => eligible(c, k))
  const reserved: ItemId[] = [...essentials, r.pick(['generator', 'powerbank'] as const)]
  if (c.region === 'rural') reserved.push('potato')
  if (c.region === 'city') reserved.push(...clueIds)
  const set = new Set<ItemId>()
  const order: Category[] = [...(Object.keys(categories) as Category[]).filter((c) => c !== 'tool'), 'tool']
  for (const cat of order) {
    const choices = allowed.filter((id) => items[id].cat === cat)
    const limit = quota(choices.length, cat)
    const chosen = new Set<ItemId>()
    // Decide portable supply once. Accessory count must not multiply the chance
    // of drawing the same expensive upstream unit.
    let portable = cat !== 'tool' || r.chance(c.region === 'rural' ? 0.46 : c.region === 'city' ? 0.72 : 0.6)
    const motor = c.region !== 'city' && set.has('fuel')
    function include(id: ItemId) {
      const group = new Set<ItemId>()
      function acquire(k: ItemId): boolean {
        if (group.has(k) || chosen.has(k)) return true
        if (!choices.includes(k) || (k === 'P01' && !portable)) return false
        const need = crossNeeds[k]
        if (need && !set.has(need)) return false
        group.add(k)
        const linked = jointGroups.find((ids) => ids.includes(k)) || []
        if (![...linked, ...(toolNeeds[k] || [])].every(acquire)) return false
        const preferred = portable ? 'P01' : motor ? 'P05' : null
        if (['T06', 'W05'].includes(k) && !(preferred && acquire(preferred))) return false
        if (k === 'F01' && !chosen.has('P02') && !chosen.has('P05') && !acquire(preferred ?? 'P02')) return false
        if (
          ['F03', 'F04', 'F05'].includes(k) &&
          !chosen.has('P04') &&
          !chosen.has('P05') &&
          !acquire(preferred ?? 'P04')
        )
          return false
        if (k === 'M04' && !set.has('axe') && !set.has('shovel') && !acquire('M02')) return false
        return true
      }
      if (acquire(id) && chosen.size + group.size <= limit) for (const k of group) chosen.add(k)
    }
    for (const k of reserved) if (items[k].cat === cat) include(k)
    const roll = r.shuffle(choices.filter((k) => jointGroups.every((group) => !group.includes(k) || group[0] === k)))
    // Lower rural access to high-tech goods is also reflected in shop and loot odds.
    if (c.region === 'rural' && cat === 'tool') {
      const late = new Set(roll.filter((id) => items[id].tech && r.chance(0.31)))
      roll.sort((a, b) => Number(late.has(a)) - Number(late.has(b)))
    }
    for (const id of roll) if (chosen.size < limit) include(id)
    if (chosen.size < limit && !portable) {
      portable = true
      for (const id of roll) if (chosen.size < limit) include(id)
    }
    if (chosen.size !== limit) throw new Error('物资入池配额冲突 · ' + cat + ' ' + c.region + ' ' + c.seed)
    for (const k of chosen) set.add(k)
  }
  return allItems.filter((id) => set.has(id))
}

export function starterBag(c: Config, hero: Hero, pool: ItemId[]) {
  const r = new Random(c.seed ^ 0x51fa15)
  const rural = c.region === 'rural'
  const scale = difficulties[c.difficulty].supply
  const inventory: Inventory = {
    bottle: Math.max(1, Math.round(r.int(2, 4) * scale)),
    bread: Math.max(1, Math.round((rural ? 4 : 2) * scale)),
    cookies: 1,
    wood: 1,
    nails: 50,
    pan: 1,
    bandage: 1,
  }
  if (rural) put(inventory, 'potato')
  const pick = (ids: ItemId[], fallback: ItemId) => r.pick(ids.filter((id) => pool.includes(id)).concat(fallback))
  if (c.region === 'city') put(inventory, pick(['led', 'powerbank'], 'battery'))
  const occupation: Record<Hero['perk'], ItemId[]> = {
    craft: ['wood', 'nails', 'hammer'],
    sales: ['coffee', 'cookies'],
    medic: ['plaster', 'bandage'],
    runner: ['sport', 'bottle', 'T04'],
    scout: ['battery', 'tape'],
    night: ['led', 'battery'],
    chef: ['bread', 'noodles', 'apple'],
  }
  const candidates = occupation[hero.perk].filter((id) => pool.includes(id))
  const perkItem: ItemId = r.pick(candidates.length ? candidates : ['cookies'])
  put(inventory, perkItem, perkItem === 'nails' ? 12 : 1)
  for (let i = 0; i < Math.round(2 * scale); i++)
    put(inventory, pick(['tape', 'wood', 'coffee', 'chocolate', 'beans', 'rope', 'cloth', 'book', 'liners'], 'bottle'))
  return inventory
}

// Rewards with a missing ordinary item use an available item of the same kind.
// Narrative artefacts have their own search rolls and are never generic rewards.
export function availableGift(pool: ItemId[], offered: Inventory) {
  const actual: Inventory = {}
  for (const [id, count] of entries(offered)) {
    const item = items[id]
    if (item.rare) continue
    const fallback = pool
      .filter((k) => !items[k].rare && !isDevice(k) && k !== 'grain' && items[k].cat === item.cat)
      .sort((a, b) => Math.abs(items[a].price - item.price) - Math.abs(items[b].price - item.price))[0]
    const key = pool.includes(id) ? id : fallback
    if (key) put(actual, key, count)
  }
  return actual
}
