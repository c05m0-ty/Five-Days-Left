import { col, row, px, py, MW, MH, W, H, T, Water, Rock, Wood } from '../game/land'
import { location, widths, type Edge, type RoadKind } from '../game/roads'
import type { Atlas } from '../game/map'
import { Pixel, ink } from './pixel'
import { bush, field } from './scenery'

type XY = [number, number]
// Follow exposed tile edges and round the corners twice. The same wet cells
// are forbidden to the road builder. Continue offshore edges past the viewport.
function outline(a: Atlas, kind: number) {
  const next = new Map<number, number[]>(),
    path = new Path2D()
  const add = (from: number, to: number) => {
    if (!next.has(from)) next.set(from, [])
    next.get(from)!.push(to)
  }
  for (let i = 0; i < a.terrain.length; i++) {
    if (a.terrain[i] !== kind) continue
    const x = col(i),
      y = row(i),
      step = W + 1,
      j = y * step + x
    if (!y || a.terrain[i - W] !== kind) add(j, j + 1)
    if (x === W - 1 || a.terrain[i + 1] !== kind) add(j + 1, j + 1 + step)
    if (y === H - 1 || a.terrain[i + W] !== kind) add(j + step + 1, j + step)
    if (!x || a.terrain[i - 1] !== kind) add(j + step, j)
  }
  while (next.size) {
    const start = next.keys().next().value!
    let k = start,
      points: XY[] = []
    do {
      const x = k % (W + 1),
        y = Math.floor(k / (W + 1))
      points.push([x === 0 ? -25 : x === W ? MW + 25 : x * T, y === 0 ? -25 : y === H ? MH + 25 : y * T])
      const values = next.get(k)!,
        to = values.pop()!
      if (!values.length) next.delete(k)
      k = to
    } while (k !== start)
    for (let it = 0; it < 2; it++)
      points = points.map(([x, y], j) => {
        const prev = points[(j + points.length - 1) % points.length],
          after = points[(j + 1) % points.length]
        return [x * 0.52 + 0.24 * (prev[0] + after[0]), y * 0.52 + 0.24 * (prev[1] + after[1])]
      })
    const prev = points.at(-1)!
    path.moveTo((prev[0] + points[0][0]) / 2, (prev[1] + points[0][1]) / 2)
    points.forEach(([x, y], j) => {
      const end = points[(j + 1) % points.length]
      path.quadraticCurveTo(x, y, (x + end[0]) / 2, (y + end[1]) / 2)
    })
    path.closePath()
  }
  return path
}

