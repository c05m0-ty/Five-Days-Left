import { changeGuard } from './defense'
import { yuan } from './currency'
import { infectionTick, startBattle, takeTurn, treat, infected } from './combat'
import { areasFor, entryBlock, onsite, currentArea, surveyed } from './areas'
import { newNutrition, eatDinner, eatNow, syncFresh } from './nutrition'
import { ageStructures, buildBlock, integrity, recipe, serviceable } from './construction'
import { doShift, shiftsToday } from './jobs'
import { vitals, initialChange } from './calendar'
import { freshProfile, snapshot, startingKit, runId, type Profile } from './growth'
import { newCampaign, recordNight, newWeek, finish, readyToFinish, routeGoal, routeName } from './campaign'
import { availableGift } from './pool'
import { perform } from './operations'
import { cargo, packingCost, recordOuting, travelBlock } from './transport'
import { active, condition, wear, spoil, drinkingCapacity } from './homestead'
import {
  newHome,
  receive,
  startEquipment,
  nextMorning,
  settleHome,
  farmPlan,
  nightLoads,
  livingConditions,
} from './homestead'
import { Random, clamp } from './random'
import { generateWorld, PREP_DAYS, PREP_TIME, type Config, type Weather } from './world'
import { tenths, unpack, entries, items, bagSize, merge, put, describeBag, projects } from './items'
import { cartTotals, rollLoot, rollShop, orderCost, shopName, scoutCost, unitPrice } from './economy'
import { energyCost, journeyFor, routeNote } from './navigation'
import { blockedOption, pooledEffect, findScene, drawScene, type Effect } from './events'
import {
  weapons,
  workCost,
  inCrisis,
  isActive,
  itemHealth,
  maxGuard,
  mealPlan,
  nightThreat,
  repairAmounts,
  restGain,
  restLimit,
  roomLabels,
  timeLimit,
  tripPlan,
} from './rules'
import { shopIds, type Action, type Game, type Dusk, type NightReport, type Tone } from './state'

export function createGame(config: Config, profile: Profile = freshProfile()): Game {
  const r = new Random(config.seed ^ 0x51fa15)
  const upgrades = snapshot(profile, config.region)
  const { pool, inventory, hero, money, built, guard, garage } = startingKit(config, upgrades)
  const world = generateWorld(config)
  const g: Game = {
    battle: null,
    infection: null,
    gear: {},
    wounds: 0,
    siege: null,
    visit: null,
    survey: {},
    nutrition: newNutrition(),
    awaitingMeal: false,
    structures: {},
    jobs: [],
    dayStart: vitals({ hero, guard }),
    runId: runId(),
    elapsed: 0,
    upgrades,
    home: { ...newHome(), garage },
    pool,
    campaign: newCampaign(),
    config,
    world,
    rng: r.state,
    hero,
    inventory: {},
    money,
    day: 0,
    seconds: PREP_TIME,
    weather: 'clear',
    loose: { food: 0, water: 0 },
    built,
    guard,
    noise: 0,
    ration: 'full',
    orders: [],
    shops: {} as Game['shops'],
    favor: {},
    searched: false,
    rests: 0,
    filled: false,
    eventAt: -1,
    eventsSeen: [],
    event: null,
    trip: null,
    report: null,
    end: null,
    cause: '',
    notice: null,
    log: [{ text: '我回到了灾变前。先清点家里的东西。', day: 0, tone: 'gold' }],
    stats: { spent: 0, saved: 0, lost: 0, explored: 0, gathered: 0, events: 0, blocked: 0, nights: 0 },
  }
  receive(g, inventory)
  for (const plan of g.built) startEquipment(g, plan)
  for (const id of shopIds) g.shops[id] = rollShop(g, id, r)
  g.rng = r.state
  return g
}

function note(g: Game, text: string, tone: Tone = 'info', log = true) {
  g.notice = { text, tone, id: (g.notice?.id || 0) + 1 }
  if (log) {
    g.log.unshift({ day: g.day, tone, text })
    g.log.length = Math.min(g.log.length, 180)
  }
}
function fail(g: Game, text: string) {
  note(g, text, 'bad', false)
}
function spend(g: Game, time: number, stamina: number) {
  if (g.seconds < time || g.hero.stamina < stamina) {
    fail(g, g.seconds < time ? '今天剩余的时间不够。' : '体力不足，休息或吃点东西吧。')
    return false
  }
  g.seconds -= time
  g.hero.stamina -= stamina
  return true
}
function applyEffect(g: Game, e: Effect) {
  const h = g.hero
  h.hp = clamp(h.hp + (e.hp || 0), 0, 100)
  h.mind = clamp(h.mind + (e.mind || 0), 0, g.nutrition.maxMind)
  h.stamina = clamp(h.stamina + (e.energy || 0), 0, g.nutrition.maxStamina)
  if (e.guard) changeGuard(g, e.guard)
  g.noise = Math.max(0, g.noise + (e.noise || 0))
  if (e.soil) g.home.soil = clamp(g.home.soil + e.soil, 0, 10)
  if (e.contact) g.home.contact = true
  if (e.loot) receive(g, e.loot)
  if (e.favor) merge(g.favor, e.favor)
}
function checkDefeat(g: Game, reason = '') {
  if (g.hero.hp <= 0 || g.hero.mind <= 0) {
    g.end = 'lost'
    g.cause = reason || (g.hero.hp <= 0 ? '伤势过重，我没能撑到救援到来。' : '我再也抵挡不住恐惧和孤独。')
    g.event = null
    g.trip = null
    g.visit = null
    g.battle = null
    g.awaitingMeal = false
    return true
  }
  return false
}

