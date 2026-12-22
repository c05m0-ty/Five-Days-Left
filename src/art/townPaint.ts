import { Random } from '../game/random'
import { type PlaceId, type Site } from '../game/world'
import type { Atlas } from '../game/map'
import { at, T, MW, MH, px, py, row, Rock, Water, Wood, Farm, inside } from '../game/land'
import { location } from '../game/roads'
import type { Block, Lot } from '../game/lots'
import { Pixel, ink } from './pixel'
import { bench, bush, car, drawTree, fence, field, fountain, streetLamp } from './scenery'
import { landscape, drawRoads, stone } from './terrain'
type Sheets = readonly [CanvasImageSource, CanvasImageSource]
const sheets = new WeakMap<Pixel, Sheets>()
type Tile = [number, number, number, number]
const rects: Tile[] = [
  [52, 47, 333, 370],
  [427, 106, 382, 300],
  [852, 57, 360, 360],
  [59, 443, 334, 368],
  [415, 469, 407, 345],
  [835, 489, 376, 321],
  [64, 830, 307, 397],
  [410, 890, 401, 324],
  [834, 930, 377, 283],
  [12, 95, 393, 302],
  [418, 66, 408, 330],
  [842, 6, 405, 402],
  [17, 470, 390, 310],
  [417, 474, 413, 299],
  [835, 474, 418, 306],
  [0, 834, 415, 397],
  [416, 864, 408, 366],
  [875, 833, 338, 411],
]
function building(p: Pixel, num: number, x: number, y: number, w: number, h: number) {
  const left = x - Math.round(w / 2)
  p.c.save()
  p.c.globalAlpha = 0.33
  for (let i = 0; i < Math.ceil(h / 3); i++)
    p.box(left + 2 + (h / 3 - i) * 0.75, y - h / 3 + i + 4, w + 4, 1, '#1f323c')
  p.c.restore()
  p.shadow(x + 1, y, w * 0.54, 4, 0.32)
  p.stamp(sheets.get(p)![num < 9 ? 0 : 1], ...rects[num], left, y - h, w, h)
}

function pavement(p: Pixel, x: number, y: number, w: number, h: number, rural: boolean) {
  p.frame(x, y, w, h, rural ? '#968c4d' : '#8c896f', rural ? '#c1ad6d' : '#b8b39a', rural ? '#d2b972' : '#d9ccac')
  if (!rural) {
    for (let i = x + 9; i < x + w - 1; i += 9) p.box(i, y + 2, 1, h - 3, '#aea98f')
    for (let j = y + 9; j < y + h - 1; j += 9) p.box(x + 1, j, w - 2, 1, '#aba88f')
  }
  for (let i = 0; i < (w * h) / 72; i++)
    p.box(x + p.r.int(1, w - 3), y + p.r.int(1, h - 2), 2, 1, rural ? '#ac9b63' : '#ada789')
}

function smallHouse(p: Pixel, x: number, y: number, w: number, roof: number) {
  const colors = [
    ['#835842', '#aa6b49', '#ce8760', '#e6ae72'],
    ['#404f5b', '#566874', '#6d8290', '#99adb4'],
    ['#555d53', '#697562', '#8b957e', '#a1ab8c'],
    ['#4d5552', '#6b7772', '#7e8c84', '#a3b1a7'],
  ][roof]
  const h = Math.round(w * 0.72)
  const x0 = Math.round(x - w * 0.5)
  const y0 = y - h
  p.shadow(x + 5, y - 2, w * 0.54, 8, 0.33)
  p.frame(x0 + 1, y0 + 7, w - 2, h - 6, ink, '#dbca9e')
  p.box(x0 + w - 6, y0 + 12, 4, h - 12, '#9f8665')
  p.box(x0 + 2, y - 2, w - 4, 2, '#98846a')
  p.frame(x - 3, y - 10, 7, 11, '#5b4f3b', '#78583a', '#caa570')
  for (const i of [x0 + 4, x0 + w - 11]) {
    p.frame(i, y - 10, 7, 6, '#65594a', '#3f6268', '#223e41')
    p.box(i + 1, y - 8, 2, 3, '#8ca6a2')
    p.box(i, y - 4, 7, 1, '#e9ddbb')
  }
  const rh = h - 12
  for (let j = 0; j < rh; j++) {
    const cut = Math.floor((rh - j) * 0.34)
    const v = y0 + j
    p.box(x0 - 1 + cut, v, w + 2 - cut * 2, 1, ink)
    p.box(x0 + cut, v, w - cut * 2, 1, j % 3 === 1 ? colors[1] : colors[2])
    p.box(x0 + cut, v, 2, 1, colors[3])
    p.box(x0 + w - cut - 4, v, 4, 1, colors[0])
    for (let k = x0 + cut + 4; k < x0 + w - cut - 4; k += 4) p.box(k, v, 1, 1, colors[1])
  }
  p.box(x0, y - 12, w, 2, colors[0])
  p.box(x0 - 1, y - 13, w + 2, 1, ink)
  p.frame(x0 + w - 12, y0 - 3, 6, 8, ink, '#92684b', '#dec09a')
}

