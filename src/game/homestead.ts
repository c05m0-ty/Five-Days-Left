import { integrity } from './defense'
import { devices, type DeviceId } from './devices'
import { packIds, tenths, entries, items, merge, put, type Inventory, type ItemId, type PlanId } from './items'
import { clamp } from './random'
import { PREP_DAYS, type PlaceId, type Config } from './world'
import type { Game, Tone } from './state'

export type NightLine = (text: string, tone?: Tone) => void
export type Charge = { portable: number; bank: number; hand: number; pack: number; motor: number }
export type Socket = 'low' | 'dc' | 'ac' | 'pump'
export type WorkMode = 'hand' | 'drill' | 'rivet'
export type Haul = 'auto' | 'cart' | 'trike'
export interface HomeState {
  mounted: DeviceId[]
  disabled: DeviceId[]
  charge: Charge
  wear: Partial<Record<ItemId, number>>
  fresh: Partial<Record<ItemId, number[]>>
  raw: number
  clearRaw: number
  source: boolean
  fetched: boolean
  cartridge: number
  watered: boolean
  produce: number
  beds: number[]
  soil: number
  residue: number
  compost: number
  checkedSoil: boolean
  dirty: number
  salvage: number
  drill: number
  rivets: number
  workMode: WorkMode
  sealed: number
  bags: number
  cold: number
  lantern: number
  nightLight: boolean
  alarm: number
  alarmLoud: boolean
  curtain: number
  timer: number
  contact: boolean
  radioUsed: boolean
  intel: Partial<Record<PlaceId, number>>
  navigation: number
  visited: PlaceId[]
  recordings: string[]
  reviewed: boolean
  cleared: boolean
  haul: Haul
  tire: number
  trike: number
  dryMat: boolean
  supplyRuns: number
  outings: number
  garage: boolean
}
export function newHome(): HomeState {
  return {
    mounted: [],
    disabled: [],
    charge: { portable: 0, bank: 0, hand: 0, pack: 0, motor: 0 },
    wear: {},
    fresh: {},
    raw: 0,
    clearRaw: 0,
    source: false,
    fetched: false,
    cartridge: 0,
    watered: false,
    produce: 0,
    beds: [],
    soil: 0,
    residue: 0,
    compost: 0,
    checkedSoil: false,
    dirty: 0,
    salvage: 4,
    drill: 3,
    rivets: 5,
    workMode: 'hand',
    sealed: 0,
    bags: 0,
    cold: 0,
    lantern: 0,
    nightLight: false,
    alarm: 0,
    alarmLoud: false,
    curtain: 0,
    timer: 0,
    contact: false,
    radioUsed: false,
    intel: {},
    navigation: 0,
    visited: [],
    recordings: [],
    reviewed: false,
    cleared: false,
    haul: 'auto',
    tire: 6,
    trike: 0,
    dryMat: true,
    supplyRuns: 0,
    outings: 0,
    garage: false,
  }
}

