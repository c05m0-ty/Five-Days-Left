import { yuan } from './currency'
import { deviceRoom, currentArea, areasFor, matchingStock, onsite } from './areas'
import { devices, isDevice } from './devices'
import { cargo, cargoSummary, travelBlock } from './transport'
import { Random, clamp } from './random'
import { regions, difficulties, PREP_DAYS, type PlaceId, type Site } from './world'
import {
  armorIds,
  packIds,
  merge,
  items,
  entries,
  put,
  bagSize,
  type ClueId,
  type ItemId,
  type Category,
  type Inventory,
} from './items'
import type { Game, Shop, Store } from './state'
import { journeyFor, energyCost, type Way } from './navigation'

export const localShops = ['market', 'hardware', 'hospital'] as const
export const isShop = (p: PlaceId): p is Exclude<Shop, 'online'> => localShops.some((k) => k === p)
export function shopName(g: Game, id: Shop) {
  return g.world.sites.find((p) => p.id === id)?.name || '网上商城'
}

const coreProducts: Record<Shop, ItemId[]> = {
  online: ['cookies', 'bottle', 'bandage', 'nails', 'wood', 'bat'],
  market: [
    'bread',
    'rice',
    'noodles',
    'jug',
    'bottle',
    'coffee',
    'bandage',
    'pan',
    'seeds',
    'potato',
    'grain',
    'liners',
  ],
  hardware: [
    'nails',
    'wood',
    'tape',
    'wire',
    'iron',
    'brick',
    'bat',
    'wrench',
    'bucket',
    'filter',
    'battery',
    'fuel',
    'parts',
    'pipe',
    'cement',
    'cable',
    'rope',
    'cloth',
  ],
  hospital: ['bandage', 'plaster', 'vitamin', 'iodine', 'alcohol'],
}
const kinds: Record<Shop, Category[]> = {
  market: ['food', 'water', 'life', 'tool', 'med', 'arms'],
  hardware: ['material', 'arms', 'tool', 'life'],
  hospital: ['med', 'water', 'life'],
  online: ['food', 'water', 'med', 'arms', 'material', 'tool', 'life', 'armor', 'pack'],
}
function supplyFactor(g: Game, cat: Category) {
  const { region, difficulty } = g.config
  const district =
    region === 'city'
      ? 1.3
      : region === 'suburb'
        ? 1
        : cat === 'food'
          ? 1.65
          : cat === 'water'
            ? 1.25
            : cat === 'med' || cat === 'tool'
              ? 0.58
              : 0.9
  return district * difficulties[difficulty].supply
}

export function rollShop(g: Game, id: Shop, r: Random): Store {
  const { region, difficulty } = g.config
  const rural = region === 'rural'
  const online = id === 'online'
  const info = regions[region]
  const selection = coreProducts[id].filter((k) => g.pool.includes(k))
  const size = { market: rural ? 20 : 24, online: 13, hardware: rural ? 16 : 19, hospital: rural ? 5 : 10 }[id]
  const target = Math.round(size * (difficulty === 'hard' ? 0.86 : 1) * (region === 'city' ? 1.14 : 1))
  const pool = r.shuffle(
    g.pool.filter((k) => {
      if (isDevice(k) || items[k].rare || items[k].armor || items[k].slots || k === 'antibiotics') return false
      const item = items[k]
      if (selection.includes(k) || !kinds[id].includes(item.cat)) return false
      if (item.tech && !online && !r.chance(info.tech)) return false
      if (id === 'hardware' && item.cat === 'life' && !['bell', 'candles', 'fuel', 'liners'].includes(k)) return false
      if (
        id === 'market' &&
        ((item.cat === 'arms' && k !== 'pan') ||
          (item.cat === 'med' && !['bandage', 'plaster'].includes(k)) ||
          k === 'fuel')
      )
        return false
      if (online && k === 'fuel') return false
      if (id === 'market' && item.cat === 'tool' && !r.chance(0.45)) return false
      if (id === 'hospital' && item.cat !== 'med' && !['bottle', 'sport', 'blanket', 'milk'].includes(k)) return false
      return true
    })
  )
  // Sample once per item. A low frequency food can still appear without suppressing all beverages.
  const ranked = pool
    .map((k) => ({
      k,
      rank:
        -Math.log(Math.max(1e-10, r.float())) /
        ((items[k].weight || 50) * (id === 'market' && items[k].cat === 'food' ? 1.25 : 1)),
    }))
    .sort((a, b) => a.rank - b.rank)
  pool.splice(0, pool.length, ...ranked.map((x) => x.k))
  if (id === 'hospital') pool.sort((a, b) => Number(items[b].cat === 'med') - Number(items[a].cat === 'med'))
  selection.push(...pool.slice(0, Math.max(0, target - selection.length)))
  // Every tier is guaranteed in its local shop and online. Quotas cover ordinary goods only.
  if (online || id === 'hardware') selection.push(...armorIds.filter((k) => g.pool.includes(k)))
  if (online || id === 'market') selection.push(...packIds.filter((k) => g.pool.includes(k)))
  for (const k of g.pool)
    if (isDevice(k)) {
      const d = devices[k]
      if ((online || id === d.store) && r.chance(d.buy[online ? 'online' : region] / 100)) selection.push(k)
    }
  const sale = r.shuffle(selection).slice(0, Math.ceil(selection.length / 8))
  const offers = selection.map((key) => {
    const item = items[key]
    const discount = sale.includes(key)
    const mod = online ? 0.76 : 1.16
    const local = rural && item.cat === 'food' ? 0.82 : rural && item.tech ? 1.15 : 1
    const price = Math.max(1, Math.round(((item.price * mod * local * r.int(92, 110)) / 100) * (discount ? 0.81 : 1)))
    const max = item.cat === 'food' || item.cat === 'water' || item.cat === 'material' ? 6 : item.cat === 'med' ? 4 : 2
    const count =
      isDevice(key) && devices[key].load > 0
        ? 1
        : Math.max(1, Math.round(r.int(Math.floor(max * 0.55), max) * supplyFactor(g, item.cat)))
    const wait = online ? r.int(info.freight[0], info.freight[1]) : 0
    return { id: key, price, count, wait, sale: discount }
  })
  return { offers, discount: 0, haggled: false }
}

