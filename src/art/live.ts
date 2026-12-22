import { MH, MW, swarmFactor, type Config, type Weather, type World } from '../game/world'
import { Random } from '../game/random'
import { atlasFor } from '../game/map'
import { location, other } from '../game/roads'
import { Water, px, py } from '../game/land'
import { Pixel } from './pixel'

function walker(p: Pixel, x: number, y: number, facing: number, frame: number, infected: boolean, coat: string) {
  const skin = infected ? '#89966a' : '#ebae72'
  const dark = infected ? '#312f23' : '#2a352e'
  const swing = Math.round(Math.sin(frame / 2))
  p.shadow(x, y, 4, 1)
  p.box(x - 2 + swing, y - 4, 2, 4, dark)
  p.box(x + 1 - swing, y - 4, 2, 4, dark)
  p.box(x - 2, y - 8, 5, 6, dark)
  p.box(x - 1, y - 8, 3, 5, coat)
  p.box(x - 2 + facing, y - 12 + Math.abs(swing), 5, 5, dark)
  p.box(x - 1 + facing, y - 10 + Math.abs(swing), 3, 3, skin)
  if (infected) {
    p.box(x + 2 * facing, y - 9 + Math.abs(swing), 1, 1, '#ff6725')
    p.box(x + (facing > 0 ? 2 : -5), y - 6, 4, 1, skin)
    p.box(x, y - 5, 1, 2, '#8f3831')
  } else p.box(x - 2 * facing, y - 6, 2, 3, '#664433')
}

export function animateTown(
  canvas: HTMLCanvasElement,
  world: World,
  config: Config,
  crisis: boolean,
  weather: Weather,
  motion: boolean
) {
  const c = canvas.getContext('2d')!
  canvas.width = MW
  canvas.height = MH
  const r = new Random(world.seed)
  const p = new Pixel(c, r)
  const atlas = atlasFor(world)
  const waterCells = Array.from(atlas.terrain.keys()).filter((i) => atlas.terrain[i] === Water)
  const ripples = Array.from({ length: Math.ceil(waterCells.length * 0.28) }, () => {
    const cell = r.pick(waterCells)
    return { x: px(cell) + r.int(-4, 4), y: py(cell), offset: r.int(0, 12) }
  })
  const people = Array.from({ length: crisis ? Math.ceil(34 * swarmFactor(config)) : 16 }, () => {
    let node = r.pick(atlas.nodes),
      last = -1
    const steps = [location(node, atlas)]
    for (let j = 0; j < r.int(8, 17); j++) {
      const options = atlas.links[node].filter((e) => e.id !== last)
      if (!options.length) break
      const e = r.pick(options)
      const end = other(e, node),
        startPoint = location(node, atlas),
        endPoint = location(end, atlas)
      const n = Math.max(1, Math.round(e.meters / 24))
      for (let k = 1; k <= n; k++)
        steps.push({
          x: startPoint.x + ((endPoint.x - startPoint.x) * k) / n,
          y: startPoint.y + ((endPoint.y - startPoint.y) * k) / n,
        })
      last = e.id
      node = end
    }
    return {
      steps,
      offset: r.float() * 20,
      speed: r.float() * 0.4 + 0.75,
      color: r.pick(
        crisis ? ['#72805b', '#79746a', '#633529', '#4d5344'] : ['#386174', '#c1613e', '#9b996e', '#e9c256']
      ),
    }
  })
  const rain = Array.from({ length: 420 }, () => ({ x: r.float() * MW, y: r.float() * MH, speed: r.int(7, 12) }))
  function frame(t: number) {
    c.clearRect(0, 0, MW, MH)
    for (const drop of ripples) {
      const age = (t * 0.47 + drop.offset) % 14
      p.box(drop.x, drop.y + age * 0.5 - 3, Math.max(1, Math.sin(age * 0.23) * 5), 1, 'rgba(204,245,211,.52)')
    }
    for (const guy of people) {
      const n = guy.steps.length - 1
      const pos = (t * (crisis ? 0.033 : 0.065) * guy.speed + guy.offset) % (2 * n)
      const progress = Math.min(n - 0.001, n - Math.abs(n - pos))
      const idx = Math.floor(progress)
      const a = guy.steps[idx],
        b = guy.steps[idx + 1]
      const facing = (pos > n ? -1 : 1) * (b.x < a.x ? -1 : 1)
      walker(
        p,
        a.x + (b.x - a.x) * (progress - idx),
        a.y + (b.y - a.y) * (progress - idx),
        facing,
        t + guy.offset,
        crisis,
        guy.color
      )
    }
    if (weather === 'rain')
      for (const drop of rain) {
        const v = (drop.y + t * drop.speed) % MH,
          u = (((drop.x - t * 2) % MW) + MW) % MW
        p.line(u, v, u - 1, v + 4, 'rgba(205,227,244,.4)')
      }
    if (weather === 'fog') {
      c.fillStyle = 'rgba(184,198,191,.19)'
      c.fillRect(0, 0, MW, MH)
    }
  }
  const start = performance.now()
  frame(0)
  if (!motion) return
  // A low frame rate keeps the pixel movement discrete and inexpensive.
  const interval = window.setInterval(() => {
    if (!document.hidden) frame(Math.floor((performance.now() - start) / 110))
  }, 110)
  return () => window.clearInterval(interval)
}
