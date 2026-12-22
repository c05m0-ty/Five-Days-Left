/** Generate the review sheet directly from the game data. No online requests at build time. */
import { writeFileSync, readFileSync } from 'node:fs'
import { lookup } from '../src/game/catalog'
import {
  allItems,
  items,
  packSize,
  physicalUnit,
  retailUnit,
  categories,
  weaponIds,
  type ItemId,
  type Category,
} from '../src/game/items'
import { deviceIds, devices, isDevice } from '../src/game/devices'
import { scenes } from '../src/game/events'

type Reference = { name: string; url: string; details: string; items: ItemId[] }
const sources: Reference[] = [
  {
    name: '宝鸡市 2026 年 11 月监测',
    url: 'https://www.baoji.gov.cn/bmpd/bjsswj/ztzl/scjc/202612/t20261214_1323729.html',
    items: ['rice', 'flour', 'apple', 'banana', 'orange', 'pear'],
    details: '大米与面粉每公斤约 6.61 元和 6.06 元。四种水果按每公斤价折算成 500 克包装，取常用整数标价。',
  },
  {
    name: '六安城区超市比价',
    url: 'https://www.luan.gov.cn/content/article/10782403',
    items: ['noodles', 'dishSoap'],
    details: '每袋约 110 克的方便面，五袋合计 13.50 至 15 元。500 克洗洁精约 6.90 元。',
  },
  {
    name: '正蓝旗商超巡查',
    url: 'https://www.zlq.gov.cn/zlq/dtxw49/tzgg/tzgg/2026092216384345818/index.shtml',
    items: ['ham', 'milk'],
    details: '火腿肠约 2 元一支，袋装和盒装奶约 2.5 元和 3.5 元。游戏采用普通款的近似价。',
  },
  {
    name: '芜湖超市公示第 509 期',
    url: 'https://whfgw.wuhu.gov.cn/xmjf/jbsj/8960668.html',
    items: ['bottle', 'freshMilk', 'yogurt', 'carton'],
    details: '约 550 毫升的瓶装水有 1.2 至 2.7 元的样本。鲜奶、酸奶及不同容量的水采用同类商品换算，包装不同。',
  },
  {
    name: '许昌市 2026 年 12 月食品价格',
    url: 'https://sfgw.xuchang.gov.cn/fzgg/076026/20261211/ff0422e8-c8fa-4eb4-8e26-3ff516a39e62.html',
    items: ['potato'],
    details: '土豆每 500 克约 1.58 元，换成 2 公斤袋装并取整。',
  },
  {
    name: '淮北超市比价',
    url: 'https://fgw.huaibei.gov.cn/fzggzl/jbsj/58065890.html',
    items: ['vermicelli'],
    details: '800 克挂面约 5.49 至 7.90 元，折算为 500 克小包装。',
  },
  {
    name: '无锡超市日用品监测',
    url: 'https://dpc.wuxi.gov.cn/doc/2026/06/29/4796747.shtml',
    items: ['shampoo', 'toothpaste'],
    details: '400 毫升洗发露有 24.99 至 48.90 元的样本。普通牙膏参考多个品牌的每克价格估算。',
  },
  {
    name: '将乐县日用品监测',
    url: 'https://www.jiangle.gov.cn/zfxxgkzl/zfxxgkml/zdgkdqtxx/202611/t20261118_2337096.htm',
    items: ['soap'],
    details: '100 克香皂约 4.8 至 4.9 元一块。',
  },
  {
    name: '芜湖超市公示第 506 期',
    url: 'https://whfgw.wuhu.gov.cn/xmjf/jbsj/8953980.html',
    items: ['tissue'],
    details: '90 抽 × 8 包的抽纸按每提约 18.9 元取整。',
  },
  {
    name: '大余县建材信息价',
    url: 'https://www.jxdy.gov.cn/dyxxxgk/dyxszjs/202610/8bf2a766a14f4e03b10634f9da08ad09.shtml',
    items: ['cement', 'brick'],
    details: '工程批量计价的水泥约 345 元一吨，页岩砖约 340 元一千块。游戏按零散小包装估价，包含分装和零售差价。',
  },
  {
    name: '无锡市发改委 2026 年 6 月饮料比价',
    url: 'https://dpc.wuxi.gov.cn/doc/2026/06/29/4796755.shtml',
    items: ['sport', 'tea', 'spring', 'jug', 'sparkling'],
    details:
      '运动饮料 550 毫升约 4.80 元，低糖乌龙茶 500 毫升为 3.50 至 5 元。1.5 升天然水为 2.50 至 2.90 元，4 升天然水为 6 至 6.90 元，4.5 升蒸馏水为 11.90 至 12.90 元。山泉水、纯净水和气泡水按同类水饮、不同容量估价。',
  },
  {
    name: '无锡市发改委 2026 年 6 月休闲食品比价',
    url: 'https://dpc.wuxi.gov.cn/doc/2026/06/29/4796753.shtml',
    items: ['crackers', 'chocolate'],
    details: '400 克苏打饼干为 12.90 至 13.80 元。90 克白巧克力约 14.50 元，游戏中的黑巧克力按相近重量和同类商品估算。',
  },
  {
    name: '皖南医科大学滨江校区 10 月 14 日比价',
    url: 'https://hqc.wnmu.edu.cn/info/1151/18521.htm',
    items: ['soy', 'cola', 'soda', 'pouch', 'bread', 'wetWipes'],
    details:
      '250 毫升豆奶约 2.50 至 2.60 元，330 毫升可乐约 2.80 至 3.20 元，500 毫升橘味汽水约 3 至 3.50 元。大包装饮水 12.9 升约 19.90 元。切片面包 400 克约 8.50 至 9 元，湿巾 80 片约 14.50 至 15.99 元，全麦和便携小包另作估价。',
  },
  {
    name: '皖南医科大学滨江校区 9 月 23 日比价',
    url: 'https://hqc.wnmu.edu.cn/info/1151/18431.htm',
    items: ['blackTea', 'coffeeCan'],
    details: '冰红茶 1 升约 4.50 至 5 元，咖啡饮料 300 毫升约 7 元，按常见小瓶、易拉罐容量估价。',
  },
  {
    name: '皖南医科大学滨江校区 10 月 8 日比价',
    url: 'https://hqc.wnmu.edu.cn/info/1151/18491.htm',
    items: ['orangeJuice'],
    details: '450 毫升橙汁饮料为 3.50 至 3.80 元。果汁含量和品种不同，仅参考相同容量。',
  },
  {
    name: '福州市林则徐小学 2026 年办公日杂询价公告',
    url: 'https://www.gl.gov.cn/xjwz/zwgkml/zdlyxxgk/zfcg/zbgg/zbgg_jyj_40851/202611/t20261104_5389422.htm',
    items: ['battery', 'liners', 'bucket', 'sealant'],
    details:
      '询价表中 48 节电池约 134.40 元，中号垃圾袋每包 8.50 元，中号水桶约 28.50 元，玻璃胶约 22 元一瓶。采购规格和材质不完全相同，仅作同类物品估价依据。',
  },
  {
    name: '珠海市发改局物资采购预算',
    url: 'https://fgj.zhuhai.gov.cn/zwgk/tzgg/content/post_3901156.html',
    items: ['towel', 'pillow'],
    details: '普通毛巾、枕头的批量采购预算折为每件 7 元和 43 元。零售棉毛巾和记忆枕按不同材质、零售渠道另行估价。',
  },
]
const comparable = new Set<ItemId>([
  'rice',
  'flour',
  'dishSoap',
  'bottle',
  'tissue',
  'shampoo',
  'soap',
  'cola',
  'soda',
  'soy',
])
const converted = new Set<ItemId>([
  'apple',
  'banana',
  'orange',
  'pear',
  'noodles',
  'potato',
  'vermicelli',
  'crackers',
  'pouch',
  'blackTea',
  'coffeeCan',
  'sport',
  'toothpaste',
])
const priceSource = (id: ItemId) => (comparable.has(id) ? '同规格参考' : converted.has(id) ? '包装折算' : '同类估价')
const sheet = 'docs/第三轮物资与价格.md'
const approved = '../outputs/01a28f0e-8cb8-7210-a0e2-8411d655d9a6/设备候选审核表.xlsx'
function row(...cells: (string | number)[]) {
  return '| ' + cells.map((c) => String(c).replaceAll('|', '&#124;').replace(/\r?\n/g, ' ')).join(' | ') + ' |'
}
const groups = Object.keys(categories) as Category[]
const ids = (cat: Category) => allItems.filter((id) => items[id].cat === cat)
const refs = new Map<ItemId, Reference>()
for (const source of sources)
  for (const id of source.items) {
    if (!items[id] || refs.has(id)) throw Error('请核实价格引用 ' + id)
    refs.set(id, source)
  }
