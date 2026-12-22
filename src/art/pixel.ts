import { Random } from '../game/random'

/** Integer-coordinate drawing helpers. A map pixel is two raster samples wide so
 * that the hand-illustrated landmarks stay legible at desktop and retina sizes. */
export class Pixel {
  c: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D
  r: Random
  constructor(c: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, r: Random) {
    this.c = c
    this.r = r
  }
  box(x: number, y: number, w: number, h: number, color: string) {
    this.c.fillStyle = color
    this.c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h))
  }
  line(x: number, y: number, toX: number, toY: number, color: string, weight = 1) {
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(toX - x), Math.abs(toY - y))))
    this.c.fillStyle = color
    for (let i = 0; i <= n; i++)
      this.c.fillRect(Math.round(x + ((toX - x) * i) / n), Math.round(y + ((toY - y) * i) / n), weight, weight)
  }
  oval(x: number, y: number, rx: number, ry: number, color: string) {
    const h = Math.round(ry)
    if (h <= 0) {
      this.box(x - rx, y, rx * 2 + 1, 1, color)
      return
    }
    this.c.fillStyle = color
    for (let i = -h; i <= h; i++) {
      const dx = Math.round(rx * Math.sqrt(1 - (i * i) / (h + 0.45) ** 2))
      this.c.fillRect(Math.round(x) - dx, Math.round(y) + i, dx * 2 + 1, 1)
    }
  }
  frame(x: number, y: number, w: number, h: number, ink: string, fill: string, edge?: string) {
    this.box(x, y, w, h, ink)
    this.box(x + 1, y + 1, w - 2, h - 2, fill)
    if (edge) this.box(x + 1, y + 1, w - 2, 1, edge)
  }
  shadow(x: number, y: number, w: number, h: number, strength = 0.32) {
    this.c.save()
    this.c.globalAlpha = strength
    this.oval(x, y, w, h, '#102c36')
    this.c.restore()
  }
  stamp(
    source: CanvasImageSource,
    sx: number,
    sy: number,
    sw: number,
    sh: number,
    x: number,
    y: number,
    w: number,
    h: number
  ) {
    this.c.drawImage(source, sx, sy, sw, sh, Math.round(x), Math.round(y), Math.round(w), Math.round(h))
  }
}

export const ink = '#253937'
export const asphalt = '#6a7071'
export const curb = '#d7cfb0'
export const waterBlue = '#3f9596'
