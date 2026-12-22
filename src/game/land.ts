import { Random } from './random'
import type { Region } from './world'

// Cell indices are shared by placement, road construction, route finding and the renderer.
export const W = 96,
  H = 68,
  T = 15,
  SIZE = W * H,
  MW = W * T,
  MH = H * T
export const at = (x: number, y: number) => x + W * y
export const col = (i: number) => i % W
export const row = (i: number) => Math.floor(i / W)
export const px = (i: number) => col(i) * T + T / 2
export const py = (i: number) => row(i) * T + T / 2
export const separation = (a: number, b: number) => Math.hypot(col(a) - col(b), row(a) - row(b))
export const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H

export const Meadow = 0,
  Farm = 1,
  Wood = 2,
  Rock = 3,
  Water = 4
export interface Rect {
  left: number
  top: number
  w: number
  h: number
}
export function visitRect(b: Rect, pad: number, callback: (i: number) => void) {
  for (let y = Math.max(0, b.top - pad); y < Math.min(H, b.top + b.h + pad); y++) {
    for (let x = Math.max(0, b.left - pad); x < Math.min(W, b.left + b.w + pad); x++) callback(at(x, y))
  }
}
export const profiles = {
  river: ['曲流两岸', '河道分隔两岸，比较不同桥头的绕行距离。'],
  forks: ['双河洲地', '两条河夹着狭长陆地，多次过桥容易耽误时间。'],
  coast: ['临湾半岛', '水湾深入陆地，沿岸的近路可能很拥挤。'],
  lake: ['环湖湿地', '大湖阻断直线通行，留意两侧湖岸的路况。'],
  ridge: ['丘陵隘口', '岩壁把道路挤到山口，林间小路能避开人群。'],
  plain: ['开阔河谷', '聚落分散，硬化路适合骑行，乡间小径便于隐蔽。'],
} as const
export type Profile = keyof typeof profiles
export type Crossing = { from: number; to: number; step: number; cells: number[]; foot: boolean }
export interface Land {
  terrain: Uint8Array
  profile: Profile
  crossings: Crossing[]
  blocked: Uint8Array
  plots: Uint8Array
  border: Uint8Array
  fields: Rect[]
  corridor: Float32Array
  vertical: boolean
  mood: number
  region: Region
  seed: number
}

function patch(x: number, y: number, phase: number) {
  return (
    Math.sin(0.105 * x + phase + 0.41 * Math.cos(y * 0.35)) +
    0.77 * Math.cos(0.17 * y - phase * 0.54 + 0.7 * Math.cos(0.08 * x)) +
    0.45 * Math.sin(x * 0.19 + y * 0.14 + phase) +
    0.21 * Math.sin(0.36 * x - 0.4 * y)
  )
}