function drawPark(p: Pixel, x: number, y: number) {
  p.oval(x, y + 5, 53, 32, '#677d40')
  p.oval(x, y + 5, 52, 31, '#cfba79')
  p.oval(x, y + 5, 44, 26, '#95b658')
  p.box(x - 5, y - 25, 11, 62, '#cfba79')
  p.box(x - 52, y, 104, 9, '#cfba79')
  p.oval(x, y + 5, 25, 15, '#ceb77c')
  for (const side of [-1, 1]) {
    for (const d of [-1, 1]) {
      for (let i = 0; i < 4; i++) bush(p, x + side * (15 + 5 * i), y + d * 14 + 4, 4, true)
    }
    bench(p, x + 34 * side, y + 1)
    streetLamp(p, x + 40 * side, y + 12, side === 1)
  }
}

const treeBank = new Map<number, HTMLCanvasElement | OffscreenCanvas>()
function tree(p: Pixel, x: number, y: number, radius: number, pine = false) {
  const index = p.r.int(0, 7),
    autumn = p.r.chance(0.068)
  const key = index + Number(pine) * 10 + Number(autumn) * 100
  let canvas = treeBank.get(key)
  if (!canvas) {
    canvas = typeof document === 'undefined' ? new OffscreenCanvas(44, 51) : document.createElement('canvas')
    canvas.width = 44
    canvas.height = 51
    const sprite = new Pixel(canvas.getContext('2d')!, new Random(key * 923 + 15))
    drawTree(sprite, 19, 43, 12, pine, autumn)
    treeBank.set(key, canvas)
  }
  const k = radius / 12
  p.stamp(canvas, 0, 0, 44, 51, x - k * 19, y - k * 43, k * 44, k * 51)
}
function vegetation(p: Pixel, a: Atlas) {
  const r = p.r,
    city = a.region === 'city'
  const plants: { x: number; y: number; w: number; type: number }[] = []
  const n = a.region === 'rural' ? 5500 : city ? 2600 : 4560
  for (let j = 0; j < n; j++) {
    const x = r.int(-3, MW + 3),
      y = r.int(2, MH + 18)
    const u = Math.floor(x / T),
      v = Math.floor(y / T)
    const i = at(u, v),
      kind = a.terrain[i]
    if (!inside(u, v) || a.plots[i] || kind === Rock || kind === Water || kind === Farm || a.links[i].length) continue
    const wood = kind === Wood
    if (!wood && r.chance(city ? 0.53 : 0.61)) continue
    const w = wood ? r.int(9, 16) : r.int(6, 13)
    let clear = true
    for (let dx = -1; dx <= 1; dx++)
      for (let dy = -2; dy <= 0; dy++) {
        if (!inside(u + dx, v + dy)) continue
        const k = at(u + dx, v + dy)
        if (a.plots[k] && dy < 0 && !dx) clear = false
        if (a.links[k].length && Math.abs(px(k) - x) < w + 3 && Math.abs(py(k) - y + w * 1.25) < w + 6) clear = false
      }
    if (clear) plants.push({ x, y, w, type: r.chance(wood ? 0.065 : 0.31) ? 0 : r.chance(wood ? 0.48 : 0.16) ? 1 : 2 })
  }
  plants.sort((a, b) => a.y - b.y)
  for (const { x, y, w, type } of plants) {
    if (type === 0) bush(p, x, y, Math.ceil(w * 0.47), r.chance(0.25))
    else tree(p, x, y, w, type === 1)
  }
}

