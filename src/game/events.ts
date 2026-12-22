import { integrity } from './defense'
import { longStories } from './stories'
import { nightLoads, condition } from './homestead'
import { availableGift } from './pool'
import { contains, describeBag, type Inventory, type ItemId, type PlanId, items, projects } from './items'
import type { Game } from './state'
import type { Random } from './random'
import { PREP_DAYS, type Region, type Weather } from './world'
import { isActive } from './rules'

export interface Effect {
  mind?: number
  hp?: number
  guard?: number
  noise?: number
  energy?: number
  loot?: Inventory
  favor?: Inventory
  soil?: number
  contact?: boolean
}
export interface Option {
  label: string
  pay?: Inventory
  require?: ItemId
  built?: PlanId
  effect: Effect
  result: string
  chance?: number
  miss?: Effect
  failed?: string
}
export interface Scene {
  id: string
  title: string
  text: string
  options: Option[]
  tags?: string[]
  weight?: number
  earliest?: number
  latest?: number
  regions?: Region[]
  weather?: Weather[]
  when?: (g: Game) => boolean
}

/** The last option must always be free and safe to select when the clock expires. */
export const scenes: Scene[] = [
  {
    id: 'neighbor',
    title: '门缝下的纸条',
    text: '对门的姑娘从门缝塞进一张纸条：“爸爸摔伤了。你还有多余的绷带吗？我用家里的粮食换。”',
    options: [
      {
        label: '把绷带放在门口',
        pay: { bandage: 1 },
        effect: { mind: 8, favor: { rice: 1, bottle: 2 } },
        result: '她朝我点了点头。物资明早送到。',
      },
      { label: '隔着门教她包扎', effect: { noise: 4, mind: 3 }, result: '说话声引来了几道影子，好在她父亲平安了。' },
      { label: '假装家里没人', effect: { mind: -5 }, result: '纸条还在地上。我没敢再看。' },
    ],
  },
  {
    id: 'alarm',
    title: '楼下的车一直在响',
    text: '汽车警报器划破寂静，路口的尸群已经转向这栋房子。车窗里挂着一串钥匙。',
    options: [
      {
        label: '用无人机引开它们',
        require: 'drone',
        effect: { noise: -8, mind: 5 },
        result: '尸群跟着闪烁的红灯转进了小路。',
      },
      {
        label: '绕到车边关掉警报',
        chance: 0.7,
        effect: { energy: -10, noise: -4, loot: { jug: 1 } },
        result: '警报停了。后座还放着一桶水。',
        miss: { hp: -10, energy: -10 },
        failed: '车门卡住了。我擦伤手臂才逃回来。',
      },
      { label: '趴在地上等它停下', effect: { noise: 8 }, result: '电瓶终于耗空。街上挤满了游荡的身影。' },
    ],
  },
  {
    id: 'pipeline',
    title: '墙里传来滴答声',
    text: '水管接头裂开，水正沿着墙面流向地板。楼道里传来不紧不慢的脚步。',
    options: [
      {
        label: '用胶带封住裂口',
        pay: { tape: 1 },
        effect: { guard: 8, loot: { bottle: 3 } },
        result: '漏水止住了，还接了三瓶干净的水。',
      },
      {
        label: '接满水桶再关总阀',
        require: 'bucket',
        effect: { energy: -8, loot: { jug: 1 } },
        result: '整整一桶，够喝好几天。',
      },
      { label: '马上关闭总阀', effect: { energy: -6 }, result: '停水了，至少地板保住了。' },
    ],
  },
  {
    id: 'shadow',
    title: '窗外的黑影',
    text: '遮光布被风掀开。玻璃后面出现一张灰白的脸，紧接着是第二张。',
    options: [
      {
        label: '拉上隔音帘',
        built: 'curtains',
        effect: { noise: -5, mind: 5 },
        result: '屋里暗下来，窗外渐渐安静了。',
      },
      {
        label: '扔出罐头吸引注意',
        pay: { beans: 1 },
        effect: { noise: -10 },
        result: '金属罐滚下斜坡，它们追着声音走了。',
      },
      { label: '伏低身体，屏住呼吸', effect: { mind: -5, guard: -4 }, result: '拍窗声持续了很久，终于消失了。' },
    ],
  },
  {
    id: 'delivery',
    title: '末班快递',
    text: '一辆快递车斜停在巷口。风吹开了车厢后门，里面有两箱未拆封的货物。',
    options: [
      {
        label: '用撬棍撬开工具箱',
        require: 'crowbar',
        effect: { noise: 4, loot: { wood: 2, nails: 1, battery: 1 } },
        result: '箱子有点沉，刚好能带回来。',
      },
      {
        label: '抱走离我最近的纸箱',
        chance: 0.68,
        effect: { energy: -10, loot: { aid: 1, cookies: 1 } },
        result: '纸箱里有急救用品和干粮。',
        miss: { energy: -10, hp: -7, noise: 3 },
        failed: '被倒地的货架绊了一跤，什么也没拿到。',
      },
      { label: '记住车牌，留在家里', effect: { mind: 2 }, result: '我决定今天谨慎一点。' },
    ],
  },
  {
    id: 'transmission',
    title: '微弱的呼号',
    text: '对讲机里夹杂着断续的人声。有人在反复询问这条街上是否还有幸存者。',
    options: [
      {
        label: '接通家里的电台',
        built: 'radio',
        effect: { mind: 10, favor: { aid: 1, beef: 1 } },
        result: '他们记下了我的坐标，明早会送来补给。',
      },
      {
        label: '换上新电池回应',
        pay: { battery: 1 },
        effect: { mind: 8, favor: { carton: 1 } },
        result: '听到人的声音真好。饮水明早就到。',
      },
      { label: '继续静默监听', effect: { mind: 3 }, result: '至少这片街区还有别人。' },
    ],
  },
  {
    id: 'blackout',
    title: '最后一盏灯',
    text: '整条街忽然陷入黑暗。有什么东西顺着铁栏杆爬上来，一下一下撞着门。',
    options: [
      { label: '借营地灯稳住心神', require: 'H05', effect: { mind: 7 }, result: '微光里，房门依旧安稳。' },
      {
        label: '打开手电确认位置',
        require: 'led',
        effect: { noise: -3, mind: 4 },
        result: '只是风把一把扫帚吹到了门边。',
      },
      { label: '点一支蜡烛', pay: { candles: 1 }, effect: { mind: 9 }, result: '一点火光就足够让人镇静下来。' },
      { label: '靠在墙上守着门', effect: { energy: -9, mind: -3 }, result: '我握着门把手，熬过了漫长的黑暗。' },
    ],
  },
  {
    id: 'vendor',
    title: '楼下的交换站',
    text: '有人在对面墙上写了几个粉笔字：“只换不卖。急需保暖用品。把东西放进篮子。”',
    options: [
      {
        label: '放进一条毛毯',
        pay: { blanket: 1 },
        effect: { loot: { beef: 1, jug: 1 }, mind: 4 },
        result: '篮子被拉上去，回来时沉甸甸的。',
      },
      {
        label: '拿厚帆布换点药',
        pay: { cloth: 1 },
        effect: { loot: { medicine: 1 } },
        result: '对方留下了医药用品和一张道谢的字条。',
      },
      { label: '在墙上写下“平安”', effect: { mind: 3 }, result: '几分钟后，后面多了一个感叹号。' },
    ],
  },
  {
    id: 'stray',
    title: '纸箱里的猫',
    text: '窗台外，一只橘猫蜷缩在纸箱里。它的爪子在发抖，好像很久没吃东西了。',
    options: [
      {
        label: '分给它一罐鱼',
        pay: { fish: 1 },
        effect: { mind: 22, noise: -4 },
        result: '它靠过来蹭了蹭我的手。屋里有了呼噜声。',
      },
      { label: '给它一点水', pay: { bottle: 1 }, effect: { mind: 10 }, result: '小家伙舔干了水，轻轻跳下窗台。' },
      { label: '把它送到屋檐下', effect: { energy: -4, mind: 2 }, result: '这里至少能替它挡风。' },
    ],
  },
  {
    id: 'wind',
    title: '倒下的树',
    text: '一棵老树倒在门口，枝叶挡住了大半个院子。也许可以把它变成有用的东西。',
    options: [
      {
        label: '拿斧头清出木料',
        require: 'axe',
        effect: { loot: { wood: 3 }, energy: -8, noise: 5 },
        result: '我拖回三块结实的木料。',
      },
      { label: '把粗树枝拖到墙边', effect: { guard: 12, energy: -12, noise: 2 }, result: '树枝撑住了薄弱的墙面。' },
      { label: '让树冠挡住入口', effect: { noise: -4 }, result: '倒下的树也许能挡住它们的视线。' },
    ],
  },
  {
    id: 'memory',
    title: '旧日来电',
    text: '手机里还有一条上次没听完的语音。熟悉的声音在叮嘱我好好吃饭，早点睡。',
    options: [
      {
        label: '戴上耳机听完它',
        require: 'headphones',
        effect: { mind: 16 },
        result: '我把录音又听了一遍，记起为什么要坚持下去。',
      },
      { label: '写一封回信', effect: { mind: 7, energy: -6 }, result: '也许有一天我能把这封信交给她。' },
      { label: '收起手机', effect: { mind: -2 }, result: '等明天吧。明天还要继续。' },
    ],
  },
  {
    id: 'breach',
    title: '门闩在松动',
    text: '一群丧尸从拐角涌了过来。门闩晃得厉害，再这样下去，铰链可能撑不住。',
    options: [
      { label: '用铁钉固定门框', pay: { nails: 1 }, effect: { guard: 10, noise: 2 }, result: '新钉子暂时撑住了大门。' },
      { label: '用身体抵住门', effect: { energy: -15, hp: -3 }, result: '肩膀火辣辣地疼，门总算没开。' },
      { label: '退回内屋', effect: { guard: -10, mind: -3 }, result: '外门被撞出了一道深深的凹痕。' },
    ],
  },
  ...longStories,
]