// Property constraints are a pure function of the address. Outdoor machinery
// requires a yard. City homes may have a terrace, but no private well or parking.
export function property(c: Pick<Config, 'region' | 'seed'>) {
  const rural = c.region === 'rural',
    city = c.region === 'city'
  return {
    spaces: rural ? 24 : city ? 10 : 17,
    well: !city,
    parking: !city,
    roof: !city || c.seed % 3 === 0,
    outdoor: !city || c.seed % 3 === 0,
    engine: !city,
    field: rural,
    maxBeds: rural ? 6 : city ? (c.seed % 3 === 0 ? 3 : 2) : 5,
    source: (rural ? 'farm' : city ? 'park' : 'housing') as PlaceId,
  }
}
export const onSite = (g: Game, id: DeviceId) => g.home.mounted.includes(id)
export const active = (g: Game, id: DeviceId) => onSite(g, id) && !g.home.disabled.includes(id) && condition(g, id) > 0
export const condition = (g: Game, id: ItemId) => g.home.wear[id] ?? 100
export function wear(g: Game, id: ItemId, n: number) {
  g.home.wear[id] = clamp(condition(g, id) - n, 0, 100)
}
export function space(g: Game) {
  const used = g.home.mounted.reduce((s, id) => s + Math.max(0, devices[id].slots), 0)
  const max = property(g.config).spaces + (g.home.garage ? 4 : 0)
  return { used, max, free: max - used }
}
export function installBlock(g: Game, id: DeviceId) {
  const lot = property(g.config)
  if (devices[id].slots < 0) return '无需安装'
  if (onSite(g, id)) return '已安装'
  if (!g.inventory[id]) return '仓库里还没有这件设备'
  if (space(g).free < devices[id].slots) return '空位不足，可先收起其他设备'
  if (['P05', 'T06'].includes(id) && !lot.parking) return '住所没有室外机位或停车位'
  if (['A04', 'A05'].includes(id) && !lot.outdoor) return '需要院落或露台'
  if (id === 'W02' && !lot.roof) return '没有独立屋檐'
  if (id === 'W04' && (!lot.well || !g.home.source)) return '需先在周围找到水井'
  if (id === 'P03' && (!onSite(g, 'P02') || !g.built.includes('solar'))) return '需蓄电池和已建太阳能电站'
  if (id === 'P04' && !onSite(g, 'P02')) return '需安装深循环蓄电池'
  if (id === 'S06' && !g.built.includes('camera')) return '需先搭建监控系统'
  if (id === 'T02' && !g.inventory.bike) return '需要自行车'
  if (id === 'T03' && !onSite(g, 'T02')) return '需要已装好的自行车货架'
  if (['A01', 'A02', 'A03', 'A04', 'A05'].includes(id) && !g.built.includes('garden')) return '先在施工页搭建菜园'
  if (id === 'A03' && !onSite(g, 'A01')) return '需要滴灌软管'
  if (id === 'F06' && !g.built.includes('stove')) return '先搭建简易灶台'
  return ''
}
export function detachBlock(g: Game, id: DeviceId) {
  const linked: Partial<Record<DeviceId, DeviceId[]>> = { P02: ['P03', 'P04'], T02: ['T03'], A01: ['A03'] }
  const next = linked[id]?.find((k) => onSite(g, k))
  if (next) return '先收起' + devices[next].name
  if (id === 'W01' && g.home.raw > rawCapacity(g) - 24) return '请先用掉罐内多出的原水'
  if (id === 'P05' && g.home.charge.motor > 0) return '发电机仍在运行'
  return ''
}

export function energyLeft(g: Game, p = g.home.charge) {
  return (
    (active(g, 'P01') ? p.portable : 0) +
    (active(g, 'P02') ? p.bank : 0) +
    p.hand +
    (g.inventory.powerbank ? p.pack : 0) +
    p.motor
  )
}
// A forecast uses a copy. Rejected operations never partially discharge a battery.
export function drawPower(g: Game, cost: number, socket: Socket, charge: Charge = g.home.charge): Charge | null {
  const next = { ...charge }
  if (g.day < PREP_DAYS || !cost) return next
  const draw = (source: keyof Charge, n = cost) => {
    const used = Math.min(next[source], n)
    next[source] -= used
    cost -= used
  }
  draw('motor')
  if (!cost) return next
  if (socket === 'low') {
    draw('hand')
    if (g.inventory.powerbank) draw('pack')
  }
  if (active(g, 'P01')) draw('portable')
  if (cost && socket !== 'pump' && active(g, 'P02')) {
    if (socket === 'ac') {
      if (!active(g, 'P04')) return null
      cost++
    }
    draw('bank')
  }
  return cost === 0 ? next : null
}
type Load = 'camera' | 'radio' | 'recorder' | 'light' | 'fridge' | 'fan'
export function nightLoads(g: Game, initial = g.home.charge) {
  const list: { name: string; id: Load; cost: number; running: boolean }[] = []
  let charge = { ...initial }
  const load = (id: Load, name: string, cost: number, socket: Socket = 'low') => {
    const result = drawPower(g, cost, socket, charge)
    if (result) charge = result
    list.push({ id, name, cost, running: !!result })
    return !!result
  }
  const camera = integrity(g, 'camera') > 0 && load('camera', '监控', 1)
  const radio = integrity(g, 'radio') > 0 && load('radio', '电台', 1)
  const recorder = camera && active(g, 'S06') && load('recorder', '录像机', 1)
  const light = active(g, 'S03') && load('light', '感应灯', 1)
  const fridge = active(g, 'F01') && load('fridge', '车载冰箱', 2, 'dc')
  const fan = active(g, 'H02') && load('fan', '换气扇', 1)
  const demand = list.reduce((sum, x) => sum + x.cost, 0)
  return { list, demand, charge, camera, radio, recorder, light, fridge, fan }
}

