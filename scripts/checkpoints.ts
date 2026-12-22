import { changeGuard } from '../src/game/defense'
/** Fixtures only for the isolated acceptance build. No playthrough or difficulty simulation. */
import { writeFileSync, mkdirSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { advance, createGame } from '../src/game/engine'
import { vitals } from '../src/game/calendar'
import { readyToFinish, STREAK } from '../src/game/campaign'
import { parseSave, VERSION } from '../src/game/storage'
import { areasFor } from '../src/game/areas'
import { clueIds, planIds, merge, type Inventory, type PlanId } from '../src/game/items'
import { recipe } from '../src/game/construction'
import { maxGuard } from '../src/game/rules'
import { startBattle } from '../src/game/combat'
import { Random } from '../src/game/random'
import { receive, startEquipment } from '../src/game/homestead'
import type { Game } from '../src/game/state'
import { PREP_DAYS, type Region } from '../src/game/world'

function fit(g: Game, plans: PlanId[]) {
  for (const id of plans) {
    if (g.built.includes(id)) continue
    g.built.push(id)
    startEquipment(g, id)
  }
  g.guard = maxGuard(g)
  g.dayStart = vitals(g)
  return g
}

function prepared(region: Region, day = 0) {
  const seed = { rural: 22, suburb: 3, city: 63 }[region]
  const g = createGame({ region, difficulty: 'normal', seed, heroSeed: 143 })
  g.day = day
  g.stats.nights = Math.max(0, day - PREP_DAYS)
  g.hero.hp = 94
  g.hero.mind = 83
  g.hero.stamina = 90
  const supplies: Inventory = {
    bread: 2,
    bottle: 4,
    rice: 1,
    cookies: 3,
    apple: 2,
    chocolate: 2,
    beef: 2,
    coffeeCan: 2,
    milk: 2,
    jug: 1,
    rescueSuit: 1,
    denim: 1,
    schoolbag: 1,
    trekPack: 1,
    bandage: 2,
    antibiotics: 1,
    alcohol: 1,
    axe: 1,
    bat: 1,
    parts: 3,
    bucket: 1,
    seeds: 1,
    book: 1,
    tissue: 2,
    towel: 1,
    hammer: 1,
    soap: 1,
  }
  for (const p of planIds) merge(supplies, recipe(g, p).need)
  receive(g, supplies)
  g.log = [{ day, text: '验收片段已载入，库存和进度为测试预置。', tone: 'info' }]
  g.dayStart = vitals(g)
  return g
}

function residence(region: Region) {
  const g = prepared(region, region === 'rural' ? 2 : region === 'suburb' ? 0 : PREP_DAYS + 1)
  g.seconds = region === 'rural' ? 1012 : region === 'suburb' ? 635 : 393
  g.home.garage = region !== 'city'
  if (region === 'rural') {
    fit(g, ['boards', 'garden', 'filter', 'rain', 'generator', 'fence', 'stove'])
    g.home.beds = [13, 9, 4, 2]
    receive(g, { A01: 1 })
    g.home.mounted.push('A01')
    g.home.wear.A01 = 85
    g.home.watered = true
    g.home.raw = 10
  } else if (region === 'suburb') {
    fit(g, ['boards', 'door', 'bell', 'bed', 'garden', 'generator', 'filter'])
    g.home.beds = [12, 7]
  } else {
    fit(g, [...planIds])
    g.home.beds = [14, 5]
    g.structures.solar = 34
    g.structures.stove = 71
    g.home.cartridge = 42
    changeGuard(g, -8)
    g.weather = 'rain'
  }
  return g
}
function nightGame(region: Region, nights = 0) {
  const g = fit(prepared(region, PREP_DAYS + nights), [...planIds])
  g.seconds = 600
  g.home.raw = 14
  g.home.watered = true
  g.home.beds = region === 'city' ? [9, 12] : [14, 10, 5, 9, 12]
  g.elapsed = 1200
  return g
}
function fieldBattle() {
  let g = prepared('city', PREP_DAYS)
  const place = 'hospital'
  g = advance(g, { type: 'arrive', place })
  g = advance(g, { type: 'enter', area: areasFor(g, place)[0].key })
  g = advance(g, { type: 'depart', place, weapon: 'bat', route: 'deep' })
  if (!g.trip) throw Error('无法进入医院')
  if (!g.battle) {
    const r = new Random(g.rng)
    startBattle(g, r, place, 'bat')
    g.rng = r.state
  }
  g.battle!.enemy = 'orderly'
  g.battle!.hp = 32
  g.home.wear.rescueSuit = 23
  g.notice = null
  return g
}
export function samples() {
  let work = createGame({ region: 'suburb', difficulty: 'normal', seed: 3, heroSeed: 143 })
  work = advance(work, { type: 'job', place: 'market' })
  work = advance(advance(work, { type: 'endDay' }), { type: 'accept' })
  if (work.jobs.length !== 1) throw Error('打工片段失败')
  const alert = nightGame('city', 3)
  alert.event = { id: 'shadow', left: 25, limit: 25, closing: false }
  alert.eventsSeen.push('shadow')
  const dinner = nightGame('suburb', 4)
  dinner.seconds = 0
  dinner.awaitingMeal = true
  const injury = nightGame('rural', 1)
  injury.wounds = 2
  injury.hero.hp = 65
  injury.infection = { left: 300, clean: false, treated: false }
  const breach = nightGame('suburb', 6)
  breach.guard = 0
  breach.noise = 20
  const siege = advance(breach, { type: 'endDay' })
  if (!siege.siege || !siege.battle) throw Error('守门片段失败')
  const rural = nightGame('rural', 50)
  Object.assign(rural.campaign, { peak: STREAK, streak: STREAK, firstSurplus: 44, lastNet: { food: 1, water: 1 } })
  const city = nightGame('city', 50)
  city.stats.explored = 12
  for (const id of clueIds) receive(city, { [id]: 1 })
  if (!readyToFinish(rural) || !readyToFinish(city)) throw Error('地区结局片段失败')
  const century = nightGame('suburb', 99)
  century.seconds = 65
  const snapshots = [
    residence('rural'),
    residence('suburb'),
    residence('city'),
    work,
    alert,
    dinner,
    fieldBattle(),
    injury,
    siege,
    rural,
    city,
    century,
  ]
  return snapshots.map((game, i) => {
    const restored = parseSave(JSON.stringify({ version: VERSION, game: { ...game, runId: 'review-third-' + i } }))
    if (!restored) throw Error('第 ' + (i + 1) + ' 个验收片段无法读档')
    return restored
  })
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  mkdirSync('.verify', { recursive: true })
  const data = samples()
  writeFileSync('.verify/review.json', JSON.stringify(data))
  console.log('已核验 ' + data.length + ' 个第三轮独立功能片段。')
}