function footway(p: Pixel, b: Lot, color: string) {
  const x = (b.left + b.w / 2) * T,
    y = (b.top + b.h / 2) * T
  const u = px(b.gate),
    v = py(b.gate)
  if (b.facing === 'W' || b.facing === 'E') p.box(Math.min(x, u), v - 4, Math.abs(u - x) + 2, 9, color)
  else p.box(u - 4, Math.min(v, y), 9, Math.abs(v - y) + 1, color)
}

function block(p: Pixel, b: Block, city: boolean) {
  const l = b.left * T,
    t = b.top * T,
    w = b.w * T,
    h = b.h * T,
    x = l + w / 2
  const y = t + h - 6
  const roof = b.variant % 4
  if (city || b.style === 'flat') pavement(p, l, t, w, h, false)
  else {
    p.frame(l + 1, t + 1, w - 2, h - 2, '#708143', '#91a350', '#b0b960')
    fence(p, l + 2, t + 3, w - 5)
  }
  footway(p, b, city ? '#c6bea9' : '#cba666')
  if (b.style === 'tower') {
    const v = b.variant
    p.c.save()
    if (v % 3 === 1) p.c.filter = 'sepia(.27)'
    building(p, [3, 6, 17, 6, 3, 17][v], x, y, w - 7, Math.min(h - 2, w * 1.38))
    p.c.restore()
  } else if (b.style === 'flat') {
    const tower = b.variant === 3 || b.variant === 5
    building(p, tower ? 17 : 3, x, y, w - 7, Math.min(h - 3, w * (tower ? 1.23 : 1.1)))
    if (b.variant % 2 === 1) p.frame(l + 4, t + 4, 9, 4, ink, '#abc5c1')
  } else if (b.style === 'terrace') {
    for (const side of [-0.24, 0.24]) smallHouse(p, x + w * side, y, w * 0.43, roof)
  } else if (b.style === 'villa' && b.variant === 2) building(p, 16, x, y, w - 5, Math.min(h - 5, w * 0.89))
  else if (b.style === 'barn' || b.variant === 4) building(p, 8, x, y, w - 6, Math.min(h - 4, w * 0.73))
  else smallHouse(p, x, y, Math.min(w - 7, h * 1.16), roof)
  for (const d of [-1, 1]) if (p.r.chance(0.64)) bush(p, x + d * (w / 2 - 5), y + 3, 4)
  if (b.facing !== 'S' && b.variant % 2 === 0) fence(p, l + 1, y + 5, w - 4)
}
function cave(p: Pixel, x: number, y: number) {
  for (let row = 0; row < 4; row++)
    for (let i = -3; i <= 3; i++) {
      const u = x + i * 12,
        v = y + 22 - row * 11 + Math.abs(i) * 4
      if (row === 3 && Math.abs(i) > 1) continue
      stone(p, u, v, 14)
    }
  p.oval(x, y + 9, 23, 23, '#575a46')
  p.oval(x, y + 12, 20, 21, '#293a34')
  p.oval(x, y + 15, 16, 20, '#1e2826')
  p.box(x - 16, y + 13, 32, 14, '#172625')
  p.box(x - 20, y + 27, 40, 6, '#938661')
  for (const d of [-1, 1]) {
    stone(p, x + d * 23, y + 29, 10)
    bush(p, x + d * 31, y + 23, 7)
    p.frame(x + d * 13 - 2, y + 4, 5, 24, '#373228', '#8d6843', '#ba9568')
  }
  p.frame(x - 18, y + 1, 37, 6, '#352c20', '#735338', '#b59056')
  p.box(x - 5, y + 7, 4, 5, '#ffc766')
}
function commercial(p: Pixel, x: number, y: number, w: number, h: number, id: PlaceId, variant: number) {
  const warehouse = id === 'warehouse',
    garage = id === 'garage'
  const swatch = warehouse
    ? ['#426683', '#608ca4', '#365065']
    : garage
      ? ['#993e29', '#ba5c33', '#652e25']
      : ['#357c70', '#63b499', '#255a52']
  if (variant === 1) swatch.splice(0, 3, '#506066', '#839297', '#32404a')
  if (variant === 2) swatch.splice(0, 3, '#764d39', '#b7835c', '#533b32')
  const l = x - w / 2,
    t = y - h
  p.shadow(x, y, w * 0.55, 5)
  p.frame(l, t + 18, w, h - 17, ink, '#c0b28e', '#f3d297')
  p.box(l + 2, y - 8, w - 4, 7, '#7e8068')
  for (let i = 0; i < 3; i++) {
    const u = l + 6 + ((w - 9) * i) / 3,
      ww = (w - 20) / 3
    p.frame(u, y - h * 0.42, ww, h * 0.41, ink, warehouse ? '#667581' : '#344d55', '#97afb4')
    if (warehouse) for (let j = 0; j < h * 0.36; j += 4) p.box(u + 1, y - j - 2, ww - 2, 1, '#424d55')
    else p.box(u + 2, y - h * 0.36, ww - 4, h * 0.12, '#79a6a4')
  }
  p.frame(l - 2, t, w + 4, h * 0.53, ink, swatch[0], swatch[1])
  for (let j = 2; j < w; j += 5) p.box(l + j, t + 2, 2, h * 0.53 - 4, swatch[1])
  p.frame(l - 2, t + h * 0.48, w + 4, 7, ink, swatch[2], swatch[1])
  p.frame(x - 14, t + h * 0.44, 28, 9, '#59503d', '#f4d39a', '#ffeabe')
  for (let k = -2; k <= 2; k++) p.box(x + k * 4 - 1, t + h * 0.44 + 3, 2, 3, swatch[2])
  if (variant === 2) {
    p.frame(l + 4, t - 5, 15, 10, ink, '#677172', '#ccd0be')
    p.box(l + 6, t - 3, 11, 4, '#314b58')
  }
  if (garage) car(p, x + 8, y + 4)
  if (id === 'terminal') {
    for (let j = -1; j <= 1; j++) {
      p.frame(x + j * 31 - 13, y + 4, 27, 11, ink, '#b6c4b5', '#f5e4c4')
      p.box(x + j * 31 - 11, y + 7, 22, 4, '#365967')
    }
  } else if (warehouse) {
    for (let j = 0; j < 3; j++)
      p.frame(x + w * 0.24 + (j % 2) * 9, y - 6 - Math.floor(j / 2) * 8, 10, 9, '#5b452b', '#a67840', '#ebbf7a')
  }
}

