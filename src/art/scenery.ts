import { ink, Pixel } from './pixel'

const leaves = [
  ['#233e32', '#28543c', '#3e713e', '#619542', '#8cb446', '#c5d753'],
  ['#1b3933', '#275444', '#356f48', '#4c8c47', '#73aa4b', '#b6cd5e'],
  ['#293e30', '#365736', '#59763a', '#819637', '#aeb63e', '#ddd45d'],
  ['#1d3930', '#284e36', '#366742', '#538441', '#7da44b', '#abc34d'],
  ['#3f3828', '#714931', '#a86328', '#cd8a2d', '#e9ac36', '#ffda62'],
  ['#203733', '#264b41', '#356851', '#437e58', '#649d59', '#a2c269'],
]
type Palette = typeof leaves[number]

function tuft(p: Pixel, x: number, y: number, size: number, pal: Palette, shade: number) {
  const { r } = p
  const w = Math.round(size)
  const h = Math.round(size * .72)
  p.oval(x, y, w, h, pal[shade])
  p.oval(x - 1, y - 1, Math.max(1, w - 1), h - 1, pal[shade + 1])
  p.oval(x - w / 3, y - h / 2, w / 2, h / 2, pal[shade + 2])
  for (let n = 0; n < size * 1.6; n++) {
    const dx = r.int(-w, w - 1)
    const dy = r.int(-h, h - 1)
    if (dx * dx + dy * dy > w * w) continue
    const step = r.chance(.55) ? 0 : 1
    p.box(x + dx, y + dy, r.int(1, 3), r.int(1, 2), pal[shade + (dx + dy < 0 ? step + 1 : step)])
  }
}

function tree(p: Pixel, x: number, y: number, w: number, pal: Palette, pine: boolean) {
  const { r } = p
  const trunk = '#4f4630'
  const base = y - Math.round(w * .55)
  p.oval(x, y, w * .37, 1, pal[0])
  p.box(x - 2, base - 5, 5, y - base + 6, ink)
  p.box(x - 1, base - 4, 3, y - base + 4, trunk)
  p.box(x - 1, base - 4, 1, y - base + 3, '#97733b')
  p.line(x, y - 3, x - 4, y, trunk)
  p.line(x + 1, y - 5, x + 3, y, trunk)
  if (pine) {
    for (let step = 0; step < 4; step++) {
      const wid = Math.round(w * (.87 - step * .15))
      const yy = base - Math.round(step * w * .6)
      for (let row = 0; row <= wid * 1.55; row++) {
        const u = Math.round(wid - row / 1.6)
        const offset = r.int(0, 1)
        p.box(x - u - offset, yy - row, u * 2 + offset * 2 + 1, 1, pal[0])
        if (row < 2) continue
        p.box(x - u, yy - row, u * 2, 1, pal[1])
        p.box(x - u, yy - row, u * 1.4, 1, pal[2])
        p.box(x - u, yy - row, Math.max(1, Math.round(u * .63)), 1, pal[3])
        if (r.chance(.66)) p.box(x - u + r.int(-1, 1), yy - row, 2, 1, pal[4])
        if (r.chance(.5)) p.box(x + r.int(-u, u), yy - row, 2, 1, pal[r.int(1, 4)])
      }
    }
    return
  }
  const mid = base - Math.round(w * .74)
  p.oval(x, mid, w, w, pal[0])
  p.oval(x, mid - 1, w - 1, w - 1, pal[1])
  const lobes = [[.44, .6], [-.22, .62], [.68, .18], [-.73, .2], [.12, .23], [.53, -.4], [-.56, -.33], [-.1, -.66]]
  for (const [dx, dy] of lobes) {
    const u = x + Math.round(dx * w), v = mid + Math.round(dy * w)
    const size = Math.round(w * r.int(37, 50) / 100)
    p.oval(u, v, size + 1, Math.round(size * .72) + 1, pal[0])
  }
  for (const [dx, dy] of lobes) {
    const u = x + Math.round(dx * w), v = mid + Math.round(dy * w)
    const shade = dy > .45 || dx > .4 && dy > 0 ? 1 : dx + dy < -.55 ? 3 : 2
    tuft(p, u, v, w * r.int(38, 48) / 100, pal, shade)
    if (w >= 11) {
      tuft(p, u + r.int(-4, 4), v + r.int(-2, 1), w * .25, pal, shade)
    }
  }
  for (let i = 0; i < w; i++) {
    const u = x + r.int(-w, w), v = mid - r.int(0, w)
    if ((u - x) ** 2 + (v - mid) ** 2 < w ** 2) p.box(u, v, r.int(1, 2), 1, pal[r.int(3, 5)])
  }
}

