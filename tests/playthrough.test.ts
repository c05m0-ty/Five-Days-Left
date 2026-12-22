import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createGame } from '../src/game/engine'
import { receive } from '../src/game/homestead'
import { maxGuard } from '../src/game/rules'
import { findScene } from '../src/game/events'
import type { Action, Game } from '../src/game/state'
import { parseSave, VERSION } from '../src/game/storage'
import { advance } from '../src/game/engine'
import { PREP_DAYS } from '../src/game/world'
import { freshProfile, settleProfile } from '../src/game/growth'

test('预置库存的百日功能流程中每次行动都能续存，还原后下一次行动和结局完全相同', () => {
  let checked = 0,
    receipts = 0,
    days = 0
  let g = createGame({ region: 'suburb', difficulty: 'normal', seed: 241770, heroSeed: 100326 })
  // Deliberately provision a functional fixture, with no strategy scoring or seed selection.
  receive(g, { rice: 150, carton: 150, aid: 100, headphones: 100, iron: 150, bat: 1, antibiotics: 100, alcohol: 100 })
  g.built = ['door', 'boards', 'fence', 'wall', 'barricade']
  g.guard = maxGuard(g)
  function send(a: Action) {
    const before: Game = g,
      after = advance(g, a)
    const info = '日期 ' + before.day + '，动作 ' + a.type
    const loaded = parseSave(JSON.stringify({ version: VERSION, game: before }))
    assert.ok(loaded, info)
    const replay = advance(loaded, a)
    assert.equal(JSON.stringify(replay) === JSON.stringify(after), true, info)
    assert.equal(after.home.produce <= after.loose.food, true, info)
    if (after.report && !before.report) days++
    if (after.end) {
      const p = settleProfile(freshProfile(), after)
      assert.equal(p.wins, 1)
      assert.equal(p.gems, 3)
      assert.equal(p.last?.nights, 100)
      assert.equal(settleProfile(p, replay), p)
      receipts++
    }
    checked++
    g = after
  }
  for (let i = 0; i < PREP_DAYS + 100; i++) {
    assert.equal(g.day, i)
    if (g.hero.hp < 70) send({ type: 'use', item: 'aid' })
    if (g.hero.mind < 75) send({ type: 'use', item: 'headphones' })
    if (g.guard < maxGuard(g) - 10) send({ type: 'repair', item: 'iron' })
    if (g.infection) {
      send({ type: 'use', item: 'alcohol' })
      send({ type: 'use', item: 'antibiotics' })
    }
    send({ type: 'endDay' })
    if (g.event) {
      send({ type: 'respond' })
      send({ type: 'choice', index: findScene(g.event!.id).options.length - 1 })
    }
    for (let t = 0; g.battle && t < 35; t++) send({ type: 'turn', command: 'strike' })
    assert.ok(g.report)
    if (!g.end) send({ type: 'accept' })
  }
  assert.equal(g.campaign.ending, 'century')
  assert.equal(days, PREP_DAYS + 100)
  assert.equal(receipts, 1)
  assert.ok(checked > days)
})
