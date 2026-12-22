import { entries, items, put, projects, type Inventory, type ItemId, type PlanId } from './items'
import { supplyPool, starterBag } from './pool'
import { generateHero, startingCash, type Config, type Region } from './world'
import type { Game } from './state'

export type Tree = 'common' | Region
export const districts = ['rural', 'suburb', 'city'] as const
export const skillKeys = ['pantry', 'kit', 'door', 'garage', 'garden', 'alarm'] as const
export type Talent = (typeof skillKeys)[number]
export type Branch = Record<Talent, number>
export type Upgrades = { cash: number; home: Branch }
export type Skill = 'cash' | Talent
type Requirements = Partial<Record<Talent, number>>
export type Node = {
  title: string
  detail: string
  costs: number[]
  tier: number
  requires: Requirements
  regions?: Region[]
}
export const nodes: Record<Skill, Node> = {
  cash: { title: '应急存款', tier: 1, costs: [1, 2, 3, 4], requires: {}, detail: '每级使三个地区的开局资金提高 25%。' },
  pantry: {
    title: '粮水储备',
    tier: 1,
    costs: [1, 3, 6, 10],
    requires: {},
    detail: '每级增加 25% 的起始食物和饮料件数。',
  },
  kit: {
    title: '家庭备品',
    tier: 1,
    costs: [1, 5],
    requires: {},
    detail: '每级增加 50% 的起始建材、药品和可消耗日用品。',
  },
  door: {
    title: '防盗门',
    tier: 2,
    costs: [5],
    requires: { kit: 1 },
    detail: '开局已装防盗门。当前防御和上限各增加 30，夜间减伤 2。',
  },
  garage: {
    title: '车库',
    tier: 2,
    costs: [4],
    requires: { pantry: 1 },
    regions: ['rural', 'suburb'],
    detail: '增加 4 格设备空间，可以在家检修自行车和打气。',
  },
  garden: {
    title: '菜园',
    tier: 3,
    costs: [7],
    requires: { pantry: 2, garage: 1 },
    regions: ['rural'],
    detail: '自带 1 块已播种菜地。灾后浇水即可收获，最多收 15 茬。',
  },
  alarm: {
    title: '摄像头报警系统',
    tier: 3,
    costs: [8],
    requires: { door: 1, kit: 2 },
    regions: ['suburb', 'city'],
    detail: '预装监控和预警铃。提前 8 分钟预警，停电后监控需另备电源。',
  },
}
export const emptyBranch = (): Branch => ({ pantry: 0, kit: 0, door: 0, garage: 0, garden: 0, alarm: 0 })
export interface Receipt {
  id: string
  region: Region
  outcome: NonNullable<Game['end']>
  gems: number
  shards: number
  elapsed: number
  nights: number
}
export interface Profile {
  gems: number
  shards: number
  cash: number
  regions: Record<Region, Branch>
  claimed: string[]
  wins: number
  best: Record<Region, number>
  last: Receipt | null
}
export const freshProfile = (): Profile => ({
  gems: 0,
  shards: 0,
  cash: 0,
  regions: { rural: emptyBranch(), suburb: emptyBranch(), city: emptyBranch() },
  claimed: [],
  wins: 0,
  best: { rural: 0, suburb: 0, city: 0 },
  last: null,
})
export const allowed = (tree: Tree, k: Skill) =>
  tree === 'common' ? k === 'cash' : k !== 'cash' && (!nodes[k].regions || nodes[k].regions!.includes(tree))
export const owned = (p: Profile, tree: Tree, k: Skill) =>
  tree === 'common' || k === 'cash' ? p.cash : p.regions[tree][k]
