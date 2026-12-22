import { changeGuard, guardPercent, maxGuard } from '../src/game/defense'
import { isActive } from '../src/game/rules'
import { cue, feedback } from '../src/art/feedback'
import { scenes } from '../src/game/events'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { samples } from '../scripts/checkpoints'
import { areasFor, deviceRoom, currentArea, entryBlock, matchingStock, surveyed } from '../src/game/areas'
import { armorPoints, damageHero, equipped, expose, infected, infectionRisk, infectionTick } from '../src/game/combat'
import { ageStructures, branches, buildBlock, integrity, recipe, requires } from '../src/game/construction'
import { deviceIds, devices } from '../src/game/devices'
import { rollLoot, searchArea, storySources, sourceRooms, clueRooms } from '../src/game/economy'
import { advance, createGame } from '../src/game/engine'
import { condition, receive, rawCapacity, spoil } from '../src/game/homestead'
import {
  allItems,
  clueIds,
  armorIds,
  bagSize,
  categories,
  entries,
  items,
  projects,
  packIds,
  planIds,
  unpack,
  weaponIds,
  type ItemId,
  type Category,
} from '../src/game/items'
import { bestBefore, mealPlan, portions, supply } from '../src/game/nutrition'
import { supplyPool, quota, categoryCount } from '../src/game/pool'
import { prepare } from '../src/game/preparations'
import { Random } from '../src/game/random'
import { capacity, tripPlan, weapons } from '../src/game/rules'
import type { Game, Action } from '../src/game/state'
import { parseSave, VERSION } from '../src/game/storage'
import { DAY_SECONDS, GAME_RATE, timeText, weekday } from '../src/game/time'
import { PREP_DAYS, type Region } from '../src/game/world'

