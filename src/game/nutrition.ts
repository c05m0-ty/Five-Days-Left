import { items, units, put, entries, tenths, type ItemId } from './items'
import { farmPlan, livingConditions, shelfLife } from './homestead'
import { PREP_DAYS, WATER_RATION } from './world'
import type { Game, Ration } from './state'

export type Course = ItemId | 'looseFood' | 'looseWater' | 'sealed'
export type Selection = Partial<Record<Course, number>>
export type Opened = { amount: number; days: number }
type BonusTotal = { stamina: number; mind: number; hp: number }
export type Nutrition = {
  open: Partial<Record<ItemId, Opened>>
  today: { food: number; water: number; thirst: number; bonus: BonusTotal }
  maxStamina: number
  maxMind: number
  bonus: BonusTotal
}
const zero = () => ({ stamina: 0, hp: 0, mind: 0 })
export const newNutrition = (): Nutrition => ({
  open: {},
  today: { food: 0, water: 0, thirst: 0, bonus: zero() },
  maxStamina: 100,
  maxMind: 100,
  bonus: zero(),
})

export function supply(g: Game, kind: 'food' | 'water') {
  const open = (Object.keys(g.nutrition.open) as ItemId[]).reduce(
    (n, k) => n + (items[k][kind] ? g.nutrition.open[k]!.amount : 0),
    0
  )
  return tenths(units(g.inventory, kind) + g.loose[kind] + open + (kind === 'food' ? g.home.sealed : 0))
}
export function rationNeed(g: Game, ration = g.ration) {
  const n = Math.max(1, g.day - PREP_DAYS + 1)
  const base = g.hero.food - (g.hero.perk === 'chef' && n % 2 === 0 ? 1 : 0)
  return {
    food: ration === 'save' ? Math.ceil(base / 2) : base + Number(ration === 'feast'),
    water: WATER_RATION + Number(g.weather === 'heat' && g.day >= PREP_DAYS) - Number(ration === 'save'),
  }
}
export function bestBefore(g: Game, k: ItemId) {
  const n = g.inventory[k] || 0,
    ages = g.home.fresh[k] || []
  return g.nutrition.open[k]?.days || ages[Math.max(0, ages.length - n)] || shelfLife(k)
}
export type Serving = {
  id: Course
  name: string
  kind: 'food' | 'water'
  amount: number
  life: number
  open: number
  item?: ItemId
}
export function portions(g: Game, gain = { food: 0, water: 0 }) {
  const rows: Serving[] = []
  const basic = (id: Course, name: string, kind: 'food' | 'water', n: number, life = 0) => {
    if (n > 0) rows.push({ id, name, kind, amount: tenths(n), life, open: 0 })
  }
  basic('looseFood', '散粮与收成', 'food', g.loose.food + gain.food)
  basic('looseWater', '散装净水', 'water', g.loose.water + gain.water)
  const keys = new Set([...Object.keys(g.nutrition.open), ...Object.keys(g.inventory)] as ItemId[])
  const stock: Serving[] = []
  for (const id of keys) {
    const item = items[id],
      amount = item.food || item.water
    if (!amount) continue
    const open = g.nutrition.open[id]?.amount || 0
    const total = tenths(amount * (g.inventory[id] || 0) + open)
    if (total > 0)
      stock.push({
        id,
        item: id,
        name: item.name,
        kind: item.food ? 'food' : 'water',
        amount: total,
        open,
        life: bestBefore(g, id),
      })
  }
  rows.push(...stock.sort((a, b) => a.life - b.life || b.open - a.open || a.amount - b.amount))
  basic('sealed', '密封口粮', 'food', g.home.sealed)
  return rows
}
function takeOut(g: Game, id: ItemId, amount: number) {
  const item = items[id],
    size = item.food || item.water
  if (!size) return
  let need = tenths(amount)
  const opened = g.nutrition.open[id]
  if (opened) {
    const use = Math.min(need, opened.amount)
    opened.amount = tenths(opened.amount - use)
    if (!opened.amount) delete g.nutrition.open[id]
    need = tenths(need - use)
  }
  if (!need) return
  const n = Math.min(g.inventory[id] || 0, Math.ceil(Math.round(need * 10) / Math.round(size * 10)))
  const life = g.home.fresh[id] || []
  if (life.length > (g.inventory[id] || 0)) life.splice(0, life.length - (g.inventory[id] || 0))
  const age = life[n - 1] || item.shelf || 1
  life.splice(0, n)
  put(g.inventory, id, -n)
  const left = tenths(n * size - need)
  if (left > 0)
    g.nutrition.open[id] = { amount: left, days: Math.min(age, item.shelf! > 120 && item.cat === 'food' ? 7 : 2) }
}
function addBonus(benefits: BonusTotal, k: ItemId, n: number) {
  const b = items[k].bonus
  if (b) benefits[b.attribute] += b.points * n
}
export function eatNow(g: Game, k: ItemId) {
  const item = items[k],
    kind = item.food ? 'food' : 'water'
  const size = item[kind] || 0
  const available = (g.inventory[k] || 0) * size + (g.nutrition.open[k]?.amount || 0)
  const n = tenths(Math.min(size, 1, available))
  if (!n) return 0
  takeOut(g, k, n)
  const today = g.nutrition.today
  today[kind] = tenths(today[kind] + n)
  if (item.thirst) today.thirst += item.thirst * n
  addBonus(today.bonus, k, n)
  return n
}
const ceilTenths = (x: number) => Math.ceil(x * 10 - 1e-8) / 10
export function mealPlan(g: Game, ration: Ration = g.ration, chosen?: Selection) {
  const { food, water } = farmPlan(g),
    gain = { food, water }
  const need = rationNeed(g, ration),
    normal = rationNeed(g, 'full')
  const rows = portions(g, gain)
  const selected: Selection = {}
  const { today } = g.nutrition
  const totals = { food: today.food, water: today.water }
  let thirst = today.thirst
  const bonus = { ...today.bonus }
  // Resolve thirst before allocating drinks. The reducer validates amounts again using live inventory.
  for (const kind of ['food', 'water'] as const) {
    if (kind === 'water') need.water = tenths(need.water + ceilTenths(thirst))
    for (const row of rows) {
      if (row.kind !== kind) continue
      const wanted = chosen ? (chosen[row.id] ?? 0) : need[kind] - totals[kind]
      const qty = Number.isFinite(wanted)
        ? tenths(Math.max(0, Math.min(row.amount, wanted, need[kind] - totals[kind])))
        : 0
      if (!qty) continue
      selected[row.id] = qty
      totals[kind] = tenths(totals[kind] + qty)
      if (row.item) {
        addBonus(bonus, row.item, qty)
        thirst += qty * (items[row.item].thirst || 0)
      }
    }
  }
  for (const k of ['stamina', 'mind', 'hp'] as const) bonus[k] = Math.round(bonus[k])
  const missingFood = tenths(Math.max(0, need.food - totals.food)),
    missingWater = tenths(Math.max(0, need.water - totals.water))
  const short = Math.max(0, normal.food - totals.food)
  const maxStamina = 100 - Math.ceil((40 * short) / normal.food - 1e-8)
  const maxMind = 100 - Math.ceil((30 * short) / normal.food - 1e-8)
  const full = !missingFood && !missingWater
  const stove = g.built.includes('stove') && (g.structures.stove ?? 100) > 0 && full && ration !== 'save' ? 4 : 0
  const hp =
    stove +
    (ration === 'save' ? -4 : !full ? 0 : ration === 'feast' ? 9 : 3) -
    Math.round(missingFood * 7 + missingWater * 12)
  const mind =
    stove +
    (ration === 'save' ? -6 : !full ? 0 : ration === 'feast' ? 12 : 2) -
    Math.round(missingFood * 4 + missingWater * 6) +
    livingConditions(g).mind
  return {
    need,
    gain,
    hp,
    mind,
    missingFood,
    missingWater,
    rows,
    selected,
    totals,
    maxStamina,
    maxMind,
    bonus,
    thirst: ceilTenths(thirst),
  }
}
export function eatDinner(g: Game, meal: ReturnType<typeof mealPlan>) {
  for (const row of meal.rows) {
    const n = meal.selected[row.id]
    if (!n) continue
    if (row.item) takeOut(g, row.item, n)
    else if (row.id === 'sealed') g.home.sealed = tenths(g.home.sealed - n)
    else g.loose[row.kind] = tenths(g.loose[row.kind] - n)
  }
  g.nutrition.maxMind = meal.maxMind
  g.nutrition.maxStamina = meal.maxStamina
  g.nutrition.bonus = meal.bonus
  g.hero.stamina = Math.min(g.hero.stamina, meal.maxStamina)
  g.hero.mind = Math.min(g.hero.mind, meal.maxMind)
}
// Operations/events may also remove unopened packages. Discard oldest timestamps in the same step.
export function syncFresh(g: Game) {
  for (const [id, n] of entries(g.inventory)) {
    const d = shelfLife(id)
    if (!d) continue
    const a = (g.home.fresh[id] ??= [])
    while (a.length < n) a.push(d)
  }
  for (const k of Object.keys(g.home.fresh) as ItemId[]) {
    const ages = g.home.fresh[k]!
    if (!g.inventory[k]) delete g.home.fresh[k]
    else if (ages.length > g.inventory[k]!) ages.splice(0, ages.length - g.inventory[k]!)
  }
}
