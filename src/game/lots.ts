import { Random } from './random'
import { at, col, row, T, W, H, Farm, Rock, Wood, visitRect, type Rect, type Land } from './land'
import { placeInfo, type PlaceId } from './places'

export interface Lot extends Rect {
  gate: number
  facing: 'N' | 'W' | 'S' | 'E'
}
export interface Site extends Lot {
  id: PlaceId
  name: string
  x: number
  y: number
  danger: number
  rooms: number
  scouted: boolean
  distance: number
  large: boolean
}
export interface Block extends Lot {
  style: 'tower' | 'flat' | 'villa' | 'barn' | 'terrace'
  variant: number
}
export const wilderness = ['cave', 'woods', 'farm', 'orchard', 'park'] as const
export const openAir = (id: PlaceId) => wilderness.some((k) => k === id)

function gateOf(b: Rect, dir: Lot['facing']) {
  const x = b.left + Math.floor(b.w / 2),
    y = b.top + Math.floor(b.h / 2)
  return dir === 'N'
    ? at(x, b.top - 1)
    : dir === 'S'
      ? at(x, b.top + b.h)
      : dir === 'E'
        ? at(b.left + b.w, y)
        : at(b.left - 1, y)
}
function markLot(land: Land, b: Rect) {
  visitRect(b, 0, (i) => {
    land.plots[i] = land.blocked[i] = 1
  })
}

function fits(land: Land, b: Rect, pad: number) {
  if (b.left <= pad || b.top <= pad || b.left + b.w >= W - pad || b.top + b.h >= H - pad) return false
  for (let y = b.top - pad; y < b.top + b.h + pad; y++)
    for (let x = b.left - pad; x < b.left + b.w + pad; x++) {
      if (land.blocked[at(x, y)] || land.border[at(x, y)]) return false
    }
  return true
}

function dimensions(id: PlaceId, rural: boolean, large: boolean, r: Random) {
  const size: Record<PlaceId, [number, number]> = {
    home: [7, 6],
    market: rural ? [6, 5] : [10, 7],
    hardware: rural ? [6, 5] : [8, 6],
    housing: [10, 8],
    hospital: rural ? [6, 5] : [11, 9],
    office: [8, 9],
    school: large ? [14, 10] : [10, 7],
    farm: [12, 8],
    woods: [9, 7],
    park: [13, 9],
    cave: [7, 5],
    orchard: [11, 7],
    warehouse: [10, 7],
    garage: [8, 6],
    terminal: [12, 8],
  }
  const [w, h] = size[id]
  return { w: w + r.int(-1, 1), h: h + r.int(0, 1) }
}

