// Replay a sequence of legal game actions to exercise saves, days and endings.
import { advance, createGame } from '../src/game/engine'
import { operations } from '../src/game/operations'
import { orderCost, unitPrice, scoutCost } from '../src/game/economy'
import { blockedOption, findScene, pooledEffect } from '../src/game/events'
import {
  contains,
  entries,
  items,
  projects,
  units,
  clueIds,
  type ItemId,
  type Inventory,
  type PlanId,
} from '../src/game/items'
import { maxGuard, mealPlan, repairAmounts, workCost, tripPlan, nightThreat, supply, weapons } from '../src/game/rules'
import { readyToFinish, discoveries } from '../src/game/campaign'
import { property } from '../src/game/homestead'
import { PREP_DAYS, type Config, type PlaceId } from '../src/game/world'
import { jobPlan, earned } from '../src/game/jobs'
import type { Action, Shop, Game } from '../src/game/state'

export type Strategy = 'balanced' | 'jobs' | 'hoard'
export interface SimulationOptions {
  policy?: Strategy
  observe?: (before: Game, action: Action, after: Game) => void
}
export function simulate(config: Config, preferLocal = true, verbose = false, options: SimulationOptions = {}) {
  const policy = options.policy || 'balanced'
  let g = createGame(config)
  const hero = g.hero,
    city = config.region === 'city'
  const first = { food: 0, water: 0, breach: 0, eligible: 0 }
  let moves = 0,
    attacks = 0,
    nightsHungry = 0
  const log = (...line: unknown[]) => {
    if (verbose) console.log(...line)
  }
  let repairs = 0,
    trades = 0,
    searches = 0
  function apply(a: Action) {
    const before = g
    g = advance(g, a)
    if (a.type === 'repair' && g.guard > before.guard) repairs++
    if (a.type === 'operate' && !before.campaign.traded && g.campaign.traded) trades++
    if (a.type === 'depart' && g.trip) searches++
    options.observe?.(before, a, g)
  }
  const act = (a: Action) => {
    if (g.end) return
    if (++moves > 6000) throw Error('Action loop')
    apply(a)
    if (g.event) {
      const choice = findScene(g.event.id)
        .options.map((opt, i) => {
          if (blockedOption(g, opt)) return { i, value: -Infinity }
          const e = pooledEffect(g, opt.effect)
          const mind = Math.min(100 - g.hero.mind, e.mind || 0)
          const guard = Math.min(maxGuard(g) - g.guard, e.guard || 0)
          const food = units(e.loot || e.favor || {}, 'food')
          const water = units(e.loot || e.favor || {}, 'water')
          const value =
            mind +
            guard * 1.1 +
            (e.hp || 0) * 1.5 +
            (e.energy || 0) * 0.1 -
            (e.noise || 0) * 1.1 +
            Math.min(10, food + water) +
            (e.loot?.wood || 0) * 10 +
            (opt.miss?.hp || 0) * (1 - (opt.chance || 1)) -
            (opt.pay?.bandage ? 2 : 0)
          return { i, value }
        })
        .sort((a, b) => b.value - a.value)[0]
      if (!isFinite(choice.value)) throw Error('No choice')
      apply({ type: 'choice', index: choice.i })
      if (g.event) throw Error('Choice rejected')
    }
  }
  const active = () => !g.report && !g.end
  const affordable = (time: number, energy: number) => active() && g.seconds > time + 3 && g.hero.stamina >= energy
  const delay = (s: number) => {
    if (active()) act({ type: 'tick', seconds: s })
  }
  const op = (code: string) => {
    if (!active()) return false
    const o = operations(g).find((o) => o.code === code)
    if (!o || o.blocked || !affordable(o.time, o.energy)) return false
    act({ type: 'operate', code })
    return true
  }
  const build = (plan: PlanId) => {
    if (g.built.includes(plan) || !contains(g.inventory, projects[plan].need)) return
    const price = workCost(g, plan)
    if (affordable(price.time, price.energy)) act({ type: 'build', plan })
  }
  const scout = (place: PlaceId) => {
    const site = g.world.sites.find((s) => s.id === place)
    if (!site || site.scouted) return
    const c = scoutCost(g, site)
    if (affordable(c.time, c.energy)) act({ type: 'scout', place })
  }
  const buy = (shop: Shop, want: Inventory) => {
    const cart: Inventory = {}
    let cash = g.money
    if (!active()) return
    for (const [key, n] of entries(want)) {
      const offer = g.shops[shop].offers.find((o) => o.id === key)
      const unit = unitPrice(g, shop, key)
      if (!offer || !unit || offer.wait + g.day >= PREP_DAYS) continue
      const count = Math.min(n, offer.count, Math.floor(cash / unit))
      for (let j = 0; j < count; j++) {
        const trial = { ...cart, [key]: j + 1 }
        const c = orderCost(g, shop, trial)
        if (c.stop || !affordable(c.time, c.energy)) break
        cart[key] = j + 1
        cash -= unit
      }
    }
    if (entries(cart).length) {
      act({ type: 'checkout', shop, cart })
      log('采购', shop, cart, g.money)
    }
  }
  const need = (id: ItemId, n: number) => Math.max(0, n - (g.inventory[id] || 0))
  const structural: PlanId[] = (['door', 'fence', 'wall'] as const).filter((k) =>
    entries(projects[k].need).every(([i]) => g.pool.includes(i))
  )
  const targetPlots = Math.min(
    property(config).maxBeds,
    hero.food + 1 + (config.region === 'rural' && config.difficulty === 'hard' ? 1 : 0)
  )
  const sturdyWeapon = () => weapons(g).find((i) => (items[i].power || 0) >= 10)
  function work() {
    const offers = g.world.sites
      .flatMap((s) => {
        const p = jobPlan(g, s)
        if (!p || p.block || !affordable(p.time, p.energy)) return []
        const target = city ? ['hardware', 'hospital'] : ['hardware', 'market']
        return [{ p, score: (target.includes(s.id) ? 3 : 0) + p.pay / p.time + 0.3 * p.level }]
      })
      .sort((a, b) => b.score - a.score)
    if (offers[0]) act({ type: 'job', place: offers[0].p.id })
  }
  function prep() {
    const day = g.day
    const hardwareNeed: Inventory = { wood: 3, nails: 2, tape: 1, bucket: 1, filter: 1 }
    const defenseKey = structural[0]
    if (defenseKey)
      for (const [id, n] of entries(projects[defenseKey].need)) hardwareNeed[id] = (hardwareNeed[id] || 0) + n
    if (policy === 'jobs' && day >= 2) work()
    if (policy === 'hoard') {
      if (day < 3) {
        buy('market', { rice: 5, jug: 3, bread: 1, bottle: 4, cookies: 2 })
        if (day === 0) buy('hardware', { wood: 2, nails: 1, bat: 1, tape: 1 })
        build('boards')
      }
      if (day >= 3) {
        buy('hardware', { wood: 4, nails: 2, iron: 1, wire: 2, brick: 2, tape: 1 })
        build('boards')
        if (defenseKey) build(defenseKey)
        scout('market')
        buy('market', { rice: 5, jug: 2, cookies: 2 })
      }
      if (!g.searched && affordable(35, 8)) act({ type: 'search' })
      return
    }
    if (day === 0) {
      if (affordable(25, 3)) act({ type: 'haggle', shop: 'hardware', bold: false })
      for (const [id, n] of entries(hardwareNeed)) hardwareNeed[id] = need(id, n)
      buy('hardware', hardwareNeed)
      if (hero.stamina >= 8 && g.seconds > 40) act({ type: 'search' })
      buy('market', { seeds: targetPlots, jug: 1 })
    }
    if (day === 1 || day === 2) {
      buy('market', { seeds: need('seeds', targetPlots - (g.built.includes('garden') ? 1 : 0)) })
      let arm: ItemId = 'bat'
      if ((city || config.difficulty === 'hard') && g.money > 1100) {
        arm =
          g.shops.hardware.offers
            .filter((o) => o.count && items[o.id].power)
            .sort((a, b) => items[b.id].power! - items[a.id].power!)[0]?.id || 'bat'
      }
      buy('hardware', {
        [arm]: sturdyWeapon() ? 0 : 1,
        filter: need('filter', g.built.includes('filter') ? 2 : 3),
        wood: need('wood', 5),
        tape: need('tape', 3),
      })
    }
    build('boards')
    if (defenseKey) build(defenseKey)
    if (day >= 1) {
      build('filter')
      build('garden')
      if (g.home.beds.length < targetPlots) op('sow')
    }
    if (day >= 2) {
      if (city && day === 2) buy('market', { rice: 3, seeds: 2 })
      if (!g.home.source) op('source')
      if (g.built.includes('filter') && !g.home.raw) op('tap')
      for (const p of (city
        ? ['hospital', 'hardware', 'market', 'office', 'warehouse', 'school']
        : ['hardware', 'market', 'farm', 'warehouse', 'housing']) as PlaceId[])
        scout(p)
      if (g.money > 100) buy('hardware', { filter: need('filter', 3), wood: need('wood', 8), tape: need('tape', 4) })
    }
    if (!g.searched && affordable(35, 8)) act({ type: 'search' })
    if (policy === 'jobs' && day < 2 && g.seconds > 110) work()
    if (day === 4 && g.money > 100) buy('market', { rice: 3, jug: 2 })
  }
  const fix = () => {
    for (const id of ['wood', 'iron', 'brick', 'tape'] as const)
      if (g.inventory[id] && maxGuard(g) - g.guard >= Math.min(14, repairAmounts[id]!) && affordable(30, 5))
        act({ type: 'repair', item: id })
  }
  const heal = () => {
    if (!active()) return
    const med = entries(g.inventory)
      .filter(([i]) => items[i].hp && items[i].hp! <= 110 - g.hero.hp)
      .sort(([a], [b]) => items[b].hp! - items[a].hp!)
    if (g.hero.hp <= 75 && med.length) act({ type: 'use', item: med[0][0] })
    if (g.hero.mind < 76 && g.rests < 2 && affordable(50, 0)) act({ type: 'rest' })
  }
  const explore = (places: PlaceId[], fast = false) => {
    if (!active()) return
    const weapon =
      (city && g.hero.hp < 70 ? weapons(g)[0] : weapons(g).find((i) => (items[i].noise || 0) < 5)) ||
      weapons(g)[0] ||
      null
    const targets = places
      .flatMap((id, i) => {
        const site = g.world.sites.find((s) => s.id === id)
        if (!site?.rooms) return []
        const sneak = tripPlan(g, site, 'sneak', weapon)
        const route = fast && sneak.risk <= 6 ? 'rush' : 'sneak'
        const focus = fast || ['market', 'hardware', 'warehouse', 'farm', 'woods', 'hospital'].includes(id)
        const cost = tripPlan(g, site, route, weapon, 0, undefined, focus)
        return affordable(cost.time, cost.stamina)
          ? [{ id, cost, route, focus, score: cost.risk * 0.6 + cost.time * 0.025 + i * 9 }]
          : []
      })
      .sort((a, b) => a.score - b.score)
    const t = targets[0]
    if (!t) return
    act({ type: 'depart', place: t.id, focus: t.focus, route: t.route as 'sneak' | 'rush', weapon })
    if (g.trip?.hurt) attacks++
    if (g.trip) act({ type: 'return' })
  }
  function crisis() {
    if (readyToFinish(g)) {
      if (!first.eligible) first.eligible = g.stats.nights
      if (preferLocal) {
        act({ type: 'complete' })
        return
      }
    }
    const b = () => g.home
    if (!g.searched && g.home.supplyRuns < 6 && affordable(35, 8)) act({ type: 'search' })
    build('garden')
    build('filter')
    if (!b().source) op('source')
    if (b().source && b().raw <= 8) op('fetch')
    if (g.built.includes('filter') && b().cartridge < 9) op('filter')
    if (b().soil >= 6) op('rotate')
    if (b().beds.length < targetPlots) op('sow')
    if (b().beds.length && g.weather !== 'rain') op('water')
    if (
      (g.inventory.seeds || 0) < targetPlots + 2 &&
      g.loose.food >= 2 &&
      b().beds.length &&
      (!preferLocal || g.stats.nights < 40 || !g.campaign.streak || city)
    )
      op('retain')
    if (g.guard < maxGuard(g) - 8) fix()
    heal()
    const water = supply(g, 'water')
    const hungry = supply(g, 'food') <= 10 && mealPlan(g).gain.food < hero.food
    const noFilter = g.built.includes('filter') && b().cartridge < 32 && !g.inventory.filter
    const noWood =
      (g.inventory.wood || 0) + (g.inventory.tape || 0) + (g.inventory.brick || 0) + (g.inventory.iron || 0) <= 2
    if (!g.campaign.traded && (city || g.stats.nights < 40 || !preferLocal || (g.guard < 38 && !g.campaign.streak))) {
      if (noFilter && b().cartridge < 16) op('trade:filter')
      else if (!b().beds.length && !g.inventory.seeds) op('trade:seeds')
      else if (hungry) op('trade:cookies')
      else if (noWood) op('trade:wood')
    }
    if (hungry && supply(g, 'food') < 6) explore(['market', 'farm', 'warehouse', 'school', 'housing'], true)
    else if (noFilter && b().cartridge <= 20) explore(['warehouse', 'hardware', 'woods'], true)
    else if (noWood || g.guard < 40) explore(['hardware', 'woods', 'warehouse', 'housing', 'garage'], true)
    else if (hungry || (!g.inventory.seeds && b().beds.length < targetPlots) || (water < 10 && !mealPlan(g).gain.water))
      explore(['market', 'farm', 'warehouse', 'orchard', 'school'], true)
    else if (city && preferLocal && g.hero.hp >= 60 && discoveries(g).length < 4) {
      const targets: PlaceId[] = []
      if (!g.inventory.manuscript) targets.push('hospital')
      if (!g.inventory.azureCase) targets.push('office')
      if (!g.inventory.sealedAmpoule) targets.push('school')
      if (!g.inventory.crimsonCase) targets.push('warehouse')
      if (!targets.includes('hospital')) targets.push('hospital')
      explore(targets)
    } else if (g.stats.explored < 13 || g.stats.nights % 4 === 0) explore(['market', 'hardware', 'farm', 'school'])
    if (!city && g.guard < 56 && noWood && g.hero.hp > 60) explore(['hardware', 'woods', 'warehouse', 'garage'], true)
    if (affordable(50, 0) && g.hero.stamina < 30) act({ type: 'rest' })
    if (g.hero.hp < 65) heal()
    if (g.guard < maxGuard(g) - 8) fix()
    if (b().beds.length < targetPlots) op('sow')
    if (!b().watered && g.weather !== 'rain') op('water')
    if (g.hero.mind < 93 && affordable(50, 0) && g.rests < 2) act({ type: 'rest' })
    if (g.hero.hp < 70 && supply(g, 'food') > 9 && g.ration !== 'feast') act({ type: 'ration', ration: 'feast' })
    if (g.hero.hp >= 75 && g.ration !== 'full') act({ type: 'ration', ration: 'full' })
  }
  for (let step = 0; step < PREP_DAYS + 101 && !g.end; step++) {
    if (g.report) act({ type: 'accept' })
    if (!active()) throw Error('Invalid day')
    const d = g.day - PREP_DAYS + 1
    delay(22)
    if (d <= 0) prep()
    else crisis()
    if (g.end) break
    if (active() && d > 0) {
      const meal = mealPlan(g)
      if (meal.missingFood && !first.food) first.food = d
      if (meal.missingWater && !first.water) first.water = d
      if (meal.missingFood || meal.missingWater) nightsHungry++
    }
    log(
      d,
      g.weather,
      g.hero.hp,
      g.hero.mind,
      g.guard,
      '+/-',
      nightThreat(g).predicted,
      '粮',
      supply(g, 'food'),
      '水',
      supply(g, 'water'),
      '滤',
      g.home.cartridge,
      '田',
      g.home.beds.length,
      '木',
      g.inventory.wood,
      '种',
      g.inventory.seeds,
      g.campaign.streak
    )
    if (active()) act({ type: 'endDay' })
    if (g.report?.lines.some((l) => l.text.includes('防线被突破')) && !first.breach) first.breach = d
  }
  if (!g.end) throw Error('Campaign did not finish')
  return {
    ...config,
    policy,
    repairs,
    trades,
    searches,
    shifts: g.jobs.length,
    income: earned(g),
    goal: preferLocal ? 'local' : 'century',
    result: g.campaign.ending || g.end,
    days: g.stats.nights,
    hero: hero.perk,
    appetite: hero.food,
    moves,
    ...first,
    nightsHungry,
    attacks,
    firstSurplus: g.campaign.firstSurplus,
    best: g.campaign.peak,
    clues: discoveries(g).length + '/' + clueIds.length,
    guard: g.guard,
    hp: g.hero.hp,
    mind: g.hero.mind,
    rooms: g.stats.explored,
    lost: g.end === 'lost' ? g.cause : '',
  }
}
