import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildAtlas, atlasFor, generateWorld, nextMapSeed, type Atlas } from '../src/game/map'
import { W, SIZE, at, col, row, Water, Rock, Farm, visitRect, profiles } from '../src/game/land'
import { walkGraph, other } from '../src/game/roads'
import { routesFor, journeyFor, energyCost, hasAlternative, nearestRoad } from '../src/game/navigation'
import { createGame, advance } from '../src/game/engine'
import { shoppingCost, scoutCost } from '../src/game/economy'
import { PREP_DAYS, SURVIVAL_TIME, type Config } from '../src/game/world'
import { routeInfo, tripPlan } from '../src/game/rules'
import { VERSION, parseSave } from '../src/game/storage'

const config: Config = { region: 'suburb', difficulty: 'normal', seed: 0, heroSeed: 143 }
const regions = ['rural', 'suburb', 'city'] as const

function validateParcels(a: Atlas) {
  const parcels = new Uint8Array(SIZE)
  const gates = [...a.sites, ...a.blocks]
  const context = a.region + ' #' + a.seed
  for (const b of [...gates, ...a.fields])
    visitRect(b, 0, (i) => {
      assert.equal(parcels[i], 0, context)
      parcels[i] = 1
      assert.equal(a.blocked[i], 1, context)
      assert.ok(a.terrain[i] !== Water && a.terrain[i] !== Rock, context)
    })
  const home = a.sites[0].gate
  const { D } = walkGraph(a, home, (e) => e.meters)
  for (const { gate, left, top, w, h } of gates) {
    const x = col(gate),
      y = row(gate)
    assert.ok(Number.isFinite(D[gate]), context)
    assert.ok(
      ((x === left - 1 || x === left + w) && y >= top && y < top + h) ||
        ((y === top - 1 || y === top + h) && x >= left && x < left + w),
      context
    )
  }
  for (const site of a.sites) assert.equal(D[site.gate], site.distance)
  for (const i of a.nodes) {
    assert.ok(Number.isFinite(D[i]), context)
    assert.equal(a.blocked[i], 0, context)
    assert.equal(parcels[i], 0, context)
    assert.notEqual(a.terrain[i], Farm, context)
  }
  const spans = new Map(a.crossings.map((c) => [c.from, c]))
  const diagonals = new Set<number>()
  const edges = new Set<number>()
  for (const e of a.roads) {
    assert.ok(a.links[e.a].includes(e) && a.links[e.b].includes(e), context)
    const key = Math.min(e.a, e.b) * SIZE + Math.max(e.a, e.b)
    assert.ok(!edges.has(key), context)
    edges.add(key)
    if (e.kind === 'bridge' || e.kind === 'plank') {
      const crossing = spans.get(e.a)
      assert.ok(crossing && crossing.to === e.b && crossing.foot === (e.kind === 'plank'), context)
      for (const i of crossing.cells.slice(1, -1)) assert.equal(a.terrain[i], Water, context)
      spans.delete(e.a)
      continue
    }
    const dx = col(e.b) - col(e.a),
      dy = row(e.b) - row(e.a)
    assert.equal(Math.max(Math.abs(dx), Math.abs(dy)), 1, context)
    if (dx && dy) {
      assert.ok(!a.blocked[e.a + dx] && !a.blocked[e.a + dy * W], context)
      const corner = at(Math.min(col(e.a), col(e.b)), Math.min(row(e.a), row(e.b)))
      assert.ok(!diagonals.has(corner), context)
      diagonals.add(corner)
    }
  }
  assert.equal(spans.size, 0, context)
}

