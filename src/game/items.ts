import { pantry, type Bonus } from './pantry'
import { deviceIds, devices, type DeviceId } from './devices'
export const categories = {
  food: '食物',
  water: '饮水',
  med: '医药',
  arms: '防身',
  armor: '防护服',
  pack: '背包',
  material: '建材',
  tool: '设备',
  life: '日用',
}
export type Category = keyof typeof categories
export interface Item {
  name: string
  cat: Category
  price: number
  text: string
  spec: string
  unit?: string
  packSize?: number
  shelf?: number
  weight?: number
  thirst?: number
  bonus?: { attribute: Bonus; points: number }
  wear?: number
  level?: number
  armor?: number
  slots?: number
  food?: number
  water?: number
  hp?: number
  mind?: number
  stamina?: number
  power?: number
  noise?: number
  tech?: boolean
  rare?: boolean
}

const med = (name: string, spec: string, price: number, hp: number, mind = 0, stamina = 0): Item => ({
  name,
  spec,
  cat: 'med',
  price,
  hp,
  mind,
  stamina,
  text: [hp && '健康 +' + hp, mind && '精神 +' + mind, stamina && '体力 +' + stamina].filter(Boolean).join(' · '),
})
const weapon = (name: string, spec: string, price: number, power: number, noise: number, wear: number): Item => ({
  name,
  spec,
  cat: 'arms',
  price,
  power,
  noise,
  wear,
  text: '防身 ' + power + ' · 搜索噪声 +' + noise + ' · 普通攻击耐久 −' + wear + '%',
})
const armor = (name: string, spec: string, price: number, level: number, armor: number): Item => ({
  name,
  spec,
  cat: 'armor',
  price,
  level,
  armor,
  text: '防护 ' + level + ' 级 · 护甲 ' + armor + ' · 先承受战斗伤害',
})
const pack = (name: string, spec: string, price: number, level: number, slots: number): Item => ({
  name,
  spec,
  cat: 'pack',
  price,
  level,
  slots,
  text: '背包 ' + level + ' 级 · 搜索容量 ' + slots + ' 格，装备生效',
})
const material = (name: string, spec: string, price: number, text: string, packSize = 1, unit?: string): Item => ({
  name,
  spec,
  cat: 'material',
  price,
  text,
  packSize,
  unit,
})
const tool = (name: string, spec: string, price: number, text: string, tech = false): Item => ({
  name,
  spec,
  cat: 'tool',
  price,
  text,
  tech,
})
const life = (name: string, spec: string, price: number, use: string, mind = 0, stamina = 0): Item => ({
  name,
  spec,
  cat: 'life',
  price,
  text: [use, mind && '精神 +' + mind, stamina && '体力 +' + stamina].filter(Boolean).join(' · '),
  mind,
  stamina,
})
export const medicalClues = {
  manuscript: '医生手稿',
  azureCase: '蓝星封存匣',
  sealedAmpoule: '白塔药匣',
  crimsonCase: '赤环急救芯',
} as const
export type ClueId = keyof typeof medicalClues
export const clueIds = Object.keys(medicalClues) as ClueId[]
const storyItems = Object.fromEntries(
  clueIds.map((id) => [
    id,
    {
      name: medicalClues[id],
      spec: '任务物证/件',
      price: 0,
      cat: 'med',
      rare: true,
      text: '城区专属剧情物资 · 仅限灾后搜寻，带回家后保存。',
    },
  ])
) as Record<ClueId, Item>
const deviceSpecs: Record<DeviceId, string> = {
  P01: '500Wh/台',
  P02: '12V 60Ah/块',
  P03: '20A/个',
  P04: '300W/台',
  P05: '1kW/台',
  P06: '10A/只',
  W01: '100L/罐',
  W02: '3m/套',
  W03: '20L×2/组',
  W04: '手动/套',
  W05: '12V/台',
  W06: '8L/套',
  A01: '10m/套',
  A02: '探针式/支',
  A03: '单路/只',
  A04: '2m×1m/套',
  A05: '45L/箱',
  A06: '单行/台',
  F01: '18L/台',
  F02: '26L/只',
  F03: '30cm/台',
  F04: '20只/包',
  F05: '5层/台',
  F06: '桌夹式/台',
  S01: '2台/对',
  S02: '门磁+主机/套',
  S03: '5W/盏',
  S04: '8×32/副',
  S05: '3英寸/台',
  S06: '4路/台',
  M01: '12V/套',
  M02: '350mm/把',
  M03: '3英寸/台',
  M04: '双面/块',
  M05: '手动/台',
  M06: '含铆钉/套',
  T01: '折叠式/辆',
  T02: '铝合金/套',
  T03: '20L×2/对',
  T04: '便携式/支',
  T05: '6片/套',
  T06: '48V/辆',
  H01: '1m×2m/卷',
  H02: '12W/台',
  H03: '20L/只',
  H04: '180cm/张',
  H05: '充电式/盏',
  H06: '针线/套',
}
const newDevices = Object.fromEntries(
  deviceIds.map((id) => {
    const d = devices[id]
    return [id, tool(d.name, deviceSpecs[id], d.price, d.effect, d.tech)]
  })
) as Record<DeviceId, Item>
const catalog = {
  ...newDevices,
  ...storyItems,
  ...pantry,
  grain: {
    name: '未加工谷物',
    spec: '1kg/袋',
    cat: 'food',
    shelf: 270,
    weight: 48,
    price: 6,
    text: '需手摇磨粉机和灶台，加工为 4 份口粮。',
  },
  bandage: med('医用绷带', '6cm×4m/卷', 5, 12),
  plaster: med('创可贴', '10片/包', 4, 5),
  iodine: med('碘伏', '100mL/瓶', 8, 15),
  aid: med('急救包', '便携装/套', 69, 40, 4),
  medicine: med('常备药箱', '家用/箱', 129, 26, 5),
  vitamin: med('复合维生素', '30片/瓶', 32, 6, 3, 18),
  patch: med('舒缓贴', '4贴/包', 16, 8, 10),
  glucose: med('葡萄糖饮', '100mL/瓶', 6, 4, 0, 27),
  antibiotics: {
    name: '抗生素应急包',
    spec: '剧情道具/包',
    price: 28,
    cat: 'med',
    text: '仅在游戏中用于完成感染处置，与消毒酒精配套。',
  },
  alcohol: {
    name: '消毒酒精',
    spec: '100mL/瓶',
    price: 6,
    cat: 'med',
    text: '仅在游戏中用于完成感染处置，与抗生素应急包配套。',
  },
  pan: weapon('平底锅', '26cm/只', 69, 5, 2, 12),
  bat: weapon('棒球棍', '铝合金/根', 89, 10, 2, 9),
  crowbar: weapon('撬棍', '60cm/根', 38, 14, 3, 6),
  wrench: weapon('管钳', '12英寸/把', 42, 8, 3, 7),
  shovel: weapon('工兵铲', '折叠式/把', 85, 13, 2, 8),
  axe: weapon('消防斧', '带护套/把', 119, 19, 4, 8),
  bow: weapon('运动弓', '训练用/套', 610, 20, 1, 10),
  chainsaw: weapon('电锯', '充电式/台', 715, 28, 9, 14),
  baton: weapon('登山杖', '伸缩式/支', 65, 7, 1, 14),
  mallet: weapon('橡胶锤', '450g/把', 23, 9, 2, 10),
  racket: weapon('网球拍', '成人款/支', 98, 6, 1, 16),
  shield: { name: '防暴盾', spec: '透明/面', price: 298, cat: 'arms', text: '随身携带，遇袭伤害降低 5 点' },
  helmet: { name: '摩托头盔', spec: '全盔/顶', price: 184, cat: 'arms', text: '自动装备，遇袭伤害降低 3 点' },
  hoodie: armor('厚棉卫衣', '加厚/件', 79, 1, 12),
  denim: armor('牛仔外套', '粗斜纹/件', 129, 2, 20),
  coverall: armor('帆布工作服', '连体/套', 169, 3, 30),
  motoSuit: armor('骑行护甲衣', '内衬式/件', 359, 4, 42),
  rescueSuit: armor('抢险防护服', '耐磨/套', 580, 5, 56),
  riotSuit: armor('全身防护服', '复合护片/套', 980, 6, 72),
  satchel: pack('斜挎包', '8L/只', 39, 1, 7),
  schoolbag: pack('双肩书包', '18L/只', 89, 2, 8),
  backpack: pack('登山包', '35L/只', 198, 3, 9),
  trekPack: pack('重装徒步包', '65L/只', 468, 4, 12),
  wood: material('木板', '1.2m×20cm/块', 22, '封窗、围栏或修缮房屋'),
  nails: material('铁钉', '50枚/盒', 5, '基础加固与路障施工', 50, '枚'),
  iron: material('钢板', '60×40cm/块', 68, '改造防盗门或安装卷帘'),
  wire: material('铁丝网', '2m/卷', 36, '加装围栏与路障'),
  tape: material('强力胶带', '10m/卷', 9, '应急修补、密封或组装设备'),
  rope: material('尼龙绳', '10m/卷', 14, '架设预警铃或搭建菜园'),
  cloth: material('厚帆布', '2m²/张', 32, '隔音帘、折叠床及集雨设施材料'),
  pipe: material('排水管', '1m/根', 12, '组装集雨桶或净水站'),
  brick: material('红砖', '10块/捆', 9, '加砌矮墙或修缮房屋', 10, '块'),
  parts: material('维修零件', '通用/套', 29, '恢复受损机械的耐久'),
  screws: material('自攻螺钉', '30枚/盒', 7, '稳定固定架与设备底座', 30, '枚'),
  cement: material('快干水泥', '10kg/袋', 16, '矮墙砌筑与基础固定'),
  hinge: material('重型合页', '2片/副', 18, '加固门扇'),
  latch: material('门闩', '20cm/套', 21, '加固门锁'),
  angle: material('角码', '8只/包', 12, '补强板材接缝', 8, '只'),
  sealant: material('密封胶', '300mL/支', 17, '管道防漏与接缝密封'),
  foam: material('隔音棉', '1m²/张', 16, '吸收生活噪声'),
  mesh: material('遮阳网', '2m²/张', 14, '菜园遮护'),
  elbow: material('管道弯头', '4只/袋', 10, '连接集雨与过滤管道', 4, '只'),
  cable: material('绝缘电线', '5m/卷', 23, '供电与监控线路'),
  bracket: material('固定支架', '2只/副', 24, '固定太阳能板与电台'),
  sandbag: material('空沙袋', '5只/捆', 12, '填充加固路障', 5, '只'),
  timber: material('方木', '1m/根', 17, '立柱与床架'),
  hammer: tool('羊角锤', '450g/把', 35, '携带时施工与修缮少花 12 分钟'),
  camera: tool('监控摄像头', '2K/台', 158, '用于安装监控系统，实时预警', true),
  generator: tool('手摇发电机', '20W/台', 189, '组装供电站，手摇给低压设备充电', true),
  battery: tool('干电池', '4节/卡', 9, '安装电子设备，或在特定事件中消耗', true),
  radio: tool('收音机', '双波段/台', 96, '搭设电台，稳定精神并接收空投', true),
  led: tool('强光手电筒', '充电式/支', 72, '抵消浓雾，探索遇袭率再降 3%', true),
  filter: tool('净水滤芯', '通用/支', 89, '配合水桶搭建净水站，也可替换耗尽的滤芯', true),
  drone: tool('迷你无人机', '入门款/架', 535, '侦察地形，探索遇袭率降低 8%', true),
  powerbank: tool('移动电源', '10000mAh/块', 99, '可储存 4 格低压电，灾前自动充满，灾后找到时剩 2 格', true),
  solar: tool('太阳能板', '100W/块', 350, '组装太阳能电站，白天给储能设备补电', true),
  bike: tool('自行车', '26英寸/辆', 455, '骑行缩短公路耗时，窄径和便桥须推行，灾后骑行有噪声'),
  bucket: tool('折叠水桶', '10L/只', 25, '可组装集雨桶，也能用来蓄水'),
  stove: tool('便携炉', '单头/台', 136, '搭建灶台，改善每晚膳食'),
  fuel: life('备用燃料', '5L/桶', 42, '供小型燃油发电机使用，一份可启动一次。'),
  liners: life('垃圾袋', '20只/卷', 8, '供便携应急坐便器更换使用。'),
  seeds: life('蔬菜种子', '10g/包', 5, '搭建菜园或补种，有水才有收成'),
  blanket: life('毛毯', '1.5×2m/条', 84, '制作折叠床，或用来帮助求助者'),
  bell: life('机械门铃', '免电池/只', 26, '配合绳子制作预警铃'),
  book: life('推理小说', '平装/册', 32, '读完一本书', 14),
  cards: life('扑克牌', '54张/副', 5, '玩单人纸牌', 9),
  headphones: life('有线耳机', '入耳式/副', 49, '听收藏的歌', 20),
  coffee: life('速溶咖啡', '15g/条', 2, '冲泡提神', 4, 26),
  pillow: life('记忆枕', '标准款/只', 96, '留在家里，每次休息额外恢复 8 精神'),
  candles: life('蜡烛', '6支/包', 9, '点亮烛火', 10),
  tissue: life('抽纸', '90抽×8/提', 19, '整理餐桌和房间', 5),
  dishSoap: life('洗洁精', '500g/瓶', 7, '清洁厨具', 6),
  shampoo: life('洗发水', '400mL/瓶', 36, '打理仪容', 10),
  soap: life('香皂', '100g/块', 5, '洗去尘土', 7),
  towel: life('棉毛巾', '70cm/条', 12, '擦干雨水', 4, 5),
  toothpaste: life('牙膏', '120g/支', 11, '保持口腔清爽', 5),
  wetWipes: life('清洁湿巾', '20片/包', 6, '出门归来清洁', 5, 4),
  magazine: life('科普杂志', '月刊/册', 12, '翻阅过刊', 11),
  puzzle: life('风景拼图', '500片/盒', 39, '专注拼完一幅图', 15),
  journal: life('日记本', '80页/本', 9, '记录今天的经历', 12),
  eyeMask: life('蒸汽眼罩', '单片/袋', 4, '闭目小憩', 5, 9),
  heatPack: life('暖贴', '2片/包', 3, '取暖放松', 4, 8),
} satisfies Record<string, Item>
export type ItemId = keyof typeof catalog
export const items: Record<ItemId, Item> = catalog
export const allItems = Object.keys(items) as ItemId[]
export const weaponIds = allItems.filter((id) => items[id].power)
export const armorIds = allItems.filter((id) => items[id].armor)
export const packIds = allItems.filter((id) => items[id].slots)
export const packSize = (id: ItemId) => items[id].packSize || 1
export const retailUnit = (id: ItemId) => items[id].spec.split('/').at(-1) || '件'
export const physicalUnit = (id: ItemId) => items[id].unit || retailUnit(id)
export const tenths = (n: number) => Math.round(n * 10) / 10
export type Inventory = Partial<Record<ItemId, number>>
export const entries = (bag: Inventory) => (Object.entries(bag) as [ItemId, number][]).filter(([, n]) => n > 0)
export const unpack = (packages: Inventory) =>
  Object.fromEntries(entries(packages).map(([id, n]) => [id, n * packSize(id)])) as Inventory
