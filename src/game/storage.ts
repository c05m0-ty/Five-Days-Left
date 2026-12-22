import { monetary } from './currency'
import { newNutrition, syncFresh } from './nutrition'
import { infected, costs } from './combat'
import { areasFor } from './areas'
import type { PlaceId } from './world'
import type { Way } from './navigation'
import { unpack, type ItemId, type PlanId } from './items'
import { slots } from './persistence'
import { vacancies, shiftLimit } from './jobs'
import { fields, vitals, type Vitals } from './calendar'
import { newCampaign } from './campaign'
import { devices, isDevice } from './devices'
import { newHome, receive, startEquipment, property, space, rawCapacity } from './homestead'
import { rollShop } from './economy'
import { Random } from './random'
import { supplyPool } from './pool'
import { emptyBranch } from './growth'
import { loadProfile, validId, validBranch } from './profileStorage'
import type { Game } from './state'
import { findScene } from './events'
import { items, projects, type Inventory } from './items'
import { regions, difficulties, PREP_DAYS, RESCUE_NIGHTS, generateWorld, weatherData, perks } from './world'
import { rationInfo, routeInfo, timeLimit } from './rules'
import { atlasFor } from './map'
import { strategyNames } from './navigation'
import { shopIds } from './state'

const KEY = 'five-days-left.game'
const PREF = 'five-days-left.options'
export const VERSION = 4
export type Preferences = { sound: boolean; motion: boolean; speed: number }
export const defaults: Preferences = { sound: true, motion: true, speed: 1 }
export function loadOptions(): Preferences {
  try {
    const v = JSON.parse(slots().getItem(PREF) || 'null')
    if (v && typeof v.sound === 'boolean' && typeof v.motion === 'boolean' && [1, 2, 4].includes(v.speed)) return v
  } catch {
    /* Private windows may block storage. */
  }
  return defaults
}
export function storeOptions(o: Preferences) {
  try {
    slots().setItem(PREF, JSON.stringify(o))
  } catch {
    /* Options still apply in memory. */
  }
}

function integer(n: number, min = 0, max = Number.MAX_SAFE_INTEGER) {
  return Number.isSafeInteger(n) && n >= min && n <= max
}
function validMessage(v: { text: string; tone: string }) {
  return !!v && typeof v.text === 'string' && ['gold', 'good', 'bad', 'info'].includes(v.tone)
}
function validBag(b: Inventory) {
  // Don't use the gameplay entries() helper here. It hides zero and negative counts.
  return (
    b != null &&
    typeof b === 'object' &&
    !Array.isArray(b) &&
    Object.entries(b).every(([id, n]) => Object.hasOwn(items, id) && integer(n, 1))
  )
}
function validWorld(g: Game) {
  const w = g.world
  if (w.seed !== g.config.seed || w.region !== g.config.region || w.revision !== 2) return false
  const a = atlasFor(w)
  return (
    w.profile === a.profile &&
    a.sites.length === w.sites.length &&
    a.sites.every((s, i) => {
      const actual = w.sites[i]
      return (
        integer(actual.rooms, 0, s.rooms) &&
        typeof actual.scouted === 'boolean' &&
        (Object.keys(s) as (keyof typeof s)[]).every((k) => k === 'rooms' || k === 'scouted' || actual[k] === s[k])
      )
    })
  )
}

