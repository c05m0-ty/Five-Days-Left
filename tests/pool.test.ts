import test from 'node:test'
import assert from 'node:assert/strict'
import { generateHero, regions, type Config, type Region } from '../src/game/world'
import { availableGift, eligible, jointGroups, quota, starterBag, supplyPool } from '../src/game/pool'
import { allItems, categories, clueIds, entries, items, type Category, type ItemId } from '../src/game/items'
import { deviceIds, devices, isDevice } from '../src/game/devices'
import { property } from '../src/game/homestead'
import { createGame } from '../src/game/engine'
import { rollShop, rollLoot } from '../src/game/economy'
import { scenes, pooledEffect } from '../src/game/events'
import { shopIds } from '../src/game/state'
import { Random } from '../src/game/random'
const config: Config = { region: 'rural', difficulty: 'normal', seed: 57, heroSeed: 1897 }
const areas = Object.keys(regions) as Region[]

test('背包与防护服全量，其余按品类 60% 无放回，关键物资、同现组、替代与单向条件在三地均满足', () => {
  assert.equal(quota(30), 18)
  const seen = new Set<ItemId>()
  for (const region of areas) {
    let portable = 0,
      freestandingBike = 0
    for (let seed = 0; seed < 650; seed++) {
      const c = { ...config, region, seed }
      const pool = supplyPool(c),
        set = new Set(pool)
      assert.deepEqual(pool, supplyPool(c))
      assert.equal(set.size, pool.length)
      for (const id of pool) {
        seen.add(id)
        assert.ok(eligible(c, id))
      }
      for (const cat of Object.keys(categories) as Category[]) {
        const count = allItems.filter((k) => items[k].cat === cat && eligible(c, k)).length
        assert.equal(pool.filter((k) => items[k].cat === cat).length, quota(count, cat))
      }
      for (const id of [
        'wood',
        'nails',
        'rice',
        'seeds',
        'bottle',
        'jug',
        'tape',
        'filter',
        'bucket',
        'bandage',
      ] as const)
        assert.ok(set.has(id))
      assert.ok(clueIds.every((k) => set.has(k) === (region === 'city')))
      for (const group of jointGroups) assert.ok(group.every((k) => set.has(k) === set.has(group[0])))
      const requireAll = (a: ItemId, ...ks: ItemId[]) => {
        if (set.has(a))
          assert.ok(
            ks.every((k) => set.has(k)),
            a
          )
      }
      requireAll('P02', 'wire')
      requireAll('P04', 'P02')
      requireAll('P05', 'fuel')
      requireAll('A03', 'A01', 'battery')
      requireAll('M05', 'rope')
      requireAll('F06', 'grain', 'brick', 'stove')
      requireAll('S06', 'generator', 'camera', 'tape', 'battery')
      requireAll('H03', 'liners')
      requireAll('H06', 'cloth')
      requireAll('T03', 'T02', 'bike')
      requireAll('T05', 'T04', 'bike')
      if (set.has('T06') || set.has('W05')) assert.ok(set.has('P01') || set.has('P05'))
      if (set.has('F03') || set.has('F05')) assert.ok(set.has('P01') || set.has('P04') || set.has('P05'))
      if (set.has('F01')) assert.ok(set.has('P01') || set.has('P02') || set.has('P05'))
      if (set.has('T06')) assert.ok(property(c).parking)
      if (set.has('A06')) assert.ok(property(c).field)
      if (set.has('bike') && !set.has('T03')) freestandingBike++
      if (set.has('P01')) portable++
      const bag = starterBag(c, generateHero(seed), pool)
      assert.ok(entries(bag).every(([id]) => set.has(id)))
      assert.ok(
        entries(availableGift(pool, { aid: 1, coffee: 1, manuscript: 1 })).every(
          ([id]) => !items[id].rare && set.has(id)
        )
      )
    }
    assert.ok(portable > 90 && portable < 580)
    assert.ok(freestandingBike > 5)
  }
  assert.deepEqual(
    allItems.filter((id) => !seen.has(id)),
    []
  )
})
test('按地区逐一验证 48 项设备的上架、搜索地点及本局库存、事件和奖励边界', () => {
  const shops = new Set<string>(),
    finds = new Set<string>()
  assert.equal(deviceIds.length, 48)
  assert.equal(new Set(deviceIds.map((id) => devices[id].name)).size, 48)
  const r = new Random(1579)
  for (const region of areas) {
    const g = createGame({ ...config, region })
    for (let seed = 0; seed < 450; seed++) {
      g.pool = supplyPool({ ...config, region, seed })
      g.day = 0
      for (const key of shopIds) {
        const store = rollShop(g, key, r)
        assert.equal(new Set(store.offers.map((o) => o.id)).size, store.offers.length)
        for (const o of store.offers) {
          assert.ok(g.pool.includes(o.id) && !items[o.id].rare && o.price > 0)
          if (isDevice(o.id)) {
            const d = devices[o.id]
            assert.ok(key === 'online' ? d.buy.online > 0 : d.store === key && d.buy[region] > 0)
            shops.add(o.id)
          }
        }
      }
      g.day = 9
      for (const site of g.world.sites) {
        const bag = rollLoot(g, site, 3, r, 4)
        for (const [k] of entries(bag)) {
          assert.ok(g.pool.includes(k), k)
          if (isDevice(k)) {
            assert.ok(devices[k].find[region] > 0 && devices[k].locations.includes(site.id))
            finds.add(k)
          }
        }
      }
      for (const scene of scenes)
        for (const o of scene.options) {
          const e = pooledEffect(g, o.effect)
          for (const bag of [e.favor, e.loot])
            if (bag) for (const [k] of entries(bag)) assert.ok(g.pool.includes(k) && !items[k].rare)
        }
    }
  }
  assert.deepEqual(
    deviceIds.filter((k) => !shops.has(k)),
    []
  )
  assert.deepEqual(
    deviceIds.filter((k) => !finds.has(k)),
    []
  )
})