// The bell gives earlier notice. It never puts a deadline on choosing an option.
const advanceWarning = (g: Game) =>
  Math.max(isActive(g, 'bell') ? 10 : 0, active(g, 'S02') && g.home.alarm ? (g.home.alarmLoud ? 18 : 12) : 0)
function startDay(g: Game, r: Random, report: NightReport) {
  const warmth = inCrisis(g) ? livingConditions(g).warmth : 0
  g.day++
  g.nutrition.today = newNutrition().today
  g.awaitingMeal = false
  delete g.dinner
  g.seconds = timeLimit(g)
  g.campaign.retained = 0
  g.campaign.sharedWater = 0
  if ((g.day - PREP_DAYS) % 5 === 0) g.campaign.traded = false
  g.noise = 0
  g.searched = false
  g.filled = false
  g.rests = 0
  g.weather = r.pick<Weather>(['clear', 'rain', 'fog', 'heat', 'clear', 'rain'])
  g.eventAt = inCrisis(g) ? g.seconds - r.int(32, 78) + advanceWarning(g) : -1
  nextMorning(g, (text, tone = 'info') => report.lines.push({ text, tone }))
  newWeek(g, (text, tone = 'info') => report.lines.push({ text, tone }))
  const energy = (inCrisis(g) ? 53 : 74) - warmth
  const bonus = g.nutrition.bonus
  applyEffect(g, { energy: energy + bonus.stamina, hp: bonus.hp, mind: (inCrisis(g) ? 0 : 3) + bonus.mind })
  if (bonus.hp || bonus.mind || bonus.stamina)
    report.lines.push({
      text: `次晨膳食加成 · 体力 +${bonus.stamina}、精神 +${bonus.mind}、健康 +${bonus.hp}（受上限约束）`,
      tone: 'good',
    })
  if (!inCrisis(g)) {
    for (const id of shopIds) g.shops[id] = rollShop(g, id, r)
    for (const p of g.orders.filter((p) => p.arrival <= g.day)) {
      receive(g, unpack(p.goods))
      report.lines.push({ text: '快递送达：' + describeBag(unpack(p.goods)), tone: 'good' })
    }
    g.orders = g.orders.filter((p) => p.arrival > g.day)
  } else if (g.day === PREP_DAYS) {
    report.outbreak = true
    report.title = '警报响了，危机爆发'
    report.summary = '街上只剩下游荡的丧尸。广播断断续续，救援车队最快也要一百天才能抵达。'
    const lost = g.orders.reduce((sum, p) => sum + bagSize(p.goods), 0)
    g.stats.lost += lost
    if (lost) report.lines.push({ text: `物流中断。${lost} 件未送达的商品全部遗失。`, tone: 'bad' })
    g.orders = []
    report.lines.push({ text: '先守住五十夜，完成「' + routeName(g) + '」或继续坚守到第 100 夜。', tone: 'gold' })
    report.lines.push({ text: '商店关闭。现在可以点击地图外出搜索物资。', tone: 'gold' })
    report.lines.push({ text: '从今晚起结算时可逐项选择食物和饮水。留意突发事件与尸群冲击。', tone: 'info' })
  }
  if (bagSize(g.favor)) {
    receive(g, g.favor)
    report.lines.push({ text: '邻里互助：' + describeBag(g.favor), tone: 'good' })
    g.favor = {}
  }
}

