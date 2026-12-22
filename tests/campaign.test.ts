import assert from 'node:assert/strict'
import { test } from 'node:test'
import { advance, createGame } from '../src/game/engine'
import { balanceTonight, readyToFinish, recordNight, STREAK } from '../src/game/campaign'
import { fields } from '../src/game/calendar'
import { clueIds } from '../src/game/items'
import { mealPlan, nightThreat } from '../src/game/rules'
import { parseSave, VERSION } from '../src/game/storage'
import { rollLoot, storySources } from '../src/game/economy'
import { Random } from '../src/game/random'
const config = { region: 'rural', difficulty: 'normal', seed: 241770, heroSeed: 100326 } as const

test('三地结局分支按日期与地区锁定，未满第五十夜不能越过按钮提交', () => {
  for (const region of ['rural', 'suburb', 'city'] as const) {
    let g = createGame({ ...config, region })
    g.day = 54
    g.stats.nights = 49
    g.hero.hp = 98
    g.hero.mind = 96
    g.hero.stamina = 80
    g.guard = 70
    g.campaign.streak = g.campaign.peak = 7
    g.stats.explored = 16
    if (region === 'city') for (const k of clueIds) g.inventory[k] = 1
    assert.equal(advance(g, { type: 'complete' }).end, null)
    g.day++
    g.stats.nights++
    g = advance(g, { type: 'complete' })
    assert.equal(g.end, 'won')
    assert.equal(g.campaign.ending, region === 'city' ? 'serum' : 'independent')
  }
})
test('自给严格检查连续七夜的食物饮水净盈余、精神和夜后防御，不能靠省吃或囤货', () => {
  const g = createGame(config)
  g.day = 54
  g.stats.nights = 49
  g.weather = 'clear'
  g.hero.food = 3
  g.hero.mind = 90
  g.guard = 80
  g.inventory = { rice: 99, carton: 99 }
  g.ration = 'save'
  assert.deepEqual(balanceTonight(g), { food: -3, water: -2 })
  g.home.beds = [10, 10, 10]
  g.home.watered = true
  g.home.raw = 10
  g.home.cartridge = 70
  g.built = ['garden', 'filter']
  assert.deepEqual(balanceTonight(g), { food: 1, water: 2 })
  const good = mealPlan(g)
  for (let i = 0; i < STREAK; i++) recordNight(g, good, () => {})
  assert.equal(g.campaign.streak, 7)
  assert.equal(readyToFinish(g), false)
  assert.equal(advance(g, { type: 'complete' }).end, null)
  g.stats.nights = 50
  g.day++
  assert.equal(readyToFinish(g), true)
  assert.equal(advance(g, { type: 'complete' }).campaign.ending, 'independent')
  for (const broken of [
    { guard: 54 },
    { hero: { ...g.hero, mind: 64 } },
    { campaign: { ...g.campaign, retained: 2 } },
    { campaign: { ...g.campaign, sharedWater: 3 } },
  ]) {
    const day = structuredClone({ ...g, ...broken })
    recordNight(day, good, () => {})
    assert.equal(day.campaign.streak, 0)
    assert.equal(readyToFinish(day), false)
  }
  g.home.beds.pop()
  recordNight(g, mealPlan(g), () => {})
  assert.equal(g.campaign.streak, 0)
})
test('手稿只在医院出现，城市剧情物资不可重复，城区人物属性与探索经历都不可跳过', () => {
  const g = createGame({ ...config, region: 'city' })
  g.day = 55
  g.stats.nights = 50
  g.stats.explored = 12
  Object.assign(g.hero, { hp: 78, mind: 85, stamina: 50 })
  const r = new Random(44)
  for (const site of g.world.sites.slice(1)) {
    const found = new Set()
    for (let i = 0; i < 160; i++) {
      const drops = rollLoot(g, site, 2, r)
      const keys = clueIds.filter((k) => drops[k])
      assert.ok(keys.length <= 1)
      keys.forEach((k) => found.add(k))
    }
    for (const k of clueIds) assert.equal(found.has(k), storySources[k].sites.includes(site.id))
  }
  for (const k of clueIds) {
    assert.equal(readyToFinish(g), false)
    g.inventory[k] = 1
  }
  for (const site of g.world.sites.slice(1)) assert.ok(clueIds.every((k) => !rollLoot(g, site, 4, r)[k]))
  assert.equal(readyToFinish(g), true)
  for (const delta of [{ hp: 69 }, { mind: 64 }, { stamina: 44 }])
    assert.equal(readyToFinish({ ...g, hero: { ...g.hero, ...delta } }), false)
  assert.equal(readyToFinish({ ...g, stats: { ...g.stats, explored: 11 } }), false)
  assert.equal(advance(g, { type: 'complete' }).campaign.ending, 'serum')
})
test('灾后每周开放新房间，不清除踩点，尸潮有预告，百夜通关前仍可能失败', () => {
  const g = createGame(config)
  g.day = 11
  g.stats.nights = 6
  g.eventAt = -1
  g.guard = 80
  g.world.sites[1].scouted = true
  g.world.sites[1].rooms = 0
  const fresh = advance(g, { type: 'endDay' })
  assert.ok(fresh.world.sites[1].rooms > 0)
  assert.ok(fresh.world.sites[1].scouted)
  assert.equal(fresh.world.sites[0].rooms, 0)
  g.day = 104
  g.stats.nights = 99
  assert.equal(nightThreat(g).wave, true)
  g.inventory = {}
  g.hero.hp = 1
  const lost = advance(g, { type: 'endDay' })
  assert.equal(lost.end, 'lost')
  assert.equal(lost.campaign.ending, null)
})
test('日初、日间、入夜与晨起变化按实记录，含上限截断，读档保持', () => {
  let g = createGame(config)
  g = advance(g, { type: 'search' })
  const spent = g.hero.stamina
  g = advance(g, { type: 'endDay' })
  const change = g.report!.changes!
  assert.equal(change.start.stamina - change.dusk.stamina, 8)
  assert.equal(change.dusk.stamina, spent)
  assert.equal(change.final.stamina, 100)
  assert.deepEqual(parseSave(JSON.stringify({ version: VERSION, game: g })), g)
  assert.deepEqual(change.final, g.dayStart)
  for (const id of fields) {
    assert.equal(
      change.dusk[id] - change.start[id] + change.night[id] - change.dusk[id] + change.final[id] - change.night[id],
      change.final[id] - change.start[id]
    )
  }
  assert.equal(advance(g, { type: 'endDay' }), g)
})

test('日结文字和属性表显示达到上限后的实际增量', () => {
  const g = createGame(config)
  g.day = 5
  g.eventAt = -1
  g.hero.hp = 99
  g.hero.mind = 99
  g.ration = 'feast'
  g.inventory = { rice: 10, jug: 10 }
  const next = advance(g, { type: 'endDay' })
  const entry = next.report!.lines.find((l) => l.text.includes('配给后健康'))!
  assert.match(entry.text, /健康 \+1，精神 \+1/)
  assert.equal(next.report!.changes!.dusk.hp, 99)
  assert.equal(next.report!.changes!.night.hp, 100)
})
