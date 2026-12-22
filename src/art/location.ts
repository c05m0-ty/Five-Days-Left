import { Pixel } from './pixel'
import { Random } from '../game/random'
import { areasFor, currentArea, type Landmark, type SiteKey } from '../game/areas'
import type { Game } from '../game/state'
import { PREP_DAYS } from '../game/world'

// Provisional scene geometry used by both drawing and hit testing until the room review.
export const palette: Record<SiteKey, [string, string, string]> = {
  market: ['#bd6136', '#e2bd75', '#997151'],
  hardware: ['#ac5b31', '#e8bc76', '#976445'],
  hospital: ['#498280', '#b5d3bf', '#607875'],
  school: ['#7a5844', '#e3c887', '#97886a'],
  park: ['#679259', '#b8bc73', '#608351'],
  cave: ['#5b605f', '#88918a', '#464948'],
  woods: ['#435b43', '#839e52', '#52653b'],
  orchard: ['#825234', '#e8ab4e', '#839055'],
  farm: ['#975936', '#d9ac5d', '#a38b49'],
  office: ['#536775', '#a0c9ce', '#647276'],
  housing: ['#9a654e', '#d9b67f', '#9a795d'],
  warehouse: ['#647076', '#c1b497', '#797268'],
  garage: ['#616868', '#bd8948', '#736558'],
  terminal: ['#566c77', '#d3c793', '#776e65'],
}
const outside = ['farm', 'park', 'orchard', 'woods', 'cave']
const ink = '#2e2627',
  cream = '#f7de9e',
  wood = '#67452f'