export function stone(p: Pixel, x: number, y: number, w: number) {
  const shade = p.r.pick(['#6b7363', '#747766', '#777769', '#626c65'])
  p.shadow(x + 3, y + 1, w + 1, 3)
  p.oval(x, y - 2, w, w * 0.55, '#384940')
  p.oval(x, y - 3, w - 1, w * 0.55, shade)
  p.oval(x - 1, y - w * 0.44 - 1, w - 2, w * 0.36, '#a1997d')
  p.box(x - w * 0.6, y - w * 0.72, w * 0.65, 2, '#c7bc94')
  p.box(x + w * 0.35, y - 4, w * 0.5, 2, '#4e594e')
}
function farmlands(p: Pixel, a: Atlas) {
  const { r } = p
  for (const { left: x, top: y, w, h } of a.fields) {
    const left = x * T + 2,
      top = y * T + 2,
      ww = w * T - 5,
      hh = h * T - 5
    if (r.chance(0.34)) {
      const { c } = p
      c.save()
      c.translate(left + ww, top)
      c.rotate(Math.PI * 0.5)
      field(p, 0, 0, hh, ww, r.chance(0.46))
      c.restore()
    } else if (r.chance(0.27)) {
      p.frame(left, top, ww, hh, '#7d723e', '#9b723a', '#cb9141')
      for (let j = top + 4; j < top + hh - 2; j += 6) {
        p.box(left + 2, j, ww - 4, 3, '#795631')
        p.box(left + 3, j, ww - 6, 1, '#c99451')
        for (let k = left + 3; k < left + ww - 3; k += 6) if (r.chance(0.64)) p.box(k, j - 1, 2, 2, '#a5ad50')
      }
    } else field(p, left, top, ww, hh, r.chance(0.61))
  }
}
export function landscape(p: Pixel, a: Atlas) {
  const { c, r } = p,
    city = a.region === 'city',
    rural = a.region === 'rural'
  const ground = rural ? '#98ad52' : city ? '#929e75' : '#89ab5d'
  const colors = rural
    ? ['#96a649', '#9fae56', '#879e4a', '#a6b654', '#b6b963']
    : city
      ? ['#849665', '#9caa77', '#abac7e', '#8c9c70', '#899974']
      : ['#82a653', '#98b660', '#8cac55', '#a1b865', '#a6bc65']
  p.box(0, 0, MW, MH, ground)
  for (let i = 0; i < 2950; i++) {
    const x = r.int(0, MW),
      y = r.int(0, MH),
      size = r.int(5, 30)
    p.oval(x, y, size, size * 0.52, r.pick(colors))
  }
  for (let i = 0; i < a.terrain.length; i++)
    if (a.terrain[i] === Wood)
      p.oval(px(i), py(i), r.int(14, 23), r.int(9, 16), r.pick(['#638749', '#679149', '#708f47', '#567d45']))
  for (let i = 0; i < 12800; i++) {
    const x = r.int(0, MW),
      y = r.int(0, MH)
    p.box(x, y, r.int(1, 5), 1, r.chance(0.25) ? '#779547' : r.pick(colors))
    if (r.chance(0.12)) {
      p.box(x, y - 2, 1, 3, '#699140')
      p.box(x + 2, y - 1, 1, 2, '#547f41')
      if (r.chance(0.3)) p.box(x + 2, y - 2, 2, 1, r.pick(['#fbdf92', '#ffac52', '#ffffcc']))
    }
  }
  farmlands(p, a)
  const rocks = outline(a, Rock)
  c.save()
  c.lineJoin = 'round'
  c.strokeStyle = '#415541'
  c.lineWidth = 8
  c.stroke(rocks)
  c.fillStyle = '#707864'
  c.fill(rocks)
  c.clip(rocks)
  for (let i = 0; i < a.terrain.length; i++)
    if (a.terrain[i] === Rock) {
      const x = px(i),
        y = py(i)
      stone(p, x + r.int(-6, 6), y + r.int(-3, 8), r.int(10, 18))
      if (r.chance(0.4)) bush(p, x, y, 5)
    }
  c.restore()
  const water = outline(a, Water)
  c.save()
  c.lineJoin = 'round'
  function stroke(w: number, color: string) {
    c.strokeStyle = color
    c.lineWidth = w
    c.stroke(water)
  }
  stroke(12, city ? '#73796d' : '#516b3e')
  stroke(9, city ? '#c6bea2' : '#b6a16a')
  stroke(5, '#796a44')
  stroke(2, '#244843')
  const grad = c.createLinearGradient(0, 0, MW, MH)
  grad.addColorStop(0, '#266677')
  grad.addColorStop(0.52, '#277e87')
  grad.addColorStop(1, '#2f647e')
  c.fillStyle = grad
  c.fill(water)
  c.clip(water)
  stroke(31, '#338c90')
  stroke(19, '#4ba39a')
  stroke(10, '#73b498')
  stroke(4, '#b6d7ac')
  const ripples = ['#9ad6ca91', '#bee1c58f', '#94cec290', '#83cdb891', '#144c634c', '#21637899']
  for (let i = 0; i < a.terrain.length; i++)
    if (a.terrain[i] === Water) {
      for (let j = 0; j < 3; j++) p.box(px(i) + r.int(-8, 7), py(i) + r.int(-7, 7), r.int(2, 12), 1, r.pick(ripples))
      if (r.chance(0.075)) p.box(px(i), py(i), r.int(3, 8), 2, '#83ccbeaa')
    }
  c.restore()
}