const config = (region: Region = 'suburb', seed = 3) => ({ region, difficulty: 'normal' as const, seed, heroSeed: 143 })
const game = (region: Region = 'suburb', seed = 3) => createGame(config(region, seed))
const fixture = samples()
function restore(g: Game) {
  const str = JSON.stringify({ version: VERSION, game: g }),
    restored = parseSave(str)
  assert.ok(restored, 'valid save at day ' + g.day + ' · ' + (g.notice?.text ?? ''))
  assert.deepEqual(restored, JSON.parse(str).game)
  return restored
}
function act(g: Game, ...actions: Action[]) {
  for (const a of actions) {
    const result = advance(g, a)
    g = result.end ? result : restore(result)
  }
  return g
}
function crisis() {
  const g = game()
  g.day = PREP_DAYS
  g.hero.food = 3
  g.hero.stamina = 60
  g.inventory = {}
  g.home.fresh = {}
  return g
}
test('third · all acceptance chapters are versioned and independent', () => {
  assert.equal(fixture.length, 12)
  assert.equal(new Set(fixture.map((g) => g.runId)).size, fixture.length)
  for (const g of fixture) restore(g)
  assert.deepEqual(
    fixture.slice(0, 3).map((g) => g.config.region),
    ['rural', 'suburb', 'city']
  )
  assert.deepEqual(fixture[2].built, planIds)
  assert.equal(fixture[6].trip?.place, 'hospital')
  assert.ok(fixture[8].siege)
})
test('third · item targets, labels and wear with category-specific guarantees', () => {
  const of = (cat: Category) => allItems.filter((k) => items[k].cat === cat)
  assert.ok(of('food').length >= 30 && of('water').length >= 20)
  assert.ok(of('material').length >= 20 && of('life').length >= 20)
  assert.ok(weaponIds.length >= 10 && armorIds.length >= 5 && packIds.length >= 3)
  assert.equal(Object.keys(devices).length, 48)
  for (const id of allItems) {
    const i = items[id]
    assert.ok(i.name && i.spec && i.text && i.price >= 0, id)
    if (i.food || i.water) assert.ok(i.shelf && i.bonus && i.weight, id)
    if (i.power) assert.ok(i.wear, id)
  }
  for (const region of ['rural', 'suburb', 'city'] as const) {
    const g = game(region)
    for (const id of [...armorIds, ...packIds]) {
      assert.ok(g.shops.online.offers.some((o) => o.id === id && o.count > 0))
      assert.ok(g.shops[items[id].armor ? 'hardware' : 'market'].offers.some((o) => o.id === id && o.count > 0))
    }
  }
})
test('third · 1,500 pool draws satisfy quotas and never strand a construction recipe', () => {
  const plans = branches.flatMap((b) => b.levels.flat())
  assert.deepEqual(plans.sort(), [...planIds].sort())
  const alt = new Set<ItemId>()
  for (const region of ['rural', 'suburb', 'city'] as const) {
    for (let seed = 0; seed < 500; seed++) {
      const c = config(region, seed)
      const pool = supplyPool(c)
      for (const cat of Object.keys(categories) as Category[]) {
        assert.equal(pool.filter((k) => items[k].cat === cat).length, quota(categoryCount(c, cat), cat))
      }
      for (const id of planIds) {
        const part = recipe({ pool }, id)
        for (const [item, n] of entries(part.need)) assert.ok(n > 0 && pool.includes(item), id + ' needs ' + item)
        for (const change of part.swaps) alt.add(change.from)
      }
    }
  }
  assert.ok(alt.size >= 5)
})
test('third · recommendations follow prerequisites, materials are unpacked once and repair survives reloading', () => {
  for (let i = 0; i < 20; i++) {
    const g = game('suburb', i)
    const done = [...g.built]
    for (const group of prepare(g).groups)
      for (const k of group.line.plans) {
        if (requires[k]) assert.ok(done.includes(requires[k]!), k)
        done.push(k)
      }
  }
  let g = game()
  g.inventory = {}
  g.home.fresh = {}
  receive(g, recipe(g, 'boards').need)
  assert.ok(buildBlock(g, 'door').includes('封住门窗'))
  assert.equal(buildBlock(g, 'boards'), '')
  const initial = g.guard
  g = act(g, { type: 'build', plan: 'boards' })
  assert.ok(g.guard > initial)
  assert.equal(bagSize(g.inventory), 0)
  assert.equal(integrity(g, 'boards'), 100)
  g.guard -= 5
  receive(g, { wood: 1 })
  g = act(g, { type: 'repair', item: 'wood' })
  assert.equal(integrity(g, 'boards'), 100)
  let yard = structuredClone(fixture[0])
  yard.home.raw = rawCapacity(yard)
  yard.structures.rain = 1
  ageStructures(yard)
  assert.equal(integrity(yard, 'rain'), 0)
  yard = act(restore(yard), { type: 'maintain', plan: 'rain' })
  assert.equal(integrity(yard, 'rain'), 100)
})
test('third · packaged goods unpack on delivery, counter stock stays in boxes', () => {
  assert.deepEqual(unpack({ nails: 2, rice: 1 }), { nails: 100, rice: 1 })
  let g = game()
  const initial = g.inventory.nails || 0
  const offer = g.shops.hardware.offers.find((o) => o.id === 'nails')!
  g = act(g, { type: 'arrive', place: 'hardware' }, { type: 'checkout', shop: 'hardware', cart: { nails: 1 } })
  assert.equal(g.inventory.nails || 0, initial)
  g = act(g, { type: 'enter', area: 'counter' }, { type: 'checkout', shop: 'hardware', cart: { nails: 1 } })
  assert.equal(g.inventory.nails, initial + 50)
  assert.equal(g.shops.hardware.offers.find((o) => o.id === 'nails')!.count, offer.count - 1)
  g = act(g, { type: 'return' })
  g.orders.push({ paid: 5, arrival: 1, goods: { nails: 1 } })
  g = act(g, { type: 'endDay' }, { type: 'accept' })
  assert.equal(g.inventory.nails, initial + 100)
  assert.equal(g.orders.length, 0)
})
test('third · clock spans 06:00 to 22:00, daily rollover and review freeze are exact', () => {
  assert.equal(DAY_SECONDS, 1200)
  assert.equal(GAME_RATE, 48)
  assert.equal(timeText(1200), '06:00')
  assert.equal(timeText(1199, true), '06:00:48')
  assert.equal(timeText(600), '14:00')
  assert.equal(timeText(0), '22:00')
  let g = game()
  g = act(g, { type: 'tick', seconds: 1199 }, { type: 'tick', seconds: 7 })
  assert.ok(g.report)
  assert.equal(g.elapsed, 1200)
  assert.equal(g.day, 1)
  assert.equal(advance(g, { type: 'tick', seconds: 1 }), g)
  g = crisis()
  g = act(g, { type: 'tick', seconds: 1200 })
  assert.equal(g.awaitingMeal, true)
  assert.equal(g.report, null)
  assert.equal(advance(g, { type: 'tick', seconds: 2 }), g)
  receive(g, { rice: 1, jug: 1 })
  g = act(g, { type: 'endDay', meal: { rice: 3, jug: 2 } })
  assert.equal(g.stats.nights, 1)
  assert.equal(g.seconds, 1200)
})
test('third · events stay pending, time only stops during review, both closing paths settle exactly once', () => {
  const tick: Action = { type: 'tick', seconds: 67 }
  let g = act(fixture[4], tick)
  assert.ok(g.event)
  assert.equal(g.event.left, 0)
  assert.equal(g.stats.events, 0)
  const at = g.seconds
  g = act(g, { type: 'respond' })
  assert.equal(advance(g, tick), g)
  g = act(g, { type: 'later' }, tick)
  assert.equal(g.seconds, at - 67)
  g = act(g, { type: 'endDay' })
  assert.ok(g.event?.closing)
  assert.equal(advance(g, tick), g)
  g = act(g, { type: 'respond' }, { type: 'choice', index: 2 })
  assert.equal(g.stats.events, 1)
  assert.ok(g.report)
  let timed = act(fixture[4], { type: 'tick', seconds: 1200 }, { type: 'respond' }, { type: 'choice', index: 2 })
  assert.equal(timed.awaitingMeal, true)
  assert.equal(timed.report, null)
  timed = act(timed, { type: 'endDay' })
  assert.equal(timed.stats.events, 1)
  assert.equal(timed.stats.nights, fixture[4].stats.nights + 1)
})

