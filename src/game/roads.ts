import { SIZE, W, H, at, row, col, px, py, Wood, inside, separation, type Land } from './land'
import type { Block, Site } from './lots'
import { Random } from './random'

export type RoadKind = 'main' | 'street' | 'track' | 'path' | 'bridge' | 'plank'
export const roadNames: Record<RoadKind, string> = {
  main: '主干道',
  street: '支路',
  track: '土路',
  path: '小径',
  bridge: '公路桥',
  plank: '便桥',
}
export const widths: Record<RoadKind, number> = { main: 13, street: 9, track: 7, path: 4, bridge: 13, plank: 7 }
export interface Edge {
  id: number
  a: number
  b: number
  kind: RoadKind
  meters: number
  zone: number
  cover: number
}
export interface Zone {
  at: number
  type: 'traffic' | 'debris' | 'crowd'
  radius: number
  phase: number
}
export type Network = { roads: Edge[]; links: Edge[][]; nodes: number[]; zones: Zone[] }
export const other = (e: Edge, i: number) => (e.a === i ? e.b : e.a)

// Reused for A* during construction and Dijkstra on the finished, much sparser graph.
export class MinHeap {
  private ids: number[] = []
  private weights: number[] = []
  get length() {
    return this.ids.length
  }
  push(i: number, w: number) {
    const ids = this.ids,
      costs = this.weights
    let at = ids.length
    while (at > 0) {
      const parent = (at - 1) >> 1
      if (costs[parent] <= w) break
      ids[at] = ids[parent]
      costs[at] = costs[parent]
      at = parent
    }
    ids[at] = i
    costs[at] = w
  }
  pop() {
    const ids = this.ids,
      costs = this.weights
    const id = ids[0],
      last = ids.pop()!,
      cost = costs.pop()!
    if (ids.length) {
      let k = 0
      while (2 * k + 1 < ids.length) {
        let j = 2 * k + 1
        if (j + 1 < ids.length && costs[j + 1] < costs[j]) j++
        if (costs[j] >= cost) break
        ids[k] = ids[j]
        costs[k] = costs[j]
        k = j
      }
      ids[k] = last
      costs[k] = cost
    }
    return id
  }
}
const directions = [-W, -1, W, 1, -W - 1, -W + 1, W - 1, W + 1]
const metric = (a: number, b: number) => {
  const dx = Math.abs(col(a) - col(b)),
    dy = Math.abs(row(a) - row(b))
  return Math.max(dx, dy) + 0.4142 * Math.min(dx, dy)
}