function span(p: Pixel, a: Atlas, e: Edge) {
  const { c } = p,
    from = location(e.a, a),
    to = location(e.b, a)
  const w = e.kind === 'bridge' ? 8 : 4
  c.save()
  c.translate(from.x, from.y)
  c.rotate(Math.atan2(to.y - from.y, to.x - from.x))
  const len = Math.round(Math.hypot(to.x - from.x, to.y - from.y))
  p.box(0, -w, len, w * 2, '#112e35')
  p.box(0, -w + 1, len, w * 2 - 2, w === 4 ? '#a1774f' : '#767b77')
  if (w === 4) for (let j = 0; j < len; j += 4) p.box(j, -w + 1, 1, 6, '#d1a66b')
  else for (let j = 2; j < len; j += 12) p.box(j, 0, 7, 1, '#ffd776')
  for (const d of [-1, 1]) {
    p.box(0, d * w - 1, len, 3, ink)
    p.box(0, d * w - 1, len, 1, '#f3dfab')
    for (let j = 0; j <= len; j += T) {
      p.frame(j - 2, d * w - 3, 5, 6, '#394541', '#867e68', '#e4d5af')
      if (w === 8 && j % 30 === 0) p.box(j - 1, d * w - 2, 3, 2, '#fcd270')
    }
  }
  c.restore()
}

export function drawRoads(p: Pixel, a: Atlas) {
  const { c, r } = p
  const paths: Record<RoadKind, Path2D> = {
    main: new Path2D(),
    street: new Path2D(),
    track: new Path2D(),
    path: new Path2D(),
    bridge: new Path2D(),
    plank: new Path2D(),
  }
  for (const e of a.roads) {
    const u = location(e.a, a),
      v = location(e.b, a),
      path = paths[e.kind]
    path.moveTo(u.x, u.y)
    path.lineTo(v.x, v.y)
  }
  c.save()
  c.lineCap = 'round'
  c.lineJoin = 'round'
  const styles: [RoadKind, string, string, string][] = [
    ['path', '#846936', '#b99759', '#d8ba77'],
    ['track', '#846441', '#b0874e', '#c89f62'],
    ['street', '#4c5d54', '#c9bb97', '#808075'],
    ['main', '#4d5e58', '#d4c6a1', '#586164'],
  ]
  for (const [kind, outer, curb] of styles) {
    c.lineWidth = widths[kind] + (kind === 'main' ? 5 : 3)
    c.strokeStyle = outer
    c.stroke(paths[kind])
    c.lineWidth = widths[kind] + (kind === 'main' ? 3 : 1.5)
    c.strokeStyle = curb
    c.stroke(paths[kind])
  }
  for (const [kind, , , center] of styles) {
    c.lineWidth = widths[kind]
    c.strokeStyle = center
    c.stroke(paths[kind])
  }
  c.lineCap = 'butt'
  c.lineWidth = 1.05
  c.strokeStyle = '#f1c476'
  c.setLineDash([8, 5])
  c.stroke(paths.main)
  c.lineWidth = 1.9
  c.strokeStyle = '#ae8148'
  c.setLineDash([])
  c.stroke(paths.track)
  for (const e of a.roads) {
    if (e.kind === 'bridge' || e.kind === 'plank') {
      span(p, a, e)
      continue
    }
    const { x, y } = location(e.a, a)
    const dirt = e.kind === 'path' || e.kind === 'track'
    const spread = Math.floor(widths[e.kind] / 2)
    p.box(x + r.int(-spread, spread), y + r.int(-spread, spread), 2, 1, dirt ? '#976f48' : '#b6b193')
    if (e.kind === 'main' && a.links[e.a].length >= 3 && r.chance(0.46)) {
      const target = location(e.b, a)
      c.save()
      c.translate(x, y)
      c.rotate(Math.atan2(target.y - y, target.x - x))
      for (let j = -5; j < 6; j += 3) p.box(6, j, 4, 2, '#eee7c7')
      c.restore()
    }
  }
  c.restore()
}