export function placeLots(land: Land, r: Random) {
  const rural = land.region === 'rural',
    city = land.region === 'city'
  const ids: PlaceId[] = rural
    ? ['home', 'market', 'hospital', 'farm', 'school', 'hardware', 'woods', 'cave', 'orchard']
    : ['home', 'market', 'housing', 'hospital', 'school', 'park', 'hardware', 'warehouse', 'garage']
  if (rural && r.chance(0.46)) ids.push('warehouse')
  if (city) ids.push('office', 'terminal')
  else if (!rural) ids.push('woods')
  const largeSchool = city || (!rural && r.chance(0.5))
  const sizes = ids.map((id) => ({ id, ...dimensions(id, rural, id === 'school' && largeSchool, r) }))
  const bigFirst = sizes.sort((a, b) => b.w * b.h - a.w * a.h)
  const sites: Site[] = []
  // A seed chooses the settlement's centre and satellites. Housing concentrates near them,
  // and wilderness sites favour terrain suited to their use.
  const anchors = Array.from({ length: r.int(2, 4) }, () => at(r.int(12, W - 13), r.int(10, H - 13)))
  const nearSettlement = (x: number, y: number) => Math.min(...anchors.map((p) => Math.hypot(x - col(p), y - row(p))))
  for (const spec of bigFirst) {
    const { id } = spec
    const large = id === 'school' && largeSchool
    let best = -Infinity,
      choice: Rect | undefined
    for (let pass = 0; pass < 3 && !choice; pass++) {
      const w = spec.w - pass,
        h = spec.h - (pass === 2 ? 1 : 0)
      for (let round = 0; round < (pass ? 2600 : 430); round++) {
        const left = r.int(4, W - w - 5),
          top = r.int(8, H - h - 10)
        const b = { left, top, w, h }
        if (!fits(land, b, pass ? 1 : 2)) continue
        const x = left + w / 2,
          y = top + h / 2
        // The lower left corner carries the map key. Keep landmarks clear at overview scale.
        if (y > H - 14 && x < 35 && pass < 2) continue
        const nearest = sites.reduce((a, s) => Math.min(a, Math.hypot((x - s.x / T) / 1.45, y - s.y / T)), 40)
        if (nearest < (pass === 0 ? 10.1 : pass === 1 ? 8.2 : 6.8)) continue
        const kind = land.terrain[at(Math.floor(x), Math.floor(y))]
        let score = r.float() * 16 + Math.min(17, nearest) * 0.43
        if (id === 'woods' || id === 'park') score += kind === Wood ? 14 : 0
        else if (id === 'farm' || id === 'orchard') score += kind === Farm ? 14 : 0
        else if (id === 'cave') {
          let stone = 0
          visitRect(b, 5, (i) => {
            if (land.terrain[i] === Rock) stone++
          })
          score += Math.min(20, stone)
        } else {
          if (kind === Wood || kind === Farm) score -= 3
          if (id !== 'home') score -= nearSettlement(x, y) * 0.21
          else score += Math.min(6, Math.hypot(x - W / 2, y - H / 2) * 0.21)
        }
        if (score > best) {
          best = score
          choice = b
        }
      }
    }
    if (!choice) return null
    const { left, top, w, h } = choice
    const x = Math.round((left + w / 2) * T),
      y = Math.round((top + h / 2) * T)
    const info = placeInfo[id]
    const facing = id === 'home' || id === 'cave' ? 'S' : r.pick(['S', 'S', 'E', 'W', 'N'] as const)
    const gate = gateOf(choice, facing)
    const name = large
      ? '大学城'
      : rural
        ? ({ market: '小卖部', hospital: '村诊所', school: '村小学' } as Partial<Record<PlaceId, string>>)[id] ||
          info.name
        : info.name
    const rooms =
      info.rooms +
      (large ? 3 : 0) +
      (city && id !== 'home' ? 1 : 0) -
      (rural && (id === 'market' || id === 'hospital') ? 2 : 0)
    sites.push({
      ...choice,
      id,
      x,
      y,
      gate,
      facing,
      large,
      name,
      distance: 0,
      danger: info.danger + (large ? 3 : 0),
      rooms,
      scouted: false,
    })
    markLot(land, choice)
  }
  sites.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id))
  const blocks: Block[] = []
  const target = city ? r.int(115, 153) : rural ? r.int(13, 24) : r.int(52, 83)
  for (let n = 0; n < target * 36 && blocks.length < target; n++) {
    const x = r.int(2, W - 4),
      y = r.int(2, H - 4)
    const kind = land.terrain[at(x, y)]
    const inTown = nearSettlement(x, y) < (city ? 22 : 14)
    if (!inTown && r.chance(rural ? 0.95 : city ? 0.2 : 0.73)) continue
    if ((kind === Wood || kind === Farm) && r.chance(city ? 0.42 : 0.93)) continue
    const style: Block['style'] = city
      ? r.pick(['tower', 'flat', 'flat', 'terrace', 'villa'] as const)
      : rural
        ? r.pick(['villa', 'barn', 'villa'] as const)
        : r.pick(['flat', 'terrace', 'villa', 'villa', 'villa'] as const)
    const w = style === 'terrace' ? r.int(5, 8) : r.int(3, 5)
    const h = style === 'tower' ? r.int(5, 7) : style === 'flat' ? r.int(4, 5) : r.int(3, 4)
    const b = { left: x, top: y, w, h }
    if (!fits(land, b, city || (!rural && inTown && r.chance(0.54)) ? 1 : 2)) continue
    const facing = r.pick(['S', 'E', 'W', 'N'] as const)
    blocks.push({ ...b, gate: gateOf(b, facing), facing, style, variant: r.int(0, 5) })
    markLot(land, b)
  }
  return { sites, blocks }
}