// Unbuildable terrain comes first. A water or rock cell remains impassable even after a road is proposed.
export function makeLand(seed: number, region: Region, r: Random): Land {
  const profile = r.pick(Object.keys(profiles) as Profile[])
  const vertical = r.chance(0.5)
  const len = vertical ? H : W,
    across = vertical ? W : H
  const index = (u: number, v: number) => (vertical ? at(v, u) : at(u, v))
  const terrain = new Uint8Array(SIZE),
    blocked = new Uint8Array(SIZE)
  const border = new Uint8Array(SIZE),
    plots = new Uint8Array(SIZE)
  const rural = region === 'rural',
    city = region === 'city'
  const mood = r.float(),
    phase = r.float() * 14,
    offset = r.float() * 10
  const lean = r.float() * 0.28 - 0.14,
    bend = r.float() * 0.085 + 0.06
  const mid = 0.3 + r.float() * 0.4,
    baySide = r.chance(0.5),
    deep = 0.42 + r.float() * 0.29
  const lakeU = (0.32 + 0.36 * r.float()) * len,
    lakeV = mid * across
  const radius = 9 + r.int(0, 6),
    wide = 0.32 + r.float() * 0.43
  const ellipses: number[][] = []
  const ridge = profile === 'ridge'
  for (let j = 0; j < (ridge ? r.int(4, 7) : rural ? r.int(3, 5) : r.int(0, 2)); j++) {
    const a = r.float() * Math.PI
    ellipses.push([
      r.int(4, W - 4),
      r.int(3, H - 3),
      ridge ? r.int(10, 20) : r.int(4, 9),
      r.int(2, 5),
      Math.sin(a),
      Math.cos(a),
    ])
  }
  for (let u = 0; u < len; u++) {
    const f = u / len
    const wave = Math.sin(f * 6.7 + phase) * bend + lean * (f - 0.5) + Math.sin(f * 12 + offset) * 0.032
    const second = Math.cos(f * 5 + offset) * 0.079 + 0.033 * Math.sin(12 * f + phase)
    const width = 2.5 + 0.97 * Math.sin(f * 12 + phase) + 0.48 * Math.cos(f * 19 + offset)
    for (let v = 0; v < across; v++) {
      const i = index(u, v),
        x = col(i),
        y = row(i)
      const rough = patch(x, y, offset)
      const nearLake = Math.hypot((u - lakeU) / 1.36, v - lakeV) + 1.45 * rough
      const bay = Math.abs(u - lakeU + 0.06 * len * Math.cos(v * 0.11 + phase)) / (len * 0.245)
      const wet =
        profile === 'river'
          ? Math.abs(v - (mid + wave) * across) < width * 1.38
          : profile === 'forks'
            ? Math.abs(v - (0.28 + wave * 0.67) * across) < width ||
              Math.abs(v - (0.7 + second) * across) < width * 0.76
            : profile === 'lake'
              ? nearLake < radius || Math.hypot(u - len * 0.76, v - (1 - mid) * across) + rough < 5.8
              : profile === 'coast'
                ? (baySide ? v : across - v - 1) / across < deep * (1 - bay * bay) + rough * 0.031
                : profile === 'plain'
                  ? nearLake < 4.8 || Math.hypot(u - len * 0.15, v - wide * across) + rough * 0.7 < 4
                  : false
      const rock =
        !wet &&
        ellipses.some(
          ([a, b, w, h, s, c]) =>
            ((c * (x - a) + s * (y - b)) / w) ** 2 + ((s * (x - a) - c * (y - b)) / h) ** 2 < 1 + 0.16 * rough
        )
      const flora = patch(x, y, phase)
      terrain[i] = wet
        ? Water
        : rock
          ? Rock
          : flora > (rural ? 0.18 + mood * 0.38 : city ? 1.78 : 0.87)
            ? Wood
            : flora < (rural ? -0.12 + mood * 0.25 : city ? -5 : -1.56)
              ? Farm
              : Meadow
      if (rock || wet) blocked[i] = 1
    }
  }
  // Drop isolated pockets surrounded by water or cliffs. Only traversable land is eligible for plots.
  const crossingRuns: Crossing[] = []
  if (profile === 'forks' || profile === 'river') {
    const count = profile === 'forks' ? 2 : 1
    for (let channel = 0; channel < count; channel++) {
      const n = r.int(2, region === 'city' ? 4 : 3)
      const possible: Crossing[] = []
      for (let u = 4; u < len - 4; u++) {
        let seen = 0
        for (let v = 1; v < across - 1; v++) {
          if (terrain[index(u, v)] !== Water) continue
          const start = v - 1
          while (v < across && terrain[index(u, v)] === Water) v++
          if (seen++ !== channel || start < 3 || v >= across - 3) continue
          if ([-1, 0, 1].some((t) => [start - 1, start, v, v + 1].some((k) => blocked[index(u + t, k)]))) continue
          const cells = Array.from({ length: v - start + 1 }, (_, j) => index(u, start + j))
          possible.push({ from: cells[0], to: cells[cells.length - 1], cells, step: vertical ? 1 : W, foot: false })
        }
      }
      for (let j = 0; j < n; j++) {
        const target = ((j + 0.18 + 0.64 * r.float()) * len) / n
        const choice = possible
          .filter((b) => crossingRuns.every((c) => separation(b.from, c.from) >= 10))
          .sort(
            (a, b) =>
              Math.abs((vertical ? row : col)(a.from) - target) - Math.abs((vertical ? row : col)(b.from) - target)
          )[0]
        if (choice) {
          choice.foot = j > 0 && r.chance(0.45)
          crossingRuns.push(choice)
        }
      }
    }
  }
  const crossing = new Map<number, number>()
  for (const b of crossingRuns) {
    crossing.set(b.from, b.to)
    crossing.set(b.to, b.from)
  }
  const visited = new Uint8Array(SIZE)
  let biggest: number[] = []
  for (let i = 0; i < SIZE; i++) {
    if (blocked[i] || visited[i]) continue
    const q = [i]
    visited[i] = 1
    for (let n = 0; n < q.length; n++) {
      const here = q[n]
      const sides = [
        here - W,
        here + W,
        col(here) ? here - 1 : -1,
        col(here) < W - 1 ? here + 1 : -1,
        crossing.get(here) ?? -1,
      ]
      for (const k of sides)
        if (k >= 0 && k < SIZE && !visited[k] && !blocked[k]) {
          visited[k] = 1
          q.push(k)
        }
    }
    if (q.length > biggest.length) biggest = q
  }
  blocked.fill(1)
  for (const i of biggest) blocked[i] = 0
  const crossings = crossingRuns.filter((b) => !blocked[b.from] && !blocked[b.to])
  for (const b of crossings)
    for (const i of [b.from, b.to])
      visitRect({ left: col(i), top: row(i), w: 1, h: 1 }, 1, (k) => {
        border[k] = 1
      })
  return {
    terrain,
    profile,
    crossings,
    blocked,
    plots,
    border,
    vertical,
    region,
    seed,
    mood,
    fields: [],
    corridor: new Float32Array(SIZE),
  }
}

