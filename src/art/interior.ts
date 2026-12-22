import { Pixel } from './pixel'
import { Random } from '../game/random'
import { entries, items, type PlanId } from '../game/items'
import { supply, inCrisis, nightThreat } from '../game/rules'
import { equipped } from '../game/combat'
import type { Game } from '../game/state'
import type { Region } from '../game/world'
import { integrity } from '../game/construction'

// Two-by-two sample atlases. Metrics are kept separate from saves and gameplay so room
// placement can be revised after art review. All coordinates are in a 384 × 256 view.
export const rooms = ['living', 'kitchen', 'studio', 'yard'] as const
export type Room = (typeof rooms)[number]
export const roomTitle = (room: Room, region: Region) =>
  ({ living: '客厅', kitchen: '厨房', studio: '卧室与工坊', yard: region === 'city' ? '露台' : '后院' })[room]
export const anchors = {
  rural: {
    door: [22, 40, 52, 122],
    window: [119, 37, 90, 64],
    fridge: [10, 66, 46, 108],
    shelf: [319, 45, 54, 129],
    coat: 254,
    desk: 280,
    bedWindow: 173,
    plot: 45,
  },
  suburb: {
    door: [20, 49, 48, 116],
    window: [111, 26, 93, 77],
    fridge: [10, 52, 47, 126],
    shelf: [321, 47, 56, 133],
    coat: 309,
    desk: 298,
    bedWindow: 211,
    plot: 79,
  },
  city: {
    door: [12, 39, 55, 131],
    window: [111, 31, 116, 72],
    fridge: [10, 47, 56, 145],
    shelf: [321, 34, 53, 140],
    coat: 289,
    desk: 285,
    bedWindow: 169,
    plot: 43,
  },
} as const
export type Anchor = { room: Room; x: number; y: number }
export function placements(region: Region): Record<PlanId, Anchor> {
  const a = anchors[region],
    city = region === 'city'
  return {
    boards: { room: 'living', x: a.window[0] + a.window[2] / 2, y: 99 },
    door: { room: 'living', x: a.door[0] + a.door[2] / 2, y: 160 },
    bell: { room: 'living', x: a.door[0] + a.door[2] + 12, y: 100 },
    camera: { room: 'living', x: 43, y: 32 },
    radio: { room: 'living', x: 246, y: 121 },
    curtains: { room: 'studio', x: a.bedWindow + 32, y: 109 },
    bed: { room: 'studio', x: 48, y: 183 },
    generator: { room: 'studio', x: 294, y: 130 },
    stove: { room: 'kitchen', x: 263, y: 126 },
    filter: { room: 'kitchen', x: 184, y: 119 },
    rain: { room: 'yard', x: region === 'rural' ? 300 : 307, y: 189 },
    solar: { room: 'yard', x: 273, y: 63 },
    garden: { room: 'yard', x: a.plot, y: city ? 171 : 219 },
    fence: { room: 'yard', x: 215, y: city ? 93 : 124 },
    wall: { room: 'yard', x: 109, y: city ? 142 : 154 },
    barricade: { room: 'yard', x: 220, y: 184 },
  }
}
const wood = '#643e2b',
  ink = '#261f21',
  edge = '#ebbc71',
  metal = '#587170'
