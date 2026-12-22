import { recipe } from '../src/game/construction'
import { unpack, merge } from '../src/game/items'
import { supplyPool } from '../src/game/pool'
import { Random } from '../src/game/random'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createGame, advance } from '../src/game/engine'
import {
  generateWorld,
  regions,
  generateHero,
  startingCash,
  PREP_DAYS,
  RESCUE_NIGHTS,
  type Config,
  type Region,
} from '../src/game/world'
import { allItems, projects, planIds, bagSize, items, type ItemId } from '../src/game/items'
import { scenes, blockedOption } from '../src/game/events'
import { mealPlan, nightThreat, powered, supply, tripPlan, maxGuard } from '../src/game/rules'
import type { Game } from '../src/game/state'
import { unitPrice, rollShop, storySources } from '../src/game/economy'

const config: Config = { region: 'suburb', difficulty: 'normal', seed: 123456, heroSeed: 654321 }
const game = (c: Partial<Config> = {}) => createGame({ ...config, ...c })
function finish(g: Game) {
  let next = advance(g, { type: 'endDay' })
  if (next.event) next = advance(next, { type: 'choice', index: 2 })
  while (next.battle) next = advance(next, { type: 'turn', command: 'strike' })
  assert.ok(next.report || next.end)
  return advance(next, { type: 'accept' })
}
function crisis(g = game()) {
  for (let i = 0; i < PREP_DAYS; i++) g = finish(g)
  return g
}

test('区域规则、开局资金、地图可重现且每块地只有一个可交互地点', () => {
  let prevCash = 0
  for (const region of Object.keys(regions) as Region[]) {
    const c = { ...config, region }
    assert.ok(startingCash(c) > prevCash)
    prevCash = startingCash(c)
    for (let seed = 0; seed < 100; seed++) {
      const w = generateWorld({ ...c, seed })
      assert.deepEqual(w, generateWorld({ ...c, seed }))
      const ids = w.sites.map((s) => s.id)
      assert.equal(new Set(w.sites.map((s) => s.gate)).size, ids.length)
      assert.equal(ids.includes('park'), region !== 'rural')
      assert.equal(ids.includes('office'), region === 'city')
      assert.equal(ids.includes('farm'), region === 'rural')
      assert.equal(w.sites.find((s) => s.id === 'hospital')!.name === '村诊所', region === 'rural')
      assert.equal(w.sites.find((s) => s.id === 'market')!.name === '小卖部', region === 'rural')
      assert.ok(ids.includes('school') && ids.includes('home'))
    }
  }
  assert.notDeepEqual(generateHero(1), generateHero(2))
})

test('所有商品可获得，所有建筑材料、条件、事件奖励都在目录内', () => {
  const available = new Set<ItemId>()
  for (const region of Object.keys(regions) as Region[]) {
    const g = game({ region })
    const r = new Random(9235)
    for (let seed = 1; seed <= 900; seed++) {
      g.pool = supplyPool({ ...g.config, seed })
      for (const id of ['hardware', 'market', 'hospital', 'online'] as const)
        for (const o of rollShop(g, id, r).offers) {
          assert.ok(!items[o.id].rare && g.pool.includes(o.id) && o.price > 0)
          available.add(o.id)
        }
    }
  }
  assert.deepEqual(
    allItems.filter((k) => !available.has(k)).sort(),
    [...Object.keys(storySources), 'antibiotics'].sort()
  )
  for (const k of planIds) for (const id of Object.keys(projects[k].need)) assert.ok(id in items)
  for (const scene of scenes)
    for (const opt of scene.options) {
      for (const id of Object.keys({ ...opt.pay, ...opt.effect.loot, ...opt.effect.favor })) assert.ok(id in items)
    }
})

test('不同难度改变资源、资金、风险，专业物资分布符合地域特点', () => {
  const totals = ['easy', 'normal', 'hard'].map((difficulty) => {
    const g = game({ difficulty: difficulty as Config['difficulty'] })
    return [g.money, g.shops.market.offers.reduce((a, o) => a + o.count, 0), nightThreat(g).high]
  })
  assert.ok(totals[0][0] > totals[1][0] && totals[1][0] > totals[2][0])
  assert.ok(totals[0][1] > totals[1][1] && totals[1][1] > totals[2][1])
  assert.ok(totals[0][2] < totals[1][2] && totals[1][2] < totals[2][2])
  for (const region of Object.keys(regions) as Region[]) {
    const g = game({ region })
    assert.ok(g.shops.online.offers.length < g.shops.market.offers.length + g.shops.hardware.offers.length)
    for (const o of g.shops.online.offers)
      assert.ok(o.wait >= regions[region].freight[0] && o.wait <= regions[region].freight[1])
  }
})