for (const k of [...comparable, ...converted])
  if (!refs.has(k) || (comparable.has(k) && converted.has(k))) throw Error('价格口径不明确 ' + k)
const lines = [
  '# 第三轮物资与价格',
  '',
  `本版有 **${allItems.length} 种物资**，其中 ${weaponIds.length} 件武器、${deviceIds.length} 项已审核设备。事件库有 ${scenes.length} 个事件模板。`,
  '',
  groups.map((cat) => `[${categories[cat]} ${ids(cat).length}](#${categories[cat]})`).join(' · '),
  '',
  '## 如何看这张表',
  '',
  '- 基准价为人民币元，每次购入一份零售包装。成盒和成捆的建材在收到时拆分，施工扣实际件数。游戏内的渠道、地区、折扣和议价会改变成交价。',
  `- ${refs.size} 项可通过表中的链接追溯到国内公开价格或同类商品。同规格参考指相同计量规格，包装折算按重量或容量换算，同类估价包含品牌、材质、渠道和不同类型间的估价。具体口径见[价格依据](#价格依据)。另有 ${deviceIds.length} 项沿用[已审核的设备候选表](${approved})。其余采用游戏估价，剧情物资无售价。`,
  '- 保质期按游戏日计算。补给份数、装备效果、医疗和感染机制都是游戏设定。食物和饮品的出现权重用于候选抽取，数值越高越容易被抽到。每局入池、必备品、地点及每日上架会另行限制，权重不能解读成概率。',
  '- 设备的销售和搜索数据见[设备渠道](#设备渠道)。普通物资的本局渠道可在游戏图鉴内查看。',
  '',
  '## 价格依据',
  '',
  ...sources.map((s) => `- [${s.name}](${s.url})　${s.details}`),
  '',
]
for (const cat of groups) {
  const consumable = cat === 'food' || cat === 'water'
  const extra = consumable ? ['保质期 / 天', '出现权重'] : []
  const header = ['物资', '分类', '规格', '到货入账', '基准价 / 元', '价格依据', ...extra, '用途', '标签']
  lines.push('## ' + categories[cat], '', row(...header), row(...header.map(() => '---')))
  for (const id of ids(cat)) {
    const item = items[id],
      r = refs.get(id)
    const from = r
      ? `[${priceSource(id)}](${r.url})`
      : isDevice(id)
        ? `[审核价](${approved})`
        : item.rare
          ? '剧情物资'
          : id === 'antibiotics'
            ? '探索获取'
            : '游戏估价'
    const unit = packSize(id) > 1 ? physicalUnit(id) : retailUnit(id)
    if (!item.spec || !unit || !lookup[id]?.sub || (!item.rare && !(item.price > 0)))
      throw Error('物资资料不完整 ' + id)
    lines.push(
      row(
        item.name,
        lookup[id].sub,
        item.spec,
        packSize(id) + unit,
        item.rare || id === 'antibiotics' ? '—' : item.price,
        from,
        ...(consumable ? [item.shelf || '—', item.weight || 50] : []),
        item.text,
        lookup[id].tags.filter((t) => !t.startsWith('保质期')).join('、') || '—'
      )
    )
  }
  lines.push('')
}
lines.push(
  '## 设备渠道',
  '',
  '本表列出入池后设备的基础配置。三地数据顺序均为乡村、郊区、城区。线下为每日上架判定，网购单列。搜索还要求到达匹配分区、完成搜索，并受场景条件影响。详情及配合说明可在游戏内查阅。',
  '',
  row('编号', '设备', '结账点', '线下 / %', '网购 / %', '搜索 / %', '搜索地点举例', '使用条件', '配合方式'),
  row(...Array(9).fill('---'))
)
for (const id of deviceIds) {
  const d = devices[id]
  const chances = (a: typeof d.find) => [a.rural, a.suburb, a.city].join(' / ')
  lines.push(
    row(
      id,
      d.name,
      d.store === 'market' ? '市场或小卖部' : '五金店',
      chances(d.buy),
      d.buy.online,
      chances(d.find),
      d.search,
      d.condition,
      d.combo
    )
  )
}
lines.push(
  '',
  '---',
  '',
  '此表由游戏数据导出。修改内容后运行 `npm run catalog` 更新，运行 `npm run test:catalog` 检查是否一致。',
  ''
)
const output = lines.join('\n')
if (process.argv.includes('--check')) {
  if (readFileSync(sheet, 'utf8').replaceAll('\r', '') !== output)
    throw Error('物资或价格表已过时，请运行 npm run catalog 后重新检查。')
} else writeFileSync(sheet, output, 'utf8')
console.log(
  `${sheet} · ${allItems.length} 种物资 · ${deviceIds.length} 项审核设备 · ${refs.size} 项公开价格参考 · ${scenes.length} 个事件模板`
)