// Version 1 used fixed slots. Carry over progress by stable place ID and preserve the original save on disk.
function upgrade(g: Game) {
  const previous = g.world
  if (
    previous.seed !== g.config.seed ||
    previous.region !== g.config.region ||
    !Array.isArray(previous.sites) ||
    !('rows' in previous) ||
    !Array.isArray(previous.rows) ||
    previous.rows.length !== 2
  )
    return false
  const ids = new Set(previous.sites.map((s) => s.id))
  if (
    ids.size !== previous.sites.length ||
    !(['home', 'market', 'hospital', 'school', 'hardware'] as const).every((id) => ids.has(id))
  )
    return false
  const world = generateWorld(g.config)
  for (const site of previous.sites) {
    const next = world.sites.find((s) => s.id === site.id)
    if (!next || !integer(site.rooms) || typeof site.scouted !== 'boolean') return false
    next.scouted = site.scouted
    next.rooms = Math.min(site.rooms, next.rooms)
  }
  g.world = world
  if (g.trip) g.trip.way = { strategy: 'fast', bike: !!g.inventory.bike }
  g.log.unshift({
    day: g.day,
    tone: 'gold',
    text: '旧档已按原种子生成新地形，已保留踩点记录，剩余搜索次数以新地点容量为上限。',
  })
  return true
}
// Upgrades apply only to the next run. A v1/v2 game keeps its belongings,
// parcels and built projects. Future draws use the new seed-specific pool.
function migrateEconomy(g: Game) {
  if (!integer(g.seconds, 0, g.day < PREP_DAYS ? 600 : 300) || !validBag(g.inventory)) return false
  g.runId = 'import-' + g.config.seed + '-' + g.config.heroSeed + '-' + g.rng + '-' + g.day
  g.elapsed = 0
  g.jobs = []
  g.upgrades = { cash: 0, home: emptyBranch() }
  g.campaign = newCampaign()
  g.dayStart = vitals(g)
  if (g.report) g.report.changes = null
  g.seconds = Math.min(g.seconds, timeLimit(g))
  const inventory = g.inventory
  g.inventory = {}
  g.home = newHome()
  g.home.supplyRuns = Math.min(6, g.day + Number(g.searched))
  g.home.contact = g.world.sites.some((site) => site.scouted)
  receive(g, inventory)
  for (const plan of g.built) startEquipment(g, plan)
  if (g.trip) {
    g.trip.ground = {}
    g.trip.focus = false
  }
  g.pool = supplyPool(g.config)
  const random = new Random(g.rng ^ 0x726b)
  for (const shop of shopIds) {
    const store = g.shops[shop]
    const kept = store.offers.filter((o) => g.pool.includes(o.id) && !items[o.id].rare)
    const fresh = rollShop(g, shop, random).offers.filter((o) => !kept.some((k) => k.id === o.id))
    store.offers = [...kept, ...fresh]
  }
  g.log.unshift({ day: g.day, tone: 'gold', text: '旧档已转入百日模式。原有物品和订单保留，局外计时从本次继续开始。' })
  return true
}
function decimal(n: number, min = 0, max = 1e7) {
  return Number.isFinite(n) && n >= min && n <= max && Math.abs(n * 10 - Math.round(n * 10)) < 1e-6
}
function migrateThird(g: Game, version: number) {
  const oldLimit = version < 3 && g.day < PREP_DAYS ? 600 : 300
  if (!integer(g.seconds, 0, oldLimit) || !validBag(g.inventory)) return false
  g.seconds = Math.round((g.seconds * timeLimit(g)) / oldLimit)
  if (g.eventAt >= 0) g.eventAt = Math.round((g.eventAt * timeLimit(g)) / oldLimit)
  g.nutrition = newNutrition()
  g.survey = {}
  g.visit = null
  g.gear = {}
  g.infection = null
  g.wounds = 0
  g.battle = null
  g.siege = null
  g.awaitingMeal = false
  g.structures = {}
  g.inventory = unpack(g.inventory)
  syncFresh(g)
  // Keep an expedition's cargo as packages. It will be unpacked on return like orders in transit.
  if (g.trip) {
    const t = g.trip,
      area = areasFor(g, t.place)[0]
    if (!area) return false
    t.area = area.key
    t.nextRoom = area.title
    g.visit = { place: t.place, way: t.way, area: t.area }
  }
  for (const s of g.world.sites) if (s.scouted) g.survey[s.id] = areasFor(g, s.id).map((a) => a.key)
  g.pool = supplyPool(g.config)
  const r = new Random(g.rng ^ 0x36478)
  for (const shop of shopIds) {
    const old = g.shops[shop]
    const next = rollShop(g, shop, r)
    for (const o of next.offers) {
      const held = old.offers.find((k) => k.id === o.id)
      if (held) o.count = held.count
    }
    g.shops[shop] = { ...next, haggled: old.haggled, discount: old.discount }
  }
  g.log.unshift({
    day: g.day,
    tone: 'gold',
    text: '已迁至场景版。时钟按剩余比例转换，原建材按包装拆分，货架按新版物资池更新。',
  })
  return true
}
function validThird(g: Game) {
  const n = g.nutrition,
    v = g.visit,
    b = g.battle,
    sg = g.siege
  if (
    !n ||
    typeof n !== 'object' ||
    !integer(n.maxStamina, 1, 100) ||
    !integer(n.maxMind, 1, 100) ||
    ![n.today.food, n.today.water].every((x) => decimal(x)) ||
    ![
      n.today.thirst,
      ...['stamina', 'mind', 'hp'].flatMap((k) => [n.bonus[k as 'hp'], n.today.bonus[k as 'hp']]),
    ].every((x) => Number.isFinite(x) && x >= 0) ||
    !integer(g.wounds) ||
    typeof g.awaitingMeal !== 'boolean' ||
    !g.gear ||
    !g.structures ||
    !g.survey ||
    !n.open
  )
    return false
  if (
    !Object.entries(n.open).every(([k, val]) => {
      const i = items[k as ItemId]
      return i && integer(val.days, 1, i.shelf || 0) && decimal(val.amount, 0.1, (i.food || i.water || 0) - 0.09)
    })
  )
    return false
  if (
    g.dinner !== undefined &&
    (!g.dinner ||
      typeof g.dinner !== 'object' ||
      Array.isArray(g.dinner) ||
      !Object.entries(g.dinner).every(
        ([k, n]) => (Object.hasOwn(items, k) || ['looseFood', 'looseWater', 'sealed'].includes(k)) && decimal(n)
      ))
  )
    return false
  if (!Object.entries(g.structures).every(([k, n]) => g.built.includes(k as PlanId) && integer(n, 0, 100))) return false
  if (
    !Object.entries(g.survey).every(
      ([k, zones]) =>
        g.world.sites.some((s) => s.id === k) &&
        Array.isArray(zones) &&
        new Set(zones).size === zones.length &&
        zones.every((key) => areasFor(g, k as PlaceId).some((a) => a.key === key))
    )
  )
    return false
  if (
    v !== null &&
    (!v ||
      !g.world.sites.some((s) => s.id === v.place && s.id !== 'home') ||
      (v.area !== null && !areasFor(g, v.place).some((a) => a.key === v.area)) ||
      (v.carried !== undefined && !validBag(v.carried)) ||
      !validWay(g, v.way))
  )
    return false
  if (
    g.trip &&
    (!v ||
      g.trip.place !== v.place ||
      g.trip.area !== v.area ||
      !areasFor(g, v.place).some((a) => a.key === g.trip!.area))
  )
    return false
  if (g.gear.suit != null && (!g.inventory[g.gear.suit] || !items[g.gear.suit].armor)) return false
  if (g.gear.bag != null && (!g.inventory[g.gear.bag] || !items[g.gear.bag].slots)) return false
  if (
    g.infection !== null &&
    (!g.infection ||
      !integer(g.infection.left, 1, 300) ||
      typeof g.infection.clean !== 'boolean' ||
      typeof g.infection.treated !== 'boolean' ||
      (g.infection.clean && g.infection.treated))
  )
    return false
  if (
    b !== null &&
    (!b ||
      !Object.hasOwn(infected, b.enemy) ||
      !integer(b.hp, 1, infected[b.enemy].hp) ||
      !integer(b.round, 1) ||
      !Array.isArray(b.lines) ||
      !b.lines.every((t) => typeof t === 'string') ||
      (b.last !== null && !Object.hasOwn(costs, b.last)) ||
      (b.weapon !== null && (!g.inventory[b.weapon] || !items[b.weapon].power)) ||
      (b.place === 'home' ? !sg || !!g.trip : !g.trip || b.place !== g.trip.place))
  )
    return false
  if (
    sg !== null &&
    (!sg ||
      b?.place !== 'home' ||
      sg.report.day !== g.day ||
      !sg.report.changes ||
      !validVitals(sg.report.changes.dusk) ||
      !validVitals(sg.report.changes.start) ||
      !sg.report.lines.every(validMessage) ||
      !sg.loads.list.every((row) => typeof row.name === 'string' && typeof row.running === 'boolean') ||
      !sg.loads.charge ||
      !Object.values(sg.loads.charge).every((x) => integer(x)) ||
      ![
        sg.household.water,
        sg.household.food,
        sg.household.raw,
        sg.household.wearCost,
        sg.meal.need.food,
        sg.meal.need.water,
        sg.meal.gain.food,
        sg.meal.gain.water,
      ].every((x) => decimal(x)))
  )
    return false
  if (g.event?.reviewing !== undefined && typeof g.event.reviewing !== 'boolean') return false
  if (g.report && (g.event || g.trip || v || b || g.awaitingMeal)) return false
  if (g.awaitingMeal && (g.seconds !== 0 || b || v || g.day < PREP_DAYS)) return false
  return true
}
function validWay(g: Game, w: Way) {
  return (
    !!w &&
    typeof w.bike === 'boolean' &&
    Object.hasOwn(strategyNames, w.strategy) &&
    (w.strategy !== 'via' || (integer(w.via!) && !!atlasFor(g.world).links[w.via!]?.length)) &&
    (!w.carrier || ['trike', 'cart'].includes(w.carrier))
  )
}

