import { recipe } from '../src/game/construction'
import test from 'node:test'
import assert from 'node:assert/strict'
import { advance, createGame } from '../src/game/engine'
import { deviceIds, type DeviceId } from '../src/game/devices'
import { allItems, units } from '../src/game/items'
import {
  active,
  condition,
  drinkingCapacity,
  drawPower,
  energyLeft,
  farmPlan,
  installBlock,
  irrigationNeed,
  livingConditions,
  nextMorning,
  nightLoads,
  powerReadout,
  purifyRate,
  rawCapacity,
  receive,
  settleHome,
  space,
  wear,
} from '../src/game/homestead'
import { dailyChores, operations, perform } from '../src/game/operations'
import { cargo, packingCost, recordOuting, travelBlock } from '../src/game/transport'
import { journeyFor } from '../src/game/navigation'
import { isActive, nightThreat, supply, workCost } from '../src/game/rules'
import { orderCost } from '../src/game/economy'
import type { Game } from '../src/game/state'
import type { Region } from '../src/game/world'

const ignore = () => {}
const fixture = (region: Region = 'rural') => {
  const g = createGame({ region, difficulty: 'normal', seed: 241771, heroSeed: 100326 })
  g.inventory = {}
  g.pool = allItems
  g.hero.stamina = 100
  g.home.charge.pack = 0
  g.home.fresh = {}
  receive(g, Object.fromEntries(deviceIds.map((id) => [id, 1])))
  return g
}
function post(g: Game) {
  g.day = 6
  g.eventAt = -1
  g.seconds = 300
  g.hero.stamina = 100
}
function expectOp(g: Game, code: string) {
  const result = perform(g, code)
  assert.ok(!result.error, code + ' ' + result.error)
}
function mount(g: Game, ...ids: DeviceId[]) {
  for (const id of ids) expectOp(g, 'install:' + id)
}
function night(g: Game) {
  settleHome(g, farmPlan(g), nightLoads(g), ignore)
}

test('P01–P06 储能、低压、逆变损耗和限时燃油供电，电量计可读且不增加电力', () => {
  const g = fixture()
  assert.ok(installBlock(g, 'P03') && installBlock(g, 'P04'))
  g.built = ['solar', 'camera', 'radio']
  mount(g, 'P01', 'P02', 'P03', 'P06')
  expectOp(g, 'fill:P01')
  expectOp(g, 'fill:P02')
  assert.equal(g.home.charge.portable, 10)
  assert.equal(g.home.charge.bank, 12)
  post(g)
  assert.equal(powerReadout(g)?.nights, 11)
  assert.equal(energyLeft(g), 22)
  g.home.charge.portable = 0
  const before = structuredClone(g.home.charge)
  assert.equal(drawPower(g, 3, 'ac'), null)
  assert.deepEqual(g.home.charge, before)
  mount(g, 'P04')
  assert.equal(drawPower(g, 3, 'ac')?.bank, 8)
  assert.equal(drawPower(g, 3, 'pump'), null)
  g.home.charge.bank = 0
  g.weather = 'clear'
  nextMorning(g, ignore)
  assert.equal(g.home.charge.portable + g.home.charge.bank, 6)
  g.home.charge.portable = 10
  nextMorning(g, ignore)
  assert.equal(g.home.charge.bank, 6)
  mount(g, 'P05')
  assert.ok(perform(g, 'fuel').error)
  receive(g, { fuel: 1 })
  expectOp(g, 'fuel')
  assert.ok(g.noise >= 9)
  assert.equal(g.home.charge.motor, 10)
  assert.ok(perform(g, 'remove:P05').error)
  assert.equal(drawPower(g, 2, 'pump')?.motor, 8)
  night(g)
  assert.equal(g.home.charge.motor, 0)
  assert.equal(g.home.charge.portable, 10)
  assert.equal(g.inventory.fuel, undefined)
  assert.ok(installBlock(fixture('city'), 'P05'))
})

