import { recipe, requires } from './construction'
import { MIN_GUARD } from './campaign'
import { property, purifyRate } from './homestead'
import {
  unpack,
  packSize,
  entries,
  items,
  merge,
  projects,
  put,
  type Inventory,
  type ItemId,
  type PlanId,
} from './items'
import { inCrisis, maxGuard, workCost } from './rules'
import { type Game, type Shop } from './state'
import { PREP_DAYS } from './world'
import { unitPrice } from './economy'

type Line = { title: string; detail: string; plans: PlanId[]; extra: Inventory }
export type Carts = Partial<Record<Shop, Inventory>>

// A feasible first set of projects in this particular run. The three rows share a
// reservation ledger, so one piece of wood is never promised to two projects.
export function prepare(g: Game, carts: Carts = {}) {
  const inventory = { ...g.inventory },
    incoming: Inventory = {},
    draft: Inventory = {}
  const stock: Inventory = {},
    shops = ['hardware', 'market'] as const
  for (const p of g.orders) if (p.arrival < PREP_DAYS) merge(incoming, unpack(p.goods))
  for (const id of shops) {
    for (const offer of g.shops[id].offers) {
      const planned = Math.min(carts[id]?.[offer.id] || 0, offer.count)
      if (planned) put(draft, offer.id, planned * packSize(offer.id))
      if (offer.count) put(stock, offer.id, offer.count * packSize(offer.id))
    }
  }
  const reserve = (bag: Inventory, id: ItemId, qty: number) => {
    const used = Math.min(bag[id] || 0, qty)
    if (used) put(bag, id, -used)
    return qty - used
  }
  const beds = property(g.config).maxBeds
  const target = Math.min(beds, g.hero.food + 1)
  const garden = g.built.includes('garden')
  const purifier = purifyRate(g) > 0
  const planWater: Line = {
    title: '净水',
    plans: purifier ? [] : ['filter'],
    extra: purifier && !g.home.cartridge ? { filter: 1 } : {},
    detail: !purifier
      ? '净水站每晚可净化 4 份原水，建成后还需勘查水源。'
      : !g.home.source
        ? '可在设施管理中勘查水源。'
        : '已找到水源，滤芯余量 ' + g.home.cartridge + ' 份。',
  }
  const planFood: Line = {
    title: '菜园',
    plans: garden ? [] : ['garden'],
    extra: { seeds: Math.max(0, target - g.home.beds.length - Number(!garden)) },
    detail:
      '已种 ' +
      g.home.beds.length +
      ' 块，建议备足 ' +
      target +
      ' 块地的种子。' +
      (beds < g.hero.food ? '面积有限，需要外出补给。' : '扩种后记得浇水和留种。'),
  }
  const lines: Line[] = [planWater, planFood]
  const groups: { line: Line; wait: Inventory; missing: Inventory; reserved: Inventory; time: number }[] = []
  const demands: Inventory = {}
  const lineCost = (line: Line) => {
    const all = { ...line.extra }
    const missing: Inventory = {},
      reserved: Inventory = {},
      wait: Inventory = {}
    let time = 0
    for (const id of line.plans) {
      merge(all, recipe(g, id).need)
      time += workCost(g, id).time
    }
    for (const [id, n] of entries(all)) {
      let left = reserve(inventory, id, n)
      const afterDelivery = reserve(incoming, id, left)
      if (left > afterDelivery) put(wait, id, left - afterDelivery)
      left = reserve(draft, id, afterDelivery)
      if (afterDelivery > left) put(reserved, id, afterDelivery - left)
      if (left) {
        put(missing, id, left)
        put(demands, id, left)
      }
    }
    groups.push({ line, wait, missing, reserved, time })
  }
  for (const line of lines) lineCost(line)
  // Rank candidate defences on total market stock before reserving any cart.
  // Moving material between a draft and the shelf cannot change the suggested branch.
  const priorDemand = { ...demands }
  for (const row of groups) merge(priorDemand, row.reserved)
  const covered = (id: ItemId) => (inventory[id] || 0) + (incoming[id] || 0) - (priorDemand[id] || 0)
  const plans: PlanId[] = []
  const cap = maxGuard(g)
  let expected = cap
  if (expected < MIN_GUARD && !g.built.includes('boards')) {
    plans.push('boards')
    expected += projects.boards.guard
  }
  if (expected < MIN_GUARD) {
    const materials = (key: PlanId) => entries(recipe(g, key).need)
    const scarcity = (key: PlanId) =>
      materials(key).reduce((sum, [id, n]) => {
        const count = Math.max(0, n + plans.reduce((n, k) => n + (recipe(g, k).need[id] || 0), 0) - covered(id))
        return sum + Math.ceil(count / packSize(id)) * items[id].price + Math.max(0, count - (stock[id] || 0)) * 5000
      }, 0)
    const possible = (['door', 'wall', 'fence'] as PlanId[]).filter(
      (k) =>
        !g.built.includes(k) &&
        (!requires[k] || g.built.includes(requires[k]!) || plans.includes(requires[k]!)) &&
        materials(k).every(([id]) => g.pool.includes(id) || covered(id) > 0)
    )
    const key = possible.sort((a, b) => scarcity(a) - scarcity(b))[0]
    if (key) {
      plans.push(key)
      expected += projects[key].guard
    }
  }
  lineCost({
    title: '防御',
    plans,
    extra: {},
    detail:
      '当前 ' +
      g.guard +
      ' / ' +
      cap +
      '。' +
      (plans.length ? '建成后上限 ' + expected + '，预留修缮材料。' : '已有基础防线，注意保留修缮材料。'),
  })
  const baskets = shops.map((shop) => {
    const add: Inventory = {}
    let price = 0
    for (const o of g.shops[shop].offers) {
      const amount = Math.min(Math.ceil((demands[o.id] || 0) / packSize(o.id)), o.count - (carts[shop]?.[o.id] || 0))
      if (amount <= 0) continue
      put(add, o.id, amount)
      put(demands, o.id, -amount * packSize(o.id))
      price += amount * unitPrice(g, shop, o.id)
    }
    return { shop, add, price }
  })
  return { groups, baskets, unavailable: demands }
}
export function addMaterials(g: Game, carts: Carts, shop: Shop): Carts {
  if (inCrisis(g)) return carts
  const target = prepare(g, carts).baskets.find((b) => b.shop === shop)
  if (!target || !entries(target.add).length) return carts
  const updated = { ...carts[shop] }
  merge(updated, target.add)
  return { ...carts, [shop]: updated }
}