test('今日计时整 1200 秒，时间耗尽只结算一次，报告期间暂停', () => {
  let g = game()
  assert.equal(g.seconds, 1200)
  g = advance(g, { type: 'tick', seconds: 1199 })
  assert.equal(g.seconds, 1)
  g = advance(g, { type: 'tick', seconds: 1 })
  assert.equal(g.day, 1)
  assert.ok(g.report)
  assert.equal(g, advance(g, { type: 'tick', seconds: 1000 }))
  assert.equal(advance(g, { type: 'accept' }).seconds, 1200)
})

test('线下交易先验证库存、预算和耗时，议价限一次且优惠可用', () => {
  const g = game()
  const bad = advance(g, { type: 'checkout', shop: 'market', cart: { rice: 999 } })
  assert.equal(bad.money, g.money)
  assert.deepEqual(bad.inventory, g.inventory)
  assert.equal(
    advance({ ...g, money: 0 }, { type: 'checkout', shop: 'market', cart: { rice: 1 } }).inventory.rice,
    undefined
  )
  assert.equal(advance({ ...g, seconds: 1 }, { type: 'checkout', shop: 'market', cart: { rice: 1 } }).money, g.money)
  const better = advance(g, { type: 'haggle', shop: 'market', bold: false })
  assert.equal(better.seconds, 1175)
  assert.ok(unitPrice(better, 'market', 'rice') < unitPrice(g, 'market', 'rice'))
  assert.equal(advance(better, { type: 'haggle', shop: 'market', bold: true }).seconds, 1175)
  const bought = advance(better, { type: 'checkout', shop: 'market', cart: { rice: 1 } })
  assert.equal(bought.inventory.rice, 1)
  assert.equal(g.inventory.rice, undefined)
  assert.equal(bought.money, g.money - unitPrice(better, 'market', 'rice'))
})

test('网购按承诺日拆包，早到自动入库，爆发当天及之后的订单全部丢失', () => {
  let g = finish(finish(game()))
  g.shops.online.offers.find((o) => o.id === 'bat')!.wait = 2
  g.shops.online.offers.find((o) => o.id === 'bottle')!.wait = 3
  const water = supply(g, 'water')
  g = advance(g, { type: 'checkout', shop: 'online', cart: { bat: 1, bottle: 1 } })
  assert.equal(g.orders.length, 2)
  assert.equal(g.inventory.bat, undefined)
  g = finish(finish(g))
  assert.equal(g.inventory.bat, 1)
  assert.equal(g.orders.length, 1)
  g = finish(g)
  assert.equal(g.orders.length, 0)
  assert.equal(g.stats.lost, 1)
  assert.equal(supply(g, 'water'), water)
  assert.equal(advance(g, { type: 'checkout', shop: 'online', cart: { cookies: 1 } }).money, g.money)
})

test('加固、供电、修缮与单日行动上限有效', () => {
  let g = game()
  g.inventory = { wood: 1 }
  for (const id of ['boards', 'bell', 'camera', 'generator'] as const) merge(g.inventory, recipe(g, id).need)
  g = advance(g, { type: 'build', plan: 'boards' })
  assert.equal(g.guard, 48)
  assert.equal(g.inventory.wood, 2)
  assert.equal(advance(g, { type: 'build', plan: 'boards' }).guard, 48)
  assert.equal(advance(g, { type: 'build', plan: 'camera' }).built.includes('camera'), false)
  g = advance(g, { type: 'build', plan: 'bell' })
  g = advance(g, { type: 'build', plan: 'camera' })
  assert.equal(powered(g), true)
  g.day = 5
  g.eventAt = -1
  assert.equal(powered(g), false)
  const before = nightThreat(g)
  g = advance(g, { type: 'build', plan: 'generator' })
  assert.equal(powered(g), true)
  assert.equal(nightThreat(g).passive - before.passive, 8)
  g.guard -= 10
  g = advance(g, { type: 'repair', item: 'wood' })
  assert.equal(g.guard, maxGuard(g))
  assert.equal(g.inventory.wood, undefined)
  g = advance(g, { type: 'search' })
  assert.deepEqual(advance(g, { type: 'search' }).inventory, g.inventory)
})