export function layRoads(land: Land, sites: Site[], blocks: Block[], r: Random): Network {
  const rural = land.region === 'rural',
    city = land.region === 'city'
  const roads: Edge[] = [],
    links: Edge[][] = Array.from({ length: SIZE }, () => [])
  const nodes: number[] = []
  const bridge = new Int32Array(SIZE).fill(-1)
  const diag = new Int8Array(SIZE)
  const near = new Float32Array(SIZE)
  // Penalise two parallel roads separated by only a verge. This encourages
  // sharing a bottleneck, then separating into genuinely different corridors.
  const verge: { dx: number; dy: number; cost: number }[] = []
  for (let dy = -4; dy <= 4; dy++)
    for (let dx = -4; dx <= 4; dx++) {
      const d = Math.hypot(dx, dy)
      if (d > 0 && d <= 4) verge.push({ dx, dy, cost: (city ? 0.86 : 1) * (4.5 - d) ** 2 * 0.205 })
    }
  const ease = new Float32Array(SIZE)
  const phase = r.float() * 9,
    alt = r.float() * 9
  for (let i = 0; i < SIZE; i++) {
    const x = col(i),
      y = row(i)
    ease[i] =
      0.23 +
      0.14 * Math.sin(x * 0.29 + y * 0.18 + phase) +
      0.08 * Math.cos(y * 0.34 - x * 0.23 + alt) +
      r.float() * 0.06
  }
  function add(a: number, b: number, kind: RoadKind) {
    if (links[a].some((e) => other(e, a) === b)) return
    const meters = Math.round(separation(a, b) * 24)
    const cover = (land.terrain[a] === Wood || land.terrain[b] === Wood ? 0.3 : 0) + (ease[a] + ease[b]) * 0.48
    const e: Edge = { a, b, kind, id: roads.length, meters, cover, zone: -1 }
    roads.push(e)
    for (const i of [a, b]) {
      if (!links[i].length) {
        nodes.push(i)
        const x = col(i),
          y = row(i)
        for (const { dx, dy, cost } of verge)
          if (inside(x + dx, y + dy)) {
            const j = at(x + dx, y + dy)
            if (near[j] < cost) near[j] = cost
          }
      }
      links[i].push(e)
    }
    if (Math.abs(a - b) === W + 1 || Math.abs(a - b) === W - 1) {
      const x = Math.min(col(a), col(b)),
        y = Math.min(row(a), row(b))
      diag[at(x, y)] = Math.abs(a - b) === W + 1 ? 1 : -1
    }
  }
  for (const crossing of land.crossings) {
    const { from, to, foot } = crossing
    bridge[from] = to
    bridge[to] = from
    add(from, to, foot ? 'plank' : 'bridge')
  }
  const dist = new Float64Array(SIZE),
    prev = new Int32Array(SIZE),
    done = new Uint8Array(SIZE)
  function connect(start: number, goal: number, kind: RoadKind, reuse = 0.62) {
    if (start === goal) return
    const foot = kind === 'path' || kind === 'track'
    const heap = new MinHeap()
    dist.fill(Infinity)
    done.fill(0)
    prev.fill(-1)
    dist[start] = 0
    heap.push(start, 0)
    const heuristic = Math.min(0.58, reuse)
    while (heap.length) {
      const i = heap.pop()
      if (done[i]) continue
      if (i === goal) break
      done[i] = 1
      const x = col(i),
        y = row(i)
      const count = bridge[i] === -1 ? 8 : 9
      for (let j = 0; j < count; j++) {
        const next = j === 8 ? bridge[i] : i + directions[j]
        if (next < 0 || next >= SIZE || done[next] || land.blocked[next]) continue
        const dx = col(next) - x,
          dy = row(next) - y
        if (j !== 8 && Math.abs(dx) > 1) continue
        const diagonal = j >= 4 && j < 8
        if (diagonal) {
          if (land.blocked[i + dx] || land.blocked[i + dy * W]) continue
          const d = diag[at(Math.min(x, x + dx), Math.min(y, y + dy))]
          if (d && d !== dx * dy) continue
        }
        let step: number
        if (j === 8) step = metric(i, next) * 1.12
        else {
          const old = links[i].length > 0 && links[i].some((e) => other(e, i) === next)
          const surface = (foot ? 0.98 + ease[next] * 0.55 : 1 + ease[next]) * land.corridor[next]
          const beside = goal === next ? 0 : links[next].length ? 0.15 : near[next] * (reuse > 1.1 ? 1 : 0.42)
          step = (old ? reuse : surface + beside) * (diagonal ? Math.SQRT2 : 1)
          if (prev[i] >= 0 && next - i !== i - prev[i]) {
            const bend = prev[i] === i - dx || prev[i] === i - dy * W ? 0.64 : 1
            step += bend * (kind === 'main' ? 1.46 : foot ? 0.41 : 0.88)
          }
        }
        const v = dist[i] + step
        if (v < dist[next]) {
          dist[next] = v
          prev[next] = i
          heap.push(next, v + heuristic * metric(next, goal))
        }
      }
    }
    if (prev[goal] === -1) throw new Error('没有可铺设的陆路')
    for (let i = goal; i !== start; i = prev[i]) add(prev[i], i, kind)
  }
  // Border roads connect the district to the outside world. Their axes, offsets,
  // through points and density differ between maps.
  function edgeAnchor(axis: number) {
    const x = axis === 0 ? 0 : axis === 2 ? W - 1 : r.int(7, W - 8)
    const y = axis === 1 ? 0 : axis === 3 ? H - 1 : r.int(6, H - 7)
    for (let d = 0; d < Math.max(W, H); d++) {
      for (const sign of [-1, 1]) {
        const a = x + (axis % 2 ? d * sign : 0),
          b = y + (axis % 2 ? 0 : d * sign)
        if (inside(a, b) && !land.blocked[at(a, b)]) return at(a, b)
      }
    }
    return sites[0].gate
  }
  const hubs = sites.filter((s) => ['market', 'hospital', 'terminal', 'school', 'warehouse', 'hardware'].includes(s.id))
  const first = r.int(0, 3)
  const lines = city ? r.int(3, 4) : rural ? 1 : r.int(2, 3)
  for (let line = 0; line < lines; line++) {
    const from = edgeAnchor((first + line) % 4),
      to = edgeAnchor((first + line + 2) % 4)
    const via = rural
      ? [...hubs].sort(
          (a, b) => metric(from, a.gate) + metric(a.gate, to) - metric(from, b.gate) - metric(b.gate, to)
        )[0].gate
      : r.pick(hubs).gate
    if ((rural || r.chance(0.47)) && metric(from, via) + metric(via, to) < metric(from, to) * 1.37) {
      connect(from, via, 'main', 1.1)
      connect(via, to, 'main', rural ? 0.52 : 1.1)
    } else connect(from, to, 'main', 1.21)
  }
  // Prim tree on entrances and bridgeheads guarantees reachability. Then add
  // cross-connections which penalise retracing existing streets to create cycles.
  const anchors = [...new Set([...sites.map((s) => s.gate), ...land.crossings.flatMap((c) => [c.from, c.to])])]
  const tree = anchors.slice(0, 1),
    rest = anchors.slice(1)
  while (rest.length) {
    let from = 0,
      to = 0,
      best = Infinity
    for (const a of tree)
      for (const b of rest) {
        const d = metric(a, b)
        if (d < best) {
          from = a
          to = b
          best = d
        }
      }
    connect(from, to, rural && r.chance(0.78) ? 'track' : 'street', rural ? 0.36 : 0.57)
    tree.push(to)
    rest.splice(rest.indexOf(to), 1)
  }
  if (!rural)
    for (const site of r.shuffle(sites)) {
      const u = site.gate
      const options = anchors.filter((i) => i !== u).sort((a, b) => metric(a, u) - metric(b, u))
      const to = r.pick(options.slice(0, Math.min(5, options.length)))
      connect(u, to, r.chance(0.64) ? 'street' : 'path', 2.28)
      if (links[u].length < 2 || r.chance(city ? 0.64 : 0.26)) connect(u, r.pick(options.slice(1, 6)), 'path', 2.51)
    }
  const connections = city ? 11 : rural ? 0 : 5
  for (let i = 0; i < connections; i++) {
    const a = r.pick(nodes)
    const others = nodes.filter((b) => metric(a, b) > 11 && metric(a, b) < 31)
    if (others.length) connect(a, r.pick(others), r.chance(0.58) ? 'street' : city ? 'path' : 'track', 2.25)
  }
  // Every small residential compound also gets an access lane. Connections
  // deliberately use the nearest road in the main component, never a straight line through a lot.
  function flood() {
    const seen = new Set<number>([sites[0].gate])
    for (const i of seen) for (const e of links[i]) seen.add(other(e, i))
    return seen
  }
  let connected = flood()
  for (const i of nodes.slice())
    if (!connected.has(i)) {
      const target = Array.from(connected).reduce((a, b) => (metric(i, b) < metric(i, a) ? b : a))
      connect(i, target, 'street')
      connected = flood()
    }
  for (const b of r.shuffle(blocks)) {
    const u = b.gate
    if (links[u].length) continue
    let best = Infinity,
      to = nodes[0]
    for (const v of nodes) {
      const d = metric(u, v)
      if (d < best) {
        best = d
        to = v
      }
    }
    connect(u, to, rural ? 'track' : city && best > 4 ? 'street' : 'path')
  }
  // A second pass adds neighbourhood-scale bypasses from home. A street can only
  // cross another street at a real node, and only cross water on a reserved bridge.
  const byHome = sites.slice(1).sort((a, b) => metric(a.gate, sites[0].gate) - metric(b.gate, sites[0].gate))
  if (rural) {
    // A single spine and shared branches for the entire village. Add a small
    // number of paths only where they shorten a long detour or bypass a bottleneck.
    const village = { roads, links, nodes, zones: [] },
      home = sites[0].gate
    const targets = byHome.filter((s) => ['market', 'hardware', 'hospital'].includes(s.id))
    const cap = r.int(3, 5)
    let linksAdded = 0
    for (const site of [...targets, ...byHome.filter((s) => !targets.includes(s)).reverse()]) {
      if (linksAdded >= cap) break
      const { back, D } = walkGraph(village, home, (e) => e.meters)
      const used = new Set<number>()
      for (let i = site.gate; i !== home; ) {
        const edge = roads[back[i]]
        used.add(edge.id)
        i = other(edge, i)
      }
      const penalty = walkGraph(village, home, (e) => e.meters * (used.has(e.id) ? 4 : 1), site.gate)
      if (penalty.D[site.gate] < D[site.gate] * 3.32) continue
      const before = roads.length
      connect(home, site.gate, 'path', 2.78)
      if (roads.length > before) linksAdded++
    }
  } else for (const s of byHome.slice(0, 3)) connect(sites[0].gate, s.gate, 'street', 2.78)
  const zones: Zone[] = []
  const candidates = r.shuffle(
    nodes.filter((i) => links[i].some((e) => e.kind !== 'path') && separation(i, sites[0].gate) > 4)
  )
  for (const i of candidates) {
    if (zones.length >= (rural ? 6 : city ? 15 : 11)) break
    if (zones.some((z) => separation(i, z.at) < 12)) continue
    if (sites.some((s) => separation(i, s.gate) < 2.5)) continue
    if (col(i) < 4 || row(i) < 5 || col(i) > W - 5 || row(i) > H - 6) continue
    const id = zones.length
    zones.push({ at: i, radius: r.int(3, 5), type: r.pick(['traffic', 'debris', 'crowd']), phase: r.int(0, 2) })
    for (const e of roads) if (Math.min(separation(e.a, i), separation(e.b, i)) <= zones[id].radius) e.zone = id
  }
  return { roads, links, nodes, zones }
}