test('W01–W06 取水、雨水、沉淀、共用耗材，过滤最后一份时不会出现负余量', () => {
  const g = fixture()
  const capacity = rawCapacity(g)
  mount(g, 'W01', 'W02', 'W03', 'W06')
  post(g)
  assert.equal(rawCapacity(g), capacity + 24)
  assert.equal(purifyRate(g), 3)
  assert.equal(farmPlan(g).water, 0)
  assert.ok(installBlock(g, 'W04'))
  g.home.source = true
  mount(g, 'W04')
  expectOp(g, 'W04')
  assert.equal(g.home.raw, 14)
  assert.ok(operations(g).find((o) => o.code === 'W05')?.blocked)
  night(g)
  assert.equal(g.home.clearRaw, 13)
  receive(g, { filter: 1 })
  expectOp(g, 'filter')
  assert.equal(farmPlan(g).water, 3)
  assert.equal(farmPlan(g).wearCost, 2)
  g.home.charge.portable = 4
  g.home.fetched = false
  mount(g, 'P01')
  expectOp(g, 'W05')
  assert.equal(g.home.charge.portable, 1)
  assert.ok(g.home.raw <= rawCapacity(g))
  assert.ok(perform(g, 'remove:W01').error)
  g.home.raw = 0
  g.home.clearRaw = 0
  g.weather = 'rain'
  assert.equal(farmPlan(g).rainIn, 15)
  night(g)
  assert.ok(condition(g, 'W02') < 100)
  g.weather = 'clear'
  g.built.push('filter')
  for (let c = 0; c < 10; c++)
    for (let raw = 0; raw < 16; raw++)
      for (let clear = 0; clear <= raw; clear++) {
        g.home.raw = raw
        g.home.clearRaw = clear
        g.home.cartridge = c
        const plan = farmPlan(g)
        assert.ok(plan.wearCost <= c)
        assert.equal(plan.raw + plan.water + plan.wash, raw)
        if (!c) assert.equal(plan.water, 0)
      }
  g.home.cartridge = 1
  g.home.clearRaw = 1
  g.home.raw = 5
  night(g)
  assert.equal(g.home.cartridge, 0)
  assert.ok(installBlock(fixture('city'), 'W02'))
})

test('A01–A06 灌溉、测量、定时器、拱棚和堆肥，成片播种受土地与种子限制', () => {
  const g = fixture()
  assert.ok(installBlock(g, 'A01'))
  g.built = ['garden']
  g.home.beds = [15]
  receive(g, { seeds: 4, battery: 1 })
  expectOp(g, 'A06')
  assert.equal(g.home.beds.length, 5)
  assert.equal(g.inventory.seeds, undefined)
  assert.ok(perform(g, 'A06').error)
  assert.equal(irrigationNeed(g), 3)
  mount(g, 'A01')
  assert.equal(irrigationNeed(g), 2)
  mount(g, 'A02', 'A03', 'A05')
  assert.equal(irrigationNeed(g), 1)
  expectOp(g, 'timer')
  post(g)
  assert.equal(farmPlan(g).food, 0)
  g.home.raw = 6
  g.weather = 'heat'
  const before = farmPlan(g).food
  mount(g, 'A04')
  assert.equal(farmPlan(g).food, before + 1)
  const planned = farmPlan(g)
  assert.ok(planned.auto)
  assert.equal(planned.raw, 6 - 1 - 2)
  night(g)
  assert.equal(g.home.timer, 9)
  g.weather = 'rain'
  for (let i = 0; i < 3; i++) night(g)
  assert.equal(g.home.compost, 4)
  assert.equal(g.home.timer, 9)
  assert.ok(condition(g, 'A04') < 100)
  const city = fixture('city')
  city.built = ['garden']
  receive(city, { seeds: 5 })
  assert.ok(perform(city, 'A06').error && installBlock(city, 'A05'))
})

test('F01–F06 生鲜需要冷源，分装与烘干守恒，磨粉须有灶台和谷物', () => {
  const g = fixture()
  assert.ok(installBlock(g, 'F06'))
  g.built = ['stove']
  mount(g, 'F01', 'F03', 'F05', 'F06', 'P01')
  receive(g, { rice: 1, potato: 1, apple: 2, grain: 1 })
  const food = supply(g, 'food')
  expectOp(g, 'seal:rice')
  assert.equal(g.home.bags, 19)
  assert.equal(g.inventory.F04, undefined)
  expectOp(g, 'dry:potato')
  assert.equal(supply(g, 'food'), food)
  assert.equal(g.home.sealed, 7.7)
  expectOp(g, 'mill')
  assert.equal(supply(g, 'food'), food + 4)
  assert.ok(perform(g, 'mill').error)
  post(g)
  assert.ok(perform(g, 'cold').error)
  g.home.charge.portable = 8
  expectOp(g, 'cold')
  assert.equal(g.home.cold, 2)
  g.day = 7
  const count = units(g.inventory, 'food')
  night(g)
  assert.equal(g.home.fresh.apple?.[0], 6)
  assert.equal(g.home.charge.portable, 5)
  assert.equal(condition(g, 'F01'), 98)
  assert.equal(units(g.inventory, 'food'), count)
  g.home.cold = 0
  g.home.charge.portable = 0
  g.weather = 'heat'
  for (let i = 0; i < 3; i++) night(g)
  assert.equal(g.inventory.apple, undefined)
  assert.equal(g.home.sealed, 7.7)
})