test('随机地块无重叠，入口可达，陆路不穿建筑、农田和山石，跨水只走桥', (t) => {
  const total = { rural: 0, suburb: 0, city: 0 }
  let branches = 0,
    verges = 0,
    alternatives = 0,
    goals = 0
  const count = 150
  for (const region of regions) {
    const seen = new Set<string>(),
      homes = new Set<number>()
    for (let seed = 0; seed < count; seed++) {
      const world = generateWorld({ ...config, region, seed })
      const a = atlasFor(world)
      validateParcels(a)
      seen.add(a.profile)
      homes.add(a.sites[0].gate)
      for (const e of a.roads) total[region] += e.meters
      if (region !== 'rural') continue
      assert.ok(a.fields.length > 0)
      branches += a.nodes.filter((n) => a.links[n].length >= 3).length
      for (const e of a.roads) {
        const i = e.a
        let border = false
        visitRect({ left: col(i), top: row(i), w: 1, h: 1 }, 1, (j) => {
          if (a.plots[j] || a.terrain[i] !== a.terrain[j]) border = true
        })
        if (border && e.kind !== 'plank' && e.kind !== 'bridge') verges += e.meters
      }
      const routes = routesFor(world, PREP_DAYS, 'clear')
      for (const site of world.sites.slice(1)) {
        const options = routes.options(site.gate)
        goals++
        if (hasAlternative(options)) alternatives++
        for (const p of options) {
          assert.equal(p.nodes[0], a.sites[0].gate)
          assert.equal(p.nodes.at(-1), site.gate)
          assert.equal(p.nodes.length, p.edges.length + 1)
          let length = 0
          for (const [j, id] of p.edges.entries()) {
            const edge = a.roads[id]
            assert.ok(a.links[p.nodes[j]].includes(edge))
            assert.equal(other(edge, p.nodes[j]), p.nodes[j + 1])
            length += edge.meters
          }
          assert.equal(p.meters, length)
          assert.ok(p.time >= options[0].time && p.meters >= site.distance)
        }
      }
    }
    assert.equal(seen.size, Object.keys(profiles).length)
    assert.ok(homes.size > count * 0.85)
  }
  assert.ok(total.rural < total.suburb * 0.65 && total.suburb < total.city)
  assert.ok(branches / count < 28 && verges / total.rural > 0.78)
  assert.ok(alternatives / goals > 0.8)
  for (const region of regions)
    t.diagnostic(region + ' · ' + count + ' 张图，平均路长 ' + (total[region] / count / 1000).toFixed(2) + ' 千米')
  t.diagnostic(
    '乡村每图平均 ' +
      (branches / count).toFixed(2) +
      ' 个岔口，沿地块或地貌边界的陆路占总路长 ' +
      ((100 * verges) / total.rural).toFixed(1) +
      '%'
  )
  t.diagnostic('乡村 ' + goals + ' 个可出行目标中，' + alternatives + ' 个有明显分开的备选路线。')
})

test('同地区和编号独立生成相同地块、桥梁和路网，存档进度相互独立', () => {
  for (const region of regions) {
    const a = buildAtlas({ ...config, region }),
      b = buildAtlas({ ...config, region })
    assert.deepEqual(a.terrain, b.terrain)
    assert.deepEqual(a.sites, b.sites)
    assert.deepEqual(a.crossings, b.crossings)
    assert.deepEqual(a.roads, b.roads)
    const w = generateWorld({ ...config, region })
    assert.notEqual(
      nextMapSeed(w, () => w.seed),
      w.seed
    )
    let next = 0
    const rolled = atlasFor({ region, seed: nextMapSeed(w, () => ++next) })
    assert.notEqual(rolled.profile, w.profile)
    assert.notEqual(rolled.sites[0].gate, w.sites[0].gate)
    w.sites[1].rooms = 0
    assert.ok(generateWorld({ ...config, region }).sites[1].rooms > 0)
  }
})