function landmark(p: Pixel, s: Site, a: Atlas, guard: number) {
  const { x, y, id } = s,
    l = s.left * T,
    t = s.top * T,
    w = s.w * T,
    h = s.h * T,
    b = t + h
  const { r } = p
  // Artwork is keyed independently. It must never consume the lot/road random stream.
  const variant = new Random(a.seed ^ (s.gate * 0x41c64e6d)).int(0, 2)
  const natural = ['woods', 'orchard', 'cave', 'farm', 'home', 'park'].includes(id)
  if (!natural) {
    pavement(p, l, t, w, h, a.region === 'rural')
    for (let i = 0; i < w - 13; i += 13) p.box(l + 5 + i, b - 14, 1, 12, '#e5d3a3')
  } else if (id !== 'cave') {
    p.frame(l, t, w, h, '#617837', id === 'woods' ? '#5e8541' : '#91a953', '#c0c870')
    if (id === 'farm') field(p, l + 2, t + 4, w - 4, h - 7, true)
    if (id === 'orchard') {
      for (let j = t + 24; j < b; j += 23)
        for (let u = l + 12; u < l + w - 8; u += 23) {
          tree(p, u, j, 9)
          for (let n = 0; n < 6; n++) p.box(u + r.int(-6, 6), j - r.int(9, 17), 3, 3, '#ea703b')
        }
    }
    if (id !== 'park') fence(p, l + 2, t + 5, w - 5, false, id === 'home')
  }
  footway(p, s, natural ? '#d4b979' : '#dbcbac')
  const gy = py(s.gate),
    gx = px(s.gate)
  const horizontal = s.facing === 'E' || s.facing === 'W'
  const gateX = horizontal ? gx + (s.facing === 'W' ? 9 : -9) : gx
  const gateY = horizontal ? gy : gy + (s.facing === 'N' ? 9 : -9)
  p.frame(gateX - 4, gateY - 4, 9, 9, '#4b4c38', '#d2b068', '#ffe391')
  if (id === 'cave') {
    cave(p, x, y)
    return
  }
  if (id === 'park') {
    drawPark(p, x, y - 4)
    fountain(p, x, y + 7)
    for (const d of [-1, 1])
      for (let i = 0; i < 5; i++) tree(p, x + (w * 0.42 - r.int(0, 12)) * d, t + 23 + (i * (h - 30)) / 5, r.int(9, 14))
    return
  }
  if (id === 'woods') {
    for (let i = 0; i < 42; i++) tree(p, r.int(l + 7, l + w - 6), r.int(t + 22, b - 24), r.int(10, 17), true)
    smallHouse(p, x, y + 20, 50, 2)
    for (const d of [-1, 1]) tree(p, x + 37 * d, b - 9, 15, true)
    return
  }
  if (id === 'garage' || id === 'warehouse' || id === 'terminal') {
    commercial(p, x, b - (id === 'terminal' ? 21 : 12), w - 27, h - 34, id, variant)
    return
  }
  if (id === 'orchard') {
    building(p, 8, x, y + 27, 66, 48)
    return
  }
  if (id === 'home') {
    for (const sign of [-1, 1]) {
      fence(p, x + sign * (w / 2 - 3), t + 4, h - 7, true, true)
      const u = sign < 0 ? l + 2 : gx + 10,
        width = sign < 0 ? gx - l - 12 : l + w - gx - 14
      if (guard >= 2) p.frame(u, b - 9, width, 9, ink, '#988d7c', '#e9d6b4')
      else fence(p, u, b - 2, width, false, true)
      for (let j = 1; j <= 3; j++) bush(p, x + sign * (w / 2 - 8), b - 3 - j * 10, 5, true)
    }
    const size = Math.min(w - 18, h - 12)
    const villa = variant === 1 || (a.region === 'suburb' && variant !== 0)
    building(p, villa ? 16 : 0, x, b - 12, size, villa ? size * 0.9 : size)
    if (guard)
      for (const d of [-1, 1]) {
        p.line(x + d * 13 - 5, b - 21, x + d * 13 + 6, b - 28, '#a96b37', 3)
        p.line(x + d * 13 + 5, b - 20, x + d * 13 - 7, b - 28, '#6d452b', 3)
      }
    return
  }
  const base = b - 16
  const rural = a.region === 'rural'
  const tile = {
    market: rural ? 12 : variant === 0 ? 1 : 13,
    hospital: rural ? 9 : a.region === 'city' ? (variant === 0 ? 2 : 11) : 10,
    housing: 3,
    school: rural ? 14 : s.large ? 15 : 4,
    hardware: 5,
    office: 6,
    farm: 7,
  }[id]
  const scale = rects[tile][3] / rects[tile][2]
  const dw = Math.min(w - (id === 'school' ? 38 : 13), (h - 16) / scale)
  const dx = id === 'school' ? 10 : 0
  if (id === 'school') {
    p.frame(l + 4, t + 13, 24, h - 32, '#80482e', '#b46945', '#efc893')
    p.frame(l + 6, t + 16, 20, h - 38, '#ffdeab', '#c47d50')
    p.box(l + 7, y - 4, 19, 1, '#ffe4b4')
    p.oval(l + 16, y - 4, 6, 6, '#ffe4b4')
    p.oval(l + 16, y - 4, 5, 5, '#ba7044')
  }
  if (id === 'housing') {
    building(p, variant === 0 ? 3 : 17, x - w * 0.23, base - 10, dw * 0.6, dw * 0.69)
    building(p, variant === 1 ? 17 : 3, x + w * 0.19, base, dw * 0.67, dw * 0.76)
  } else {
    if (s.large || (id === 'hospital' && a.region === 'city')) {
      building(p, id === 'hospital' ? 10 : 4, x + w * 0.21, base - 7, w * 0.46, h * 0.46)
    }
    p.c.save()
    if (variant === 2 && id !== 'hospital') p.c.filter = 'hue-rotate(-16deg) saturate(.85)'
    building(p, tile, x + dx, base, dw, dw * scale)
    p.c.restore()
    if (variant !== 0 && (id === 'hardware' || id === 'farm' || id === 'market')) {
      for (let i = 0; i < variant + 1; i++)
        p.frame(l + 4 + 9 * (i % 2), base - 5 - 8 * Math.floor(i / 2), 9, 9, ink, '#976442', '#ebb966')
    }
  }
  if (!natural) {
    car(p, x + w * 0.23, b - 2, false, id === 'hospital')
    for (const d of [-1, 1]) bush(p, x + d * (w * 0.5 - 6), b - 5, 6, true)
  }
}
function streetDetails(p: Pixel, a: Atlas, crisis: boolean) {
  const { r } = p
  for (const i of a.nodes) {
    const links = a.links[i]
    if (links.length < 2 || !links.some((e) => e.kind === 'main' || e.kind === 'street')) continue
    const { x, y } = location(i, a)
    if (links.length > 2 && r.chance(0.34)) streetLamp(p, x + 8, y + 5, r.chance(0.5), !crisis)
    if (links.length === 2 && r.chance(0.038)) {
      p.c.save()
      p.c.translate(x, y)
      p.c.scale(0.69, 0.69)
      car(p, 0, 6, Math.abs(row(links[0].a) - row(links[0].b)) >= 1, r.chance(0.21), crisis)
      p.c.restore()
    }
  }
}
function aftermath(p: Pixel, a: Atlas) {
  const { c, r } = p
  c.fillStyle = '#1b334443'
  c.fillRect(0, 0, MW, MH)
  for (const i of a.nodes) {
    if (!r.chance(0.07)) continue
    const { x, y } = location(i, a)
    const blood = r.chance(0.56)
    const ink = blood ? '#6d1615' : '#343531'
    p.oval(x, y, r.int(3, 9), r.int(2, 4), ink)
    for (let n = 0; n < 14; n++)
      p.box(
        x + r.int(-12, 11),
        y + r.int(-8, 9),
        r.int(1, 4),
        r.int(1, 3),
        blood ? r.pick(['#6a191c', '#a12c1d', '#4c1d19']) : '#4a483c'
      )
  }
  for (const s of a.sites) {
    if (s.id === 'home' || ['woods', 'cave', 'farm', 'park', 'orchard'].includes(s.id)) continue
    const variant = (s.gate + a.seed) % 3
    const u = s.x + s.w * T * (variant === 0 ? -0.16 : 0.16),
      v = s.y + T * (variant === 2 ? 0.26 : 1)
    p.frame(u, v, 9, 10, '#40322b', '#151c22')
    p.line(u + 1, v + 1, u + 5, v + 6, '#9ba28f')
    p.line(u + 5, v + 6, u + 9, v + 4, '#9ba28f')
    p.box(u + 8, v + 8, 2, 9, '#78251a')
    if (variant === 1) {
      p.line(u - 3, v + 9, u + 11, v - 2, '#77411e', 3)
      p.line(u - 3, v - 1, u + 11, v + 10, '#b88e5c', 2)
    } else if (variant === 2) {
      for (let i = 0; i < 4; i++) p.box(u - 6 + i * 4, v + 12 + (i % 2) * 2, 3, 2, '#9faca6')
    }
  }
  for (const z of a.zones) {
    const x = px(z.at),
      y = py(z.at)
    if (z.type === 'traffic') car(p, x, y + 6, false, false, true)
    else if (z.type === 'debris')
      for (let j = 0; j < 4; j++) stone(p, x + r.int(-12, 12), y + r.int(-4, 5), r.int(4, 7))
  }
}

/** The worker and the no-worker fallback execute identical deterministic drawing commands. */
export function paintTown(
  canvas: HTMLCanvasElement | OffscreenCanvas,
  a: Atlas,
  crisis: boolean,
  guardLevel: number,
  images: Sheets
) {
  canvas.width = MW * 2
  canvas.height = MH * 2
  const c = canvas.getContext('2d', { alpha: false })!
  c.scale(2, 2)
  c.imageSmoothingQuality = 'high'
  const p = new Pixel(c, new Random(a.seed * 17 + 103))
  sheets.set(p, images)
  landscape(p, a)
  c.imageSmoothingEnabled = false
  vegetation(p, a)
  c.imageSmoothingEnabled = true
  drawRoads(p, a)
  for (const b of a.blocks) block(p, b, a.region === 'city')
  for (const site of a.sites) landmark(p, site, a, guardLevel)
  streetDetails(p, a, crisis)
  if (crisis) aftermath(p, a)
}
