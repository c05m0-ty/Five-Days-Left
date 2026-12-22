import {
  Apple,
  Backpack,
  BatteryCharging,
  BedDouble,
  BookOpenText,
  Boxes,
  BrickWall,
  BriefcaseMedical,
  Building2,
  Cable,
  Carrot,
  Coffee,
  Bus,
  Mountain,
  Car,
  TreePine,
  CookingPot,
  Droplet,
  Flashlight,
  Hammer,
  Headphones,
  House,
  Hospital,
  Milk,
  Package,
  Pill,
  RadioTower,
  School,
  Shield,
  ShoppingBasket,
  Store,
  Sword,
  Trees,
  Utensils,
  Warehouse,
  Wheat,
  Wrench,
  Zap,
  type LucideIcon,
} from 'lucide-react'
import type { PlaceId } from '../game/world'
import type { ItemId, Category } from '../game/items'
import { lookup } from '../game/catalog'

export const placeIcon: Record<PlaceId, LucideIcon> = {
  home: House,
  market: Store,
  hospital: Hospital,
  housing: Building2,
  park: Trees,
  office: Building2,
  school: School,
  hardware: Wrench,
  farm: Wheat,
  woods: TreePine,
  cave: Mountain,
  warehouse: Warehouse,
  terminal: Bus,
  garage: Car,
  orchard: Apple,
}
export const catIcon: Record<Category, LucideIcon> = {
  food: Utensils,
  water: Droplet,
  med: BriefcaseMedical,
  arms: Sword,
  tool: Wrench,
  material: Hammer,
  armor: Shield,
  pack: Backpack,
  life: Package,
}
const subIcon: Record<string, LucideIcon> = {
  主食与谷物: Wheat,
  罐头与肉食: CookingPot,
  零食与果蔬: Apple,
  应急口粮: ShoppingBasket,
  储备水: Droplet,
  饮料: Milk,
  外伤护理: BriefcaseMedical,
  医疗包: BriefcaseMedical,
  营养补给: Pill,
  近战武器: Sword,
  远程武器: Sword,
  个人护具: Shield,
  结构材料: BrickWall,
  施工辅料: Cable,
  供电设备: BatteryCharging,
  安防与通讯: RadioTower,
  水与烹饪: CookingPot,
  出行与工具: Wrench,
  供电: BatteryCharging,
  取水储水: Droplet,
  种植: Carrot,
  食物保藏: Boxes,
  食物加工: CookingPot,
  通信侦察: RadioTower,
  施工维修: Hammer,
  运输: Car,
  居家防护: Shield,
  剧情物资: BriefcaseMedical,
  寝具: BedDouble,
  休闲用品: BookOpenText,
  园艺与家用: Carrot,
}
const special: Partial<Record<ItemId, LucideIcon>> = {
  hammer: Hammer,
  coffee: Coffee,
  led: Flashlight,
  headphones: Headphones,
  battery: Zap,
  carton: Boxes,
  wrench: Wrench,
}
const sprites = import.meta.glob<string>('../assets/illustrations/sprites/*.png', {
  eager: true, query: '?url', import: 'default',
})
export function ItemIcon({ id, size = 22 }: { id: ItemId; size?: number }) {
  const sprite = sprites[`../assets/illustrations/sprites/${id}.png`]
  const entry = lookup[id]
  const Icon = special[id] || subIcon[entry.sub] || catIcon[entry.cat]
  return (
    <span className={'item-icon cat-' + entry.cat} aria-hidden>
      {sprite ? <img src={sprite} alt="" width={size} height={size} draggable={false}
        style={{width:'100%',height:'100%',objectFit:'contain'}} /> : <Icon size={size} />}
    </span>
  )
}

export function ItemSprite({ id, size = 56 }: { id: ItemId; size?: number }) {
  const sprite = sprites[`../assets/illustrations/sprites/${id}.png`]
  const entry = lookup[id]
  const Icon = special[id] || subIcon[entry.sub] || catIcon[entry.cat]
  return (
    <span className={'tac-sprite cat-' + entry.cat} aria-hidden>
      {sprite ? (
        <img src={sprite} alt="" draggable={false} />
      ) : (
        <Icon size={size} strokeWidth={1.9} />
      )}
    </span>
  )
}