export function drawTree(p: Pixel, x: number, y: number, w = 10, pine = false, autumn = false) {
  const pal = pine ? leaves[5] : autumn ? leaves[4] : p.r.pick(leaves.slice(0, 4))
  p.shadow(x + w * .4, y, w * 1.15, w * .42, .29)
  tree(p, x, y, w, pal, pine)
}

export function bush(p: Pixel, x: number, y: number, size = 5, flowers = false) {
  const pal = p.r.pick(leaves.slice(0, 4))
  p.oval(x + 1, y, size + 1, Math.round(size / 2), pal[0])
  tuft(p, x, y - size * .4, size, pal, 2)
  tuft(p, x - 1, y - size * .85, size * .74, pal, 3)
  if (flowers) {
    for (let j = 0; j < 4; j++) {
      const u = x + p.r.int(-size + 1, size - 1), v = y - p.r.int(1, size)
      p.box(u, v, 2, 1, p.r.pick(['#eed667', '#ff9970', '#e8e9c3']))
    }
  }
}

export function fence(p: Pixel, x: number, y: number, length: number, vertical = false, white = false) {
  const light = white ? '#efe0bd' : '#d4a669'
  const mid = white ? '#b9ab88' : '#966039'
  const dark = white ? '#675e46' : '#694329'
  const a = vertical ? 0 : 1, b = 1 - a
  if (length < 0) return
  for (let i = 1; i < 6; i += 4) {
    p.box(x, y - i, a * length + 1, b * length + 2, dark)
    p.box(x, y - i, a * length + 1, b * length + 1, light)
  }
  for (let i = 0; i <= length; i += 7) {
    const u = x + i * a, v = y + i * b
    p.box(u, v - 7, 3, 9, dark)
    p.box(u, v - 7, 2, 8, mid)
    p.box(u, v - 7, 1, 7, light)
    p.box(u, v - 7, 2, 1, light)
  }
}

export function bench(p: Pixel, x: number, y: number) {
  p.shadow(x + 1, y, 9, 2)
  for (const off of [-6, 5]) p.box(x + off, y - 8, 2, 9, ink)
  p.frame(x - 8, y - 8, 16, 4, '#553921', '#98583c', '#ecb16a')
  p.frame(x - 9, y - 4, 18, 4, '#58321f', '#bb7542', '#ecb16a')
}

export function streetLamp(p: Pixel, x: number, y: number, flip = false, lit = false) {
  const d = flip ? -1 : 1
  p.shadow(x + 3, y, 5, 1)
  p.box(x - 1, y - 5, 3, 6, ink)
  p.box(x, y - 20, 2, 19, ink)
  p.box(x, y - 20, 1, 17, '#acaa8c')
  p.line(x, y - 20, x + 3 * d, y - 23, ink, 2)
  p.box(x + (flip ? -8 : 3), y - 23, 7, 3, ink)
  p.box(x + (flip ? -7 : 4), y - 22, 5, 1, lit ? '#ffdf91' : '#d9dbc1')
}