export const describeCart = (cart: Inventory) =>
  entries(cart)
    .map(
      ([id, n]) =>
        items[id].name +
        ' ×' +
        n +
        retailUnit(id) +
        (packSize(id) > 1 ? '（' + n * packSize(id) + physicalUnit(id) + '）' : '')
    )
    .join('、')
export const describeBag = (bag: Inventory) =>
  entries(bag)
    .map(([id, n]) => items[id].name + ' ×' + n + physicalUnit(id))
    .join('、')
export const bagSize = (bag: Inventory) => entries(bag).reduce((s, [, n]) => s + n, 0)
export function units(bag: Inventory, field: 'food' | 'water') {
  return tenths(entries(bag).reduce((n, [id, count]) => n + (items[id][field] || 0) * count, 0))
}
export function put(bag: Inventory, id: ItemId, amount = 1) {
  const n = (bag[id] || 0) + amount
  if (n <= 0) delete bag[id]
  else bag[id] = n
}
export function merge(bag: Inventory, added: Inventory, sign = 1) {
  for (const [id, n] of entries(added)) put(bag, id, sign * n)
}
export const contains = (bag: Inventory, need: Inventory) => entries(need).every(([id, n]) => (bag[id] || 0) >= n)

export interface Plan {
  name: string
  desc: string
  need: Inventory
  guard: number
  time: number
  powered?: boolean
}
const plans = {
  boards: {
    name: '封住门窗',
    desc: '木板挡住最薄弱的窗户。',
    need: { wood: 4, nails: 24, angle: 4 },
    guard: 24,
    time: 65,
  },
  door: {
    name: '防盗门',
    desc: '强化正门，抵挡密集冲击。',
    need: { iron: 2, hinge: 1, latch: 1, screws: 18, wood: 1 },
    guard: 30,
    time: 85,
  },
  fence: {
    name: '院外围栏',
    desc: '拉开尸群与住所的距离。',
    need: { wire: 3, timber: 4, nails: 32, rope: 1 },
    guard: 36,
    time: 95,
  },
  wall: {
    name: '砖砌矮墙',
    desc: '结实耐用的一道屏障。',
    need: { brick: 40, cement: 2, iron: 1 },
    guard: 26,
    time: 75,
  },
  barricade: {
    name: '路障',
    desc: '每天额外抵挡 3 点冲击。',
    need: { wire: 1, nails: 16, sandbag: 5, wood: 2 },
    guard: 10,
    time: 65,
  },
  bell: {
    name: '简易预警铃',
    desc: '提前 8 分钟预警突发事件。',
    need: { bell: 1, rope: 1, screws: 4 },
    guard: 8,
    time: 35,
  },
  curtains: {
    name: '隔音帘',
    desc: '每晚抵消 6 点噪声。',
    need: { cloth: 2, foam: 2, rope: 1, nails: 8 },
    guard: 5,
    time: 45,
  },
  bed: {
    name: '折叠床',
    desc: '休息时多回 18 体力和 5 健康。',
    need: { blanket: 1, cloth: 1, timber: 3, screws: 16 },
    guard: 0,
    time: 45,
  },
  garden: {
    name: '阳台菜园',
    desc: '需灌溉和补种。建成后拥有一个种植位，可在设施页扩种。',
    need: { seeds: 1, nails: 12, wood: 3, mesh: 1 },
    guard: 0,
    time: 80,
  },
  stove: {
    name: '简易灶台',
    desc: '正常或加餐且吃饱时，健康和精神各 +4。',
    need: { stove: 1, brick: 8, iron: 1, cement: 1 },
    guard: 0,
    time: 45,
  },
  rain: {
    name: '集雨桶',
    desc: '下雨时收集 6 份原水，需净化才能饮用。',
    need: { bucket: 1, pipe: 3, elbow: 2, sealant: 1 },
    guard: 0,
    time: 55,
  },
  filter: {
    name: '净水站',
    desc: '每晚最多净化 4 份原水，滤芯耗尽后需更换。',
    need: { filter: 1, bucket: 1, tape: 1, pipe: 1, elbow: 1 },
    guard: 0,
    time: 75,
  },
  generator: {
    name: '手摇供电站',
    desc: '用时间和体力手摇补电，适合低功率设备。',
    need: { generator: 1, cable: 1, wood: 1, screws: 8 },
    guard: 0,
    time: 60,
  },
  solar: {
    name: '太阳能电站',
    desc: '按天气发电，需储能电源或蓄电池和充电控制器。',
    need: { solar: 1, wire: 1, cable: 1, bracket: 2, screws: 12 },
    guard: 0,
    time: 80,
  },
  camera: {
    name: '监控系统',
    desc: '供电时每夜减伤 8 点，遇袭率降低 5%。',
    need: { camera: 1, battery: 1, cable: 1, angle: 2, screws: 6 },
    guard: 4,
    time: 65,
    powered: true,
  },
  radio: {
    name: '应急电台',
    desc: '供电时每夜精神 +6，灾后第 3 夜起每 7 夜接收空投。',
    need: { radio: 1, battery: 1, cable: 1, bracket: 1 },
    guard: 0,
    time: 55,
    powered: true,
  },
} satisfies Record<string, Plan>
export type PlanId = keyof typeof plans
export const projects: Record<PlanId, Plan> = plans
export const planIds = Object.keys(plans) as PlanId[]