const signed = (v: number) => (v > 0 ? '+' + v : String(v))
function settle(g: Game, r: Random) {
  const night = g.day - PREP_DAYS + 1
  if (g.infection) {
    const msg = infectionTick(g, r, 1800)
    if (msg) note(g, msg, g.end ? 'bad' : 'info')
    if (g.end) return
  }
  const changes = initialChange(g)
  const report: NightReport = {
    changes,
    day: g.day,
    lines: [],
    outbreak: false,
    title: inCrisis(g) ? `第 ${night} 夜结束` : '又过了一天',
    summary: inCrisis(g) ? '天亮后，街道又安静下来了。' : `距离丧尸爆发还有 ${PREP_DAYS - g.day - 1} 天。`,
  }
  const line = (text: string, tone: Tone = 'info') => report.lines.push({ text, tone })
  if (inCrisis(g)) {
    const household = farmPlan(g),
      loads = nightLoads(g),
      comfort = livingConditions(g, household, loads)
    const meal = mealPlan(g, g.ration, g.dinner)
    g.loose.food += meal.gain.food
    g.loose.water += meal.gain.water
    if (meal.gain.food || meal.gain.water)
      line(`设施产出食物 ${meal.gain.food} 份、饮水 ${meal.gain.water} 份。`, 'good')
    eatDinner(g, meal)
    line(`次日上限 · 体力 ${meal.maxStamina}、精神 ${meal.maxMind}。`, meal.maxStamina < 100 ? 'bad' : 'info')
    // Reserve garden produce for seed before spending the last of the loose pantry.
    g.home.produce = Math.min(g.loose.food, g.home.produce + meal.gain.food)
    const overflow = tenths(g.loose.water - drinkingCapacity(g))
    if (overflow > 0) {
      g.loose.water = tenths(g.loose.water - overflow)
      line('净水容器已满，多出的 ' + overflow + ' 份散装水留给了邻里。')
    }
    line(`全天共摄入食物 ${meal.totals.food} 份、饮水 ${meal.totals.water} 份。`)
    if (meal.missingFood || meal.missingWater)
      line(`短缺食物 ${meal.missingFood} 份、饮水 ${meal.missingWater} 份。`, 'bad')
    applyEffect(g, { hp: meal.hp, mind: meal.mind })
    const environment = comfort.mind ? '（已含居住环境修正 ' + signed(comfort.mind) + '）' : ''
    const mealHp = g.hero.hp - changes.dusk.hp,
      mealMind = g.hero.mind - changes.dusk.mind
    line(
      `配给后健康 ${signed(mealHp)}，精神 ${signed(mealMind)}${environment}。`,
      mealHp < 0 || mealMind < 0 ? 'bad' : 'good'
    )
    if (!checkDefeat(g, '饥渴和疲惫耗尽了我最后的力气。')) {
      const forecast = nightThreat(g)
      const damage = Math.max(0, forecast.predicted + r.int(-3, 4))
      const breach = Math.max(damage - g.guard, 0)
      const hold = damage - breach
      g.stats.blocked += hold
      if (hold) changeGuard(g, -hold)
      line(
        `${forecast.wave ? '大批尸群' : '游荡尸群'}造成 ${damage} 点冲击，防御抵挡 ${hold} 点。`,
        breach ? 'bad' : 'gold'
      )
      const beforeAttack = vitals(g)
      if (breach) {
        line('防线被突破，转入屋门战斗。', 'bad')
        g.siege = { report, household, loads, meal: { need: meal.need, gain: meal.gain } }
        startBattle(g, r, 'home', weapons(g)[0] || null)
        return
      } else {
        const distress = forecast.wave ? 5 : damage > 0 ? 3 : 1
        applyEffect(g, { mind: -distress })
        line('屋外的嘶吼持续了一夜，精神 ' + signed(g.hero.mind - beforeAttack.mind) + '。')
      }
    }
    completeSurvivalNight(g, r, { report, household, loads, meal })
    return
  } else {
    spoil(g, true, line)
    const work = shiftsToday(g)
    if (work.length)
      line('今天打工 ' + work.length + ' 班，收入 ¥' + work.reduce((n, row) => n + row.pay, 0) + '。', 'good')
    line('水电和餐饮供应正常，没有动用储备口粮。')
    if (g.day < PREP_DAYS - 1) {
      line('商店已补货，价格和配送时效更新。', 'gold')
      if (g.orders.length) line(`正在处理 ${g.orders.length} 个在途包裹。`)
    }
  }
  completeReport(g, r, report)
}
function completeSurvivalNight(g: Game, r: Random, { report, household, loads, meal }: Dusk) {
  const night = g.day - PREP_DAYS + 1
  const line = (text: string, tone: Tone = 'info') => report.lines.push({ text, tone })
  if (!checkDefeat(g)) {
    g.stats.nights++
    if (isActive(g, 'radio')) {
      const oldMind = g.hero.mind
      applyEffect(g, { mind: 6 })
      line('电台里传来报平安的声音，精神 ' + signed(g.hero.mind - oldMind) + '。', 'good')
      if (night % 7 === 3) {
        const drop = availableGift(g.pool, { aid: 1, cookies: 1, sport: 1 })
        receive(g, drop)
        line('收到空投：' + describeBag(drop), 'good')
      }
    }
    recordNight(g, meal, line)
    if (g.end === 'won') {
      report.title = '第一百夜，守住了'
      report.summary = '我听见了救援车队的声音。'
    }
  }
  settleHome(g, household, loads, line)
  ageStructures(g)

  completeReport(g, r, report)
}
function completeReport(g: Game, r: Random, report: NightReport) {
  const changes = report.changes!
  const line = (text: string, tone: Tone = 'info') => report.lines.push({ text, tone })
  if (g.end === 'lost') {
    report.title = '没能守住这一夜'
    report.summary = g.cause
  }
  changes.night = vitals(g)
  if (!g.end) startDay(g, r, report)
  changes.final = vitals(g)
  if (!g.end) g.dayStart = { ...changes.final }
  if (readyToFinish(g)) line('「' + routeName(g) + '」条件已满足。进入下一天后可在生存目标中完成结局。', 'gold')
  for (const entry of report.lines) g.log.unshift({ ...entry, day: report.day })
  g.log.length = Math.min(g.log.length, 180)
  g.report = report
}