test('S01–S06 联系人、门磁、感应灯、视线与导航，断电不能录新片', () => {
  const g = fixture()
  assert.ok(installBlock(g, 'S06'))
  g.built = ['camera', 'bell']
  receive(g, { battery: 4 })
  mount(g, 'S02', 'S03', 'S06', 'P01')
  expectOp(g, 'gps')
  const site = g.world.sites[1]
  const withGps = journeyFor(g, site).time
  assert.equal(g.home.visited.length, g.world.sites.length - 1)
  g.home.navigation = 0
  assert.ok(journeyFor(g, site).time > withGps)
  post(g)
  g.eventAt = 290
  const interrupt = advance(g, { type: 'tick', seconds: 15 })
  assert.equal(interrupt.event?.limit, 37)
  expectOp(g, 'ring')
  assert.equal(advance(g, { type: 'tick', seconds: 15 }).event?.limit, 43)
  g.eventAt = -1
  assert.ok(perform(g, 'call').error)
  g.home.contact = true
  expectOp(g, 'call')
  assert.equal(Object.keys(g.home.intel).length, 3)
  assert.ok(perform(g, 'call').error)
  g.weather = 'fog'
  assert.ok(perform(g, 'watch:' + site.id).error)
  g.weather = 'clear'
  const view = operations(g).find((o) => o.code.startsWith('watch:') && !o.blocked)
  assert.ok(view)
  expectOp(g, view.code)
  assert.ok(Object.values(g.home.intel).includes(8))
  const before = nightThreat(g).passive
  g.home.charge.portable = 9
  assert.equal(nightThreat(g).passive - before, 11)
  assert.ok(nightLoads(g).recorder && isActive(g, 'camera'))
  g.home.outings = 1
  g.noise = 6
  night(g)
  assert.equal(g.home.recordings.length, 1)
  g.home.charge.portable = 0
  night(g)
  assert.equal(g.home.recordings.length, 1)
  expectOp(g, 'review')
  assert.equal(g.noise, 3)
  assert.ok(perform(g, 'review').error)
})

test('M01–M06 工具单选，维护材料、紧固件和可回收家具有限，绞盘影响搬运', () => {
  const g = fixture()
  const base = workCost(g, 'boards')
  expectOp(g, 'mode:drill')
  assert.equal(workCost(g, 'boards').by, '电钻')
  assert.ok(workCost(g, 'boards').time < base.time)
  receive(g, { nails: 4, wood: 2, iron: 3, parts: 1, tape: 2, axe: 1 })
  const building = structuredClone(g)
  receive(building, recipe(g, 'boards').need)
  assert.equal(advance(building, { type: 'build', plan: 'boards' }).home.drill, 2)
  expectOp(g, 'mode:rivet')
  assert.equal(workCost(g, 'boards').by, '手工')
  assert.equal(workCost(g, 'door').by, '铆接')
  const door = structuredClone(g)
  door.built.push('boards')
  receive(door, recipe(g, 'door').need)
  assert.equal(advance(door, { type: 'build', plan: 'door' }).home.rivets, 4)
  expectOp(g, 'saw')
  assert.equal(g.inventory.wood, 3)
  assert.equal(g.home.salvage, 3)
  wear(g, 'axe', 80)
  const slow = operations(g).find((o) => o.code === 'sharpen:axe')!.time
  mount(g, 'M03')
  assert.ok(operations(g).find((o) => o.code === 'sharpen:axe')!.time < slow)
  expectOp(g, 'sharpen:axe')
  assert.equal(condition(g, 'axe'), 60)
  wear(g, 'axe', 60)
  assert.ok(perform(g, 'sharpen:axe').error)
  wear(g, 'M01', 25)
  expectOp(g, 'service:M01')
  assert.equal(g.inventory.parts, undefined)
  assert.equal(condition(g, 'M01'), 100)
  const trip = journeyFor(g, g.world.sites[1])
  const load = cargo(g, trip, { W01: 1 })
  receive(g, { rope: 1 })
  assert.ok(cargo(g, trip, { W01: 1 }).time < load.time)
  g.home.salvage = 0
  assert.ok(perform(g, 'saw').error)
  assert.ok(perform(g, 'winch').error)
})