export function unitPrice(g: Game, id: Shop, item: ItemId) {
  const shop = g.shops[id]
  const offer = shop.offers.find((o) => o.id === item)
  const skill = id !== 'online' && g.hero.perk === 'sales' ? 0.9 : 1
  return offer ? yuan(offer.price * (1 - shop.discount / 100) * skill) : 0
}
export function cartTotals(g: Game, id: Shop, cart: Inventory) {
  let price = 0,
    late = 0,
    count = 0,
    saved = 0
  const parcels: Record<number, Inventory> = {}
  for (const [item, n] of entries(cart)) {
    const offer = g.shops[id].offers.find((o) => o.id === item)
    if (!offer) continue
    const each = unitPrice(g, id, item)
    price += each * n
    count += n
    if (offer.wait + g.day >= PREP_DAYS) late += n
    const arrival = g.day + offer.wait
    if (!parcels[arrival]) parcels[arrival] = {}
    put(parcels[arrival], item, n)
    saved += (offer.price - each) * n
  }
  return { price: yuan(price), count, late, saved: yuan(saved), parcels }
}
export function scoutCost(g: Game, site: Site, way?: Way) {
  if (onsite(g, site.id)) return { time: 35, energy: energyCost(g, 8) }
  const journey = journeyFor(g, site, way)
  return { time: journey.time + 35, energy: energyCost(g, journey.energy) + energyCost(g, 8) }
}
export function shoppingCost(g: Game, id: Shop, way?: Way) {
  const site = g.world.sites.find((s) => s.id === id)
  if (!site) return { time: 5, energy: 0 }
  if (onsite(g, site.id)) return { time: 0, energy: 0 }
  const journey = journeyFor(g, site, way)
  return { time: journey.time, energy: energyCost(g, journey.energy) }
}

export function orderCost(g: Game, id: Shop, cart: Inventory, way?: Way, freight = false) {
  const cost = shoppingCost(g, id, way)
  const site = g.world.sites.find((s) => s.id === id)
  if (!site) return { ...cost, fee: 0, stop: '', message: '' }
  const journey = journeyFor(g, site, way)
  // Purchases in the same outing share one return journey. Courier parcels travel separately.
  const earlier = onsite(g, site.id) ? g.visit?.carried || {} : {}
  const combined = { ...earlier }
  merge(combined, cart)
  const baseline = cargo(g, journey, earlier, true)
  const load = cargo(g, journey, combined, true)
  const fee = 75 + cargo(g, journey, cart, true).heavy * 20
  if (freight)
    return {
      time: cost.time + 24,
      energy: cost.energy,
      fee,
      stop: travelBlock(g, journey),
      message: '加急货运，当天入库 · 运费 ¥' + fee + ' · 另计约 19 分钟',
    }
  return {
    time: cost.time + Math.max(0, load.time - baseline.time),
    energy: cost.energy + Math.max(0, load.energy - baseline.energy),
    fee: 0,
    stop: load.stop,
    message: (baseline.count ? '本趟累计 · ' : '') + cargoSummary(g, journey, combined, true),
  }
}