export function powerReadout(g: Game) {
  if (!active(g, 'P06')) return null
  const loads = nightLoads(g)
  if (!loads.list.some((row) => row.running)) return null
  let nights = 0
  let charge = { ...g.home.charge }
  if (g.day >= PREP_DAYS) {
    while (nights < 365) {
      const result = nightLoads(g, charge)
      if (!result.list.every((row) => row.running)) break
      nights++
      charge = { ...result.charge, motor: 0 }
    }
  }
  return { demand: loads.demand, nights, grid: g.day < PREP_DAYS }
}
export function startEquipment(g: Game, plan: PlanId) {
  if (plan === 'filter') g.home.cartridge += 80
  if (plan === 'garden') g.home.beds.push(15)
  if (plan === 'generator') g.home.charge.hand = 3
}
export function nextMorning(g: Game, line: NightLine) {
  const b = g.home
  b.fetched = false
  b.watered = false
  b.checkedSoil = false
  b.radioUsed = false
  b.cleared = false
  b.nightLight = false
  b.reviewed = false
  b.outings = 0
  b.intel = {}
  b.cold = Math.max(0, b.cold - 1)
  if (g.day <= PREP_DAYS && g.inventory.powerbank) b.charge.pack = g.inventory.powerbank * 4
  if (g.day < PREP_DAYS) return
  if (g.built.includes('solar') && (g.structures.solar ?? 100) > 0) {
    let sun = g.weather === 'rain' ? 1 : g.weather === 'fog' ? 2 : 6
    const max = sun
    if (active(g, 'P01')) {
      const n = Math.min(sun, 10 - b.charge.portable)
      b.charge.portable += n
      sun -= n
    }
    if (active(g, 'P02') && active(g, 'P03')) {
      const n = Math.min(sun, 12 - b.charge.bank)
      b.charge.bank += n
      sun -= n
    }
    if (sun < max) line('光伏补电 ' + (max - sun) + ' 格，余电不跨日累计。', 'good')
    else if (!active(g, 'P01') && !active(g, 'P03')) line('太阳能电站还未接入储能设备。', 'gold')
  }
}

export const drinkingCapacity = (g: Game) => 12 + (g.inventory.bucket ? 4 : 0) + (g.built.includes('filter') ? 4 : 0)
export const rawCapacity = (g: Game) =>
  6 +
  (g.built.includes('filter') ? 4 : 0) +
  (active(g, 'W01') ? 24 : 0) +
  // A damaged collector stops adding water. Existing tank space remains.
  (g.built.includes('rain') ? 6 : 0) +
  (g.inventory.bucket ? 4 : 0)
