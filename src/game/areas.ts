import type { Game } from './state'
import { type Site, type PlaceId } from './world'
import { isWeekday, weekday } from './time'
import type { ItemId } from './items'
export type SiteKey = Exclude<PlaceId, 'home'>
export type Landmark =
  | 'checkout'
  | 'food'
  | 'shelf'
  | 'desk'
  | 'gym'
  | 'aid'
  | 'tent'
  | 'cave'
  | 'garden'
  | 'camp'
  | 'tools'
  | 'books'
  | 'utility'
  | 'bed'
  | 'tree'
  | 'bus'
export type Area = { key: string; title: string; landmark: Landmark; stock: ItemId[]; counter?: boolean; job?: boolean }
const area = (key: string, title: string, landmark: Landmark, stock: ItemId[], action?: 'job' | 'counter'): Area => ({
  key,
  title,
  landmark,
  stock,
  job: action === 'job',
  counter: action === 'counter',
})

// Only locations physically present on this run's map can be entered. Each pin has a stock list,
// a place to stand and an optional service. Saved keys survive renaming/translation.
const places: Record<SiteKey, Area[]> = {
  market: [
    area(
      'counter',
      '摊主柜台',
      'checkout',
      ['bottle', 'tissue', 'cola', 'soda', 'candles', 'sourPlum', 'chocolate', 'sparkling', 'spring', 'cards'],
      'counter'
    ),
    area('grain', '粮油货架', 'food', [
      'rice',
      'beans',
      'flour',
      'vermicelli',
      'beef',
      'tuna',
      'noodles',
      'cereal',
      'lunchMeat',
      'grain',
      'cookies',
      'crackers',
      'pickle',
      'porridge',
    ]),
    area('fresh', '生鲜冷柜', 'shelf', [
      'bread',
      'potato',
      'banana',
      'apple',
      'orange',
      'pear',
      'egg',
      'milk',
      'freshMilk',
      'yogurt',
      'ham',
      'tofu',
      'orangeJuice',
      'corn',
      'bun',
    ]),
    area(
      'store',
      '卸货仓',
      'shelf',
      [
        'jug',
        'carton',
        'pouch',
        'liners',
        'seeds',
        'bucket',
        'pan',
        'tape',
        'dishSoap',
        'soap',
        'toothpaste',
        'shampoo',
      ],
      'job'
    ),
  ],
  hardware: [
    area(
      'counter',
      '五金柜台',
      'checkout',
      ['battery', 'tape', 'hammer', 'led', 'hinge', 'screws', 'latch', 'sealant', 'cable', 'angle', 'bell'],
      'counter'
    ),
    area(
      'yard',
      '建材仓库',
      'shelf',
      [
        'wood',
        'wire',
        'brick',
        'nails',
        'iron',
        'timber',
        'pipe',
        'cement',
        'elbow',
        'mesh',
        'bracket',
        'sandbag',
        'foam',
      ],
      'job'
    ),
    area('bench', '工具台', 'tools', [
      'parts',
      'crowbar',
      'wrench',
      'bow',
      'mallet',
      'axe',
      'shovel',
      'rope',
      'helmet',
      'coverall',
      'generator',
      'filter',
    ]),
  ],
  hospital: [
    area('desk', '门诊药房', 'aid', ['bandage', 'plaster', 'iodine', 'patch', 'vitamin', 'alcohol'], 'counter'),
    area('ward', '急诊病房', 'bed', [
      'bandage',
      'glucose',
      'medicine',
      'aid',
      'antibiotics',
      'alcohol',
      'blanket',
      'wetWipes',
    ]),
    area(
      'staff',
      '医生办公室',
      'desk',
      ['bandage', 'medicine', 'vitamin', 'antibiotics', 'glucose', 'book', 'battery', 'coffee', 'journal'],
      'job'
    ),
    area('storage', '医用仓库', 'shelf', [
      'bandage',
      'tape',
      'bottle',
      'aid',
      'iodine',
      'alcohol',
      'antibiotics',
      'liners',
      'coverall',
      'rescueSuit',
    ]),
  ],
  school: [
    area('class', '教学区教室', 'books', [
      'book',
      'magazine',
      'journal',
      'puzzle',
      'schoolbag',
      'tape',
      'headphones',
      'bell',
    ]),
    area(
      'dining',
      '食堂',
      'food',
      ['rice', 'bread', 'milk', 'bun', 'soy', 'bottle', 'cookies', 'noodles', 'corn', 'potato', 'porridge', 'bucket'],
      'job'
    ),
    area('gym', '体育器材室', 'gym', ['bat', 'racket', 'sport', 'rope', 'tape', 'schoolbag', 'hoodie', 'bottle']),
    area('clinic', '校医室', 'aid', ['bandage', 'plaster', 'iodine', 'alcohol', 'aid', 'blanket', 'medicine']),
  ],
  park: [
    area(
      'garden',
      '园艺房',
      'garden',
      ['seeds', 'bucket', 'wood', 'rope', 'mesh', 'shovel', 'coverall', 'pipe'],
      'job'
    ),
    area('stand', '湖畔饮料摊', 'food', [
      'bottle',
      'soda',
      'appleJuice',
      'tea',
      'coconut',
      'orangeJuice',
      'sport',
      'herbal',
      'blackTea',
      'sourPlum',
      'sparkling',
      'cola',
    ]),
    area('camp', '露营草地', 'tent', [
      'bottle',
      'bread',
      'nuts',
      'apple',
      'cookies',
      'stove',
      'satchel',
      'blanket',
      'cards',
      'towel',
      'peanut',
      'selfRice',
      'raisins',
    ]),
  ],
  cave: [
    area('entry', '洞口票亭', 'desk', ['bottle', 'bread', 'tape', 'led', 'battery', 'satchel', 'tea', 'book'], 'job'),
    area('stairs', '地下石阶', 'cave', [
      'rope',
      'wood',
      'helmet',
      'crowbar',
      'baton',
      'led',
      'battery',
      'rescueSuit',
      'trekPack',
    ]),
    area('camp', '勘探营地', 'tent', [
      'rope',
      'battery',
      'cookies',
      'jerky',
      'cloth',
      'stove',
      'led',
      'powerbank',
      'backpack',
      'blanket',
      'biscuit',
    ]),
  ],
  woods: [
    area('station', '护林站', 'camp', ['battery', 'seeds', 'rope', 'led', 'tape', 'rescueSuit', 'radio', 'axe'], 'job'),
    area('pile', '木料堆', 'tree', ['wood', 'nails', 'timber', 'rope', 'shovel', 'axe']),
    area('camp', '林间营地', 'tent', [
      'bottle',
      'nuts',
      'cookies',
      'jerky',
      'raisins',
      'backpack',
      'baton',
      'cloth',
      'sport',
      'bandage',
    ]),
  ],
  orchard: [
    area('shed', '果棚', 'garden', ['apple', 'pear', 'orange', 'peach', 'bottle', 'towel', 'bucket'], 'job'),
    area('well', '水井旁', 'utility', ['bucket', 'rope', 'pipe', 'jug', 'battery']),
    area('nursery', '育苗区', 'tree', ['seeds', 'mesh', 'wood', 'shovel', 'potato', 'rope']),
  ],
  farm: [
    area('barn', '谷仓', 'shelf', ['rice', 'grain', 'corn', 'beans', 'potato', 'flour', 'peanut', 'cloth'], 'job'),
    area('field', '温室菜地', 'garden', ['seeds', 'potato', 'apple', 'mesh', 'pipe', 'wood', 'bucket']),
    area('shed', '农机棚', 'tools', ['fuel', 'parts', 'hammer', 'tape', 'wood', 'nails', 'shovel', 'axe', 'coverall']),
  ],
  housing: [
    area('lobby', '物业前台', 'desk', ['tape', 'battery', 'book', 'liners', 'bottle', 'camera', 'powerbank'], 'job'),
    area('kitchen', '住户厨房', 'food', [
      'rice',
      'pan',
      'fish',
      'bread',
      'jug',
      'milk',
      'tea',
      'porridge',
      'lunchMeat',
      'cereal',
      'tuna',
      'noodles',
      'soap',
    ]),
    area('room', '起居室', 'bed', [
      'blanket',
      'pillow',
      'book',
      'hoodie',
      'denim',
      'headphones',
      'cards',
      'eyeMask',
      'heatPack',
      'tissue',
      'magazine',
      'coffee',
      'bandage',
    ]),
    area('garage', '地下车库', 'tools', [
      'battery',
      'parts',
      'bike',
      'tape',
      'wood',
      'iron',
      'bat',
      'motoSuit',
      'helmet',
    ]),
  ],
  office: [
    area(
      'records',
      '档案室',
      'books',
      ['book', 'magazine', 'journal', 'tape', 'battery', 'powerbank', 'headphones', 'satchel'],
      'job'
    ),
    area('kitchen', '茶水间', 'food', [
      'bottle',
      'carton',
      'coffee',
      'coffeeCan',
      'tea',
      'cocoa',
      'biscuit',
      'cookies',
      'chocolate',
      'nuts',
      'tissue',
      'crackers',
    ]),
    area('server', '设备间', 'utility', [
      'battery',
      'powerbank',
      'camera',
      'drone',
      'radio',
      'generator',
      'cable',
      'led',
    ]),
    area('lobby', '安保前台', 'desk', [
      'battery',
      'bottle',
      'cookies',
      'led',
      'shield',
      'riotSuit',
      'radio',
      'bandage',
    ]),
  ],
  warehouse: [
    area('dock', '装卸区', 'shelf', ['wood', 'nails', 'rope', 'iron', 'wire', 'pipe', 'brick', 'screws'], 'job'),
    area('packages', '分拣货架', 'shelf', [
      'bottle',
      'grain',
      'filter',
      'carton',
      'rice',
      'bucket',
      'shampoo',
      'blanket',
      'tissue',
      'schoolbag',
      'dishSoap',
      'toothpaste',
    ]),
    area('repair', '维修间', 'tools', [
      'parts',
      'tape',
      'wood',
      'battery',
      'powerbank',
      'hammer',
      'wrench',
      'mallet',
      'led',
    ]),
  ],
  garage: [
    area('shop', '维修车间', 'tools', ['parts', 'wrench', 'hammer', 'tape', 'motoSuit', 'coverall', 'helmet'], 'job'),
    area('stand', '配件仓', 'shelf', ['battery', 'iron', 'pipe', 'wire', 'nails', 'parts', 'cable', 'screws', 'led']),
    area('yard', '后院车棚', 'bus', ['bike', 'fuel', 'tape', 'bucket', 'rope', 'wood']),
  ],
  terminal: [
    area('platform', '候车站台', 'bus', ['bottle', 'satchel', 'magazine', 'battery', 'bandage', 'hoodie'], 'job'),
    area('left', '行李寄存处', 'shelf', [
      'tape',
      'schoolbag',
      'backpack',
      'trekPack',
      'headphones',
      'blanket',
      'towel',
      'book',
      'denim',
      'powerbank',
    ]),
    area('stand', '车站小卖部', 'food', [
      'bottle',
      'cookies',
      'tea',
      'coffee',
      'cola',
      'bread',
      'coffeeCan',
      'crackers',
      'selfRice',
      'noodles',
      'cocoa',
      'sport',
    ]),
  ],
}
const villageClinic = [
  area('desk', '配药窗口', 'aid', ['bandage', 'plaster', 'iodine', 'vitamin', 'alcohol'], 'counter'),
  area('staff', '诊疗室', 'desk', ['bandage', 'alcohol', 'antibiotics', 'patch', 'glucose', 'bottle'], 'job'),
]
export function areasFor(g: Game, place: PlaceId) {
  if (place === 'home') return []
  if (place === 'hospital' && g.config.region === 'rural') return villageClinic
  if (place === 'school' && g.world.sites.find((s) => s.id === 'school')?.large)
    return [
      ...places.school,
      area('library', '大学图书馆', 'books', [
        'book',
        'magazine',
        'journal',
        'tape',
        'powerbank',
        'headphones',
        'backpack',
      ]),
      area('dorm', '学生宿舍', 'bed', [
        'bread',
        'cereal',
        'pillow',
        'soap',
        'towel',
        'eyeMask',
        'coffee',
        'hoodie',
        'schoolbag',
        'noodles',
      ]),
    ]
  return places[place]
}
export function entryBlock(g: Game, site: Site) {
  return site.id === 'school' && !site.large && isWeekday(g.day)
    ? weekday(g.day) + ' · 小学工作日不对外开放，周末可进入'
    : ''
}
export function currentArea(g: Game, id: PlaceId) {
  const key = g.visit?.place === id ? g.visit.area : g.trip?.place === id ? g.trip.area : null
  return areasFor(g, id).find((a) => a.key === key)
}
export function surveyed(g: Game, site: Site, area = currentArea(g, site.id)) {
  return site.scouted || !!(area && g.survey[site.id]?.includes(area.key))
}
export const onsite = (g: Game, id: PlaceId) => g.visit?.place === id
export const matchingStock = (g: Game, a: Area) => a.stock.filter((id) => g.pool.includes(id))