export function nextSkill(p: Profile, tree: Tree, k: Skill) {
  const node = nodes[k]
  const level = owned(p, tree, k)
  const cost = node.costs[level] ?? 0
  const unmet = Object.entries(node.requires)
    .filter(([id, n]) => tree === 'common' || p.regions[tree][id as Talent] < n)
    .map(([id, n]) => nodes[id as Talent].title + ' ' + n + ' 级')
  const wallet = tree === 'common' ? 'gems' : 'shards'
  const reason = !allowed(tree, k)
    ? '该地区不适用'
    : !cost
      ? '已满级'
      : unmet.length
        ? '需' + unmet.join('、')
        : p[wallet] < cost
          ? '还差 ' + (cost - p[wallet]) + (wallet === 'gems' ? ' 颗宝石' : ' 枚碎片')
          : ''
  return { level, cost, reason, unmet, wallet }
}
export function purchase(p: Profile, tree: Tree, k: Skill): Profile {
  const { cost, reason, wallet } = nextSkill(p, tree, k)
  if (reason) return p
  const next = structuredClone(p)
  if (tree === 'common' || k === 'cash') next.cash++
  else next.regions[tree][k]++
  if (wallet === 'gems') next.gems -= cost
  else next.shards -= cost
  return next
}
export function snapshot(p: Profile, region: Region): Upgrades {
  return { cash: p.cash, home: { ...p.regions[region] } }
}
const stackable = (id: ItemId) =>
  items[id].cat !== 'arms' && (items[id].cat !== 'tool' ? id !== 'pillow' : id === 'battery')
// Allocate whole units across each category together. Distribute fractional
// bonuses in a stable order so a higher level can never remove an item.
export function boost(bag: Inventory, tree: Branch) {
  const out = { ...bag }
  const buckets: [ItemId[], ItemId[]] = [[], []]
  for (const [id, count] of entries(bag)) {
    if (!stackable(id)) continue
    const target = buckets[items[id].food || items[id].water ? 0 : 1]
    for (let i = 0; i < count; i++) target.push(id)
  }
  for (let i = 0; i < 2; i++) {
    const keys = buckets[i],
      multiplier = i === 0 ? tree.pantry / 4 : tree.kit / 2
    const unique = [...new Set(keys)]
    const inOrder = unique.concat(keys.filter((k, j) => keys.indexOf(k) !== j))
    for (const id of inOrder.slice(0, Math.round(keys.length * multiplier))) put(out, id)
  }
  return out
}
export function startingKit(c: Config, upgrades: Upgrades) {
  const hero = generateHero(c.heroSeed)
  const pool = supplyPool(c)
  const base = starterBag(c, hero, pool)
  const b = upgrades.home
  const built: PlanId[] = []
  if (b.door) built.push('door')
  if (b.garden && c.region === 'rural') built.push('garden')
  if (b.alarm && c.region !== 'rural') built.push('camera', 'bell')
  const garage = !!b.garage && c.region !== 'city'
  const guard = 24 + built.reduce((n, id) => n + projects[id].guard, 0)
  const money = Math.round(startingCash(c) * (1 + upgrades.cash / 4))
  return { hero, pool, base, inventory: boost(base, b), money, built, garage, guard }
}
export const runId = () =>
  globalThis.crypto?.randomUUID?.() || [Date.now(), Math.random().toString(36).slice(2)].join('-')
export const shardSeconds = 60
export const playTime = (seconds: number) => Math.floor(seconds / 60) + ' 分 ' + Math.floor(seconds % 60) + ' 秒'
export function rewards(g: Game) {
  const gems =
    g.end === 'won' ? { easy: 1, normal: 2, hard: 3 }[g.config.difficulty] + Number(g.campaign.ending === 'century') : 0
  return { gems, shards: Math.floor(g.elapsed / shardSeconds) }
}
export function settleProfile(p: Profile, g: Game): Profile {
  if (!g.end || p.claimed.includes(g.runId)) return p
  const { gems, shards } = rewards(g)
  const region = g.config.region
  return {
    ...p,
    gems: p.gems + gems,
    shards: p.shards + shards,
    claimed: [...p.claimed, g.runId],
    wins: p.wins + Number(g.end === 'won'),
    best: { ...p.best, [region]: Math.max(g.stats.nights, p.best[region]) },
    last: { id: g.runId, region, outcome: g.end, gems, shards, elapsed: g.elapsed, nights: g.stats.nights },
  }
}