const paints = [
  ['#dfddd0', '#fff7df', '#9eaaa7'], ['#b74937', '#fa885b', '#823c34'], ['#4d8184', '#78aeb0', '#34575f'],
  ['#c7a34a', '#ffdd7d', '#876b43'], ['#b0b1ac', '#e7e4d7', '#788784'], ['#40576a', '#758ca0', '#314550'],
]
export function car(p: Pixel, x: number, y: number, vertical = false, van = false, abandoned = false) {
  const [paint, light, shade] = van ? paints[0] : p.r.pick(paints)
  const w = vertical ? 12 : van ? 26 : 23, h = vertical ? (van ? 26 : 22) : van ? 15 : 12
  const u = x - Math.floor(w / 2), v = y - h + 1
  p.shadow(x + 2, y - h / 4 + 1, w * .61, h * .42)
  p.box(u + 2, v, w - 4, h, '#243034')
  p.box(u, v + 2, w, h - 4, '#223237')
  p.box(u + 1, v + 2, w - 2, h - 5, shade)
  p.box(u + 2, v + 1, w - 4, h - 5, paint)
  p.box(u + 2, v + 1, w - 4, 1, light)
  if (vertical) {
    p.frame(u + 1, y - 11, 10, 6, shade, '#38515c', '#71949b')
    p.box(u + 3, v + 3, 6, van ? 8 : 3, van ? light : '#38515c')
    p.box(u + 2, y - 4, 8, 2, paint)
    p.box(u + 1, y - 3, 2, 1, '#f2daa1')
    p.box(u + w - 3, y - 3, 2, 1, '#f2daa1')
    p.box(u + 3, y - 2, 6, 1, ink)
  } else {
    p.box(u + 3, v + 4, w - 7, 4, '#20353c')
    p.box(u + 4, v + 4, w - 9, 3, '#5e7d86')
    p.box(u + 4, v + 4, w - 10, 1, '#abc2b7')
    p.box(u + 9, v + 4, 1, 4, shade)
    p.box(u + w - 8, v + 4, 1, 4, shade)
    if (van) {
      p.box(u + 2, v + 2, 14, 9, paint)
      p.box(u + 2, v + 8, 14, 2, '#a95036')
    }
    p.box(u + 1, y - 4, 2, 2, '#ff9061')
    p.box(u + w - 3, y - 4, 2, 1, '#ffdf91')
    for (const i of [3, w - 8]) p.frame(u + i, y - 2, 5, 4, '#182529', '#687277')
  }
  if (abandoned) {
    p.box(u - 2, v + 7, 4, 4, '#2e3838')
    p.line(u + 1, v + 2, x, v + 6, '#563c31')
    p.box(u + 3, v + 1, 5, 3, '#825036')
  }
}

export function fountain(p: Pixel, x: number, y: number) {
  p.shadow(x + 3, y + 4, 22, 10)
  p.oval(x, y + 2, 20, 10, '#585a4e')
  p.oval(x, y, 20, 10, '#9c9983')
  p.oval(x, y - 2, 20, 10, '#e2d7b4')
  p.oval(x, y - 2, 17, 8, '#3c7e87')
  p.oval(x, y - 1, 16, 7, '#6ac0b0')
  p.oval(x, y - 1, 9, 4, '#a4dec4')
  p.oval(x, y - 1, 7, 3, '#49949a')
  p.frame(x - 3, y - 16, 7, 16, '#5e6d62', '#c2bfa3')
  p.box(x - 2, y - 14, 2, 11, '#e8daba')
  p.oval(x, y - 16, 10, 5, '#6f7467')
  p.oval(x, y - 18, 11, 5, '#e3dab6')
  p.oval(x, y - 19, 9, 3, '#70bbb0')
  for (const off of [-9, -6, 5, 9]) {
    p.line(x + off, y - 17, x + Math.round(off * 1.5), y - 4, '#bfe8d5', 1)
    p.box(x + off, y - 9, 1, 4, '#e3f6dc')
  }
  p.line(x, y - 19, x, y - 29, '#d6f6df', 2)
  for (const dir of [-1, 1]) {
    p.line(x, y - 27, x + 4 * dir, y - 31, '#e1f8e6')
    p.line(x + 4 * dir, y - 31, x + 7 * dir, y - 28, '#e1f8e6')
  }
}

export function field(p: Pixel, x: number, y: number, w: number, h: number, wheat: boolean) {
  p.frame(x, y, w, h, '#737239', '#a47b42', '#d5ae62')
  for (let row = 1; row < h - 4; row += 5) {
    p.box(x + 2, y + row + 3, w - 4, 2, '#715831')
    for (let i = 2; i < w - 4; i += 3) {
      if (p.r.chance(.04)) continue
      p.box(x + i, y + row, 3, 4, wheat ? '#b88326' : '#476337')
      p.box(x + i, y + row - 1, 2, 3, wheat ? '#e4b53a' : '#7eaa40')
      p.box(x + i, y + row - p.r.int(1, 2), 1, 2, wheat ? '#f7d36b' : '#b4c152')
    }
  }
}
