import { deviceIds, devices, families, isDevice } from './devices'
import { clueIds, allItems, categories, items, planIds, projects, type Category, type ItemId } from './items'
import { scenes } from './events'

/** Taxonomy and full-text search are independent of stock, prices and game state.
 * A new item needs exactly one subcategory. Usage labels are derived from real effects. */
type Group = { category: Category; sub: string; members: ItemId[] }
export const groups: Group[] = [
  ...families.map((sub) => ({
    category: 'tool' as const,
    sub,
    members: deviceIds.filter((id) => devices[id].group === sub),
  })),

  { category: 'armor', sub: '衣物与护甲', members: allItems.filter((id) => !!items[id].armor) },
  { category: 'pack', sub: '随身收纳', members: allItems.filter((id) => !!items[id].slots) },
  { category: 'med', sub: '感染处置', members: ['antibiotics', 'alcohol'] },
  {
    category: 'food',
    sub: '面点与速食',
    members: ['flour', 'bun', 'vermicelli', 'corn', 'porridge', 'crackers', 'selfRice'],
  },
  { category: 'food', sub: '蛋奶与副食', members: ['egg', 'ham', 'tofu', 'tuna', 'lunchMeat', 'pickle'] },
  { category: 'food', sub: '果品与干货', members: ['peanut', 'raisins', 'banana', 'pear', 'orange', 'peach'] },
  { category: 'water', sub: '乳饮与豆奶', members: ['milk', 'soy', 'yogurt', 'cocoa', 'freshMilk'] },
  {
    category: 'water',
    sub: '果汁与茶饮',
    members: ['appleJuice', 'orangeJuice', 'herbal', 'blackTea', 'tea', 'sourPlum', 'coconut'],
  },
  {
    category: 'material',
    sub: '紧固与安装',
    members: ['screws', 'hinge', 'latch', 'angle', 'bracket', 'cable', 'elbow'],
  },
  { category: 'material', sub: '土建与防护', members: ['cement', 'sealant', 'foam', 'mesh', 'sandbag', 'timber'] },
  {
    category: 'life',
    sub: '清洁护理',
    members: ['soap', 'towel', 'tissue', 'toothpaste', 'wetWipes', 'shampoo', 'dishSoap', 'eyeMask', 'heatPack'],
  },
  { category: 'med', sub: '剧情物资', members: clueIds },
  { category: 'life', sub: '家用耗材', members: ['fuel', 'liners'] },
  { category: 'material', sub: '机械维修', members: ['parts'] },
  { category: 'food', sub: '主食与谷物', members: ['rice', 'grain', 'cereal', 'noodles', 'bread', 'potato'] },
  { category: 'food', sub: '罐头与肉食', members: ['beef', 'fish', 'beans', 'jerky'] },
  { category: 'food', sub: '零食与果蔬', members: ['nuts', 'chocolate', 'apple'] },
  { category: 'food', sub: '应急口粮', members: ['cookies', 'biscuit'] },
  { category: 'water', sub: '储备水', members: ['bottle', 'jug', 'carton', 'pouch', 'spring'] },
  { category: 'water', sub: '饮料', members: ['cola', 'coffeeCan', 'sparkling', 'soda', 'sport'] },
  { category: 'med', sub: '外伤护理', members: ['plaster', 'bandage', 'iodine', 'patch'] },
  { category: 'med', sub: '医疗包', members: ['aid', 'medicine'] },
  { category: 'med', sub: '营养补给', members: ['vitamin', 'glucose'] },
  {
    category: 'arms',
    sub: '近战武器',
    members: ['pan', 'bat', 'crowbar', 'wrench', 'shovel', 'axe', 'chainsaw', 'racket', 'baton', 'mallet'],
  },
  { category: 'arms', sub: '远程武器', members: ['bow'] },
  { category: 'arms', sub: '个人护具', members: ['helmet', 'shield'] },
  { category: 'material', sub: '结构材料', members: ['wood', 'iron', 'brick', 'wire'] },
  { category: 'material', sub: '施工辅料', members: ['nails', 'tape', 'rope', 'cloth', 'pipe'] },
  { category: 'tool', sub: '供电设备', members: ['generator', 'powerbank', 'battery', 'solar'] },
  { category: 'tool', sub: '安防与通讯', members: ['camera', 'drone', 'radio', 'led'] },
  { category: 'tool', sub: '水与烹饪', members: ['bucket', 'filter', 'stove'] },
  { category: 'tool', sub: '出行与工具', members: ['bike', 'hammer'] },
  { category: 'life', sub: '寝具', members: ['pillow', 'blanket'] },
  {
    category: 'life',
    sub: '休闲用品',
    members: ['book', 'magazine', 'journal', 'puzzle', 'cards', 'headphones', 'coffee', 'candles'],
  },
  { category: 'life', sub: '园艺与家用', members: ['seeds', 'bell'] },
]