const household: ItemId[] = [
  'bread',
  'bottle',
  'cookies',
  'wood',
  'nails',
  'bandage',
  'book',
  'beans',
  'cloth',
  'tape',
  'rope',
  'bell',
  'coffee',
  'battery',
  'chocolate',
  'towel',
  'tissue',
  'soap',
  'satchel',
  'hoodie',
]
export function searchArea(g: Game, place: PlaceId) {
  const area = currentArea(g, place)
  if (!area) return null
  const pool = matchingStock(g, area)
  return pool.length ? { name: area.title, pool } : null
}
function chooseSupply(r: Random, keys: ItemId[]) {
  const weight = (k: ItemId) => items[k].weight || 60
  let x = r.float() * keys.reduce((s, k) => s + weight(k), 0)
  return keys.find((k) => (x -= weight(k)) <= 0) || keys[0]
}
// Story pieces use a separate draw. Each has at least two sources except
// the doctor's notes. Chances apply to successfully searched rooms only.
export const storySources: Record<ClueId, { sites: PlaceId[]; chance: number }> = {
  manuscript: { sites: ['hospital'], chance: 10 },
  azureCase: { sites: ['hospital', 'office'], chance: 16 },
  sealedAmpoule: { sites: ['hospital', 'school'], chance: 16 },
  crimsonCase: { sites: ['hospital', 'warehouse'], chance: 16 },
}
export const clueRooms: Record<ClueId, Partial<Record<PlaceId, string>>> = {
  manuscript: { hospital: 'staff' },
  azureCase: { hospital: 'storage', office: 'records' },
  sealedAmpoule: { hospital: 'ward', school: 'clinic' },
  crimsonCase: { hospital: 'desk', warehouse: 'packages' },
}
export function cluesHere(g: Game, place: PlaceId, key: string) {
  return (Object.keys(clueRooms) as ClueId[]).filter(
    (id) => g.pool.includes(id) && !g.inventory[id] && clueRooms[id][place] === key
  )
}
export function rollLoot(g: Game, site: Site, amount: number, r: Random, capacity = 99): Inventory {
  const region = g.config.region
  const bag: Inventory = {}
  if (capacity < 1 || amount < 1) return bag
  const area = currentArea(g, site.id)
  const stocks = site.id === 'home' ? household : area?.stock || areasFor(g, site.id).flatMap((a) => a.stock)
  const pool = stocks.filter(
    (id) =>
      g.pool.includes(id) &&
      (!items[id].tech || r.chance(regions[region].tech)) &&
      !(site.id === 'hospital' && region === 'rural' && (id === 'aid' || id === 'medicine'))
  )
  if (!pool.length) pool.push(...stocks.filter((k) => g.pool.includes(k)))
  if (!pool.length) pool.push('bottle')
  const base =
    site.id === 'home'
      ? 1
      : difficulties[g.config.difficulty].supply *
        (region === 'city' ? 1.15 : region === 'rural' && site.id === 'hospital' ? 0.67 : 1) *
        (site.large ? 1.25 : 1)
  const count = clamp(Math.round(amount * base + r.float() - 0.5), 1, capacity)
  if (site.id !== 'home' && g.day >= PREP_DAYS) {
    const clues = (Object.keys(storySources) as ClueId[]).filter(
      (id) =>
        g.pool.includes(id) &&
        !g.inventory[id] &&
        !g.trip?.bag[id] &&
        !g.trip?.ground[id] &&
        storySources[id].sites.includes(site.id) &&
        (!area || clueRooms[id][site.id] === area.key)
    )
    for (const id of clues)
      if (r.chance(storySources[id].chance / 100)) {
        put(bag, id)
        break
      }
    const focus = g.trip?.focus && searchArea(g, site.id)
    if (focus && bagSize(bag) < count) put(bag, chooseSupply(r, focus.pool))
    // Each approved device gets its own roll. If the bag is nearly full,
    // a random order breaks ties without favouring the first catalogue row.
    const found = g.pool.filter(
      (id) =>
        isDevice(id) &&
        devices[id].locations.includes(site.id) &&
        (!area || deviceRoom(site.id, id, region) === area.key) &&
        r.chance(devices[id].find[region] / 100)
    )
    for (const id of r
      .shuffle(found)
      .slice(0, Math.min(capacity - bagSize(bag), Math.max(0, count - bagSize(bag)), Math.max(1, count - 1))))
      put(bag, id)
  }
  const countryFood = pool.filter((id) => items[id].food)
  for (let i = bagSize(bag); i < count; i++) {
    const preferFood = region === 'rural' && countryFood.length && r.chance(0.22)
    put(bag, chooseSupply(r, preferFood ? countryFood : pool))
  }
  return bag
}

/** Use the same location data for the handbook and the actual search. */
export function sourceRooms(g: Game, id: ItemId) {
  if (!g.pool.includes(id)) return []
  return g.world.sites.flatMap((site) => {
    if (site.id === 'home') return []
    const rooms = areasFor(g, site.id).filter((area) => {
      if (isDevice(id))
        return devices[id].locations.includes(site.id) && deviceRoom(site.id, id, g.config.region) === area.key
      if (Object.hasOwn(clueRooms, id)) return clueRooms[id as ClueId][site.id] === area.key
      if (site.id === 'hospital' && g.config.region === 'rural' && ['aid', 'medicine'].includes(id)) return false
      return area.stock.includes(id)
    })
    return rooms.length ? [{ place: site.name, titles: rooms.map((a) => a.title) }] : []
  })
}