function validHome(g: Game) {
  const b = g.home
  const empty = newHome()
  if (
    !b ||
    !(Object.keys(empty) as (keyof typeof b)[]).every(
      (k) =>
        typeof empty[k] === typeof b[k] &&
        (typeof b[k] !== 'number' ||
          (['produce', 'sealed'].includes(k) ? decimal(b[k] as number) : integer(b[k] as number)))
    )
  )
    return false
  if (!['hand', 'drill', 'rivet'].includes(b.workMode) || !['auto', 'cart', 'trike'].includes(b.haul)) return false
  if (
    !Array.isArray(b.mounted) ||
    !b.mounted.every((id) => isDevice(id) && devices[id].slots >= 0 && g.inventory[id]) ||
    new Set(b.mounted).size !== b.mounted.length ||
    space(g).free < 0 ||
    !b.disabled.every((k) => b.mounted.includes(k))
  )
    return false
  // A cartridge in the W06 may still have up to 100 units before a station adds 80 more.
  if (
    !Array.isArray(b.beds) ||
    b.beds.length > property(g.config).maxBeds ||
    !b.beds.every((n) => integer(n, 1, 15)) ||
    (b.beds.length && !g.built.includes('garden')) ||
    b.raw > rawCapacity(g) ||
    b.clearRaw > b.raw ||
    b.supplyRuns > 6 ||
    b.produce > g.loose.food ||
    b.soil > 10 ||
    b.alarm > 7 ||
    b.tire > 6 ||
    b.trike > 4 ||
    b.curtain > 2 ||
    b.timer > 10 ||
    b.dirty > 4 ||
    b.cartridge > 180
  )
    return false
  const charge = b.charge
  if (
    !integer(charge.portable, 0, 10) ||
    !integer(charge.bank, 0, 12) ||
    !integer(charge.hand, 0, 3) ||
    !integer(charge.motor, 0, 10) ||
    !integer(charge.pack, 0, (g.inventory.powerbank || 0) * 4)
  )
    return false
  if (!Object.entries(b.wear).every(([id, n]) => Object.hasOwn(items, id) && integer(n, 0, 100))) return false
  if (
    !Object.entries(b.fresh).every(
      ([id, list]) =>
        Object.hasOwn(items, id) &&
        Array.isArray(list) &&
        list.every((n) => integer(n, 1, items[id as ItemId].shelf || 0))
    )
  )
    return false
  const places = g.world.sites.map((s) => s.id as string)
  return (
    b.visited.every((id) => places.includes(id)) &&
    Object.entries(b.intel).every(([id, n]) => places.includes(id) && integer(n, 0, 8)) &&
    b.recordings.every((row) => typeof row === 'string') &&
    b.recordings.length <= 5
  )
}
function validVitals(v: Vitals) {
  return !!v && fields.every((k) => integer(v[k], 0, k === 'guard' ? 999 : 100))
}
function validCampaign(g: Game) {
  if (!validVitals(g.dayStart)) return false
  if (g.report && g.report.changes !== null) {
    const row = g.report.changes
    if (![row.start, row.dusk, row.night, row.final].every(validVitals)) return false
  }
  const c = g.campaign
  if (
    !validId(g.runId) ||
    !integer(g.elapsed) ||
    !integer(g.upgrades.cash, 0, 4) ||
    !validBranch(g.upgrades.home, g.config.region)
  )
    return false
  if (
    !c ||
    c.ending !== null ||
    typeof c.traded !== 'boolean' ||
    !integer(c.peak, 0, g.stats.nights) ||
    !integer(c.firstSurplus, 0, g.stats.nights) ||
    !integer(c.streak, 0, c.peak) ||
    !integer(c.retained) ||
    !integer(c.sharedWater) ||
    !decimal(c.lastNet.food, -500, 500) ||
    !decimal(c.lastNet.water, -500, 500)
  )
    return false
  const expected = supplyPool(g.config)
  if (!Array.isArray(g.pool) || g.pool.length !== expected.length || !expected.every((id, i) => id === g.pool[i]))
    return false
  if (
    !Array.isArray(g.jobs) ||
    g.jobs.length > PREP_DAYS * shiftLimit ||
    !g.jobs.every(
      (j) =>
        integer(j.day, 0, Math.min(g.day, PREP_DAYS - 1)) &&
        Object.hasOwn(vacancies, j.site) &&
        g.world.sites.some((s) => s.id === j.site) &&
        integer(j.pay, 1, 1000) &&
        (j.gift === null || (items[j.gift] && vacancies[j.site].gifts.includes(j.gift))) &&
        g.jobs.filter((k) => k.day === j.day).length <= shiftLimit &&
        g.jobs.filter((k) => k.day === j.day && k.site === j.site).length === 1
    )
  )
    return false
  return validHome(g)
}
export function parseSave(text: string): Game | null {
  try {
    const save = JSON.parse(text)
    if (![1, 2, 3, VERSION].includes(save.version)) return null
    const g: Game = save.game
    if (save.version === 1 && !upgrade(g)) return null
    if (save.version < 3 && !migrateEconomy(g)) return null
    if (save.version < VERSION && !migrateThird(g, save.version)) return null
    if (g?.home && g.home.produce === undefined) g.home.produce = 0
    if (
      !g ||
      g.end ||
      !g.hero ||
      !g.config ||
      !Object.hasOwn(regions, g.config.region) ||
      !Object.hasOwn(difficulties, g.config.difficulty) ||
      !integer(g.config.seed) ||
      !integer(g.config.heroSeed) ||
      !integer(g.rng, 0, 0xffffffff) ||
      !validWorld(g) ||
      !integer(g.day, 0, PREP_DAYS + RESCUE_NIGHTS - 1) ||
      !integer(g.seconds, 0, timeLimit(g)) ||
      !integer(g.eventAt, -1, timeLimit(g)) ||
      !Object.hasOwn(weatherData, g.weather) ||
      !Object.hasOwn(rationInfo, g.ration) ||
      !monetary(g.money) ||
      !integer(g.noise) ||
      !integer(g.guard) ||
      !integer(g.rests) ||
      !validBag(g.inventory) ||
      !validBag(g.favor) ||
      !g.orders.every((p) => validBag(p.goods) && integer(p.arrival) && monetary(p.paid)) ||
      !g.built.every((k) => Object.hasOwn(projects, k)) ||
      new Set(g.built).size !== g.built.length ||
      !g.stats ||
      !integer(g.stats.nights, 0, RESCUE_NIGHTS - 1) ||
      !monetary(g.stats.spent) ||
      !monetary(g.stats.saved) ||
      !validCampaign(g) ||
      !validThird(g) ||
      ![g.stats.lost, g.stats.explored, g.stats.gathered, g.stats.events, g.stats.blocked].every((n) => integer(n)) ||
      ![g.searched, g.filled].every((b) => typeof b === 'boolean') ||
      typeof g.cause !== 'string' ||
      (g.notice !== null && (!validMessage(g.notice) || !integer(g.notice.id, 1))) ||
      !decimal(g.loose.food) ||
      !decimal(g.loose.water) ||
      !g.log.every((l) => validMessage(l) && integer(l.day)) ||
      !Array.isArray(g.eventsSeen) ||
      !shopIds.every(
        (key) =>
          integer(g.shops[key].discount, 0, 100) &&
          g.shops[key].offers.every(
            (o) =>
              Object.hasOwn(items, o.id) &&
              g.pool.includes(o.id) &&
              !items[o.id].rare &&
              integer(o.price, 1) &&
              integer(o.count) &&
              integer(o.wait)
          )
      )
    )
      return null
    const h = g.hero
    if (
      !Object.hasOwn(perks, h.perk) ||
      typeof h.name !== 'string' ||
      !integer(h.face, 0, 5) ||
      !integer(h.age, 1) ||
      !integer(h.hp, 1, 100) ||
      !integer(h.stamina, 0, 100) ||
      !integer(h.mind, 1, 100) ||
      !integer(h.food, 1)
    )
      return null

    if (
      g.report &&
      (typeof g.report.title !== 'string' ||
        typeof g.report.summary !== 'string' ||
        typeof g.report.outbreak !== 'boolean' ||
        !g.report.lines.every(validMessage) ||
        g.report.day !== g.day - 1)
    )
      return null
    if (
      g.event &&
      (typeof g.event.closing !== 'boolean' ||
        !findScene(g.event.id) ||
        !integer(g.event.limit, 1) ||
        !integer(g.event.left, 0, g.event.limit))
    )
      return null
    const t = g.trip
    if (
      t &&
      (typeof t.last !== 'string' ||
        typeof t.nextRoom !== 'string' ||
        typeof t.hurt !== 'boolean' ||
        !t.way ||
        typeof t.way.bike !== 'boolean' ||
        !Object.hasOwn(strategyNames, t.way.strategy) ||
        (t.way.strategy === 'via' && (!integer(t.way.via!) || !atlasFor(g.world).links[t.way.via!]?.length)) ||
        (t.way.carrier != null && !['trike', 'cart'].includes(t.way.carrier)) ||
        (t.focus !== undefined && typeof t.focus !== 'boolean') ||
        !validBag(t.ground) ||
        !validBag(t.bag) ||
        !Object.hasOwn(routeInfo, t.route) ||
        !integer(t.steps, 1) ||
        !g.world.sites.some((s) => s.id === t.place && s.id !== 'home') ||
        (t.weapon && (!g.inventory[t.weapon] || !items[t.weapon].power)))
    )
      return null
    return g
  } catch {
    return null
  }
}
export function loadSave() {
  try {
    const g = parseSave(slots().getItem(KEY) || 'null')
    return g && !loadProfile().claimed.includes(g.runId) ? g : null
  } catch {
    return null
  }
}
let checkedLegacy = false
export function storeSave(game: Game) {
  try {
    if (!checkedLegacy) {
      const old = slots().getItem(KEY)
      if (old) {
        let version: number | undefined
        try {
          version = JSON.parse(old)?.version
        } catch {
          /* Leave an untouched copy below. */
        }
        if (version === 1 || version === 2 || version === 3) slots().setItem(KEY + '.v' + version, old)
        else if (version !== VERSION || !parseSave(old)) slots().setItem(KEY + '.backup', old)
      }
      checkedLegacy = true
    }
    if (game.end) {
      const current = slots().getItem(KEY)
      if (!current) return true
      // An imported run can finish after a newer tab has already started.
      // Resolve the on-disk identity before deleting even an old-version slot.
      const stored = JSON.parse(current)
      const id = stored.version === VERSION ? stored.game?.runId : parseSave(current)?.runId
      if (id === game.runId) slots().removeItem(KEY)
    } else slots().setItem(KEY, JSON.stringify({ version: VERSION, game }))
    return true
  } catch {
    return false
  }
}