function crate(p: Pixel, x: number, y: number, w: number, h: number, color: string) {
  p.frame(x, y, w, h, ink, color, edge)
  p.box(x + 2, y + h - 3, w - 4, 1, '#452922')
  p.box(x + 2, y + 2, 2, h - 4, '#f9ce7d54')
  p.box(x + w - 4, y + 2, 2, h - 4, '#321c1c92')
}
function stores(p: Pixel, g: Game, x: number, y: number, w: number, h: number, food: boolean, rows: number) {
  const quantity = food ? supply(g, 'food') : supply(g, 'water')
  const n = Math.min(rows * 4, Math.ceil(quantity / (food ? 1.25 : 1.5)))
  const colors = ['#c65830', '#bc963d', '#857837', '#9e442c', '#ceab72']
  for (let i = 0; i < n; i++) {
    const height = food ? 12 + ((i * 31) % 7) : 15 + ((i * 7) % 5)
    const cx = x + 2 + ((i % 4) * w) / 4,
      cy = y + h - (Math.floor(i / 4) * h) / rows - height
    if (food) {
      crate(p, cx, cy, Math.floor(w / 4) - 2, height, colors[i % colors.length])
      p.box(cx + 2, cy + height * 0.35, w / 4 - 6, 4, '#ede2b3')
      p.box(cx + 3, cy + height * 0.35 + 1, 2, 2, '#975131')
    } else {
      p.frame(cx + 2, cy + 3, 9, height - 3, '#304647', '#628f9b', '#bed6cd')
      p.box(cx + 4, cy, 5, 4, '#4683a0')
      p.box(cx + 4, cy + 5, 1, 5, '#effff7')
      p.box(cx + 2, cy + height - 7, 9, 4, '#cedbcf')
    }
  }
}
export function outsideCount(g: Game) {
  if (!inCrisis(g)) return 0
  return Math.min(9, 1 + Math.floor(nightThreat(g).high / 4) + (g.event?.id === 'shadow' ? 3 : 0))
}
function windowFigures(p: Pixel, g: Game, x: number, y: number, w: number, h: number) {
  const c = p.c
  // UI-09: Render weather outside indoor windows (rain streaks, fog haze, heat glare)
  if (g.weather === 'rain' || g.weather === 'fog' || g.weather === 'heat') {
    c.save()
    c.beginPath()
    c.rect(x, y, w, h)
    c.clip()
    if (g.weather === 'rain') {
      p.box(x, y, w, h, '#203b525c')
      for (let i = -h; i < w + h; i += 10) {
        p.line(x + i, y, x + i - 14, y + h, '#a8dbf075', 1)
      }
      p.box(x, y + h - 4, w, 4, '#79a8be66')
    } else if (g.weather === 'fog') {
      p.box(x, y, w, h, '#d7e3de54')
      p.box(x, y + h * 0.45, w, h * 0.55, '#c2d1cc42')
    } else if (g.weather === 'heat') {
      p.box(x, y, w, h, '#ffd2753d')
      p.box(x, y, w, h * 0.35, '#fff0b844')
    }
    c.restore()
  }
  const n = outsideCount(g)
  if (!n) return
  c.save()
  c.beginPath()
  c.rect(x, y, w, h)
  c.clip()
  p.box(x, y, w, h, '#3b363f77')
  for (let i = 0; i < n; i++) {
    const cx = x + ((w - 12) * (i + 0.5)) / n + 6 + (i % 2 ? -2 : 2),
      cy = y + Math.round(h * 0.6) + ((i + g.day) % 3) * 2 - 3
    p.box(cx - 5, cy - 8, 10, 11, '#202728')
    p.box(cx - 4, cy - 5, 8, 7, '#5d6752')
    p.box(cx - 6, cy + 3, 13, 17, '#333939')
    p.box(cx - 3, cy - 3, 2, 2, '#efae6b')
    p.box(cx + 2, cy - 3, 1, 1, '#ea8257')
    p.line(cx + 4, cy + 7, cx + 10, cy - 1, '#393f37', 3)
  }
  p.box(x + w / 2 - 1, y, 3, h, '#412e25')
  p.box(x, y + h * 0.34, w, 2, '#322c24')
  c.restore()
}
// Keep construction previews inside each room's visible surfaces. Deployment,
// stock and wear live in game state and are independent of these preview anchors.
export const garagePreview = { rural: [323, 72, 59, 101], suburb: [215, 78, 102, 78], city: null } as const
function garage(p: Pixel, region: Region) {
  const rect = garagePreview[region]
  if (!rect) return
  const [x, y, w, h] = rect
  const country = region === 'rural'
  p.shadow(x + w / 2, y + h, w * 0.58, 5, 0.45)
  p.frame(x - 2, y - 3, w + 4, h + 3, ink, '#795d44', '#dbab69')
  p.frame(x, y, w, h, ink, '#29282a')
  if (country) {
    for (let i = 0; i < 10; i++) {
      const left = x + 2 + i * 5.5
      p.box(left, y + 2, 5, h - 4, ['#8b5535', '#79492f', '#6e402f', '#72422b'][i % 4])
      p.box(left, y + 2, 1, h - 4, '#dc985743')
      for (let j = 0; j < 3; j++) p.box(left + 2 + (i % 2), y + 11 + j * 27 + (i % 5) * 2, 1, 9, '#442a256a')
    }
    p.line(x + 3, y + h - 18, x + w - 6, y + 14, '#3f291f', 4)
    p.line(x + 3, y + h - 19, x + w - 6, y + 13, '#86522f', 3)
    for (const top of [y + 12, y + h - 18]) {
      p.frame(x + 1, top, w - 2, 7, '#34241e', '#864924', '#da9b61')
      for (const side of [x + 5, x + w - 7]) p.box(side, top + 2, 2, 2, '#d4b887')
    }
    p.frame(x + 4, y + h * 0.5, 9, 5, ink, metal)
  } else {
    for (let top = y + 3; top < y + h - 3; top += 5) {
      p.box(x + 2, top, w - 4, 4, '#67736d')
      p.box(x + 2, top, w - 4, 1, '#a09678')
      p.box(x + 2, top + 3, w - 4, 1, '#333c36')
    }
    for (let i = 0; i < 4; i++) {
      p.frame(x + 7 + 23 * i, y + 10, 19, 11, ink, '#3c4a46', '#b7b393')
      p.box(x + 9 + 23 * i, y + 12, 10, 2, '#78867a')
    }
    p.box(x + 3, y + 1, w - 6, 6, '#15161650')
    p.box(x + 2, y + 2, 6, h - 4, '#25232249')
    p.box(x + w - 5, y + 2, 3, h - 4, '#11161163')
    p.frame(x + w / 2 - 8, y + h - 12, 16, 5, ink, metal)
  }
  p.frame(x - 3, y - 5, w + 6, 5, ink, country ? '#774729' : '#574638', '#d6ae70')
}
function barrel(p: Pixel, region: Region, raw: number) {
  const x = region === 'rural' ? 282 : 289,
    y = region === 'rural' ? 135 : 137
  p.shadow(x + 17, y + 44, 24, 5, 0.54)
  p.frame(x, y, 36, 44, ink, '#36535c', '#afbeb5')
  p.box(x + 4, y, 17, 42, '#476a75')
  p.box(x + 7, y, 5, 42, '#6e9496')
  p.box(x + 30, y, 5, 42, '#162d378c')
  for (const top of [y + 8, y + 32]) p.frame(x - 1, top, 38, 4, ink, '#758480', '#9ba494')
  p.oval(x + 18, y, 18, 5, ink)
  p.oval(x + 18, y, 16, 4, '#608480')
  p.oval(x + 18, y, 14, 3, raw ? '#466676' : '#283435')
  if (raw) p.box(x + 10, y - 1, 10, 1, '#a5d2cf')
  p.frame(x + 23, y + 11, 5, 21, ink, '#929e90')
  const fill = Math.min(18, Math.max(0, Math.round(raw * 1.5)))
  p.box(x + 24, y + 31 - fill, 3, fill, '#80c4d3')
  p.frame(x + 9, y + 37, 8, 5, ink, '#ba9153')
  p.box(x + 9, y + 35, 8, 2, '#be5e31')
  // Run the downpipe behind the local water control and out to the eave.
  const end = region === 'rural' ? 321 : region === 'suburb' ? 327 : 353
  p.line(end, 70, end, y - 11, ink, 5)
  p.line(end, y - 12, x + 20, y - 12, ink, 5)
  p.line(x + 20, y - 12, x + 20, y - 3, ink, 5)
  p.line(end + 1, 70, end + 1, y - 11, '#73827d', 2)
  p.line(end + 1, y - 11, x + 21, y - 11, '#99a597', 2)
  p.line(x + 21, y - 11, x + 21, y - 3, '#73827d', 2)
}
function plot(p: Pixel, x: number, y: number, remaining: number | undefined, watered: boolean, drip: boolean) {
  p.shadow(x, y + 9, 13, 3, 0.44)
  p.frame(x - 10, y - 2, 22, 12, '#402a1f', '#6e3e24', '#c18650')
  p.box(x - 9, y - 1, 20, 5, watered ? '#332019' : '#553422')
  p.box(x - 10, y + 4, 22, 1, '#be7b43')
  p.box(x - 9, y + 8, 20, 1, '#4c291b')
  p.box(x - 8, y + 6, 1, 1, '#d2ac77')
  p.box(x + 8, y + 6, 1, 1, '#d2ac77')
  if (drip) {
    p.box(x - 11, y + 2, 23, 2, '#272820')
    p.box(x - 5, y + 2, 2, 2, '#4790a8')
    p.box(x + 4, y + 2, 2, 2, '#4790a8')
  }
  if (!remaining) return
  const growth = 2 + Math.floor((15 - remaining) * 0.72) + (watered ? 3 : 0)
  for (let j = 0; j < 3; j++) {
    const stem = x - 6 + j * 6,
      tip = y - growth + ((j * 7 + x) % 5) - 1
    const dark = watered ? '#30471c' : '#574522'
    const leaf = watered ? '#5c881f' : '#998023'
    const light = watered ? '#a0bb39' : '#c39e47'
    p.line(stem, y + 1, stem + (j - 1), tip, dark, 2)
    for (let i = 0; i < Math.max(3, Math.floor(growth / 2)); i++) {
      const side = (i + j) % 2 ? 1 : -1
      const yy = tip + i * 2
      p.line(stem, yy + 2, stem + side * 3, yy, dark, 2)
      p.line(stem, yy + 1, stem + side * 3, yy - 1, leaf, 2)
      p.box(stem + side * 3, yy - 1, 2, 1, light)
    }
    if (remaining <= 7) {
      p.oval(stem + 1, tip + 5 + j, 2, 2, '#812e18')
      p.box(stem, tip + 4 + j, 3, 3, '#d94e1f')
      p.box(stem, tip + 4 + j, 1, 1, '#f79d4c')
    }
  }
}
export function drawInterior(c: CanvasRenderingContext2D, g: Game, room: Room) {
  c.clearRect(0, 0, 384, 256)
  const p = new Pixel(c, new Random(g.config.seed)),
    a = anchors[g.config.region]
  const built = (id: PlanId) => g.built.includes(id)
  const b = g.home,
    city = g.config.region === 'city'
  if (room === 'living') {
    const [x, y, w, h] = a.door
    const [u, v, l, t] = a.window
    windowFigures(p, g, u, v, l, t)
    if (built('door')) {
      p.frame(x, y, w, h, ink, '#646461', '#d5c9aa')
      p.frame(x + 3, y + 4, w - 6, h - 6, ink, '#425053', '#99a19a')
      for (let k = 0; k < 2; k++) {
        p.frame(x + 7, y + 15 + k * 47, w - 14, 41, '#26302f', '#535e5c', '#949993')
        p.frame(x + 10, y + 19 + k * 47, w - 20, 33, '#757f75', '#465153')
      }
      p.frame(x + w / 2 - 2, y + 40, 5, 5, ink, '#ffd780')
      p.frame(x + w - 10, y + 53, 7, 18, '#191f22', '#a08c62')
      p.box(x + w - 16, y + 60, 12, 3, edge)
      for (let i = 0; i < 4; i++) p.frame(x - 1, y + 10 + i * 27, 5, 7, ink, metal)
    }
    if (built('boards')) {
      for (let k = 0; k < 3; k++) {
        const start = u - 7,
          end = u + l + 4,
          sy = v + Math.round(t * [0.09, 0.33, 0.78][k]),
          ey = sy + (k === 1 ? -5 : 3)
        for (let j = 0; j < 7; j++)
          p.line(start, sy + j, end, ey + j, [ink, edge, '#996339', '#ac7041', '#845334', wood, ink][j])
        p.box(start + 3, sy + 2, 3, 3, ink)
        p.box(start + 3, sy + 2, 2, 1, '#d9ddc3')
        p.box(end - 3, ey + 2, 3, 3, ink)
        p.box(end - 3, ey + 2, 2, 1, '#d9ddc3')
      }
    }
    if (built('bell')) {
      p.frame(x + w + 6, y + 35, 13, 17, ink, wood, edge)
      p.oval(x + w + 12, y + 40, 4, 4, '#eab64d')
      p.box(x + w + 11, y + 44, 2, 12, '#eac984')
    }
    if (built('camera')) {
      p.line(32, 10, 32, 18, ink, 3)
      p.frame(30, 13, 21, 10, ink, '#c3c5ac', '#eddfc0')
      p.frame(44, 16, 9, 9, ink, '#414849')
      p.box(49, 19, 2, 2, '#ff5d3c')
    }
    if (built('radio')) {
      p.line(236, 103, 243, 81, ink, 1)
      p.frame(232, 104, 22, 14, ink, '#585343', edge)
      for (let i = 0; i < 4; i++) p.box(235, 107 + i * 2, 9, 1, ink)
      p.box(246, 108, 5, 3, '#fbbc54')
    }
    // Hanging outdoor kit and stacked supplies remain visible even when their controls are hidden.
    const bag = equipped(g, 'bag')
    if (bag) {
      p.frame(a.coat - 6, 65, 13, 11, ink, wood)
      crate(p, a.coat - 11, 71, 23, 27, '#656744')
      p.frame(a.coat - 8, 81, 17, 10, ink, '#87764c', edge)
    }
    if (g.inventory.pan || g.inventory.bat || g.inventory.axe) {
      p.line(a.coat - 21, 67, a.coat - 25, 96, ink, 4)
      if (g.inventory.axe) p.frame(a.coat - 26, 66, 13, 9, ink, metal)
      else if (g.inventory.bat) p.line(a.coat - 22, 66, a.coat - 24, 80, '#dab273', 3)
      else {
        p.oval(a.coat - 23, 92, 8, 8, ink)
        p.oval(a.coat - 22, 92, 6, 6, '#454d49')
      }
    }
    if (g.event?.id === 'neighbor') p.frame(x + 7, y + h, 19, 9, wood, '#eee2bb')
    if (g.event?.id === 'delivery' || g.orders.some((o) => o.arrival === g.day + 1))
      crate(p, x + w - 9, y + h - 14, 28, 22, '#bb8141')
    if (g.event?.id === 'stray') {
      p.oval(112, 171, 10, 6, '#cb7d3d')
      p.oval(104, 166, 6, 6, '#e8ab67')
      p.box(99, 158, 3, 7, wood)
      p.box(107, 158, 3, 7, wood)
      p.box(102, 165, 5, 1, ink)
    }
  } else if (room === 'kitchen') {
    const [x, y, w, h] = a.fridge
    // Glass inventory inset and pantry racks use quantities, including leftovers.
    p.frame(x + 3, y + 6, w - 6, h - 12, '#302a25', '#bec5bb', '#f6e6ce')
    p.frame(x + 5, y + 9, w - 10, h - 19, '#78857e', '#243635')
    for (let k = 1; k < 4; k++) p.box(x + 5, y + 9 + ((h - 19) * k) / 4, w - 10, 2, '#888d83')
    stores(p, g, x + 5, y + 9, w - 10, h - 19, false, 4)
    p.box(x + 7, y + 11, 2, h - 26, '#daebef40')
    p.box(x + w - 7, y + h / 2, 3, 17, ink)
    const [u, v, l, t] = a.shelf
    for (let k = 0; k < 5; k++) p.box(u, v + (t * k) / 5 + 1, l, 2, '#573122')
    stores(p, g, u, v, l, t, true, 5)
    if (built('filter')) {
      p.frame(175, 87, 16, 26, ink, '#9cbbb6', '#d2eded')
      p.box(177, 96, 12, 13, '#638f9d')
      p.frame(173, 112, 20, 5, ink, metal)
      p.line(191, 108, 202, 108, metal, 3)
      p.box(201, 108, 2, 6, ink)
    }
    if (built('stove')) {
      p.frame(247, 111, 35, 9, ink, '#585355', edge)
      for (let k = 0; k < 11; k++) p.box(251 + k * 2, 106 + Math.abs(5 - k) * 0.7, 2, 6, k % 2 ? '#ffc757' : '#e65a1e')
      p.frame(250, 96, 23, 12, ink, '#854a33', '#cad3c0')
      p.box(248, 94, 27, 3, ink)
      p.box(258, 92, 5, 2, ink)
    }
  } else if (room === 'studio') {
    windowFigures(p, g, a.bedWindow, 46, 66, 60)
    if (built('curtains')) {
      p.box(a.bedWindow - 7, 36, 84, 4, wood)
      for (let i = 0; i < 16; i++)
        p.box(a.bedWindow - 6 + i * 5, 40, 5, 72 - (i % 3), ['#303634', '#424b48', '#242b2e', '#343c3c'][i % 4])
    }
    if (built('bed')) {
      p.frame(6, 151, 87, 33, ink, '#575f5b', edge)
      p.frame(9, 154, 80, 22, ink, '#748874', '#e1c990')
      p.frame(12, 156, 27, 13, wood, '#e6dcc1')
      for (let i = 0; i < 5; i++) p.box(49 + i * 8, 155, 3, 20, '#42545e')
    }
    if (built('generator')) {
      crate(p, 276, 106, 30, 20, metal)
      p.oval(288, 115, 8, 8, ink)
      p.oval(288, 115, 6, 6, '#aa733f')
      p.line(288, 114, 302, 101, '#292830', 3)
      p.box(301, 99, 7, 4, edge)
    }
    const suit = equipped(g, 'suit')
    if (suit) {
      const x = g.config.region === 'suburb' ? 148 : 112
      p.line(x, 62, x, 70, ink, 2)
      p.line(x, 69, x + 12, 74, ink)
      p.line(x, 69, x - 12, 74, ink)
      p.frame(x - 15, 74, 31, 20, ink, metal)
      p.frame(x - 10, 75, 21, 29, ink, '#737857', edge)
      p.box(x, 75, 2, 27, ink)
      p.box(x - 7, 81, 6, 5, '#433d34')
      p.box(x + 3, 81, 6, 5, '#433d34')
    }
    const stock = entries(g.inventory).filter(([id]) => items[id].power || items[id].cat === 'tool')
    for (let i = 0; i < Math.min(stock.length, 6); i++)
      crate(p, 279 + i * 14, 153 - (i % 2) * 5, 12, 15 + (i % 2) * 5, i % 2 ? wood : '#646e58')
  } else {
    const rural = g.config.region === 'rural'
    const y = city ? 110 : rural ? 131 : 117
    const left = city ? 48 : rural ? 37 : 81,
      right = city ? 269 : rural ? 253 : 200
    if (built('fence')) {
      for (let x = left; x < right; x += 10) {
        const top = y - 25 + p.r.int(-2, 2)
        p.frame(x, top, 6, y + 26 - top, '#362318', '#7f492c', '#dc9e62')
        p.box(x + 1, top + 1, 1, y + 21 - top, '#c07d49')
        p.box(x + 2, top - 1, 3, 1, '#ac733a')
        p.box(x + 2, y + 8, 3, 16, '#321f1550')
      }
      for (let i = 0; i < 2; i++) {
        const top = y - 17 + i * 22
        p.frame(left - 2, top, right - left + 8, 5, '#37251e', '#874b26', '#bc7f4b')
        for (let x = left; x < right; x += 10) p.box(x + 2, top + 2, 2, 1, '#37251e')
      }
      for (const x of [left, right - 4]) {
        p.frame(x, y - 30, 8, 59, ink, wood, '#d5a25e')
        p.frame(x - 1, y - 31, 10, 5, ink, '#aa693b', '#e4b474')
        p.box(x + 2, y - 25, 1, 51, '#af7241')
        p.box(x + 1, y + 20, 6, 8, '#36231864')
      }
    }
    if (built('wall')) {
      for (let j = 0; j < 5; j++)
        for (let x = left - 3; x < right - 5; x += 16)
          p.frame(
            x + (j % 2) * 4,
            y + 5 + j * 6,
            16,
            7,
            '#706457',
            ['#984932', '#914832', '#a15841'][p.r.int(0, 2)],
            '#b87155'
          )
      p.frame(left - 5, y, right - left + 16, 6, '#574135', '#897264', '#c5b099')
    }
    if (g.home.garage) garage(p, g.config.region)
    if (built('barricade')) {
      for (let i = 0; i < 5; i++) crate(p, 181 + i * 15, 160 - (i % 2) * 7, 23, 15, '#947752')
      p.frame(185, 149, 74, 9, ink, '#d38826')
      for (let i = 0; i < 6; i++) p.line(191 + i * 12, 149, 187 + i * 12, 155, ink, 3)
    }
    if (built('solar')) {
      p.line(252, 45, 247, 70, ink, 3)
      p.line(291, 45, 297, 69, ink, 3)
      p.frame(235, 15, 76, 39, ink, '#456d88', '#e0e0cb')
      for (let i = 0; i < 8; i++) p.box(237 + i * 10, 17, 1, 35, '#b9c6ca')
      for (let i = 0; i < 4; i++) p.box(236, 18 + i * 11, 74, 1, '#899eae')
    }
    if (built('rain')) barrel(p, g.config.region, b.raw)
    if (built('garden')) {
      const garden = city ? 157 : rural ? 190 : 185
      for (let i = 0; i < Math.max(1, b.beds.length); i++) {
        const row = Math.floor(i / 3)
        const x = a.plot + ((i % 3) - 1) * 22 - row * 7
        plot(p, x, garden + row * 19, b.beds[i], b.watered || g.weather === 'rain', b.mounted.includes('A01'))
      }
    }
  }
  for (const [id, a] of Object.entries(placements(g.config.region))) {
    if (a.room === room && built(id as PlanId) && integrity(g, id as PlanId) < 40) {
      p.line(a.x - 5, a.y - 21, a.x, a.y - 15, ink, 2)
      p.line(a.x, a.y - 15, a.x - 2, a.y - 10, ink, 2)
    }
  }
}
