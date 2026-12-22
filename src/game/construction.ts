import { contains, entries, items, projects, put, type ItemId, type PlanId, type Inventory } from './items'
import type { Game } from './state'
export { integrity } from './defense'

// Build outwards from an independently usable first stage in each branch.
// A starting upgrade is already built even when its earlier stage is still empty.
export const branches: { name: string; levels: PlanId[][] }[] = [
  { name: '门窗防线', levels: [['boards'], ['door'], ['barricade']] },
  { name: '院落工程', levels: [['fence'], ['wall']] },
  { name: '安防警戒', levels: [['bell'], ['camera']] },
  { name: '居家休整', levels: [['bed'], ['curtains']] },
  {
    name: '粮食与用水',
    levels: [
      ['filter', 'garden'],
      ['rain', 'stove'],
    ],
  },
  { name: '能源通信', levels: [['generator'], ['solar', 'radio']] },
]
export const requires: Partial<Record<PlanId, PlanId>> = {
  door: 'boards',
  barricade: 'door',
  wall: 'fence',
  camera: 'bell',
  curtains: 'bed',
  rain: 'filter',
  stove: 'garden',
  solar: 'generator',
  radio: 'generator',
}
// Replacements are selected from the common stock *before* the first shopping list is drawn.
// Counts below are per physical unit, not per retail package.
const fallback: Partial<Record<ItemId, Inventory>> = {
  screws: { nails: 2 },
  angle: { nails: 4 },
  hinge: { iron: 1, nails: 8 },
  latch: { iron: 1, wire: 1 },
  foam: { cloth: 1 },
  bracket: { iron: 1 },
  mesh: { cloth: 1 },
  sealant: { tape: 1 },
  elbow: { pipe: 1 },
  timber: { wood: 1 },
  sandbag: { brick: 2 },
}
export function recipe(g: Pick<Game, 'pool'>, id: PlanId) {
  const need: Inventory = {},
    swaps: { from: ItemId; to: Inventory }[] = []
  for (const [k, n] of entries(projects[id].need)) {
    const alt = !g.pool.includes(k) && fallback[k]
    if (!alt) {
      put(need, k, n)
      continue
    }
    const to: Inventory = {}
    for (const [other, q] of entries(alt)) {
      put(need, other, q * n)
      put(to, other, q * n)
    }
    swaps.push({ from: k, to })
  }
  return { need, swaps }
}
export function buildBlock(g: Game, id: PlanId) {
  if (g.built.includes(id)) return '已建成'
  const prior = requires[id]
  if (prior && !g.built.includes(prior)) return '先建成' + projects[prior].name
  const need = recipe(g, id).need
  if (!contains(g.inventory, need))
    return (
      '缺少' +
      entries(need)
        .filter(([k, n]) => (g.inventory[k] || 0) < n)
        .map(([k]) => items[k].name)
        .join('、')
    )
  return ''
}
export const serviceable = (g: Game, id: PlanId) =>
  g.built.includes(id) && !projects[id].guard && !['filter', 'bed'].includes(id)
export function ageStructures(g: Game) {
  for (const id of g.built)
    if (serviceable(g, id)) {
      const exposed = ['solar', 'garden', 'rain'].includes(id)
      const loss = exposed && g.weather === 'rain' ? 2 : 1
      g.structures[id] = Math.max(0, (g.structures[id] ?? 100) - loss)
    }
}