test('按份消耗口粮，不浪费已开封部分，供给不足会受伤', () => {
  let g = crisis()
  g.inventory = { rice: 1, carton: 1 }
  g.hero.food = 3
  g.weather = 'clear'
  g.eventAt = -1
  g = finish(g)
  assert.equal(g.nutrition.open.rice?.amount, 2.4)
  assert.equal(g.nutrition.open.carton?.amount, 4)
  g.nutrition.open = {}
  g.inventory = {}
  g.loose = { food: 0, water: 0 }
  assert.ok(mealPlan(g).hp < -20)
  g.eventAt = -1
  const before = g.hero.hp
  g = finish(g)
  assert.ok(g.hero.hp < before)
})

test('时间流逝和提前入夜都要响应突发事件；提醒不抢占操作，点开暂停，无自动选择', () => {
  const day = crisis()
  for (const scene of scenes) {
    const low = { ...day, inventory: {}, hero: { ...day.hero, stamina: 0 } }
    assert.equal(blockedOption(low, scene.options.at(-1)!), '')
  }
  let g = advance(day, { type: 'tick', seconds: 80 })
  assert.ok(g.event && !g.event.closing)
  const paused = g.seconds
  g = advance(g, { type: 'tick', seconds: 26 })
  assert.ok(g.event)
  assert.equal(g.seconds, paused - 26)
  g = advance(g, { type: 'respond' })
  assert.equal(g, advance(g, { type: 'tick', seconds: 60 }))
  g = advance(g, { type: 'choice', index: 2 })
  assert.equal(g.event, null)
  assert.equal(g.seconds, paused - 26)
  assert.equal(g.stats.events, 1)
  g = advance(day, { type: 'endDay' })
  assert.ok(g.event?.closing)
  g = advance(g, { type: 'choice', index: 2 })
  assert.equal(g.stats.events, 1)
  assert.equal(g.day, 6)
  assert.ok(g.report)
})

test('踩点、武器和深入影响遇袭率。回家后加入库存，超时也会撤回', () => {
  let g = game()
  const enter = (g: Game) => advance(advance(g, { type: 'arrive', place: 'market' }), { type: 'enter', area: 'grain' })
  g = advance(enter(g), { type: 'scout', place: 'market' })
  g = enter(crisis(advance(g, { type: 'return' })))
  const s = g.world.sites.find((p) => p.id === 'market')!
  const normal = tripPlan(g, s, 'rush', 'pan')
  assert.ok(normal.risk < tripPlan({ ...g, survey: {} }, { ...s, scouted: false }, 'rush', 'pan').risk)
  assert.ok(normal.risk < tripPlan(g, s, 'rush', null).risk)
  assert.ok(tripPlan(g, s, 'rush', 'pan', 1).risk < tripPlan(g, s, 'rush', 'pan', 2).risk)
  let trip = advance(g, { type: 'depart', place: 'market', route: 'rush', weapon: 'pan' })
  assert.ok(trip.trip)
  assert.equal(trip.stats.explored, 1)
  assert.equal(g.inventory.pan, trip.inventory.pan)
  while (trip.battle) trip = advance(trip, { type: 'turn', command: 'strike' })
  const home = advance(trip, { type: 'return' })
  assert.equal(bagSize(home.inventory), bagSize(g.inventory) + bagSize(unpack(trip.trip!.bag)))
  assert.equal(advance(trip, { type: 'tick', seconds: 1200 }).trip, null)
})

test('缺粮失败与第百夜救援结算后不能再操作', () => {
  let g = crisis(game({ difficulty: 'hard', region: 'city' }))
  g.hero.hp = 1
  g.inventory = {}
  g.eventAt = -1
  g = advance(g, { type: 'endDay' })
  assert.equal(g.end, 'lost')
  const final = crisis(game())
  final.stats.nights = RESCUE_NIGHTS - 1
  final.day = 104
  final.eventAt = -1
  final.guard = 100
  final.inventory = { carton: 1, rice: 2 }
  const win = advance(final, { type: 'endDay' })
  assert.equal(win.campaign.ending, 'century')
  assert.equal(win.stats.nights, 100)
  assert.equal(advance(g, { type: 'endDay' }), g)
})