test('指定途经点改变采购、踩点与搜索开销，返程在首轮预留，深入不重复计费', () => {
  const g = createGame(config),
    a = atlasFor(g.world)
  const site = g.world.sites.find((s) => s.id === 'market')!
  const goal = a.sites.find((s) => s.id === 'hardware')!.gate
  const via = nearestRoad(a, col(goal) + 0.5, row(goal) + 0.5)
  assert.equal(via, goal)
  const way = { strategy: 'via', via, bike: false } as const
  const p = journeyFor(g, site, way)
  assert.ok(p.nodes.includes(via))
  assert.ok(p.time > journeyFor(g, site).time)
  const cost = shoppingCost(g, 'market', way)
  assert.deepEqual(cost, { time: p.time, energy: energyCost(g, p.energy) })
  const paid = advance(g, { type: 'checkout', shop: 'market', cart: { rice: 1 }, way })
  assert.equal(g.seconds - paid.seconds, cost.time)
  assert.equal(g.hero.stamina - paid.hero.stamina, cost.energy)
  const scout = scoutCost(g, site, way)
  const arrived = advance(g, { type: 'arrive', place: 'market', way })
  const scouted = advance(advance(arrived, { type: 'enter', area: 'grain' }), { type: 'scout', place: 'market', way })
  assert.equal(g.seconds - scouted.seconds, p.time + 35)
  assert.equal(g.hero.stamina - scouted.hero.stamina, scout.energy)
  assert.equal(journeyFor(g, site, { ...way, bike: true }).way.bike, false)
  g.inventory.bike = 1
  g.day = PREP_DAYS
  g.seconds = SURVIVAL_TIME
  const byBike = { ...way, bike: true }
  const ride = journeyFor(g, site, byBike)
  const first = tripPlan(g, site, 'rush', 'pan', 0, byBike)
  assert.equal(first.time, ride.time + routeInfo.rush.time)
  const atMarket = advance(advance(g, { type: 'arrive', place: 'market', way: byBike }), {
    type: 'enter',
    area: 'grain',
  })
  const out = advance(atMarket, { type: 'depart', place: 'market', route: 'rush', weapon: 'pan', way: byBike })
  assert.deepEqual(out.trip?.way, byBike)
  assert.equal(g.seconds - out.seconds, first.time)
  assert.equal(g.hero.stamina - out.hero.stamina, first.stamina)
  assert.deepEqual(parseSave(JSON.stringify({ version: VERSION, game: out })), out)
  const second = tripPlan(out, site, 'rush', 'pan', 1)
  assert.deepEqual(second, tripPlan(out, site, 'rush', 'pan', 1, { strategy: 'fast', bike: false }))
  assert.equal(first.noise - second.noise, ride.noise)
  let ready = out
  while (ready.battle) ready = advance(ready, { type: 'turn', command: 'strike' })
  const deeper = advance(ready, { type: 'deeper' })
  assert.equal(out.seconds - deeper.seconds, routeInfo.rush.time)
  assert.equal(advance(deeper, { type: 'return' }).seconds, deeper.seconds)
})

test('过桥、雨天和拥堵影响选路，低暴露路线的首轮风险更低', () => {
  const g = createGame({ ...config, region: 'city', seed: 1 })
  g.day = PREP_DAYS
  const site = g.world.sites.find((s) => s.id === 'hospital')!
  const paths = routesFor(g.world, g.day, g.weather).options(site.gate)
  const quiet = paths.find((p) => p.way.strategy === 'quiet')!
  assert.ok(quiet && paths[0].bridges > 0 && quiet.time > paths[0].time)
  assert.ok(tripPlan(g, site, 'rush', null, 0, quiet.way).risk < tripPlan(g, site, 'rush', null).risk)
  const farm = generateWorld({ ...config, region: 'rural' })
  const gate = farm.sites.find((s) => s.id === 'farm')!.gate
  const dry = routesFor(farm, 0, 'clear').options(gate)[0]
  assert.ok(dry.time < routesFor(farm, 0, 'rain').options(gate)[0].time)
  assert.notDeepEqual(dry.zones, routesFor(farm, 1, 'clear').options(gate)[0].zones)
})
