import { projects, type PlanId } from './items'
import { clamp } from './random'
import type { Game } from './state'

// Repair the foundation first and then work outwards. Damage travels the
// other way. Every point belongs to exactly one layer, even across new builds.
const outsideIn: PlanId[] = ['barricade', 'fence', 'wall', 'boards', 'door', 'curtains', 'bell', 'camera']
const foundation = 24
export const maxGuard = (g: Game) => foundation + g.built.reduce((sum, id) => sum + projects[id].guard, 0)

// An older save may contain the pool total but no per-layer history. Seed
// the layers proportionally once. Percentage storage round-trips integer
// points exactly because all individual guard capacities are below 100.
export function guardPercent(g: Game, k: PlanId) {
  if (!g.built.includes(k)) return 0
  const cap = projects[k].guard
  if (!cap || !g.guard) return 0
  if (g.guard >= maxGuard(g)) return 100
  if (g.structures[k] !== undefined) return g.structures[k]!
  return Math.round((Math.round((cap * g.guard) / maxGuard(g)) * 100) / cap)
}
export function changeGuard(g: Game, delta: number) {
  const max = maxGuard(g)
  const target = clamp(g.guard + delta, 0, max)
  const layers = outsideIn.filter((id) => g.built.includes(id))
  const points = layers.map((id) => Math.round((projects[id].guard * guardPercent(g, id)) / 100))
  const used = points.reduce((sum, value) => sum + value, 0)
  // The undifferentiated foundation holds the residual. Clamp also repairs
  // rounding differences on migration or missing history in test snapshots.
  const base = clamp(g.guard - used, 0, foundation)
  let adjust = target - used - base
  if (adjust > 0) adjust -= Math.min(adjust, foundation - base)
  for (let j = 0; j < layers.length; j++) {
    const i = adjust > 0 ? layers.length - 1 - j : j
    const amount = clamp(adjust, -points[i], projects[layers[i]].guard - points[i])
    points[i] += amount
    adjust -= amount
  }
  for (const [index, id] of layers.entries()) g.structures[id] = Math.round((100 * points[index]) / projects[id].guard)
  g.guard = target
}
export function integrity(g: Game, k: PlanId): number {
  if (!g.built.includes(k)) return 0
  if (k === 'curtains') return Math.min(g.home.wear.cloth ?? 100, guardPercent(g, k))
  if (k === 'bed') return g.home.wear.blanket ?? 100
  if (k === 'filter') return clamp(Math.ceil((100 * g.home.cartridge) / 80), 0, 100)
  if (projects[k].guard) return guardPercent(g, k)
  return g.structures[k] ?? 100
}
