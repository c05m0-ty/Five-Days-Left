import { atlasFor, type Atlas, type Site, type World } from './map'
import { other, walkGraph, type RoadKind, type Zone } from './roads'
import { col, row, separation } from './land'
import { PREP_DAYS, type Weather } from './world'
import { clamp } from './random'
import { active as installed } from './homestead'
import type { Game } from './state'

export type Strategy = 'fast' | 'quiet' | 'short' | 'easy' | 'bypass' | 'via'
export interface Way {
  strategy: Strategy
  bike: boolean
  via?: number
  carrier?: 'cart' | 'trike'
}
export interface Journey {
  way: Way
  nodes: number[]
  edges: number[]
  meters: number
  time: number
  energy: number
  exposure: number
  noise: number
  bridges: number
  push: number
  zones: number[]
  surface: Record<RoadKind, number>
}
export const strategyNames: Record<Strategy, string> = {
  fast: '用时最短',
  quiet: '低暴露',
  short: '路程最短',
  easy: '节省体力',
  bypass: '备选绕行',
  via: '自定途经',
}
export const zoneNames = {
  traffic: ['车流密集', '废车堵路'],
  debris: ['路面施工', '瓦砾堆积'],
  crowd: ['人群聚集', '尸群游荡'],
}
export const zoneTitle = (z: Zone, day: number) => zoneNames[z.type][day >= PREP_DAYS ? 1 : 0]
export const activeZone = (z: Zone, day: number) => (z.phase + day) % 3 !== 0
export const energyCost = (g: Game, base: number) => Math.ceil(base * (g.hero.perk === 'runner' ? 0.7 : 1))
export const fmtMeters = (m: number) => (m < 1000 ? m + ' 米' : (m / 1000).toFixed(2) + ' 千米')