// Rendering follows the exact same cell centres as navigation. Smooth offsets give
// dirt tracks small bends without moving an entrance or changing bridge geometry.
export function location(i: number, land: Land) {
  const x = px(i),
    y = py(i)
  const warp =
    land.border[i] || land.corridor[i] < 1 ? 0 : land.region === 'rural' ? 3.6 : land.region === 'city' ? 1.15 : 2.55
  return {
    x: x + warp * Math.sin(y * 0.037 + land.seed) * Math.cos(x * 0.021),
    y: y + warp * Math.cos(x * 0.045 + land.seed) * Math.sin(y * 0.026),
  }
}

export function walkGraph(net: Network, start: number, cost: (edge: Edge) => number, goal = -1) {
  const D = new Float64Array(SIZE).fill(Infinity)
  const back = new Int32Array(SIZE).fill(-1)
  const done = new Uint8Array(SIZE)
  const heap = new MinHeap()
  D[start] = 0
  heap.push(start, 0)
  while (heap.length) {
    const i = heap.pop()
    if (done[i]) continue
    if (i === goal) break
    done[i] = 1
    for (const e of net.links[i]) {
      const next = other(e, i)
      if (done[next]) continue
      const d = D[i] + cost(e)
      if (d < D[next]) {
        D[next] = d
        back[next] = e.id
        heap.push(next, d)
      }
    }
  }
  return { D, back }
}