export function irrigationNeed(g: Game, beds = g.home.beds.length) {
  return beds
    ? Math.max(
        1,
        Math.ceil(beds / 2) + (g.weather === 'heat' ? 1 : 0) - (active(g, 'A01') ? 1 : 0) - (active(g, 'A02') ? 1 : 0)
      )
    : 0
}
export function purifyRate(g: Game) {
  return (g.built.includes('filter') ? 4 : 0) + (active(g, 'W06') ? 3 : 0)
}
export function farmPlan(g: Game) {
  const b = g.home,
    rain = g.weather === 'rain'
  const gutter = active(g, 'W02') ? (g.config.region === 'rural' ? 15 : 10) : 0
  const rainIn = rain
    ? Math.min(
        rawCapacity(g) - b.raw,
        Math.max(gutter, g.built.includes('rain') && (g.structures.rain ?? 100) > 0 ? 6 : 0)
      )
    : 0
  let raw = b.raw + Math.max(0, rainIn)
  const sanitation = active(g, 'H03') && b.dirty < 4
  const wash = !sanitation && raw >= 1 ? 1 : 0
  raw -= wash
  const cost = irrigationNeed(g)
  const auto = !!(cost && !rain && !b.watered && active(g, 'A03') && active(g, 'A01') && b.timer > 0 && raw >= cost)
  if (auto) raw -= cost
  const growing = (g.structures.garden ?? 100) > 0 && b.beds.length > 0 && (b.watered || auto || rain)
  const damaged = (g.weather === 'heat' || (rain && g.day % 3 === 1)) && !active(g, 'A04')
  const harvest = growing
    ? Math.max(1, b.beds.length + 1 + (b.compost > 0 ? 1 : 0) - (damaged ? 1 : 0) - (b.soil >= 7 ? 1 : 0))
    : 0
  // Sedimentation from the previous night reduces cartridge wear, never the raw-water cost.
  const settled = Math.min(raw, b.clearRaw)
  const water = Math.min(raw, purifyRate(g), b.cartridge + Math.min(Math.floor(settled / 2), b.cartridge))
  const wearCost = water - Math.floor(Math.min(settled, water) / 2)
  raw -= water
  return { food: harvest, water, raw, rainIn: Math.max(0, rainIn), wash, sanitation, auto, cost, growing, wearCost }
}

export const shelfLife = (id: ItemId) => items[id].shelf || 0
export function receive(g: Game, goods: Inventory) {
  merge(g.inventory, goods)
  if (goods.powerbank) g.home.charge.pack += goods.powerbank * (g.day < PREP_DAYS ? 4 : 2)
  for (const [id, n] of entries(goods)) {
    const life = shelfLife(id)
    if (life) (g.home.fresh[id] ??= []).push(...Array.from({ length: n }, () => life))
  }
}
export function spoil(g: Game, chilled: boolean, line: NightLine) {
  const b = g.home
  for (const id of Object.keys(g.nutrition.open) as ItemId[]) {
    const a = g.nutrition.open[id]!
    if (!chilled || g.day % 2 === 0) a.days--
    if (a.days <= 0) {
      line('开封的' + items[id].name + '变质，丢弃 ' + a.amount + ' 份。', 'bad')
      delete g.nutrition.open[id]
    }
  }
  for (const id of Object.keys(g.home.fresh) as ItemId[]) {
    const count = g.inventory[id] || 0
    const ages = b.fresh[id] || []
    // The oldest packages are always opened first.
    if (ages.length > count) ages.splice(0, ages.length - count)
    while (ages.length < count) ages.push(shelfLife(id))
    const decrease = shelfLife(id) > 30 ? 1 : chilled ? (g.day % 3 === 0 ? 1 : 0) : g.weather === 'heat' ? 2 : 1
    const remaining = ages.map((n) => n - decrease).filter((n) => n > 0)
    const lost = count - remaining.length
    if (lost) {
      put(g.inventory, id, -lost)
      line(items[id].name + '变质，丢弃 ' + lost + ' 件。', 'bad')
    }
    if (remaining.length) b.fresh[id] = remaining
    else delete b.fresh[id]
  }
  if (!chilled && g.loose.food > 0 && (g.day % 4 === 0 || g.loose.food > 12)) {
    g.loose.food = tenths(Math.max(0, g.loose.food - 1))
    b.produce = Math.min(b.produce, g.loose.food)
    line('部分未封存的散装食物变质。', 'gold')
  }
}

