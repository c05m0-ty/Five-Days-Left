import test from 'node:test'
import assert from 'node:assert/strict'
import { advance, createGame } from '../src/game/engine'
import {
  districts,
  emptyBranch,
  freshProfile,
  purchase,
  settleProfile,
  snapshot,
  startingKit,
  type Profile,
} from '../src/game/growth'
import { parseProfile } from '../src/game/profileStorage'
import { entries, items } from '../src/game/items'
import { parseSave, VERSION } from '../src/game/storage'
import { startingCash, type Config } from '../src/game/world'
const c: Config = { region: 'suburb', seed: 123456, heroSeed: 765432, difficulty: 'normal' }
const funded = (): Profile => ({ ...freshProfile(), gems: 20, shards: 140 })
const roundTrip = (profile: Profile) => parseProfile(JSON.stringify({ profile, version: 1 }))

test('通用与三个地区的技能树独立扣费，等级和依赖检查不可绕过', () => {
  let p = funded()
  assert.equal(purchase(p, 'rural', 'garden'), p)
  assert.equal(purchase(p, 'city', 'garage'), p)
  assert.equal(purchase(p, 'rural', 'alarm'), p)
  assert.equal(purchase(p, 'common', 'pantry'), p)
  assert.equal(purchase(freshProfile(), 'common', 'cash').cash, 0)
  assert.equal(roundTrip({ ...p, regions: { ...p.regions, rural: { ...emptyBranch(), garden: 1 } } }), null)
  for (let n = 0; n < 4; n++) p = purchase(p, 'common', 'cash')
  assert.equal(p.gems, 10)
  assert.equal(p.shards, 140)
  assert.equal(purchase(p, 'common', 'cash'), p)
  p = purchase(p, 'suburb', 'pantry')
  assert.equal(p.regions.city.pantry, 0)
  assert.equal(p.regions.suburb.pantry, 1)
  assert.equal(p.shards, 139)
  assert.deepEqual(roundTrip(p), p)
})
test('同地区同种子不同升级，资金和普通消耗品满级翻倍，预装权限严格区分', () => {
  let p = funded()
  for (let i = 0; i < 4; i++) p = purchase(p, 'common', 'cash')
  for (const region of districts) {
    for (const k of [
      'kit',
      'kit',
      'pantry',
      'pantry',
      'pantry',
      'pantry',
      'door',
      'garage',
      'garden',
      'alarm',
    ] as const)
      p = purchase(p, region, k)
    for (const difficulty of ['easy', 'normal', 'hard'] as const) {
      const cfg = { ...c, region, difficulty }
      const g = createGame(cfg, p),
        base = createGame(cfg)
      assert.equal(g.money, 2 * startingCash(cfg))
      assert.deepEqual(g.world, base.world)
      assert.deepEqual(g.shops, base.shops)
      assert.deepEqual(g.hero, base.hero)
      assert.deepEqual(g.inventory, startingKit(cfg, snapshot(p, region)).inventory)
      assert.equal(g.home.garage, region !== 'city')
      assert.equal(g.home.beds.length, Number(region === 'rural'))
      assert.ok(g.built.includes('door'))
      assert.equal(g.built.includes('camera'), region !== 'rural')
      assert.equal(g.built.includes('bell'), region !== 'rural')
      for (const [id, n] of entries(base.inventory)) {
        if (['food', 'water', 'med', 'material'].includes(items[id].cat)) assert.equal(g.inventory[id], 2 * n)
      }
      assert.deepEqual(parseSave(JSON.stringify({ version: VERSION, game: g })), g)
    }
  }
  assert.deepEqual(roundTrip(p), p)
})
test('计时加速、施工、读档、重试和结算均不会重复发奖', () => {
  let g = createGame(c)
  const p = freshProfile()
  g = advance(g, { type: 'tick', seconds: 240, realSeconds: 60 })
  g = advance(g, { type: 'search' })
  assert.equal(g.elapsed, 60)
  g = advance(g, { type: 'endDay' })
  assert.equal(advance(g, { type: 'tick', seconds: 30 }).elapsed, 60)
  assert.equal(settleProfile(p, g), p)
  const restore = parseSave(JSON.stringify({ version: VERSION, game: g }))!
  assert.deepEqual(restore, g)
  const retired = advance(restore, { type: 'retire' })
  let credited = settleProfile(p, retired)
  assert.equal(credited.shards, 1)
  assert.equal(credited.gems, 0)
  assert.equal(settleProfile(credited, advance(g, { type: 'retire' })), credited)
  const retry = createGame(c)
  assert.notEqual(retry.runId, g.runId)
  assert.equal(retry.elapsed, 0)
  const win = { ...retry, end: 'won' as const, elapsed: 180 }
  credited = settleProfile(credited, win)
  assert.equal(credited.shards, 4)
  assert.equal(credited.gems, 2)
  assert.equal(credited.wins, 1)
  const again = roundTrip(credited)!
  assert.equal(settleProfile(again, win), again)
  assert.equal(again.claimed.length, 2)
})