export function sceneIndex(pool: readonly Scene[]) {
  const index = new Map<string, Scene>()
  for (const scene of pool) {
    if (!scene.id || index.has(scene.id)) throw new Error('事件编号重复或为空 ' + scene.id)
    if (scene.weight != null && !(scene.weight > 0)) throw new Error('无效的事件权重 ' + scene.id)
    const last = scene.options.at(-1)
    if (!last || last.require || last.built || last.pay || last.chance || (last.effect.energy || 0) <= -10)
      throw new Error('事件必须提供无前置条件的选择 ' + scene.id)
    index.set(scene.id, scene)
  }
  return index
}
const byId = sceneIndex(scenes)
export const findScene = (id: string) => byId.get(id)!
export function drawScene(g: Game, r: Random, pool: readonly Scene[] = scenes) {
  const day = g.day - PREP_DAYS + 1
  const possible = pool.filter(
    (s) =>
      day >= (s.earliest ?? 1) &&
      day <= (s.latest ?? Infinity) &&
      (!s.when || s.when(g)) &&
      (!s.regions || s.regions.includes(g.config.region)) &&
      (!s.weather || s.weather.includes(g.weather))
  )
  const seen = new Set(g.eventsSeen)
  const fresh = possible.filter((s) => !seen.has(s.id))
  const last = g.eventsSeen.slice(-5)
  const rested = possible.filter((s) => !last.includes(s.id))
  const list = fresh.length ? fresh : rested.length ? rested : possible
  if (!list.length) return undefined
  let pick = r.float() * list.reduce((v, s) => v + (s.weight ?? 1), 0)
  return list.find((s) => (pick -= s.weight ?? 1) < 0) || list.at(-1)
}
export function blockedOption(g: Game, option: Option) {
  if (option.pay && !contains(g.inventory, option.pay)) return '缺少' + describeBag(option.pay)
  if (option.require && !g.inventory[option.require]) return '需要' + items[option.require].name
  if (option.require && !condition(g, option.require)) return '该工具需要维护'
  if (option.require === 'H05' && !g.home.nightLight) return '需已开启营地灯'
  if (option.require === 'S03' && !nightLoads(g).light) return '需安装感应灯并供电'
  if (option.require === 'S06' && !g.home.recordings.length) return '没有入口录像'
  if (option.require === 'S04' && g.home.curtain >= 2) return '观察窗被遮住'
  if (option.built === 'curtains' && !condition(g, 'cloth')) return '帘子破损'
  if (option.built && !g.built.includes(option.built)) return '需要' + projects[option.built].name
  if (option.built && !integrity(g, option.built)) return projects[option.built].name + '需要维修'
  if (option.built && !isActive(g, option.built)) return projects[option.built].name + '未供电'
  const cost = Math.max(-(option.effect.energy || 0), -(option.miss?.energy || 0))
  if (cost > g.hero.stamina && (option.pay || option.require || option.chance || cost >= 10)) return '体力不足'
  return ''
}
export function pooledEffect(g: Game, e: Effect): Effect {
  return { ...e, loot: e.loot && availableGift(g.pool, e.loot), favor: e.favor && availableGift(g.pool, e.favor) }
}
export function effectText(e: Effect) {
  const labels = { hp: '健康', mind: '精神', energy: '体力', guard: '防御', noise: '噪声' }
  const list = (Object.keys(labels) as (keyof typeof labels)[])
    .map((k) => (e[k] ? labels[k] + (e[k]! > 0 ? '+' : '') + e[k] : ''))
    .filter(Boolean)
  if (e.soil) list.push('连作负担' + (e.soil > 0 ? '+' : '') + e.soil)
  if (e.contact) list.push('结识邻居')
  if (e.loot) list.push(describeBag(e.loot))
  if (e.favor) list.push('明早获得' + describeBag(e.favor))
  return list.join(' · ')
}