test('T01–T06 重件载量、驮包货架、低胎压和补片、三轮车转运、货运替代', () => {
  const g = fixture('suburb')
  const site = g.world.sites[1]
  const onFoot = journeyFor(g, site)
  assert.ok(packingCost(g, onFoot, {}, 'P01').stop)
  assert.equal(orderCost(g, 'market', { P01: 1 }, undefined, true).stop, '')
  assert.ok(orderCost(g, 'market', { P01: 1 }, undefined, true).fee > 0)
  assert.ok(installBlock(g, 'T02') && installBlock(g, 'T03'))
  expectOp(g, 'mode:cart')
  const cart = journeyFor(g, site)
  assert.equal(cart.way.carrier, 'cart')
  assert.ok(cargo(g, cart, {}).max > cargo(g, onFoot, {}).max)
  expectOp(g, 'mode:cart')
  receive(g, { bike: 1 })
  mount(g, 'T02', 'T03')
  const bike = journeyFor(g, site)
  assert.equal(bike.way.bike, true)
  assert.equal(cargo(g, bike, {}).max, cargo(g, onFoot, {}).max + 3)
  assert.equal(cargo(g, bike, { P01: 1 }).stop, '')
  recordOuting(g, site.id, bike)
  assert.ok(g.home.tire < 6)
  g.home.tire = 0
  assert.ok(perform(g, 'air').error)
  assert.equal(journeyFor(g, site).way.bike, false)
  expectOp(g, 'patch')
  assert.equal(g.inventory.T05, undefined)
  expectOp(g, 'air')
  assert.equal(g.home.tire, 6)
  mount(g, 'T06')
  expectOp(g, 'chargeBike')
  expectOp(g, 'mode:trike')
  const truck = journeyFor(g, site)
  assert.equal(truck.way.carrier, 'trike')
  recordOuting(g, site.id, truck)
  assert.equal(g.home.trike, 3)
  const narrow = { ...truck, surface: { ...truck.surface, plank: 100 } }
  assert.equal(travelBlock(g, narrow), '')
  delete g.inventory.T01
  assert.ok(travelBlock(g, narrow))
  assert.ok(installBlock(fixture('city'), 'T06'))
})

test('H01–H06 遮光、通风、清洁、隔热、照明和布制品维修', () => {
  const g = fixture()
  mount(g, 'H01', 'H02', 'H03', 'H04', 'P01')
  receive(g, { H01: 1, liners: 1, cloth: 2, backpack: 1 })
  expectOp(g, 'chargeLight')
  post(g)
  g.weather = 'heat'
  const unpowered = livingConditions(g).mind
  g.home.charge.portable = 5
  assert.ok(livingConditions(g).mind > unpowered)
  expectOp(g, 'light')
  assert.equal(g.home.lantern, 2)
  const leak = livingConditions(g).noise
  expectOp(g, 'cover')
  assert.ok(livingConditions(g).noise < leak)
  assert.equal(g.inventory.H01, 1)
  expectOp(g, 'uncover')
  assert.ok(operations(g).every((o) => o.code !== 'cover'))
  g.home.raw = 4
  assert.equal(farmPlan(g).wash, 0)
  g.home.dirty = 4
  assert.equal(farmPlan(g).wash, 1)
  expectOp(g, 'clean')
  assert.equal(g.home.dirty, 0)
  assert.equal(g.inventory.liners, undefined)
  g.weather = 'rain'
  assert.equal(livingConditions(g).warmth, 0)
  g.home.dryMat = false
  assert.ok(livingConditions(g).warmth > 0)
  assert.ok(perform(g, 'dryMat').error)
  g.weather = 'clear'
  expectOp(g, 'dryMat')
  assert.equal(g.home.dryMat, true)
  wear(g, 'backpack', 80)
  expectOp(g, 'service:backpack')
  assert.equal(condition(g, 'backpack'), 100)
  assert.equal(g.inventory.cloth, 1)
  assert.ok(space(g).used > 0 && active(g, 'H02'))
})

test('日常打理的预览、单步与批量扣费一致，资源不足时不会重复执行', () => {
  const g = fixture()
  post(g)
  g.home.source = true
  g.home.soil = 7
  g.home.beds = [10, 8, 6]
  g.home.cartridge = 14
  g.built = ['filter', 'garden']
  const before = structuredClone(g)
  const plan = dailyChores(g)
  assert.deepEqual(g, before)
  assert.deepEqual(plan.actions, ['提水', '轮作松土', '浇灌菜园'])
  const next = advance(g, { type: 'operate', code: 'routine' })
  assert.equal(next.hero.stamina, g.hero.stamina - plan.energy)
  assert.equal(next.seconds, g.seconds - plan.time)
  assert.equal(next.noise, plan.noise)
  assert.deepEqual(farmPlan(next), plan.preview)
  for (const code of ['fetch', 'rotate', 'water']) expectOp(g, code)
  assert.deepEqual(next.home, g.home)
  assert.ok(!dailyChores(next).actions.length)
  assert.ok(perform(next, 'routine').error)
  const limit = drinkingCapacity(g)
  g.loose.water = limit
  g.weather = 'clear'
  assert.equal(advance(g, { type: 'endDay' }).loose.water, limit)
})
