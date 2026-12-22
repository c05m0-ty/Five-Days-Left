import type { Battle, Infection, Command, Loadout } from './combat'
import type { farmPlan, nightLoads } from './homestead'
import type { mealPlan } from './nutrition'
import type { Nutrition, Selection } from './nutrition'
import type { Shift } from './jobs'
import type { ChangeLog, Vitals } from './calendar'
import type { Upgrades } from './growth'
import type { Campaign } from './campaign'
import type { HomeState } from './homestead'
import type { Inventory, ItemId, PlanId } from './items'
import type { Way } from './navigation'
import type { Config, Hero, PlaceId, Weather, World } from './world'

export type Shop = 'market' | 'hardware' | 'hospital' | 'online'
export const shopIds: Shop[] = ['market', 'hardware', 'hospital', 'online']
export type Offer = { id: ItemId; price: number; count: number; wait: number; sale: boolean }
export type Store = { offers: Offer[]; discount: number; haggled: boolean }
export type Parcel = { arrival: number; goods: Inventory; paid: number }
export type Ration = 'full' | 'save' | 'feast'
export type Route = 'sneak' | 'rush' | 'deep'
export type Visit = { place: PlaceId; way: Way; area: string | null; carried?: Inventory }
export type Trip = {
  area?: string
  place: PlaceId
  weapon: ItemId | null
  route: Route
  focus?: boolean
  bag: Inventory
  way: Way
  ground: Inventory
  steps: number
  last: string
  hurt: boolean
  nextRoom: string
}
export type Tone = 'good' | 'bad' | 'info' | 'gold'
export type Log = { day: number; text: string; tone: Tone }
export type NightReport = {
  changes: ChangeLog | null
  day: number
  lines: { text: string; tone: Tone }[]
  title: string
  summary: string
  outbreak: boolean
}
export type Interrupt = { reviewing?: boolean; id: string; left: number; limit: number; closing: boolean }
export type RunStats = {
  spent: number
  saved: number
  lost: number
  explored: number
  gathered: number
  events: number
  blocked: number
  nights: number
}
export type Dusk = {
  report: NightReport
  meal: Pick<ReturnType<typeof mealPlan>, 'need' | 'gain'>
  household: ReturnType<typeof farmPlan>
  loads: ReturnType<typeof nightLoads>
}
export interface Game {
  battle: Battle | null
  siege: Dusk | null
  infection: Infection | null
  wounds: number
  gear: Loadout
  visit: Visit | null
  survey: Partial<Record<PlaceId, string[]>>
  nutrition: Nutrition
  awaitingMeal: boolean
  dinner?: Selection
  structures: Partial<Record<PlanId, number>>
  jobs: Shift[]
  dayStart: Vitals
  runId: string
  elapsed: number
  upgrades: Upgrades
  home: HomeState
  pool: ItemId[]
  campaign: Campaign
  config: Config
  world: World
  hero: Hero
  rng: number
  day: number
  seconds: number
  weather: Weather
  money: number
  inventory: Inventory
  loose: { food: number; water: number }
  guard: number
  noise: number
  built: PlanId[]
  orders: Parcel[]
  shops: Record<Shop, Store>
  ration: Ration
  favor: Inventory
  searched: boolean
  rests: number
  filled: boolean
  eventAt: number
  eventsSeen: string[]
  event: Interrupt | null
  trip: Trip | null
  report: NightReport | null
  end: 'won' | 'lost' | 'retired' | null
  cause: string
  log: Log[]
  notice: { id: number; text: string; tone: Tone } | null
  stats: RunStats
}
export type Action =
  | { type: 'turn'; command: Command }
  | { type: 'replaceGear'; item: ItemId }
  | { type: 'equip'; slot: keyof Loadout; item: ItemId | null }
  | { type: 'arrive'; place: PlaceId; way?: Way }
  | { type: 'enter'; area: string | null }
  | { type: 'tick'; seconds: number; realSeconds?: number }
  | { type: 'endDay' | 'planDinner'; meal?: Selection }
  | { type: 'retire' }
  | { type: 'checkout'; shop: Shop; cart: Inventory; way?: Way; freight?: boolean }
  | { type: 'haggle'; shop: Shop; bold: boolean }
  | { type: 'scout' | 'job'; place: PlaceId; way?: Way }
  | { type: 'complete' | 'search' | 'fill' | 'rest' | 'respond' | 'later' | 'accept' | 'return' | 'deeper' }
  | { type: 'pack' | 'drop'; item: ItemId }
  | { type: 'operate'; code: string }
  | { type: 'build' | 'maintain'; plan: PlanId }
  | { type: 'repair'; item: ItemId }
  | { type: 'use'; item: ItemId }
  | { type: 'ration'; ration: Ration }
  | { type: 'depart'; place: PlaceId; weapon: ItemId | null; route: Route; focus?: boolean; way?: Way }
  | { type: 'choice'; index: number }