// This commits the exact preview after the meal and defence have been evaluated.
export function settleHome(
  g: Game,
  plan: ReturnType<typeof farmPlan>,
  load: ReturnType<typeof nightLoads>,
  line: NightLine
) {
  const b = g.home
  b.raw = plan.raw
  b.clearRaw = active(g, 'W03') ? plan.raw : 0
  b.cartridge -= plan.wearCost
  if (plan.rainIn) line('屋檐收集 ' + plan.rainIn + ' 份原水。', 'good')
  if (plan.auto) {
    b.timer--
    wear(g, 'A01', 5)
  }
  if (plan.sanitation) b.dirty++
  if (plan.growing) {
    const old = b.beds.length
    b.beds = b.beds.map((n) => n - 1).filter((n) => n > 0)
    if (b.beds.length !== old) line('有种植位收完最后一茬，需补种。', 'gold')
    b.soil = Math.min(10, b.soil + 1)
    if (active(g, 'A05')) b.residue = Math.min(12, b.residue + 1)
  }
  if (b.compost > 0) b.compost--
  if (active(g, 'A05') && b.residue >= 4 && b.compost === 0) {
    b.residue -= 4
    b.compost = 4
    b.soil = 0
    line('堆肥熟成，接下来 4 天增产。', 'good')
  }
  if (g.weather === 'rain' && plan.rainIn && active(g, 'W02')) wear(g, 'W02', 10)
  if (g.weather === 'rain' && active(g, 'A04')) wear(g, 'A04', 6)
  if (b.alarm > 0 && active(g, 'S02')) b.alarm--
  if (b.navigation > 0) b.navigation--
  if (g.built.includes('curtains') && g.noise) wear(g, 'cloth', 3)
  if (g.built.includes('bed') && g.weather === 'rain') wear(g, 'blanket', 5)
  if (load.fridge) wear(g, 'F01', 2)
  const bag = g.gear.bag === undefined ? packIds.filter((id) => g.inventory[id] && condition(g, id)).at(-1) : g.gear.bag
  if (g.weather === 'rain' && g.home.outings && !active(g, 'T03') && bag) wear(g, bag, 10)
  if (load.recorder && b.outings) {
    b.recordings.unshift(
      '第 ' +
        (g.day - PREP_DAYS + 1) +
        ' 天 · ' +
        (load.light ? '画面清楚，' : '夜色中，') +
        (g.noise >= 5 ? '有人影跟到了门外。' : '巷口没有异常。')
    )
    b.recordings.length = Math.min(5, b.recordings.length)
  }
  if (load.list.length) {
    const failed = load.list.filter((x) => !x.running).map((x) => x.name)
    line(
      '夜间耗电 ' +
        (energyLeft(g) - energyLeft(g, load.charge)) +
        ' 格。' +
        (failed.length ? '断电停机　' + failed.join('、') : ''),
      failed.length ? 'gold' : 'info'
    )
  }
  b.charge = { ...load.charge, motor: 0 }
  spoil(g, load.fridge || b.cold > 0, line)
  for (const [key, value] of Object.entries(b.wear))
    if (value === 0 && onSite(g, key as DeviceId)) line(items[key as ItemId].name + '待维护。', 'gold')
}

export function livingConditions(g: Game, plan = farmPlan(g), load = nightLoads(g)) {
  const b = g.home
  const heat = g.weather === 'heat'
  const sanitation = plan.sanitation || plan.wash > 0
  const lightLeak = (b.nightLight ? 3 : 0) + (load.light ? 2 : 0)
  const noise =
    Math.max(0, lightLeak - b.curtain * 2) + (load.fan ? 1 : 0) + (active(g, 'S02') && b.alarm && b.alarmLoud ? 3 : 0)
  const mind =
    (b.nightLight ? 4 : 0) + (load.fan ? (heat ? 3 : 1) : heat ? -3 : 0) - (sanitation ? 0 : 2) - (b.dirty >= 4 ? 2 : 0)
  const warmth =
    g.weather === 'rain' &&
    !(g.inventory.blanket || (g.built.includes('bed') && condition(g, 'blanket') > 0)) &&
    !(active(g, 'H04') && b.dryMat)
      ? 8
      : 0
  return { noise, mind, warmth }
}
