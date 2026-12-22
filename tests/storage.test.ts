import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createGame, advance } from '../src/game/engine'
import { blockedOption, scenes } from '../src/game/events'
import { parseSave, VERSION } from '../src/game/storage'
import { PREP_DAYS, type Config } from '../src/game/world'
import type { Game } from '../src/game/state'

const config: Config = { seed: 23504, heroSeed: 51012, region: 'suburb', difficulty: 'normal' }
const restore = (game: Game) => parseSave(JSON.stringify({ version: VERSION, game }))
function restored(game: Game) {
  const copy = restore(game)
  assert.deepEqual(copy, game)
  assert.ok(copy)
  return copy
}

test('存档跨过补货、到货、爆发和日结后保持原进度', () => {
  for (const region of ['rural', 'suburb', 'city'] as const) {
    for (const difficulty of ['easy', 'normal', 'hard'] as const) {
      let g = restored(createGame({ ...config, region, difficulty }))
      g = restored(advance(g, { type: 'checkout', shop: 'online', cart: { cookies: 1, wood: 1 } }))
      assert.ok(g.orders.length)
      for (let i = 0; i < PREP_DAYS; i++) {
        g = restored(advance(g, { type: 'endDay' }))
        g = restored(advance(g, { type: 'accept' }))
      }
      assert.equal(g.orders.length, 0)
      assert.ok(g.inventory.wood && g.inventory.wood >= 2)
      g = advance(advance(g, { type: 'arrive', place: 'market' }), { type: 'enter', area: 'grain' })
      let during = advance(g, { type: 'depart', place: 'market', route: 'sneak', weapon: 'pan' })
      assert.ok(during.trip)
      assert.deepEqual(advance(restored(during), { type: 'deeper' }), advance(during, { type: 'deeper' }))
      while (during.battle) during = advance(restored(during), { type: 'turn', command: 'strike' })
      g = advance(during, { type: 'return' })
      if (!g.event) g = advance(g, { type: 'tick', seconds: 80 })
      assert.ok(g.event)
      g = advance(g, { type: 'tick', seconds: 17 })
      const saved = restored(g)
      assert.equal(saved.event?.left, 8)
      assert.deepEqual(advance(saved, { type: 'tick', seconds: 8 }), advance(g, { type: 'tick', seconds: 8 }))
      g = restored(advance(saved, { type: 'tick', seconds: 8 }))
      assert.equal(g.stats.events, 0)
      g = restored(advance(g, { type: 'respond' }))
      assert.equal(advance(g, { type: 'tick', seconds: 60 }), g)
      g = restored(advance(g, { type: 'choice', index: 2 }))
      assert.equal(g.stats.events, 1)
      restored(advance(g, { type: 'endDay' }))
    }
  }
})

test('损坏的现金、背包、人物、地图或事件存档不会载入', () => {
  const game = createGame(config)
  for (const patch of [
    { inventory: { wood: -1 } },
    { inventory: { unknown: 0 } },
    { favor: [] },
    { money: -1 },
    { money: null },
    { seconds: 1201 },
    { weather: 'unknown' },
    { hero: { ...game.hero, perk: 'missing' } },
    { hero: { ...game.hero, mind: 101 } },
    { world: { ...game.world, profile: null } },
    { world: { ...game.world, sites: [game.world.sites[0]] } },
    { event: { id: 'deleted', left: 10, limit: 25 } },
    { trip: { place: 'market', route: 'bad' } },
    { report: { title: '损坏的结算' } },
    { end: 'won' },
  ])
    assert.equal(restore({ ...game, ...patch } as Game), null)
  assert.equal(parseSave('{"broken":'), null)
  assert.equal(parseSave(JSON.stringify({ version: 999, game })), null)
  restored(game)
})

test('需要供电的电台事件同时检查设备和电源', () => {
  const g = createGame(config)
  const option = scenes.flatMap((s) => s.options).find((o) => o.built === 'radio')!
  assert.match(blockedOption(g, option), /需要/)
  g.built.push('radio')
  assert.equal(blockedOption(g, option), '') // 灾前仍有市电
  g.day = 5
  g.home.charge.pack = 0
  assert.match(blockedOption(g, option), /未供电/)
  g.inventory.powerbank = 1
  g.home.charge.pack = 1
  assert.equal(blockedOption(g, option), '')
})

test('旧版固定地块存档按地点迁移到新路网，保留物资、搜索进度与踩点', () => {
  for (const region of ['rural', 'suburb', 'city'] as const) {
    const g = createGame({ ...config, region })
    const ids = [
      'home',
      'market',
      'hospital',
      'school',
      'hardware',
      ...(region === 'rural' ? ['farm'] : ['park', 'housing']),
      ...(region === 'city' ? ['office'] : []),
    ]
    const old = {
      seed: config.seed,
      region,
      cols: [170, 380],
      rows: [150, 285],
      river: 455,
      sites: g.world.sites
        .filter((s) => ids.includes(s.id))
        .map((s, slot) => ({
          slot,
          id: s.id,
          x: 12,
          y: 24,
          scouted: s.id === 'market',
          rooms: s.id === 'market' ? 1 : s.rooms,
        })),
    }
    const previous = JSON.stringify({
      version: 1,
      game: { ...g, seconds: 600, inventory: { ...g.inventory, nails: 1 }, world: old },
    })
    const next = parseSave(previous)
    assert.ok(next)
    assert.equal(next.world.revision, 2)
    assert.deepEqual(next.inventory, { ...g.inventory, nails: 50 })
    assert.equal(next.world.sites.find((s) => s.id === 'market')!.rooms, 1)
    assert.ok(next.world.sites.find((s) => s.id === 'market')!.scouted)
    assert.deepEqual(
      next.world.sites.map((s) => s.gate),
      g.world.sites.map((s) => s.gate)
    )
    restored(next)
  }
})