test('third · every site has distinct areas, weekday primary schools are locked and visits do not scout an entire site', () => {
  let g = game('rural', 22)
  const school = g.world.sites.find((s) => s.id === 'school')!
  assert.equal(weekday(g.day), '周四')
  assert.ok(entryBlock(g, school))
  const no = advance(g, { type: 'arrive', place: 'school' })
  assert.equal(no.seconds, g.seconds)
  assert.equal(no.visit, null)
  g.day = 2
  assert.equal(entryBlock(g, school), '')
  g = act(g, { type: 'arrive', place: 'school' })
  const time = g.seconds
  assert.equal(g.visit?.area, null)
  g = act(g, { type: 'scout', place: 'school' })
  assert.equal(g.seconds, time)
  assert.equal(g.survey.school, undefined)
  g = act(g, { type: 'enter', area: 'class' }, { type: 'scout', place: 'school' })
  assert.deepEqual(g.survey.school, ['class'])
  assert.equal(g.world.sites.find((s) => s.id === 'school')!.scouted, false)
  const after = g.seconds
  g = act(g, { type: 'scout', place: 'school' })
  assert.equal(g.seconds, after)
  assert.ok(surveyed(g, school))
  assert.equal(currentArea(g, 'school')?.title, '教学区教室')
  g.day = 9
  const known = tripPlan(g, school, 'rush', null)
  const rng = new Random(811)
  const books = searchArea(g, 'school')!.pool
  assert.ok(books.includes('book') && books.includes('magazine'))
  const loot = rollLoot(g, school, 30, rng)
  assert.ok(books.some((k) => loot[k]))
  g = act(g, { type: 'enter', area: 'dining' })
  assert.equal(surveyed(g, school), false)
  assert.ok(searchArea(g, 'school')?.pool.includes('rice'))
  assert.ok(tripPlan(g, school, 'rush', null).risk >= known.risk)
  g = act(g, { type: 'return' })
  assert.equal(g.visit, null)
  assert.equal(g.seconds, after)
  const places = new Set<string>()
  for (const region of ['rural', 'suburb', 'city'] as const) {
    for (const seed of [3, 8, 15, 22]) {
      const local = game(region, seed)
      for (const site of local.world.sites.filter((s) => s.id !== 'home')) {
        const a = areasFor(local, site.id)
        places.add(site.id)
        assert.ok(a.length >= 2)
        assert.equal(new Set(a.map((x) => x.key)).size, a.length)
        for (const zone of a)
          assert.ok(matchingStock(local, zone).length, site.id + ' ' + zone.key + ' ' + region + ' #' + seed)
      }
    }
  }
  assert.equal(places.size, 14)
})
test('third · a dry ration adds drinking demand and a saved fractional dinner consumes exact units', () => {
  let g = crisis()
  receive(g, { cookies: 1, apple: 1, bread: 2, jug: 1 })
  const water = supply(g, 'water'),
    food = supply(g, 'food')
  const chosen = { cookies: 0.5, apple: 0.2, jug: 2 }
  const meal = mealPlan(g, 'full', chosen)
  assert.deepEqual(meal.selected, chosen)
  assert.equal(meal.thirst, 0.2)
  assert.equal(meal.need.water, 2.2)
  assert.equal(meal.missingFood, 2.3)
  assert.equal(meal.missingWater, 0.2)
  assert.ok(meal.maxStamina < 100 && meal.maxMind < 100)
  assert.ok(meal.bonus.stamina > 0 && meal.bonus.mind > 0)
  g = act(g, { type: 'planDinner', meal: chosen })
  assert.deepEqual(g.dinner, chosen)
  assert.equal(supply(g, 'food'), food)
  g = act(g, { type: 'endDay', meal: g.dinner })
  assert.equal(g.nutrition.maxStamina, meal.maxStamina)
  assert.equal(g.nutrition.maxMind, meal.maxMind)
  assert.equal(g.hero.stamina, meal.maxStamina)
  assert.ok(g.hero.mind <= meal.maxMind)
  assert.equal(supply(g, 'food'), Math.round((food - 0.7) * 10) / 10)
  assert.equal(supply(g, 'water'), water - 2)
  assert.equal(g.nutrition.open.cookies?.amount, 1.3)
  assert.deepEqual(g.nutrition.bonus, meal.bonus)
  assert.equal(g.dinner, undefined)
  assert.ok(g.report?.lines.some((l) => l.text.includes('次晨膳食')))
})
test('third · daytime meals fill hunger even at full energy, use oldest stock and never duplicate an opened package', () => {
  let g = crisis()
  g.hero.stamina = 100
  receive(g, { cookies: 1, jug: 1 })
  g = act(g, { type: 'use', item: 'cookies' })
  assert.equal(g.hero.stamina, 100)
  assert.equal(g.nutrition.today.food, 1)
  assert.equal(supply(g, 'food'), 0.8)
  assert.equal(g.inventory.cookies, undefined)
  assert.equal(g.nutrition.open.cookies?.amount, 0.8)
  g.hero.stamina = 20
  g = act(g, { type: 'use', item: 'cookies' })
  assert.equal(supply(g, 'food'), 0)
  assert.equal(g.nutrition.today.food, 1.8)
  assert.equal(mealPlan(g).missingFood, 1.2)
  assert.equal(g.nutrition.open.cookies, undefined)
  const after = g.hero.stamina
  g = act(g, { type: 'use', item: 'cookies' })
  assert.equal(g.hero.stamina, after)
  receive(g, { apple: 2 })
  g.home.fresh.apple = [1, 5]
  const lines: string[] = []
  assert.equal(bestBefore(g, 'apple'), 1)
  spoil(g, false, (l) => lines.push(l))
  assert.ok(lines.some((l) => l.includes('变质')))
  assert.equal(bestBefore(g, 'apple'), 4)
  assert.equal(g.inventory.apple, 1)
  assert.equal(portions(g).find((r) => r.id === 'apple')!.amount, items.apple.food)
  restore(g)
})
test('third · automatic menu clears any prior manual picks, restores upper limits after a full day', () => {
  let g = crisis()
  receive(g, { rice: 2, jug: 2 })
  g = act(g, { type: 'endDay', meal: {} }, { type: 'accept' })
  assert.ok(g.nutrition.maxMind < 100 && g.nutrition.maxStamina < 100)
  g = act(g, { type: 'planDinner', meal: { rice: 0.2 } }, { type: 'planDinner' })
  assert.equal(g.dinner, undefined)
  g.eventAt = -1
  g = act(g, { type: 'endDay' })
  assert.equal(g.nutrition.maxMind, 100)
  assert.equal(g.nutrition.maxStamina, 100)
})
test('third · protection absorbs damage first, wounds and stamina affect untreated conversion, both treatments are needed', () => {
  let g = crisis()
  receive(g, { denim: 1, alcohol: 2, antibiotics: 1, trekPack: 1, satchel: 1 })
  g = act(g, { type: 'equip', slot: 'suit', item: 'denim' }, { type: 'equip', slot: 'bag', item: 'satchel' })
  assert.equal(equipped(g, 'suit'), 'denim')
  const slots = capacity(g)
  g = act(g, { type: 'equip', slot: 'bag', item: 'trekPack' })
  assert.ok(capacity(g) > slots)
  const start = armorPoints(g),
    hp = g.hero.hp
  const r = new Random(1)
  damageHero(g, start - 1, r, 100)
  assert.equal(g.hero.hp, hp)
  assert.equal(armorPoints(g), 1)
  assert.equal(g.wounds, 0)
  assert.equal(g.infection, null)
  damageHero(g, 4, r, 100)
  assert.equal(g.hero.hp, hp - 3)
  assert.equal(armorPoints(g), 0)
  assert.equal(g.wounds, 1)
  const risk = infectionRisk(g)
  g.hero.stamina -= 20
  expose(g, r, 100)
  assert.ok(infectionRisk(g) > risk)
  const late = structuredClone(g)
  late.hero.stamina = 0
  late.wounds = 10
  infectionTick(late, new Random(1), 301)
  assert.equal(late.end, 'lost')
  assert.match(late.cause, /感染/)
  g = act(g, { type: 'tick', seconds: 299 }, { type: 'use', item: 'alcohol' }, { type: 'use', item: 'alcohol' })
  assert.equal(g.inventory.alcohol, 1)
  assert.equal(g.infection?.clean, true)
  assert.equal(g.infection?.left, 1)
  g = act(g, { type: 'use', item: 'antibiotics' })
  assert.equal(g.infection, null)
  assert.equal(g.wounds, 0)
})