const extras: Partial<Record<ItemId, string[]>> = {
  antibiotics: ['感染处置', '探索获取'],
  alcohol: ['感染处置'],
  helmet: ['自动装备', '减伤'],
  shield: ['自动装备', '减伤'],

  bike: ['自动装备', '省时'],
  hammer: ['自动装备', '省时'],
  pillow: ['休息', '恢复精神'],
  wood: ['修缮'],
  tape: ['修缮'],
  iron: ['修缮'],
  brick: ['修缮'],
  seeds: ['自产食物'],
  camera: ['预警'],
  led: ['照明', '自动装备', '侦察'],
  drone: ['自动装备', '侦察'],
  bucket: ['蓄水', '产水'],
  filter: ['产水'],
  bell: ['预警'],
  cloth: ['降噪'],
  radio: ['空投'],
  powerbank: ['自动装备', '供电'],
  solar: ['供电'],
  generator: ['供电'],
}

export interface SearchRow<K extends string = string> {
  id: K
  cat: Category
  sub: string
  tags: string[]
  search: string
}
export interface Filter {
  query: string
  cat: Category | ''
  sub: string
  tag: string
}
export const cleanFilter: Filter = { query: '', cat: '', sub: '', tag: '' }

export function buildIndex() {
  const membership = new Map<ItemId, Group>()
  for (const g of groups)
    for (const id of g.members) {
      if (membership.has(id)) throw new Error('重复归类 ' + id)
      if (!items[id] || items[id].cat !== g.category) throw new Error('物品分类不符 ' + id)
      membership.set(id, g)
    }
  return allItems.map<SearchRow<ItemId>>((id) => {
    const item = items[id],
      group = membership.get(id)
    if (!group) throw new Error('未归类的物品 ' + id)
    const tags = new Set(extras[id] || [])
    if (isDevice(id)) {
      const d = devices[id]
      tags.add(d.slots >= 0 ? '安装使用' : '随身工具')
      if (d.load) tags.add('大件')
      if (d.relation.startsWith('同现')) tags.add('配套')
      if (['P', 'F', 'S', 'H'].includes(id[0]) && d.tech) tags.add('用电管理')
      if (id[0] === 'S') tags.add('侦察')
      if (id[0] === 'M') tags.add('修缮')
      if (id[0] === 'W') tags.add('产水')
      if (id[0] === 'A') tags.add('自产食物')
    }
    if (item.shelf) tags.add('保质期 ' + item.shelf + ' 天')
    if (item.thirst) tags.add('额外耗水')
    if (item.armor || item.slots) {
      tags.add('强制刷新')
      tags.add(item.armor ? '护甲' : '扩容')
    }
    if (item.wear) tags.add('耐久')
    if (item.rare) tags.add('剧情')
    if (id === 'grain') tags.add('需加工')
    if (id === 'parts' || id === 'fuel' || id === 'liners') tags.add('耗材')
    if (item.food || item.water) tags.add('夜间配给')
    if (item.hp) tags.add('恢复健康')
    if (item.stamina) tags.add('恢复体力')
    if (item.mind) tags.add('恢复精神')
    if (item.power) {
      tags.add('武器')
      if ((item.noise || 0) <= 2) tags.add('低噪声')
    }
    if (item.tech) tags.add('科技')
    const plans = planIds.filter((k) => projects[k].need[id]).map((k) => projects[k])
    if (plans.length) tags.add('施工')
    if (plans.some((p) => p.guard)) tags.add('加固')
    const scenesUsing = scenes.filter((s) => s.options.some((o) => o.pay?.[id] || o.require === id))
    if (scenesUsing.length) tags.add('事件用途')
    const search = [
      id,
      isDevice(id) ? [devices[id].station, devices[id].search, devices[id].combo, devices[id].condition].join(' ') : '',
      item.name,
      item.text,
      item.spec,
      categories[item.cat],
      group.sub,
      ...tags,
      ...plans.map((p) => p.name),
      ...scenesUsing.map((s) => s.title),
    ]
      .join(' ')
      .toLowerCase()
    return { id, cat: item.cat, sub: group.sub, tags: [...tags], search }
  })
}
export const catalog = buildIndex()
export const lookup = Object.fromEntries(catalog.map((row) => [row.id, row])) as Record<ItemId, SearchRow<ItemId>>

export function filterRows<K extends string>(rows: readonly SearchRow<K>[], f: Filter) {
  const tokens = f.query
    .toLowerCase()
    .trim()
    .split(/[\s,，、]+/)
    .filter(Boolean)
  return rows.filter(
    (row) =>
      (!f.cat || row.cat === f.cat) &&
      (!f.sub || row.sub === f.sub) &&
      (!f.tag || row.tags.includes(f.tag)) &&
      tokens.every((t) => row.search.includes(t))
  )
}
export function catalogPage<T>(rows: T[], page: number, pageSize = 12) {
  const pages = Math.max(1, Math.ceil(rows.length / pageSize))
  const current = Math.min(Math.max(1, page), pages)
  const start = (current - 1) * pageSize
  return { current, pages, total: rows.length, rows: rows.slice(start, start + pageSize) }
}