// Reserve real crop rectangles before laying any streets. The one-cell public
// margin around each private parcel is both a right of way and a connectivity
// guarantee: an existing path through the rectangle can detour around its ring.
export function reserveFields(land: Land) {
  const { terrain, blocked, plots, border, fields, corridor } = land
  const r = new Random(land.seed ^ 0x1c88d8)
  const rural = land.region === 'rural'
  const potential = new Uint8Array(terrain)
  const margin = new Uint8Array(SIZE)
  for (let i = 0; i < SIZE; i++) {
    if (terrain[i] === Farm) terrain[i] = Meadow
    if (blocked[i] || border[i])
      visitRect({ left: col(i), top: row(i), w: 1, h: 1 }, 1, (j) => {
        margin[j] = 1
      })
  }
  const free = (x: number, y: number) => x < W - 1 && y < H - 1 && !margin[at(x, y)] && potential[at(x, y)] !== Wood
  // Prefer large continuous farms. Small residual patches become verges or pasture.
  for (const min of [5, 3])
    for (let y = 1; y < H - min; y++)
      for (let x = 1; x < W - min; x++) {
        if (!free(x, y) || potential[at(x, y)] !== Farm) continue
        const maxW = r.int(7, 14),
          maxH = r.int(5, 11)
        let width = maxW,
          area = 0,
          best: Rect | undefined
        for (let h = 1; h <= maxH; h++) {
          let w = 0
          while (w < width && free(x + w, y + h - 1)) w++
          width = w
          if (w < min) break
          if (h < min || w * h <= area) continue
          let suitable = 0
          for (let dy = 0; dy < h; dy++)
            for (let dx = 0; dx < w; dx++) if (potential[at(x + dx, y + dy)] === Farm) suitable++
          if (suitable < w * h * (rural ? 0.58 : 0.82)) continue
          area = w * h
          best = { left: x, top: y, w, h }
        }
        if (!best) continue
        fields.push(best)
        visitRect(best, 1, (i) => {
          margin[i] = 1
        })
        visitRect(best, 0, (i) => {
          terrain[i] = Farm
          blocked[i] = 1
        })
      }
  // Low costs along boundaries allow a road to serve the properties on both
  // sides. Crossing a forest interior is a last resort, even for footpaths.
  for (let i = 0; i < SIZE; i++) {
    if (blocked[i]) continue
    let edge = false,
      woodEdge = false
    for (const d of [-1, 1, W, -W, W - 1, W + 1, -W - 1, -W + 1]) {
      const j = i + d
      if (j < 0 || j >= SIZE || Math.abs(col(i) - col(j)) > 1) continue
      if (blocked[j] || plots[j] || terrain[i] !== terrain[j]) edge = true
      if (terrain[j] !== Wood) woodEdge = true
    }
    corridor[i] =
      terrain[i] === Wood && !plots[i]
        ? woodEdge
          ? 1.16
          : rural
            ? 5.6
            : 3.1
        : edge
          ? rural
            ? 0.62
            : 0.74
          : rural
            ? 1.33
            : 1.08
  }
}