const grass = ['#637333', '#819247', '#4e6938', '#adad63']
const products = ['#c7693b', '#b79b50', '#658a6d', '#726151', '#b3bdb3', '#75513d']
export function areaLocations(n: number) {
  const points = [
    [
      [25, 55],
      [74, 45],
    ],
    [
      [18, 42],
      [50, 62],
      [82, 34],
    ],
    [
      [22, 32],
      [68, 27],
      [35, 69],
      [80, 65],
    ],
    [
      [16, 28],
      [51, 26],
      [83, 30],
      [31, 67],
      [69, 64],
    ],
    [
      [17, 28],
      [50, 26],
      [83, 29],
      [17, 67],
      [50, 65],
      [83, 68],
    ],
  ]
  return points[n - 2] || points[1]
}
function tree(p: Pixel, x: number, y: number, scale = 1) {
  const size = 15 * scale
  p.shadow(x, y, 9 * scale, 4)
  p.box(x - 3 * scale, y - size, 6 * scale, size, wood)
  for (const [dx, dy, j] of [
    [0, -2, 0],
    [-0.45, -1.33, 1],
    [0.46, -1.37, 2],
    [0, -2.1, 3],
  ]) {
    p.oval(x + dx * size, y + dy * size, size * 0.82, size * 0.8, '#354f37')
    p.oval(x + dx * size, y + dy * size - size * 0.24, size * 0.72, size * 0.72, grass[j])
  }
  for (let i = 0; i < 30; i++)
    p.box(x + p.r.int(-size, size), y - size * 1.8 + p.r.int(-size, size), 3, 2, p.r.pick(grass))
}
function block(p: Pixel, x: number, y: number, w: number, h: number, color: string, edge = cream) {
  p.frame(x, y, w, h, ink, color, edge)
  p.box(x + 2, y + 2, 2, h - 4, '#ffe7b034')
  p.box(x + w - 4, y + 1, 3, h - 2, '#37222465')
  p.box(x + 1, y + h - 3, w - 2, 2, '#302b2b54')
}
function shelves(p: Pixel, x: number, y: number, w: number, h: number, kind: Landmark, post: boolean) {
  block(p, x, y, w, h, wood, '#c28b55')
  for (let i = 0; i < 4; i++) {
    const sy = y + 5 + ((h - 6) / 4) * i
    p.frame(x + 3, sy, w - 6, h / 4 - 3, ink, '#483627')
    for (let j = 0; j < Math.floor((w - 9) / 10); j++) {
      const sx = x + 6 + j * 10,
        height = p.r.int(9, Math.floor(h / 4 - 7))
      if (post && p.r.chance(0.48)) continue
      const top = sy + h / 4 - height - 4
      block(p, sx, top, 9, height, kind === 'aid' ? '#cae2d0' : p.r.pick(products))
      p.box(sx + 2, top + 4, 5, 3, kind === 'aid' ? '#b94d3d' : cream)
      if (kind === 'books') p.box(sx + 3, top, 2, height, wood)
    }
    p.box(x + 4, sy + h / 4 - 3, w - 8, 2, '#ac7545')
  }
}
function cabin(p: Pixel, x: number, y: number, key: Landmark, color: string, post: boolean) {
  p.shadow(x, y + 8, 35, 10)
  if (key === 'tree' || key === 'garden') {
    tree(p, x - 15, y + 7)
    tree(p, x + 15, y + 10, 0.8)
    return
  }
  if (key === 'cave') {
    p.oval(x, y - 6, 31, 25, '#555551')
    p.oval(x, y - 3, 24, 20, '#74756c')
    p.oval(x, y + 3, 19, 14, '#242629')
    return
  }
  if (key === 'tent') {
    for (let i = 0; i < 40; i++) p.box(x - i * 0.8, y - 32 + i, 2 + i * 1.6, 1, i % 5 === 1 ? '#b87036' : '#d29845')
    for (let i = 0; i < 29; i++) p.box(x - i * 0.37, y - 22 + i, 1 + i * 0.7, 1, '#442b27')
    return
  }
  const side = p.r.int(22, 32)
  block(p, x - side, y - 21, side * 2, 31, '#d4b788')
  block(p, x - 7, y - 12, 14, 22, '#66432f')
  for (const dx of [-side + 5, 10]) block(p, x + dx, y - 12, side - 14, 12, post ? '#434844' : '#86b2af')
  for (let i = 0; i < 7; i++) block(p, x - side - 4 + i * 2, y - 22 - i * 3, 2 * side + 8 - i * 4, 6, color, '#e3b689')
  p.box(x - side - 1, y - 16, 2 * side + 2, 3, '#4a2d236f')
  if (key === 'aid') {
    p.box(x - 8, y - 35, 16, 13, '#eee9d8')
    p.box(x - 2, y - 34, 4, 10, '#c54735')
    p.box(x - 5, y - 31, 10, 4, '#c54735')
  }
  if (key === 'checkout')
    for (let i = 0; i < 8; i++) p.box(x - side + (i * side) / 4, y - 14, side / 4, 6, i % 2 ? '#b44931' : '#f1c981')
}
function neighborhood(p: Pixel, g: Game, id: SiteKey, post: boolean) {
  const zones = areasFor(g, id),
    [accent, wall, ground] = palette[id],
    out = outside.includes(id)
  const points = areaLocations(zones.length)
  p.box(0, 0, 384, 256, ground)
  for (let i = 0; i < 4500; i++)
    p.box(p.r.int(0, 384), p.r.int(0, 256), p.r.int(1, 4), 1, p.r.pick(['#100e0b21', '#ffffaf22', '#0c131424']))
  for (let j = 0; j < 3; j++) {
    const path = (x: number, y: number, u: number, v: number) => {
      const w = [15, 13, 10][j],
        o = Math.floor(w / 2)
      p.line(x - o, y - o, u - o, v - o, [wood, wall, out ? '#ad9061' : '#b4a28a'][j], w)
    }
    path(192, 256, 192, 126)
    for (const [x, y] of points) {
      const a = x * 3.84,
        b = y * 2.56 + 15
      path(a, b, a, 126)
      path(a, 126, 192, 126)
    }
  }
  for (let i = 0; i < 65; i++) {
    const x = p.r.int(0, 384),
      y = p.r.int(0, 256)
    if (
      Math.abs(y - 126) < 11 ||
      Math.abs(x - 192) < 12 ||
      points.some(([u, v]) => Math.abs(x - u * 3.84) < 45 && Math.abs(y - v * 2.56) < 52)
    )
      continue
    if (id === 'cave') {
      p.oval(x, y, 13, 9, '#444744')
      p.oval(x, y - 3, 11, 7, '#77766d')
    } else if (out || i % 2 === 0) tree(p, x, y, p.r.pick([0.4, 0.6, 0.75]))
    else {
      p.box(x, y, 14, 9, '#706450')
      p.frame(x + 1, y, 12, 7, '#493a2a', wall)
    }
  }
  for (const [i, a] of zones.entries()) {
    const [x, y] = points[i]
    cabin(p, x * 3.84, y * 2.56, a.landmark, accent, post)
  }
}
function landscape(p: Pixel, id: SiteKey, post: boolean) {
  const [dark, light, ground] = palette[id]
  p.box(0, 0, 384, 256, post ? '#8b8173' : '#91b8c0')
  for (let j = 0; j < 4; j++)
    for (let x = 0; x < 384; x += 2) {
      const y = 54 + j * 14 + Math.sin((x + 12 * j) / 23) * 15 + Math.cos(x / 45) * 16
      p.box(x, y, 2, 170, ['#939f86', '#758976', '#556c4c', '#5d753f'][j])
    }
  p.box(0, 128, 384, 128, ground)
  for (let i = 0; i < 24; i++) tree(p, p.r.int(-10, 385), p.r.int(116, 151), p.r.pick([1, 2, 1.4]))
  for (let i = 0; i < 80; i++) p.box(136 - i * 0.55, 176 + i, 96 + i * 1.6, 1, light)
  for (let i = 0; i < 1800; i++)
    p.box(p.r.int(0, 384), p.r.int(136, 256), p.r.int(1, 4), 1, p.r.pick(['#212b222d', '#fad98b4d']))
  if (id === 'cave') {
    p.box(0, 0, 384, 192, '#222a2a')
    for (let j = 0; j < 6; j++)
      for (let i = 0; i < 34; i++) {
        const y = p.r.int(4, 62) + Math.abs(i - 17) * 5 + j * 6
        p.oval(12 * i, y, p.r.int(9, 21), p.r.int(18, 54), p.r.pick([dark, '#4e504c', '#373e3a', '#303534']))
      }
    for (let i = 0; i < 38; i++)
      p.oval(p.r.int(0, 384), p.r.int(170, 194), p.r.int(4, 17), p.r.int(5, 14), p.r.pick([dark, '#6a6961', '#343632']))
    p.oval(183, 151, 64, 50, '#252827')
    p.oval(181, 155, 53, 47, '#141d1e')
  } else {
    tree(p, 25, 182, 6)
    tree(p, 358, 191, 5)
    if (id === 'orchard') for (let i = 0; i < 32; i++) p.oval(p.r.int(7, 66), p.r.int(23, 99), 3, 3, '#ba4320')
  }
}
function interior(p: Pixel, id: SiteKey, kind: Landmark, post: boolean) {
  const [accent, wall, ground] = palette[id]
  p.box(0, 0, 384, 256, wall)
  p.box(0, 107, 384, 62, accent)
  for (let y = 0; y < 169; y += 12)
    for (let x = -(y % 24); x < 384; x += 27) {
      p.box(x, y, 26, 11, p.r.chance(0.5) ? '#77654e21' : '#ffffdf19')
    }
  p.box(0, 165, 384, 91, ground)
  for (let y = 166; y < 256; y += 11) {
    p.box(0, y, 384, 1, '#36292655')
    for (let x = -(y % 37); x < 384; x += 67) p.box(x, y, 1, 11, '#46332866')
  }
  p.frame(0, 157, 384, 11, ink, wood, cream)
  const office = id === 'hospital' || id === 'office' || id === 'school'
  for (const x of [27, 240]) {
    block(p, x, 28, 106, 70, wood)
    p.box(x + 4, 32, 98, 62, post ? '#7c8c8d' : '#92c4c9')
    for (let u = 0; u < 94; u += 12) {
      const h = p.r.int(17, 41)
      p.box(x + 5 + u, 94 - h, 10, h, '#607972')
      for (let j = 0; j < 3; j++) p.box(x + 8 + u, 97 - h + j * 5, 3, 2, '#bdc39e')
    }
    for (let j = 1; j < 4; j++) p.box(x + j * 26, 29, 3, 67, wood)
    p.box(x + 3, 59, 100, 3, wood)
    p.frame(x - 4, 96, 114, 6, ink, wood, cream)
  }
  p.frame(0, 0, 384, 13, ink, accent, cream)
  for (const x of [95, 281]) {
    p.box(x, 0, 2, 22, ink)
    p.frame(x - 23, 18, 46, 8, ink, office ? '#71837b' : '#ae7042')
    p.box(x - 20, 25, 40, 3, post ? '#9f8766' : '#ffeebe')
  }
  if (id === 'school' || kind === 'books') {
    p.frame(99, 39, 185, 70, wood, '#38524c', '#cfab64')
    for (let j = 0; j < 5; j++)
      for (let k = 0; k < 10; k++) p.box(113 + k * 9, 54 + j * 8, p.r.int(2, 8), 1, '#e2e3c07f')
    p.frame(96, 106, 192, 5, wood, cream)
  }
  if (kind === 'tools' || id === 'hardware') {
    p.frame(104, 33, 173, 79, wood, '#815833', cream)
    for (let x = 115; x < 269; x += 14) {
      p.frame(x, 43, 4, p.r.int(27, 56), ink, '#b7a068')
      p.frame(x - 3, 44, 10, 6, ink, '#afaea0')
    }
  }
  if (kind === 'aid' || id === 'hospital') {
    p.frame(161, 41, 56, 43, ink, '#e9dfc2')
    p.box(183, 46, 11, 33, '#b04539')
    p.box(172, 57, 33, 11, '#b04539')
  }
  if (kind === 'bus' || id === 'garage') {
    block(p, 111, 87, 179, 66, accent)
    for (let i = 0; i < 5; i++) block(p, 122 + i * 31, 94, 27, 27, '#4d6a6e')
    for (const x of [140, 260]) {
      p.oval(x, 153, 14, 14, ink)
      p.oval(x, 153, 7, 7, '#797868')
    }
  }
  shelves(p, 7, 42, 78, 132, kind, post)
  shelves(p, 298, 55, 76, 120, kind, post)
}
function furniture(p: Pixel, kind: Landmark, id: SiteKey, post: boolean) {
  const [accent] = palette[id]
  p.shadow(190, 178, 92, 12, 0.27)
  if (kind === 'tent' || kind === 'camp') {
    for (let i = 0; i < 84; i++) p.box(178 - i, 95 + i, 1 + 2 * i, 1, i % 6 === 0 ? '#a76430' : '#c77d40')
    for (let i = 0; i < 58; i++) p.box(177 - i * 0.45, 120 + i, 1 + i * 0.9, 1, ink)
    p.line(178, 94, 277, 178, cream)
    p.line(178, 94, 86, 178, cream)
  } else if (kind === 'garden' || kind === 'tree') {
    for (let i = 0; i < 3; i++) {
      block(p, 76 + i * 78, 149, 76, 34, wood)
      for (let j = 0; j < 12; j++) {
        const x = 82 + i * 78 + j * 5
        const y = 149 - p.r.int(12, 40)
        p.box(x, y, 2, 149 - y, grass[0])
        p.oval(x, y + 5, 5, 9, p.r.pick(grass))
        p.oval(x + 2, y + 13, 4, 4, p.r.pick(grass))
      }
    }
  } else if (kind === 'bed') {
    for (let i = 0; i < 2; i++) {
      const x = 100 + i * 96
      block(p, x, 137, 78, 43, '#8d8167')
      block(p, x + 2, 130, 74, 32, '#bec9bb')
      block(p, x + 5, 129, 32, 16, '#e8dfc8')
    }
  } else if (kind === 'shelf' || kind === 'tools' || kind === 'utility' || kind === 'bus' || kind === 'cave') {
    for (let i = 0; i < 5; i++) {
      const x = 88 + 40 * i,
        h = p.r.int(1, 3)
      for (let j = 0; j < h; j++) {
        block(p, x, 148 - j * 30, 38, 31, accent)
        p.frame(x + 8, 156 - j * 30, 21, 9, wood, '#d4be84')
        p.box(x + 14, 158 - j * 30, 9, 2, ink)
      }
    }
    if (kind === 'tools') {
      p.frame(158, 104, 40, 10, ink, '#918c74')
      p.box(172, 113, 6, 28, wood)
    }
  } else {
    if (kind === 'checkout' && !post) {
      p.frame(204, 91, 26, 30, ink, '#dea56b')
      p.box(206, 92, 22, 8, ink)
      p.frame(196, 117, 41, 35, ink, '#78804e')
      p.box(211, 105, 3, 3, ink)
      p.box(223, 105, 3, 3, ink)
    }
    block(p, 96, 135, 193, 45, accent)
    block(p, 89, 130, 202, 9, wood)
    for (let j = 0; j < 7; j++) p.box(105 + j * 25, 145, 18, 26, '#3b271f3b')
    if (kind === 'food') {
      for (let j = 0; j < 28; j++) {
        const x = 97 + j * 7,
          h = p.r.int(9, 21)
        block(p, x, 129 - h, 7, h, p.r.pick(products))
      }
    } else {
      p.frame(128, 101, 40, 26, ink, '#233838', '#587c7b')
      p.box(132, 105, 31, 18, post ? '#1b2727' : '#66a19b')
      p.box(144, 125, 8, 6, ink)
      for (let j = 0; j < 6; j++) block(p, 230 + j * 6, 114, 6, 15, p.r.pick(products))
    }
  }
  if (post) {
    for (let i = 0; i < 24; i++) p.box(p.r.int(23, 354), p.r.int(178, 239), p.r.int(1, 8), 2, '#4d211faa')
    for (let i = 0; i < 4; i++) p.line(68 + i * 65, 60, 64 + i * 65, 93, '#251d1dcc')
  }
}
export function drawPlace(c: CanvasRenderingContext2D, g: Game) {
  const id = g.visit!.place as SiteKey,
    post = g.day >= PREP_DAYS
  const area = currentArea(g, id)
  const hash = (id + (area?.key || '')).split('').reduce((n, k) => (n * 31 + k.charCodeAt(0)) | 0, g.config.seed)
  const p = new Pixel(c, new Random(hash))
  c.clearRect(0, 0, 384, 256)
  if (!area) neighborhood(p, g, id, post)
  else {
    if (outside.includes(id) && !['books', 'desk', 'shelf', 'tools'].includes(area.landmark)) landscape(p, id, post)
    else interior(p, id, area.landmark, post)
    furniture(p, area.landmark, id, post)
  }
  const v = c.createLinearGradient(0, 0, 0, 256)
  v.addColorStop(0, '#0f141b68')
  v.addColorStop(0.42, '#ffd38d0a')
  v.addColorStop(1, '#0f14183d')
  c.fillStyle = v
  c.fillRect(0, 0, 384, 256)
}