function triggerEvent(g: Game, r: Random, closing: boolean) {
  const scene = drawScene(g, r)
  g.eventAt = -1
  if (!scene) {
    if (closing && !g.awaitingMeal) settle(g, r)
    return
  }
  g.eventsSeen.push(scene.id)
  const limit = 25 + advanceWarning(g)
  g.event = { id: scene.id, limit, left: limit, closing }
}
function resolveEvent(g: Game, index: number, r: Random) {
  if (!g.event) return
  const scene = findScene(g.event.id)
  const opt = scene.options[index]
  if (!opt) return
  const block = blockedOption(g, opt)
  if (block) return fail(g, block)
  if (g.event.id === 'neighbor' && index === 0) g.home.contact = true
  if (opt.pay) merge(g.inventory, opt.pay, -1)
  const ok = opt.chance == null || r.chance(opt.chance)
  const effect = pooledEffect(g, ok ? opt.effect : opt.miss || {})
  applyEffect(g, effect)
  const message = (ok ? opt.result : opt.failed || '') + (effect.loot ? ' 取得' + describeBag(effect.loot) + '。' : '')
  note(g, message, ok ? 'info' : 'bad')
  g.stats.events++
  const closing = g.event.closing
  g.event = null
  if (!checkDefeat(g) && closing && !g.awaitingMeal) {
    settle(g, r)
    if (g.report) g.report.lines.unshift({ text: message, tone: ok ? 'info' : 'bad' })
  }
}

function returnHome(g: Game) {
  const id = g.visit?.place || g.trip?.place
  if (!id) return
  const site = g.world.sites.find((s) => s.id === id)!
  recordOuting(g, id, journeyFor(g, site, g.visit?.way || g.trip?.way))
  if (g.trip) {
    const loot = g.trip.bag
    receive(g, unpack(loot))
    g.stats.gathered += bagSize(loot)
    note(g, bagSize(loot) ? '带回了' + describeBag(unpack(loot)) : '空手返回，平安到家。', 'good')
  } else note(g, '从' + site.name + '回到家。往返路程已在出发时计入。', 'info')
  g.trip = null
  g.visit = null
}
function searchRoom(g: Game, r: Random) {
  const t = g.trip!
  const site = g.world.sites.find((s) => s.id === t.place)!
  const plan = tripPlan(g, site, t.route, t.weapon, t.steps)
  const journey = journeyFor(g, site, t.way)
  const space = cargo(g, journey, t.bag).max - bagSize(t.bag)
  if (space <= 0 || site.rooms <= 0) return fail(g, '没有更多可搜索的空间了。')
  if (!spend(g, plan.time, plan.stamina)) {
    if (!t.steps) g.trip = null
    return
  }
  const room = t.nextRoom
  site.rooms--
  t.steps++
  g.stats.explored++
  g.noise += plan.noise
  t.hurt = r.int(1, 100) <= plan.risk
  if (t.hurt) {
    g.noise += 3
    startBattle(g, r, t.place, t.weapon)
    t.last = `在${room}遭遇${infected[g.battle!.enemy].name}，额外噪声 +3。`
  } else {
    const loot = rollLoot(g, site, plan.gain, r, space)
    for (const [id, count] of entries(loot))
      for (let n = 0; n < count; n++) {
        const price = packingCost(g, journey, t.bag, id)
        put(price.time || price.energy || price.stop ? t.ground : t.bag, id)
      }
    t.last = `在${room}找到${describeBag(unpack(loot))}。`
  }
  t.nextRoom = currentArea(g, t.place)?.title || r.pick(roomLabels[site.id].filter((label) => label !== room))
  const via = t.steps === 1 ? routeNote(journeyFor(g, site, t.way)) + '。' : ''
  g.log.unshift({ day: g.day, text: via + t.last, tone: t.hurt ? 'bad' : 'good' })
  checkDefeat(g, '没能从' + site.name + '平安回来。')
}