test('third · hospital encounter, weapon wear, floor drops and return use one paused clock', () => {
  let g = structuredClone(fixture[6])
  assert.equal(advance(g, { type: 'tick', seconds: 99 }), g)
  const seconds = g.seconds
  const hp = g.hero.hp
  const armor = armorPoints(g)
  g = act(g, { type: 'turn', command: 'strike' })
  assert.equal(g.battle?.round, 2)
  assert.ok(condition(g, 'bat') < 100)
  assert.ok(armorPoints(g) < armor)
  assert.equal(g.hero.hp, hp)
  const ground = bagSize(g.trip!.ground)
  g = act(g, { type: 'turn', command: 'heavy' })
  assert.equal(g.battle, null)
  assert.ok(g.trip)
  assert.equal(g.seconds, seconds)
  assert.equal(bagSize(g.trip.ground), ground + 1)
  const drop = entries(g.trip.ground).find(([k]) => infected.orderly.drops.some((x) => x === k))![0]
  g = act(g, { type: 'pack', item: drop })
  assert.ok(g.trip?.bag[drop])
  g = act(g, { type: 'return' })
  assert.equal(g.trip, null)
  assert.equal(g.visit, null)
  assert.ok(g.inventory[drop])
  const broken = structuredClone(fixture[6])
  broken.home.wear.bat = 1
  g = act(broken, { type: 'turn', command: 'strike' })
  assert.equal(g.battle?.weapon, null)
  assert.equal(g.trip?.weapon, null)
  assert.ok(!weapons(g).includes('bat'))
})
test('third · escaping, death, and interrupted night settlement cannot create duplicate rewards', () => {
  let g = structuredClone(fixture[6])
  g.rng = 1
  g = act(g, { type: 'turn', command: 'flee' })
  assert.equal(g.battle, null)
  assert.equal(g.visit, null)
  assert.equal(g.trip, null)
  const hurt = structuredClone(fixture[6])
  hurt.hero.hp = 1
  hurt.gear.suit = null
  g = act(hurt, { type: 'turn', command: 'guard' })
  assert.equal(g.end, 'lost')
  assert.equal(g.battle, null)
  assert.equal(advance(g, { type: 'turn', command: 'strike' }), g)
  g = structuredClone(fixture[8])
  const {
    day,
    stats: { nights },
  } = g
  const siege = structuredClone(g.siege)
  assert.ok(siege)
  assert.equal(g.battle?.place, 'home')
  g = act(g, { type: 'turn', command: 'flee' })
  assert.deepEqual(g.siege, siege)
  for (let i = 0; g.battle && i < 20; i++) g = act(g, { type: 'turn', command: 'strike' })
  assert.ok(g.report)
  assert.equal(g.siege, null)
  assert.equal(g.stats.nights, nights + 1)
  assert.equal(g.day, day + 1)
  assert.equal(g.report.lines.filter((l) => l.text.includes('全天共摄入')).length, 1)
  assert.equal(advance(g, { type: 'turn', command: 'strike' }), g)
})