// Inside an approved site, equipment belongs to a fitting room. No separate
// probability rolls per subarea. Keep the original regional rates on the devices.
const deviceStorage: Partial<Record<PlaceId, Record<string, string>>> = {
  farm: { default: 'shed', F: 'barn', A: 'field', W: 'field', H: 'barn' },
  market: { default: 'store', F: 'fresh', H: 'grain', S: 'counter' },
  hardware: { default: 'bench', S: 'counter', W: 'yard', H: 'yard', T: 'yard' },
  garage: { default: 'shop', T: 'yard', W: 'yard', H: 'stand', S: 'stand' },
  housing: { default: 'garage', F: 'kitchen', S: 'lobby', H: 'room' },
  office: { default: 'server', S: 'lobby' },
  park: { default: 'camp', A: 'garden', W: 'garden' },
  woods: { default: 'camp', S: 'station', M: 'pile' },
  terminal: { default: 'left', T: 'platform' },
  orchard: { default: 'nursery', W: 'well' },
  warehouse: { default: 'dock', M: 'repair', S: 'repair', P: 'repair', H: 'packages', F: 'packages' },
  hospital: { default: 'storage' },
  school: { default: 'gym', A: 'class', F: 'dining', S: 'class' },
}
export function deviceRoom(place: PlaceId, id: ItemId, region: Game['config']['region']) {
  if (place === 'hospital' && region === 'rural') return 'staff'
  const rooms = deviceStorage[place]
  return rooms?.[id[0]] || rooms?.default
}
