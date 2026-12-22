import { unpack } from '../src/game/items'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { advance, createGame } from '../src/game/engine'
import { loadSave, parseSave, storeSave, VERSION } from '../src/game/storage'
import { freshProfile, settleProfile } from '../src/game/growth'
import { profileKey, storeProfile, loadProfile } from '../src/game/profileStorage'
import { PREP_TIME } from '../src/game/world'

const key = 'five-days-left.game'
const raw = (version: number) => readFileSync(new URL('./fixtures/save-v' + version + '.json', import.meta.url), 'utf8')
const config = { region: 'city', difficulty: 'normal', seed: 3, heroSeed: 143 } as const
function withStorage(run: (data: Map<string, string>) => void) {
  const data = new Map<string, string>()
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (id: string) => data.get(id) ?? null,
      setItem: (id: string, v: string) => {
        data.set(id, v)
      },
      removeItem: (id: string) => {
        data.delete(id)
      },
    },
  })
  try {
    run(data)
  } finally {
    if (original) Object.defineProperty(globalThis, 'localStorage', original)
    else Reflect.deleteProperty(globalThis, 'localStorage')
  }
}
test('实机旧版网页生成的 V1、V2 存档保留实物与订单，转换后首日正常送达', () => {
  for (const version of [1, 2]) {
    const text = raw(version)
    const old = JSON.parse(text).game
    const g = parseSave(text)!
    assert.ok(g)
    assert.deepEqual(g.inventory, unpack(old.inventory))
    assert.deepEqual(g.config, old.config)
    assert.deepEqual(g.orders, old.orders)
    assert.deepEqual(g.hero, old.hero)
    assert.equal(g.money, old.money)
    assert.equal(g.seconds, Math.round((old.seconds * PREP_TIME) / 600))
    assert.equal(g.elapsed, 0)
    assert.deepEqual(g.jobs, [])
    assert.deepEqual(parseSave(text), g)
    if (version === 2) assert.deepEqual(g.world, old.world)
    const next = advance(g, { type: 'endDay' })
    assert.equal(next.inventory.cookies, (old.inventory.cookies || 0) + 1)
    assert.equal(next.orders.length, 0)
    assert.deepEqual(parseSave(JSON.stringify({ version: VERSION, game: next })), next)
  }
})
test('浏览器原始存档首次写入时完整留底，已领奖局不能重复继续，成长档损坏时保留副本', () =>
  withStorage((data) => {
    const previous = raw(2)
    data.set(key, previous)
    const g = loadSave()!
    assert.ok(g)
    assert.equal(storeSave(g), true)
    assert.equal(data.get(key + '.v2'), previous)
    assert.deepEqual(loadSave(), g)
    const retire = advance(g, { type: 'retire' })
    const paid = settleProfile(freshProfile(), retire)
    data.set(profileKey, '{"broken":1}')
    assert.equal(storeProfile(paid), true)
    assert.equal(data.get(profileKey + '.backup'), '{"broken":1}')
    assert.deepEqual(loadProfile(), paid)
    assert.equal(loadSave(), null)
    assert.equal(storeSave(retire), true)
    assert.equal(data.has(key), false)
    assert.equal(data.get(key + '.v2'), previous)
    const retry = createGame(config)
    assert.equal(storeSave(retry), true)
    assert.equal(storeSave(retire), true)
    assert.deepEqual(loadSave(), retry, '旧结算不能删除后开的新局')
  }))
test('拒绝会破坏结算、暂停或弹窗的损坏字段', () => {
  const g = createGame(config)
  const report = advance(g, { type: 'endDay' })
  for (const invalid of [
    { ...g, elapsed: -5 },
    { ...g, dayStart: null },
    { ...g, notice: { id: 1, tone: 'gold', text: {} } },
    { ...g, stats: { ...g.stats, spent: -1 } },
    { ...g, jobs: [{ site: 'home', day: 0, pay: 20, gift: null }] },
    { ...g, pool: [...g.pool, 'apple'] },
    { ...report, report: { ...report.report, title: {} } },
    { ...g, event: { id: 'neighbor', limit: 25, left: 10, closing: 'true' } },
    { ...g, home: { ...g.home, produce: 2 } },
    { ...g, home: { ...g.home, cartridge: 181 } },
  ])
    assert.equal(parseSave(JSON.stringify({ version: VERSION, game: invalid })) === null, true)
})
