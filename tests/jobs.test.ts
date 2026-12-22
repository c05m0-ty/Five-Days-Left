import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createGame, advance } from '../src/game/engine'
import { jobPlan, earned, vacancies, shiftsToday, familiarity } from '../src/game/jobs'
import { tripPlan } from '../src/game/rules'
import { parseSave, VERSION } from '../src/game/storage'
import type { Game } from '../src/game/state'
import type { PlaceId } from '../src/game/world'
const config = { region: 'suburb', difficulty: 'normal', seed: 241770, heroSeed: 100326 } as const
function shift(g: Game, place: PlaceId = 'market') {
  return advance(g, { type: 'job', place })
}
function settle(g: Game) {
  return advance(advance(g, { type: 'endDay' }), { type: 'accept' })
}
function restore(g: Game) {
  return parseSave(JSON.stringify({ version: VERSION, game: g }))!
}
const money = (g: Game) => [g.seconds, g.hero.stamina, g.money, earned(g), g.jobs, g.rng, g.inventory]
test('各地区零工有对应物资，按地区和本局物资池筛选，无法接班不扣费', () => {
  const seen = new Set<string>()
  for (const region of ['rural', 'suburb', 'city'] as const) {
    const g = createGame({ ...config, region })
    assert.equal(jobPlan(g, g.world.sites[0]), null)
    for (const s of g.world.sites.slice(1)) {
      seen.add(s.id)
      const o = jobPlan(g, s)!
      assert.ok(o.gifts.length > 0)
      assert.ok(o.gifts.every((k) => g.pool.includes(k)))
      assert.ok(o.time === o.journey.time + o.duration)
      for (const blocked of [
        { ...g, seconds: o.time - 1 },
        { ...g, hero: { ...g.hero, stamina: o.energy - 1 } },
      ]) {
        assert.deepEqual(money(shift(blocked, s.id)), money(blocked))
      }
    }
    assert.deepEqual(money(shift(g, 'home')), money(g))
  }
  assert.deepEqual([...seen].sort(), Object.keys(vacancies).sort())
})

test('零工以实际路线结算，每处每天一班，全地区每天最多两班，跨日可再接', () => {
  const g = createGame(config)
  const hw = g.world.sites.find((s) => s.id === 'hardware')!
  const plan = jobPlan(g, hw)!
  const a = shift(g, 'hardware')
  assert.equal(a.money, g.money + plan.pay)
  assert.equal(a.seconds, g.seconds - plan.time)
  assert.equal(a.hero.stamina, g.hero.stamina - plan.energy)
  assert.equal(a.home.contact, true)
  assert.equal(familiarity(a, hw.id), 1)
  assert.deepEqual(money(shift(a, 'hardware')), money(a))
  const b = shift(a, 'market')
  assert.equal(shiftsToday(b).length, 2)
  assert.deepEqual(money(shift(b, 'park')), money(b))
  assert.deepEqual(restore(b), b)
  const next = settle(b)
  const again = jobPlan(next, hw)!
  assert.ok(again.pay > plan.pay && again.duration === plan.duration - 3 && again.chance === plan.chance + 9)
  assert.equal(shiftsToday(next).length, 0)
  const c = shift(next, 'hardware')
  assert.equal(familiarity(c, 'hardware'), 2)
  assert.equal(familiarity(c, 'market'), 1)
  let post = c
  while (post.day < 5) post = settle(post)
  assert.equal(jobPlan(post, hw), null)
  assert.deepEqual(money(shift(post, 'market')), money(post))
  const clean = { ...post, jobs: [] }
  assert.equal(tripPlan(clean, hw, 'deep', 'pan').risk - tripPlan(post, hw, 'deep', 'pan').risk, 4)
})
test('同一存档的赠品固定，实际增加对应库存，未赠送时没有隐藏掉落', () => {
  const g = createGame(config)
  let hasGift = false,
    noGift = false
  for (let rng = 1; rng < 40; rng++) {
    const before = { ...g, rng }
    const after = shift(before)
    assert.deepEqual(shift(restore(before)), after)
    const gift = after.jobs[0].gift
    if (gift) {
      hasGift = true
      assert.ok(g.pool.includes(gift) && vacancies.market.gifts.includes(gift))
      assert.equal(after.inventory[gift], (g.inventory[gift] || 0) + 1)
    } else {
      noGift = true
      assert.deepEqual(after.inventory, g.inventory)
    }
  }
  assert.ok(hasGift && noGift)
})
