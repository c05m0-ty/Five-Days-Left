import { equipped } from './combat'
import { duration } from './time'
import { devices, isDevice } from './devices'
import { active, condition, wear } from './homestead'
import { items, bagSize, entries, type Inventory, type ItemId } from './items'
import { energyCost, type Journey, type Way } from './navigation'
import type { Game } from './state'
import type { PlaceId } from './world'

export const bulky = (id: ItemId) => (isDevice(id) ? devices[id].load : 0)
export function capacity(g: Game, way: Way | undefined = g.trip?.way) {
  const bag = equipped(g, 'bag'),
    pack = bag && condition(g, bag) > 0 ? items[bag].slots! : 5
  const plus =
    way?.carrier === 'trike'
      ? 11
      : way?.carrier === 'cart'
        ? 4
        : way?.bike && active(g, 'T02')
          ? 1 + (active(g, 'T03') ? 2 : 0)
          : 0
  return pack + plus - (g.home.cold > 0 ? 1 : 0)
}
export function travelBlock(g: Game, p: Journey) {
  return p.way.carrier === 'trike' && (p.surface.path || p.surface.plank) && !g.inventory.T01
    ? '三轮车无法通过窄径或便桥。换路线或带上折叠搬运车。'
    : ''
}
export function cargo(g: Game, p: Journey, goods: Inventory, shopping = false) {
  const { carrier, bike } = p.way
  const truck = carrier === 'trike',
    cart = carrier === 'cart'
  const narrow = p.surface.plank > 0 || p.surface.path > 90
  const mud = g.weather === 'rain' && p.surface.track > 100
  const trail = narrow || mud
  const rack = bike && active(g, 'T02')
  const heavy = entries(goods).reduce((sum, [id, n]) => sum + bulky(id) * n, 0)
  const slots = truck ? (trail ? 2 : 5) : cart ? (trail ? 1 : 3) : rack ? 2 : 1
  const max = capacity(g, p.way) + (shopping ? 7 : 0) - (trail && (truck || cart) ? 3 : 0)
  const count = bagSize(goods)
  const limit = count > max || heavy > slots
  const stop = travelBlock(g, p) || (limit ? '超出载量，请减载、换车或改道' : '')
  const excess = shopping ? Math.max(0, count - 5) : bike ? Math.max(0, count - 5) : 0
  const winch = !!g.inventory.M05 && !!g.inventory.rope
  const load =
    (heavy * (truck ? 1 : cart ? (winch ? 2 : 3) : winch ? 5 : 7) + excess * (truck ? 0.4 : bike ? 1.2 : 1)) *
    (trail ? 1.35 : 1)
  const time = Math.ceil(load * (0.75 + p.meters / 3400))
  const energy = energyCost(g, Math.ceil(load / 2))
  return { heavy, slots, count, max, time, energy, stop, trail }
}
export function cargoSummary(g: Game, p: Journey, goods: Inventory, shopping = false) {
  const c = cargo(g, p, goods, shopping)
  return (
    '货物 ' +
    c.count +
    '/' +
    c.max +
    ' 件 · 大件位 ' +
    c.heavy +
    '/' +
    c.slots +
    (c.time ? ' · 搬运 +' + duration(c.time) + '、体力 ' + c.energy : '') +
    (c.trail && p.way.carrier ? ' · 窄路或泥泞减载' : '')
  )
}
export function recordOuting(g: Game, site: PlaceId, p: Journey) {
  const b = g.home
  b.outings++
  if (!b.visited.includes(site)) b.visited.push(site)
  if (p.way.carrier === 'trike') b.trike = Math.max(0, b.trike - 1)
  if (p.way.bike) {
    if (b.tire > 1) b.tire--
    if (p.zones.length > 0 && (g.day + b.outings + g.config.seed) % 13 === 0) b.tire = 0
    if (g.weather === 'rain' && active(g, 'T03')) wear(g, 'T03', 9)
  }
  if (g.weather === 'rain' && active(g, 'H04') && b.outings >= 2) b.dryMat = false
}

export function packingCost(g: Game, journey: Journey, bag: Inventory, item: ItemId) {
  const start = cargo(g, journey, bag)
  const after = cargo(g, journey, { ...bag, [item]: (bag[item] || 0) + 1 })
  return { time: after.time - start.time, energy: after.energy - start.energy, stop: after.stop }
}
