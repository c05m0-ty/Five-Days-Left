import assert from 'node:assert/strict'
import test from 'node:test'
import { createGame } from '../src/game/engine'
import {
  classifyFeedback,
  deliveryLabel,
  orderArrivalLabel,
  restActualGain,
  sortPerishables,
  warehouseTier,
} from '../src/game/uiHelpers'

test('UI-05 deliveryLabel and orderArrivalLabel unify wording and flag post-outbreak loss', () => {
  const before = deliveryLabel(0, 2)
  assert.equal(before.lost, false)
  assert.equal(before.text, '灾前 3 天送达')

  const outbreak = deliveryLabel(3, 2)
  assert.equal(outbreak.lost, true)
  assert.equal(outbreak.text, '爆发后到达，会遗失')

  const lateOrder = orderArrivalLabel(6)
  assert.equal(lateOrder.lost, true)
  assert.equal(lateOrder.text, '爆发后到达，会遗失')
})

test('UI-04 restActualGain computes actual capped gain and marks full attributes', () => {
  const g = createGame({ region: 'suburb', difficulty: 'normal', seed: 42, heroSeed: 1 })
  g.hero.stamina = g.nutrition.maxStamina - 13
  g.hero.mind = g.nutrition.maxMind
  const res = restActualGain(g, { stamina: 24, mind: 15 })
  assert.equal(res.stamina.actual, 13)
  assert.equal(res.stamina.full, false)
  assert.equal(res.mind.actual, 0)
  assert.equal(res.mind.full, true)
})

test('UI-10 sortPerishables orders ascending by minimum remaining days', () => {
  const sorted = sortPerishables([
    { id: 'c', days: [5, 7] },
    { id: 'a', days: [2, 1] },
    { id: 'b', days: [3] },
  ])
  assert.deepEqual(
    sorted.map((s) => s.entry.id),
    ['a', 'b', 'c']
  )
  assert.equal(sorted[0].minDays, 1)
})

test('4A-G warehouseTier progresses visually with built projects without altering capacity', () => {
  const g = createGame({ region: 'city', difficulty: 'normal', seed: 7, heroSeed: 2 })
  g.built = []
  g.home.garage = false
  assert.equal(warehouseTier(g).level, 1)

  g.built = ['boards', 'door']
  assert.equal(warehouseTier(g).level, 2)

  g.built = ['boards', 'door', 'bell', 'camera', 'bed', 'stove']
  assert.equal(warehouseTier(g).level, 3)
})

test('UI-06 classifyFeedback marks key outcomes as rich with extracted tags and longer duration', () => {
  const buildFb = classifyFeedback('防盗门已建成，防御+24', 'good', 4)
  assert.equal(buildFb.isRich, true)
  assert.equal(buildFb.kind, 'build')
  assert.ok(buildFb.tags.includes('防御+24'))
  assert.ok(buildFb.durationMs > 5000)

  const plainFb = classifyFeedback('已保存当前视图', 'info', 1)
  assert.equal(plainFb.isRich, false)
  assert.equal(plainFb.durationMs, 3000)
})