test('third · splitting local orders cannot bypass the carrying limit, courier parcels are separate', () => {
  let g = game()
  g.gear.bag = null
  g.money = 5000
  for (const o of g.shops.market.offers) if (o.id === 'rice') o.count = 19
  g = act(g, { type: 'arrive', place: 'market' }, { type: 'enter', area: 'counter' })
  const order: Action = { type: 'checkout', shop: 'market', cart: { rice: 6 } }
  g = act(g, order, order)
  assert.equal(g.visit?.carried?.rice, 12)
  const previous = g.money
  g = act(g, order)
  assert.equal(g.money, previous)
  assert.match(g.notice!.text, /载量/)
  g = act(g, { ...order, freight: true })
  assert.ok(g.money < previous)
  assert.equal(g.visit?.carried?.rice, 12)
  g = act(g, { type: 'return' })
  assert.equal(g.visit, null)
})
test('third · a remaining fraction grants proportional energy and treatment is available at 22:00', () => {
  let g = crisis()
  g.hero.stamina = 0
  g.nutrition.open.bread = { amount: 0.4, days: 2 }
  receive(g, { alcohol: 1, antibiotics: 1 })
  g = act(g, { type: 'use', item: 'bread' })
  assert.equal(g.hero.stamina, 5)
  g.infection = { left: 6, clean: false, treated: false }
  g.wounds = 1
  g.seconds = 5
  g = act(g, { type: 'tick', seconds: 5 }, { type: 'use', item: 'antibiotics' }, { type: 'use', item: 'alcohol' })
  assert.equal(g.infection, null)
  assert.ok(g.awaitingMeal)
})