export function Mark() {
  return (
    <svg className="brand-mark" viewBox="0 0 58 48" fill="none" shapeRendering="crispEdges" aria-hidden>
      <defs>
        <linearGradient id="sunset" x2="0" y2="1">
          <stop stopColor="#ffe295" />
          <stop offset=".42" stopColor="#ffbe4e" />
          <stop offset="1" stopColor="#f07431" />
        </linearGradient>
      </defs>
      <path fill="url(#sunset)" d="M4 32V17h3v-6h4V7h5V4h6V2h14v2h6v3h5v4h4v6h3v15z" />
      <path fill="#f39135" d="M2 34h54v3H2zm4 5h46v2H6zm6 4h34v2H12zm9 4h16v1H21z" />
      <path
        fill="#171d20"
        d="M0 22h6v-5h5v9h4V15h5v-3h2v3h3v15h4v-8h4v-4h3v4h2v-9h9v14h3v-5h8v14h-4v-5h-3v7h-7v-5h-4v4h-3v-7h-5v5h-9v-2h-4v6h-4V29h-4v5H4v-6H0Z"
      />
      <path fill="#ffd27a" d="M17 19h2v3h-2zm4 7h2v3h-2zm20-10h2v3h-2zm0 6h2v3h-2zM7 28h2v2H7z" />
      <path fill="#171d20" d="M26 7h3v1h2v2h-2V9h-3zm5 1h2V7h3v2h-3v1h-2z" />
    </svg>
  )
}
export function Compass() {
  return (
    <svg viewBox="0 0 58 68" className="compass" aria-hidden>
      <g fill="none" stroke="#fff4d2" strokeWidth="1.25">
        <circle cx="29" cy="38" r="21" strokeDasharray="2 3" />
        <circle cx="29" cy="38" r="18" opacity=".65" />
        <path d="M2 38h12m30 0h12M29 55v10" />
      </g>
      <path d="M29 15l-8 24 8-4 8 4z" fill="#f68851" stroke="#342d22" strokeWidth="1" />
      <path d="M29 60l-8-21 8-4 8 4z" fill="#fff2d1" stroke="#342d22" strokeWidth="1" />
      <path d="M29 16v19l8 4zM29 60l-8-21 8-4z" fill="#181e1e" opacity=".36" />
      <path d="M25 12V3l8 9V3" fill="none" stroke="#fff6df" strokeWidth="2" />
    </svg>
  )
}

const symbols = {
  heart: [
    '.xxx..xxx.',
    'xhhxrrrddx',
    'xhrrrrrddx',
    'xrrrrrrddx',
    'xrrrrrdddx',
    '.xrrrdddx.',
    '..xrdddx..',
    '...xddx...',
    '....xx....',
  ],
  energy: [
    '.....xxx..',
    '....xyyx..',
    '...xhyyx...',
    '..xhyyx...',
    '.xyyyxxxx.',
    'xhyyooyyx.',
    'xxxxoyyx..',
    '...xyyx...',
    '..xyyx....',
    '..xyx.....',
    '..xx......',
  ],
  mind: [
    '..xx.xx...',
    '.xssxssxx.',
    'xshsxshssx',
    'xsbsxssbsx',
    'xsssxssssx',
    'xbssxsssbx',
    'xssbxsbssx',
    '.xbsxsbbx.',
    '..xxbxxx..',
    '....xx....',
  ],
  food: [
    '....xxx...',
    '...xggyxx.',
    '..xhyyooyx',
    '.xhyyoooyx',
    'xhyyoxxoox',
    'xyyoxyooyx',
    'xyoxyooox.',
    'xoyoooox..',
    '.xoooox...',
    '..xxxx....',
  ],
  water: [
    '....xx....',
    '....xsx...',
    '...xssx...',
    '..xshssx..',
    '..xhsssbx.',
    '.xhssssbx.',
    '.xssssbbx.',
    '.xsssbbbx.',
    '..xbbbbx..',
    '...xxxx...',
  ],
  shield: [
    '....xx....',
    '..xxhhxx..',
    'xxzzhhzzxx',
    'xihhhhzzix',
    'xihzzzziix',
    'xizzzziiix',
    '.xizziiix.',
    '..xiiiix..',
    '...xiix...',
    '....xx....',
  ],
  med: [
    '...xxxx...',
    '..xhhhhx..',
    'xxxxxxxxxx',
    'xrrrrrrrdx',
    'xrrrhrrrdx',
    'xrrhhhrrdx',
    'xrrrhrrrdx',
    'xrrrrrrrdx',
    'xddddddddx',
    'xxxxxxxxxx',
  ],
}
const colors: Record<string, string> = {
  x: '#11181a',
  r: '#ff7266',
  d: '#b9443e',
  h: '#fff3ce',
  y: '#ffcf53',
  o: '#de8d34',
  s: '#80cbfa',
  b: '#4388bb',
  g: '#93c572',
  z: '#a9c6b0',
  i: '#618576',
}
export function PixelIcon({ name, size = 21 }: { name: keyof typeof symbols; size?: number }) {
  const blocks: Record<string, string> = {}
  for (const [y, line] of symbols[name].entries()) {
    for (const [x, k] of [...line].entries()) if (colors[k]) blocks[k] = (blocks[k] || '') + `M${x} ${y}h1v1h-1z`
  }
  return (
    <svg
      aria-hidden
      width={size}
      height={size}
      viewBox="0 0 10 11"
      shapeRendering="crispEdges"
      className={'pixel-icon ' + name}
    >
      {Object.entries(blocks).map(([k, path]) => (
        <path key={k} fill={colors[k]} d={path} />
      ))}
    </svg>
  )
}