// Relative time, effort and exposure per metre. An expedition reserves both directions once.
// On stairs, trails and narrow plank bridges a cyclist must walk the bike.
const surfaces: Record<RoadKind, [number, number, number]> = {
  main: [0.83, 0.88, 1.85],
  street: [0.97, 0.95, 0.98],
  track: [1.14, 1.17, 0.56],
  path: [1.33, 1.4, 0.22],
  bridge: [0.92, 0.93, 2.35],
  plank: [1.46, 1.47, 0.58],
}
type RoadOptions = { carrier?: Way['carrier']; cleared?: boolean; flat?: boolean; gps?: boolean; transfer?: boolean }
type Tree = ReturnType<typeof walkGraph>
function makeRoutes(atlas: Atlas, day: number, weather: Weather, bike: boolean, mods: RoadOptions) {
  const cart = mods.carrier === 'cart',
    trike = mods.carrier === 'trike'
  const crisis = day >= PREP_DAYS
  const home = atlas.sites[0].gate
  const edges = atlas.roads.map((e) => {
    const [speed, effort, heat] = surfaces[e.kind]
    const rough = e.kind === 'path' || e.kind === 'track' || e.kind === 'plank'
    const wet = weather === 'rain' && rough
    const push = bike && (e.kind === 'path' || e.kind === 'plank')
    const riding = bike && !push
    const zone = atlas.zones[e.zone]
    const active = zone && activeZone(zone, day) && !(mods.cleared && zone.type === 'debris')
    const delay = active ? (zone.type === 'traffic' ? 1.85 : zone.type === 'debris' ? 1.28 : 0.65) : 0
    const crowded = active ? (zone.type === 'crowd' ? 5.2 : zone.type === 'traffic' ? 2.7 : 0.72) : 0
    const narrow = e.kind === 'path' || e.kind === 'plank'
    const factor = cart
      ? narrow || wet
        ? 1.31
        : 1.08
      : trike
        ? narrow
          ? mods.transfer
            ? 1.8
            : 12
          : wet
            ? 1.05
            : 0.43
        : riding && mods.flat
          ? 1.65
          : 1
    const time =
      factor *
      e.meters *
      (speed * (riding ? (rough ? 0.72 : 0.5) : push ? 1.26 : 1) * (wet ? 1.33 : 1) + delay * (crisis ? 1.13 : 1))
    const energy =
      (trike ? (narrow ? 1.45 : 0.55) : cart ? 1.06 : 1) *
      e.meters *
      (effort * (riding ? 0.68 : push ? 1.3 : 1) * (wet ? 1.28 : 1) + (active && zone.type === 'debris' ? 0.92 : 0))
    const danger = e.meters * (heat * (1 - e.cover * 0.73) + crowded) * (riding ? 0.87 : 1)
    return { time, energy, danger, push, zone: active ? e.zone : -1 }
  })
  const fast = walkGraph(atlas, home, (e) => edges[e.id].time)
  const quiet = walkGraph(atlas, home, (e) => edges[e.id].danger + edges[e.id].time * 0.22)
  const easy = walkGraph(atlas, home, (e) => edges[e.id].energy)
  const short = walkGraph(atlas, home, (e) => e.meters)
  function trace(tree: Tree, goal: number, source = home) {
    const path: number[] = []
    for (let i = goal; i !== source; ) {
      const id = tree.back[i]
      if (id < 0) throw new Error('地点与路网断开')
      path.push(id)
      i = other(atlas.roads[id], i)
    }
    return path.reverse()
  }
  function describe(path: number[], strategy: Strategy, via?: number): Journey {
    let meters = 0,
      time = 0,
      energy = 0,
      danger = 0,
      bridges = 0,
      push = 0,
      ridden = 0
    const nodes = [home],
      zones = new Set<number>()
    const surface: Journey['surface'] = { main: 0, street: 0, track: 0, path: 0, bridge: 0, plank: 0 }
    for (const id of path) {
      const edge = atlas.roads[id],
        cost = edges[id]
      nodes.push(other(edge, nodes[nodes.length - 1]))
      meters += edge.meters
      time += cost.time
      energy += cost.energy
      danger += cost.danger
      surface[edge.kind] += edge.meters
      if (edge.kind === 'bridge' || edge.kind === 'plank') bridges++
      if (cost.push) push += edge.meters
      else if (bike) ridden += edge.meters
      if (cost.zone >= 0) zones.add(cost.zone)
    }
    return {
      way: { strategy, bike, ...(via == null ? {} : { via }), ...(mods.carrier ? { carrier: mods.carrier } : {}) },
      nodes,
      edges: path,
      meters,
      time: Math.ceil(10 + (time / 34) * (mods.gps ? 0.89 : 1)),
      energy: Math.ceil(2 + energy / 225),
      exposure: clamp(Math.round(danger / 101) - 7, -7, 38),
      noise: trike ? 7 : cart ? 1 : ridden ? Math.min(6, Math.ceil(ridden / 690)) : 0,
      bridges,
      push,
      zones: [...zones],
      surface,
    }
  }
  const variants = new Map<number, Journey[]>()
  function options(goal: number) {
    const cached = variants.get(goal)
    if (cached) return cached
    const main = describe(trace(fast, goal), 'fast')
    const choices = [main]
    if (goal !== home) {
      const base = new Set(main.edges)
      const preference: [Tree, Strategy][] = crisis
        ? [
            [quiet, 'quiet'],
            [easy, 'easy'],
            [short, 'short'],
          ]
        : [
            [easy, 'easy'],
            [short, 'short'],
            [quiet, 'quiet'],
          ]
      const offer = (candidate: Journey) => {
        if (
          !choices.some(
            (c) => c.edges.length === candidate.edges.length && c.edges.every((v, i) => candidate.edges[i] === v)
          )
        )
          choices.push(candidate)
      }
      for (const [tree, strategy] of preference) {
        const way = describe(trace(tree, goal), strategy)
        if (strategy === 'quiet' && way.exposure >= main.exposure) continue
        if (strategy === 'easy' && way.energy >= main.energy) continue
        if (strategy === 'short' && way.meters >= main.meters) continue
        offer(way)
      }
      if (choices.length < 3) {
        const detour = walkGraph(
          atlas,
          home,
          (e) => edges[e.id].time * (base.has(e.id) ? 3.8 : 1) + edges[e.id].danger * 0.25,
          goal
        )
        offer(describe(trace(detour, goal), 'bypass'))
      }
    }
    variants.set(goal, choices)
    return choices
  }
  const viaCache = new Map<string, Journey>()
  function via(goal: number, through: number) {
    const key = goal + '-' + through
    const cached = viaCache.get(key)
    if (cached) return cached
    const onward = walkGraph(atlas, through, (e) => edges[e.id].time, goal)
    const journey = describe([...trace(fast, through), ...trace(onward, goal, through)], 'via', through)
    if (viaCache.size >= 12) viaCache.clear()
    viaCache.set(key, journey)
    return journey
  }
  return { options, via }
}
const cache = new WeakMap<Atlas, Map<string, ReturnType<typeof makeRoutes>>>()
export function routesFor(w: World, day: number, weather: Weather, bike = false, mods: RoadOptions = {}) {
  const atlas = atlasFor(w)
  const key = day + '-' + weather + '-' + bike + '-' + JSON.stringify(mods)
  let previous = cache.get(atlas)
  if (!previous) {
    previous = new Map()
    cache.set(atlas, previous)
  }
  let routes = previous.get(key)
  if (!routes) {
    routes = makeRoutes(atlas, day, weather, bike, mods)
    if (previous.size >= 4) previous.delete(previous.keys().next().value!)
    previous.set(key, routes)
  }
  return routes
}
export function routeMenu(g: Game, site: Site, way?: Way) {
  const b = g.home
  const preferred = way ? way.carrier : b.haul
  const carrier =
    preferred === 'trike' && installed(g, 'T06') && b.trike > 0
      ? 'trike'
      : preferred === 'cart' && g.inventory.T01
        ? 'cart'
        : undefined
  const bike = !carrier && !!g.inventory.bike && b.tire > 0 && (way?.bike ?? true)
  return routesFor(g.world, g.day, g.weather, bike, {
    carrier,
    cleared: b.cleared,
    flat: b.tire <= 2,
    gps: b.navigation > 0 && b.visited.includes(site.id),
    transfer: !!g.inventory.T01,
  })
}
export function journeyFor(g: Game, site: Site, way?: Way) {
  if (g.visit?.place === site.id) way = g.visit.way
  const routes = routeMenu(g, site, way)
  if (
    way?.strategy === 'via' &&
    way.via != null &&
    Number.isInteger(way.via) &&
    atlasFor(g.world).links[way.via]?.length
  )
    return routes.via(site.gate, way.via)
  const choices = routes.options(site.gate)
  return choices.find((p) => p.way.strategy === way?.strategy) || choices[0]
}
export function nearestRoad(atlas: Atlas, x: number, y: number) {
  let best = Infinity,
    nearest = -1
  for (const node of atlas.nodes) {
    const d = (col(node) + 0.5 - x) ** 2 + (row(node) + 0.5 - y) ** 2
    if (d < best) {
      best = d
      nearest = node
    }
  }
  return nearest
}
export const routeNote = (p: Journey) =>
  (p.way.carrier === 'trike' ? '三轮车' : p.way.carrier === 'cart' ? '搬运车' : p.way.bike ? '骑行' : '步行') +
  ' · ' +
  strategyNames[p.way.strategy] +
  ' · 单程 ' +
  fmtMeters(p.meters)
export function keyZone(atlas: Atlas, journey: Journey, day: number) {
  return [...new Set(journey.zones.map((i) => zoneTitle(atlas.zones[i], day)))].join('、') || '沿途畅通'
}
export function hasAlternative(paths: Journey[]) {
  const visited = new Set(paths[0].edges)
  return paths
    .slice(1)
    .some(
      (p) =>
        p.edges.some((id) => !visited.has(id)) && p.nodes.some((i) => paths[0].nodes.every((v) => separation(i, v) > 1))
    )
}