test('third · clue and device sources match map areas, story items cannot drop elsewhere', () => {
  const place = 'hospital'
  const locations = new Set()
  for (const region of ['rural', 'suburb', 'city'] as const) {
    const g = game(region)
    for (const id of deviceIds) {
      for (const key of devices[id].locations) {
        if (!g.world.sites.some((s) => s.id === key)) continue
        assert.ok(
          areasFor(g, key).some((z) => z.key === deviceRoom(key, id, region)),
          region + ' ' + key + ' ' + id
        )
        locations.add(id)
      }
    }
  }
  assert.equal(locations.size, 48)
  let g = game('city')
  g.day = PREP_DAYS
  g = act(g, { type: 'arrive', place })
  for (const id of clueIds) {
    assert.equal(sourceRooms(g, id).length, storySources[id].sites.length)
    for (const site of storySources[id].sites) assert.ok(areasFor(g, site).some((a) => a.key === clueRooms[id][site]))
  }
  const rng = new Random(516)
  for (const z of areasFor(g, place)) {
    g = act(g, { type: 'enter', area: z.key })
    const found = new Set<ItemId>()
    for (let j = 0; j < 120; j++) {
      const bag = rollLoot(g, g.world.sites.find((s) => s.id === place)!, 3, rng)
      for (const id of clueIds) if (bag[id]) found.add(id)
    }
    assert.deepEqual(
      [...found],
      clueIds.filter((id) => clueRooms[id].hospital === z.key)
    )
  }
})
test('third · fresh spares remain usable if the active equipment breaks', () => {
  let g = game()
  receive(g, { denim: 2, bat: 2, trekPack: 2 })
  for (const k of ['bat', 'denim', 'trekPack'] as const) {
    const before = g.inventory[k]!
    g = act(g, { type: 'replaceGear', item: k })
    assert.equal(g.inventory[k], before)
    g.home.wear[k] = 0
    g = act(g, { type: 'replaceGear', item: k })
    assert.equal(g.inventory[k], before - 1)
    assert.equal(condition(g, k), 100)
  }
})
test('third · advance warning moves the alert forward without timing out a decision', () => {
  const g = game()
  g.day = 4
  const bell = structuredClone(g)
  bell.built.push('bell')
  const a = act(g, { type: 'endDay' }, { type: 'accept' })
  let b = act(bell, { type: 'endDay' }, { type: 'accept' })
  assert.equal(b.eventAt - a.eventAt, 10)
  b = act(b, { type: 'tick', seconds: 1200 - b.eventAt })
  assert.ok(b.event && b.event.left > 25)
  b = act(b, { type: 'tick', seconds: 90 })
  assert.ok(b.event && !b.event.reviewing)
})