function doWork(g: Game, work: ReturnType<typeof workCost>) {
  if (!spend(g, work.time, work.energy)) return false
  g.noise += work.noise
  if (work.by === '电钻') {
    g.home.drill--
    wear(g, 'M01', 8)
  }
  if (work.by === '铆接') g.home.rivets--
  return true
}
function doAction(g: Game, a: Action, r: Random) {
  switch (a.type) {
    case 'replaceGear': {
      const k = a.item,
        i = items[k]
      if (!i || !(i.armor || i.power || i.slots) || condition(g, k) > 0 || (g.inventory[k] || 0) < 2) return
      put(g.inventory, k, -1)
      delete g.home.wear[k]
      note(g, '已移除损坏的' + i.name + '，取用一件同款备用装备。', 'good')
      return
    }
    case 'equip': {
      const id = a.item
      if (id && (!g.inventory[id] || !(a.slot === 'bag' ? items[id].slots : items[id].armor) || !condition(g, id)))
        return
      g.gear[a.slot] = id
      note(g, id ? '已装备' + items[id].name : '已卸下装备。', 'good')
      return
    }
    case 'turn': {
      if (!g.battle) return
      const name = infected[g.battle.enemy].name
      const result = takeTurn(g, a.command, r)
      if (checkDefeat(g, '我没能挡住' + name + '的袭击。')) {
        g.siege = null
        return
      }
      if (!result) return
      g.battle = null
      if (result.retreat) {
        returnHome(g)
        note(g, '摆脱了' + name + '，带着已装包的物资回到家。', 'gold')
        return
      }
      const id = result.drop
      const outcome = '击退' + name + '，掉落' + items[id].name + '。'
      if (g.trip) {
        put(g.trip.ground, id)
        g.trip.last = outcome + '可在地面拾取。'
        g.trip.hurt = false
        note(g, g.trip.last, 'good')
      } else if (g.siege) {
        const paused = g.siege
        g.siege = null
        receive(g, unpack({ [id]: 1 }))
        paused.report.lines.push({ text: outcome + '已收入仓库。', tone: 'good' })
        completeSurvivalNight(g, r, paused)
      }
      return
    }
    case 'arrive': {
      const site = g.world.sites.find((s) => s.id === a.place)
      if (!site || site.id === 'home' || g.visit) return
      const p = journeyFor(g, site, a.way)
      const block = entryBlock(g, site) || travelBlock(g, p)
      if (block) return fail(g, block)
      if (!spend(g, p.time, energyCost(g, p.energy))) return
      g.visit = { place: site.id, way: p.way, area: null }
      note(g, '抵达' + site.name + '。' + routeNote(p) + '，已预留返程。')
      break
    }
    case 'enter': {
      const v = g.visit
      if (!v || (g.trip && !a.area)) return
      if (a.area && !areasFor(g, v.place).some((z) => z.key === a.area)) return fail(g, '这里没有这片区域。')
      v.area = a.area
      if (g.trip && a.area) {
        g.trip.area = a.area
        g.trip.nextRoom = currentArea(g, v.place)!.title
      }
      break
    }
    case 'tick':
      g.seconds = Math.max(0, g.seconds - a.seconds)
      break
    case 'planDinner':
      if (a.meal) g.dinner = mealPlan(g, g.ration, a.meal).selected
      else delete g.dinner
      note(g, '今晚配给已保存。', 'good')
      break
    case 'endDay':
      returnHome(g)
      if (a.meal) g.dinner = mealPlan(g, g.ration, a.meal).selected
      else delete g.dinner
      g.awaitingMeal = false
      if (g.event) g.event.closing = true
      else if (g.eventAt >= 0) triggerEvent(g, r, true)
      else settle(g, r)
      break
    case 'complete':
      if (!readyToFinish(g)) return fail(g, '尚未满足地区目标。')
      finish(g, routeGoal(g))
      break
    case 'operate': {
      const result = perform(g, a.code)
      if (result.error) return fail(g, result.error)
      note(g, result.text, 'good')
      break
    }
    case 'pack':
    case 'drop': {
      const t = g.trip
      if (!t) return
      if (a.type === 'drop') {
        if (!t.bag[a.item]) return
        put(t.bag, a.item, -1)
        put(t.ground, a.item)
      } else {
        if (!t.ground[a.item]) return
        const site = g.world.sites.find((s) => s.id === t.place)!
        const price = packingCost(g, journeyFor(g, site, t.way), t.bag, a.item)
        if (price.stop) return fail(g, price.stop)
        if (!spend(g, price.time, price.energy)) return
        put(t.ground, a.item, -1)
        put(t.bag, a.item)
      }
      break
    }
    case 'haggle': {
      if (inCrisis(g) || a.shop === 'online') return
      const shop = g.shops[a.shop]
      if (shop.haggled) return fail(g, '这家店今天已经谈过价格了。')
      if (!spend(g, a.bold ? 50 : 25, 3)) return
      shop.haggled = true
      shop.discount = a.bold ? (r.chance(0.66) ? 18 : 0) : 7
      note(
        g,
        shop.discount ? `${shopName(g, a.shop)}今日全店减价 ${shop.discount}%。` : '老板没同意，今天还是原价。',
        shop.discount ? 'good' : 'info'
      )
      break
    }
    case 'checkout': {
      if (inCrisis(g)) return
      const shop = g.shops[a.shop]
      if (
        !entries(a.cart).length ||
        Object.entries(a.cart).some(
          ([id, n]) => !Number.isSafeInteger(n) || n < 0 || n > (shop.offers.find((o) => o.id === id)?.count || 0)
        )
      ) {
        return fail(g, '请核对商品和库存。')
      }
      const { price: goodsPrice, count, parcels, saved, late } = cartTotals(g, a.shop, a.cart)
      const cost = orderCost(g, a.shop, a.cart, a.way, a.freight)
      if (cost.stop) return fail(g, cost.stop)
      const price = yuan(goodsPrice + cost.fee)
      if (g.money < price) return fail(g, '资金不足，减少几件商品再试。')
      const site = g.world.sites.find((s) => s.id === a.shop)
      const via = site && routeNote(journeyFor(g, site, a.way))
      if (!spend(g, cost.time, cost.energy)) return
      for (const [id, n] of entries(a.cart)) shop.offers.find((o) => o.id === id)!.count -= n
      g.money = yuan(g.money - price)
      g.stats.spent = yuan(g.stats.spent + price)
      g.stats.saved = yuan(g.stats.saved + saved)
      if (a.shop === 'online') {
        for (const [arrival, goods] of Object.entries(parcels)) {
          const paid = entries(goods).reduce((sum, [id, n]) => sum + n * unitPrice(g, a.shop, id), 0)
          g.orders.push({ arrival: Number(arrival), goods, paid: yuan(paid) })
        }
        g.orders.sort((a, b) => a.arrival - b.arrival)
      } else {
        if (site && !onsite(g, site.id)) recordOuting(g, site.id, journeyFor(g, site, a.way))
        if (g.visit && !a.freight) merge((g.visit.carried ??= {}), a.cart)
        receive(g, unpack(a.cart))
      }
      const detail =
        a.shop === 'online'
          ? `网购 ${count} 件，分 ${Object.keys(parcels).length} 个包裹发出`
          : `在${shopName(g, a.shop)}购入 ${count} 件，已入库`
      note(g, detail + `，花费 ¥${price}。` + (late ? `其中 ${late} 件无法在灾前送达。` : ''), late ? 'bad' : 'good')
      if (via) g.log[0].text += ' ' + via
      break
    }
    case 'job': {
      if (g.visit && (!onsite(g, a.place) || !currentArea(g, a.place)?.job)) return fail(g, '请先到对应岗位。')
      const result = doShift(g, a.place, r, a.way)
      if (result.error) return fail(g, result.error)
      note(g, result.text, 'good')
      break
    }
    case 'scout': {
      const site = g.world.sites.find((s) => s.id === a.place)
      if (!site || site.id === 'home' || inCrisis(g)) return
      const area = currentArea(g, site.id)
      if (!area || !onsite(g, site.id) || entryBlock(g, site)) return fail(g, '先进入对应区域。')
      if (surveyed(g, site, area)) return fail(g, '这里已经踩过点了。')
      const cost = scoutCost(g, site, a.way)
      const travel = journeyFor(g, site, a.way)
      const stop = travelBlock(g, travel)
      if (stop) return fail(g, stop)
      if (!spend(g, cost.time, cost.energy)) return
      const visited = (g.survey[site.id] ??= [])
      visited.push(area.key)
      site.scouted = visited.length === areasFor(g, site.id).length
      g.home.contact = true
      note(g, `记住了${site.name} · ${area.title}的近路。该区遇袭率降低 12%，每次出发首轮多搜一件。`, 'good')
      g.log[0].text += ' ' + routeNote(travel)
      break
    }
    case 'search': {
      if (g.home.supplyRuns >= 6) return fail(g, '房间已经彻底翻过了，去附近寻找物资吧。')
      if (g.searched) return fail(g, '今天已经翻找过住所。')
      if (!spend(g, 35, 8)) return
      const loot = rollLoot(g, g.world.sites[0], inCrisis(g) ? 1 : 2, r)
      receive(g, unpack(loot))
      g.searched = true
      g.home.supplyRuns++
      note(g, '在家翻出了' + describeBag(unpack(loot)) + '。', 'good')
      break
    }
    case 'fill':
      if (g.filled || !g.inventory.bucket || inCrisis(g)) return
      if (!spend(g, 25, 4)) return
      g.filled = true
      g.loose.water += 3
      note(g, '趁还没停水，用折叠桶储备了 3 份水。', 'good')
      break
    case 'rest': {
      if (g.rests >= restLimit) return fail(g, '今天已休息两次。')
      if (!spend(g, inCrisis(g) ? 50 : 65, 0)) return
      const gain = restGain(g)
      const before = { ...g.hero }
      applyEffect(g, { energy: gain.stamina, mind: gain.mind, hp: gain.hp })
      g.rests++
      note(g, `短暂休息。体力 +${g.hero.stamina - before.stamina}，精神 +${g.hero.mind - before.mind}。`, 'good')
      break
    }
    case 'use': {
      const item = items[a.item]
      if (a.item === 'antibiotics' || a.item === 'alcohol') {
        const message = treat(g, a.item)
        if (message) note(g, message, 'good')
        else fail(g, '当前没有需要这件物资的感染处置。')
        return
      }
      if ((!g.inventory[a.item] && !g.nutrition.open[a.item]) || !item || !(item.hp || item.mind || item.stamina))
        return
      const eating = item.food || item.water
      const ate = eating ? eatNow(g, a.item) : 0
      // A partial last serving must not grant a second full immediate effect.
      const scale = eating ? ate / Math.min(eating, 1) : 1
      const hp = Math.min(Math.round(itemHealth(g, a.item) * scale), 100 - g.hero.hp)
      const mind = Math.min(Math.round((item.mind || 0) * scale), g.nutrition.maxMind - g.hero.mind)
      const energy = Math.min(Math.round((item.stamina || 0) * scale), g.nutrition.maxStamina - g.hero.stamina)
      if (!hp && !mind && !energy && !eating) return fail(g, '当前状态已满，留着以后用。')
      if (!eating) put(g.inventory, a.item, -1)
      applyEffect(g, { hp, mind, energy })
      const change = [
        ate && (item.food ? '食物' : '饮水') + ' +' + ate + ' 份',
        hp && '健康 +' + hp,
        mind && '精神 +' + mind,
        energy && '体力 +' + energy,
      ]
        .filter(Boolean)
        .join('，')
      note(g, `使用${item.name}。${change}。`, 'good')
      break
    }
    case 'build': {
      const block = buildBlock(g, a.plan)
      if (block) return fail(g, block)
      const plan = projects[a.plan]
      if (!doWork(g, workCost(g, a.plan))) return
      merge(g.inventory, recipe(g, a.plan).need, -1)
      if (plan.guard) {
        changeGuard(g, 0)
        g.structures[a.plan] = 100
      }
      g.built.push(a.plan)
      startEquipment(g, a.plan)
      g.guard += plan.guard
      note(g, '已建成' + plan.name + (plan.guard ? `，防御 +${plan.guard}` : '') + '。', 'good')
      break
    }
    case 'maintain': {
      if (!serviceable(g, a.plan) || integrity(g, a.plan) >= 100) return
      if (!g.inventory.parts) return fail(g, '缺少维修零件')
      if (!doWork(g, workCost(g, 'repair', 'parts'))) return
      put(g.inventory, 'parts', -1)
      g.structures[a.plan] = 100
      note(g, projects[a.plan].name + '已保养，耐久恢复至 100%。', 'good')
      break
    }
    case 'repair': {
      const amount = repairAmounts[a.item]
      if (!g.inventory[a.item] || !amount || g.guard >= maxGuard(g)) return
      if (!doWork(g, workCost(g, 'repair', a.item))) return
      put(g.inventory, a.item, -1)
      const actual = Math.min(amount, maxGuard(g) - g.guard)
      applyEffect(g, { guard: actual })
      note(g, `使用${items[a.item].name}修缮，防御 +${actual}。`, 'good')
      break
    }
    case 'depart': {
      const site = g.world.sites.find((s) => s.id === a.place)
      if (!inCrisis(g) || !site || site.id === 'home' || !site.rooms) return
      const area = currentArea(g, site.id)
      if (!area || !onsite(g, site.id) || entryBlock(g, site)) return fail(g, '先进入对应区域。')
      if (a.weapon && (!g.inventory[a.weapon] || !items[a.weapon].power || !condition(g, a.weapon))) return
      const stop = travelBlock(g, journeyFor(g, site, a.way))
      if (stop) return fail(g, stop)
      g.trip = {
        area: area.key,
        place: a.place,
        route: a.route,
        weapon: a.weapon,
        focus: !!a.focus,
        way: journeyFor(g, site, a.way).way,
        steps: 0,
        ground: {},
        bag: {},
        last: '',
        hurt: false,
        nextRoom: area.title,
      }
      searchRoom(g, r)
      break
    }
    case 'deeper':
      if (g.trip) searchRoom(g, r)
      break
    case 'return':
      returnHome(g)
      break
    case 'ration':
      g.ration = a.ration
      break
  }
}

