import { recipe } from '../src/game/construction'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createGame, advance } from '../src/game/engine'
import { addMaterials, prepare, type Carts } from '../src/game/preparations'
import { bagSize, entries, merge, unpack, packSize, type Inventory } from '../src/game/items'
import { perform } from '../src/game/operations'
import { irrigationNeed, receive, rawCapacity } from '../src/game/homestead'
import { PREP_DAYS, type Config } from '../src/game/world'
import { parseSave, VERSION } from '../src/game/storage'
const config: Config = { region: 'rural', difficulty: 'normal', seed: 3, heroSeed: 143 }
test('清单按共用材料、可达快递和已选商品核算，重复点击不加量，不擅自付款', () => {
  for (let seed = 0; seed < 26; seed++)
    for (const region of ['rural', 'suburb', 'city'] as const) {
      const g = createGame({ ...config, region, seed })
      const before = structuredClone(g)
      const original = prepare(g)
      const all: Inventory = {}
      const needs: Inventory = {}
      for (const row of original.groups) {
        merge(needs, row.line.extra)
        for (const k of row.line.plans) {
          merge(needs, recipe(g, k).need)
          for (const [i] of entries(recipe(g, k).need)) assert.ok(g.pool.includes(i))
        }
        merge(all, row.missing)
      }
      for (const [id, n] of entries(needs)) assert.equal(all[id] || 0, Math.max(n - (g.inventory[id] || 0), 0), id)
      let carts: Carts = {}
      for (const shop of ['market', 'hardware'] as const) carts = addMaterials(g, carts, shop)
      for (const shop of ['market', 'hardware'] as const) {
        assert.equal(addMaterials(g, carts, shop), carts)
        for (const [id, q] of entries(carts[shop] || {}))
          assert.ok(q <= g.shops[shop].offers.find((o) => o.id === id)!.count)
      }
      const total: Inventory = { ...prepare(g, carts).unavailable }
      merge(total, unpack(carts.market || {}))
      merge(total, unpack(carts.hardware || {}))
      for (const [k, q] of entries(all)) {
        assert.ok(total[k]! >= q, k)
        assert.ok(total[k]! - q < packSize(k), '最多多买不到一包 ' + k)
      }
      assert.equal(entries(total).length, entries(all).length)
      assert.deepEqual(g, before)
    }
  const g = createGame(config)
  g.inventory = {}
  g.orders = [
    { arrival: PREP_DAYS - 1, paid: 20, goods: { wood: 1 } },
    { arrival: PREP_DAYS, paid: 30, goods: { wood: 2 } },
  ]
  const q = prepare(g)
  assert.equal(q.groups[1].wait.wood, 1)
  assert.equal(q.groups[2].missing.wood! >= 2, true)
  assert.equal(
    q.groups.reduce((n, r) => n + (r.wait.wood || 0), 0),
    1
  )
  assert.ok(bagSize(q.baskets[0].add) > 0)
  g.day = PREP_DAYS
  const empty = {}
  assert.equal(addMaterials(g, empty, 'hardware'), empty)
})
test('拆包剩饭不能留种，真实收成可留种，浇水以后扩种需补足用水', () => {
  let g = createGame(config)
  g.day = PREP_DAYS
  g.eventAt = -1
  g.built = ['garden']
  g.home.beds = [15, 15]
  g.home.watered = true
  g.loose.food = 10
  g.inventory.seeds = 4
  assert.ok(perform(g, 'retain').error)
  assert.equal(g.loose.food, 10)
  assert.equal(irrigationNeed(g), 1)
  assert.ok(perform(g, 'sow').error)
  assert.equal(g.inventory.seeds, 4)
  g.home.raw = 3
  g.home.clearRaw = 3
  assert.ok(!perform(g, 'sow').error)
  assert.equal(g.home.raw, 2)
  assert.equal(g.home.clearRaw, 2)
  assert.equal(g.home.beds.length, 3)
  g = advance(advance(g, { type: 'endDay' }), { type: 'accept' })
  assert.ok(g.home.produce >= 2)
  const n = g.home.produce
  assert.ok(!perform(g, 'retain').error)
  assert.equal(g.home.produce, n - 2)
  assert.equal(g.campaign.retained, 2)
  assert.deepEqual(parseSave(JSON.stringify({ version: VERSION, game: g })), g)
})
test('携带净水器和净水站使用两枚独立滤芯后，存档与电量正确还原', () => {
  let g = createGame(config)
  g.inventory = { W06: 1, filter: 1 }
  merge(g.inventory, recipe(g, 'filter').need)
  receive(g, { powerbank: 1 })
  assert.equal(g.home.charge.pack, 4)
  assert.ok(!perform(g, 'install:W06').error)
  assert.ok(!perform(g, 'filter').error)
  assert.equal(g.home.cartridge, 80)
  g.home.raw = rawCapacity(g)
  g = advance(g, { type: 'build', plan: 'filter' })
  assert.equal(g.home.cartridge, 160)
  assert.deepEqual(parseSave(JSON.stringify({ version: VERSION, game: g })), g)
  g.day = PREP_DAYS
  receive(g, { powerbank: 1 })
  assert.equal(g.home.charge.pack, 6)
})