test('third · each incident supplies an environmental effect and a one-shot sound', () => {
  assert.equal(new Set(scenes.map((scene) => scene.id)).size, scenes.length)
  for (const { id } of scenes) {
    assert.ok(Object.hasOwn(feedback, id), id)
    assert.ok(cue(id).effect && cue(id).sound)
  }
  assert.equal(cue('pipeline').sound, 'drip')
  assert.equal(cue('flood').effect, 'flood')
  assert.equal(cue('lateBeacon').sound, 'radio')
})

test('third · existing damage stays local when another defense is built and repair restores the right layer', () => {
  let g = game()
  receive(g, recipe(g, 'boards').need)
  g = act(g, { type: 'build', plan: 'boards' })
  changeGuard(g, -18)
  assert.equal(guardPercent(g, 'boards'), 25)
  receive(g, recipe(g, 'door').need)
  g = act(g, { type: 'build', plan: 'door' })
  assert.equal(guardPercent(g, 'door'), 100)
  assert.equal(guardPercent(g, 'boards'), 25)
  changeGuard(g, -6)
  assert.equal(integrity(g, 'boards'), 0)
  assert.equal(isActive(g, 'boards'), false)
  assert.equal(integrity(g, 'door'), 100)
  receive(g, { wood: 1 })
  g = act(g, { type: 'repair', item: 'wood' })
  assert.ok(isActive(g, 'boards'))
  assert.equal(integrity(g, 'door'), 100)
})
test('third · each defense point is accounted for across damage, repairs and save reloads', () => {
  const g = structuredClone(fixture[2])
  const defensive = planIds.filter((k) => projects[k].guard)
  changeGuard(g, 999)
  assert.equal(g.guard, maxGuard(g))
  assert.ok(isActive(g, 'camera'))
  for (const delta of [-1, 1]) {
    for (let i = 0; i < maxGuard(g); i++) {
      const before = g.guard
      changeGuard(g, delta)
      assert.equal(g.guard, before + delta)
      const allocated = defensive.reduce(
        (sum, k) => sum + Math.round((projects[k].guard * guardPercent(g, k)) / 100),
        0
      )
      assert.ok(g.guard >= allocated && g.guard - allocated <= 24)
      for (const k of defensive) assert.ok(guardPercent(g, k) >= 0 && guardPercent(g, k) <= 100)
    }
    restore(g)
    assert.equal(isActive(g, 'camera'), delta > 0)
    for (const k of defensive) assert.equal(guardPercent(g, k), delta > 0 ? 100 : 0)
  }
})