/** Single authority for player actions, auto-close, event interrupts, and saved randomness.
 * Ticks that do not cross decision boundaries avoid cloning large inventories and maps. */
export function advance(prev: Game, action: Action): Game {
  if (action.type === 'retire' && !prev.end)
    return {
      ...prev,
      end: 'retired',
      cause: '我把这次经历记在了纸上。下一次醒来，还会有五天时间。',
      report: null,
      event: null,
      trip: null,
      battle: null,
      siege: null,
      visit: null,
      awaitingMeal: false,
    }
  if (prev.report) return action.type === 'accept' ? { ...prev, report: null } : prev
  if (prev.end || action.type === 'accept') return prev
  if (prev.battle ? action.type !== 'turn' : action.type === 'turn') return prev
  if (prev.event?.reviewing && !['choice', 'later'].includes(action.type)) return prev
  if (prev.event?.closing && !['choice', 'respond', 'later'].includes(action.type)) return prev
  const dressing = action.type === 'use' && (action.item === 'alcohol' || action.item === 'antibiotics')
  if (prev.awaitingMeal && !dressing && !['choice', 'respond', 'later', 'ration', 'endDay'].includes(action.type))
    return prev
  if (
    prev.visit &&
    ![
      'turn',
      'return',
      'enter',
      'tick',
      'depart',
      'job',
      'scout',
      'checkout',
      'haggle',
      'use',
      'endDay',
      'respond',
      'later',
      'choice',
      'deeper',
      'pack',
      'drop',
    ].includes(action.type)
  )
    return prev
  if (
    prev.visit &&
    (action.type === 'checkout' || action.type === 'haggle') &&
    (action.shop !== prev.visit.place || !currentArea(prev, prev.visit.place)?.counter)
  )
    return prev
  if (
    prev.trip &&
    !['turn', 'tick', 'enter', 'return', 'deeper', 'pack', 'drop', 'respond', 'later', 'choice'].includes(action.type)
  )
    return prev
  if (action.type === 'tick') {
    if (!Number.isFinite(action.seconds) || action.seconds <= 0) return prev
    const real = action.realSeconds ?? action.seconds
    if (!Number.isFinite(real) || real <= 0 || real > action.seconds) return prev
    const elapsed = prev.elapsed + Math.min(real, Math.ceil((prev.seconds * real) / action.seconds))
    const event = prev.event ? { ...prev.event, left: Math.max(0, prev.event.left - action.seconds) } : null
    prev = { ...prev, elapsed, event }
    const seconds = prev.seconds - action.seconds
    if (
      seconds > 0 &&
      (prev.trip || prev.event || seconds > prev.eventAt) &&
      (!prev.infection || prev.infection.left > action.seconds)
    )
      return {
        ...prev,
        seconds,
        infection: prev.infection ? { ...prev.infection, left: prev.infection.left - action.seconds } : null,
      }
  }
  const g = structuredClone(prev),
    r = new Random(g.rng)
  if (action.type === 'respond' || action.type === 'later') {
    if (!g.event) return prev
    g.event.reviewing = action.type === 'respond'
    return g
  }
  if (action.type === 'choice') {
    if (!g.event) return prev
    resolveEvent(g, action.index, r)
  } else doAction(g, action, r)
  if (prev.infection && g.infection && prev.day === g.day && prev.seconds > g.seconds) {
    const message = infectionTick(g, r, prev.seconds - g.seconds)
    if (message) note(g, message, g.end ? 'bad' : 'gold')
  }
  if (!g.end && !g.report && !g.awaitingMeal && !g.battle) {
    if (g.seconds <= 0) {
      returnHome(g)
      g.awaitingMeal = inCrisis(g)
      if (g.event) g.event.closing = true
      else if (g.eventAt >= 0) triggerEvent(g, r, true)
      else if (!g.awaitingMeal) settle(g, r)
    } else if (!g.trip && !g.event && g.seconds <= g.eventAt) triggerEvent(g, r, false)
  }
  syncFresh(g)
  g.rng = r.state
  return g
}
