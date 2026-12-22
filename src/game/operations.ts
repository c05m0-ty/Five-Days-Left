import { yuan } from './currency'
import { atlasFor } from './map'
import { at, col, row, Rock } from './land'
import { devices, deviceIds, type DeviceId } from './devices'
import {
  farmPlan,
  active,
  condition,
  detachBlock,
  drawPower,
  installBlock,
  irrigationNeed,
  onSite,
  property,
  rawCapacity,
  wear,
  type Socket,
} from './homestead'
import { tenths, contains, describeBag, items, merge, put, type Inventory, type ItemId } from './items'
import { activeZone, energyCost, journeyFor } from './navigation'
import { PREP_DAYS } from './world'
import type { Game } from './state'

export type SectionKey = 'water' | 'garden' | 'power' | 'kitchen' | 'security' | 'tools' | 'transport' | 'comfort'
export const sections: Record<SectionKey, string> = {
  water: '储水净化',
  garden: '种植',
  power: '供电',
  kitchen: '厨房',
  security: '侦察值守',
  tools: '工坊',
  transport: '运输',
  comfort: '居家',
}
export const groupKey: Record<string, SectionKey> = {
  P: 'power',
  W: 'water',
  A: 'garden',
  F: 'kitchen',
  S: 'security',
  M: 'tools',
  T: 'transport',
  H: 'comfort',
}
export type Operation = {
  key: SectionKey
  code: string
  label: string
  detail: string
  time: number
  energy: number
  noise: number
  watts: number
  need: Inventory
  blocked: string
  device?: DeviceId
}
type Spec = Partial<Pick<Operation, 'time' | 'energy' | 'noise' | 'watts' | 'need' | 'device'>> & {
  socket?: Socket
  stop?: string | false | 0 | undefined
}
type Prepared = Operation & { run: () => void }
const highLoad: DeviceId[] = ['P01', 'P02', 'P05', 'W01', 'T06']
export function operations(g: Game): Prepared[] {
  const list: Prepared[] = [],
    b = g.home,
    bag = g.inventory,
    lot = property(g.config)
  const post = g.day >= PREP_DAYS,
    grid = !post
  const mounted = (id: DeviceId) => onSite(g, id)
  const ready = (id: DeviceId) => active(g, id)
  function add(key: SectionKey, code: string, label: string, detail: string, s: Spec, run: () => void) {
    const { time = 0, energy = 0, noise = 0, watts = 0, need = {}, socket = 'low', device } = s
    const power = drawPower(g, watts, socket)
    const blocked =
      s.stop ||
      (!contains(bag, need)
        ? '需要' + describeBag(need)
        : !power
          ? socket === 'pump'
            ? '需户外储能或燃油发电'
            : socket === 'ac'
              ? '需交流电，蓄电池还需逆变器和 1 格转换电量'
              : socket === 'dc'
                ? '需储能电源或蓄电池'
                : '低压电量不足'
          : time > g.seconds
            ? '今日时间不足'
            : energy > g.hero.stamina
              ? '体力不足'
              : '')
    list.push({
      key,
      code,
      label,
      detail,
      time,
      energy,
      noise: post ? noise : 0,
      watts,
      need,
      blocked,
      device,
      run: () => {
        if (blocked || !power) return
        b.charge = power
        g.seconds -= time
        g.hero.stamina -= energy
        if (post) g.noise += noise
        merge(bag, need, -1)
        run()
      },
    })
  }
  for (const id of deviceIds) {
    if (!bag[id]) continue
    const d = devices[id],
      key = groupKey[id[0]]
    if (d.slots >= 0) {
      if (mounted(id)) {
        add(
          key,
          'remove:' + id,
          '收起',
          id === 'H01' ? '拆下的窗贴无法再次使用。' : '空出 ' + d.slots + ' 格位置。',
          { device: id, time: 12, energy: 1, stop: detachBlock(g, id) },
          () => {
            b.mounted = b.mounted.filter((n) => n !== id)
            b.disabled = b.disabled.filter((n) => n !== id)
            if (id === 'T06' && b.haul === 'trike') b.haul = 'auto'
            if (id === 'H01') {
              b.curtain = 0
              put(bag, 'H01', -1)
            }
          }
        )
        if (['F01', 'S03', 'S06', 'H02', 'A03'].includes(id)) {
          const off = b.disabled.includes(id)
          add(key, 'toggle:' + id, off ? '恢复运行' : '暂停运行', '待机时不消耗电量或电池。', { device: id }, () => {
            b.disabled = off ? b.disabled.filter((n) => n !== id) : [...b.disabled, id]
          })
        }
      } else
        add(
          key,
          'install:' + id,
          '安装',
          '占 ' + d.slots + ' 格。',
          {
            device: id,
            time: highLoad.includes(id) ? 42 : 20,
            energy: highLoad.includes(id) ? 7 : 3,
            stop: installBlock(g, id),
          },
          () => {
            b.mounted.push(id)
            if (id === 'H01') b.curtain = 1
            if (id === 'S02' && !b.alarm && !conditionUsed(g, id)) {
              b.alarm = 5
              b.wear[id] = 100
            }
          }
        )
    }
  }
  const src = g.world.sites.find((s) => s.id === lot.source)!
  const route = journeyFor(g, src, { strategy: 'fast', bike: false })
  const spare = rawCapacity(g) - b.raw
  if (!b.source) {
    add(
      'water',
      'source',
      '勘查水源',
      '走访' + src.name + (lot.well ? '，寻找可用的井。' : '，寻找取水点。') + '含步行往返。',
      {
        time: route.time + 16,
        energy: energyCost(g, route.energy + 3),
      },
      () => {
        b.source = true
        b.outings++
      }
    )
  } else {
    const waterSource = lot.well ? '水井' : '取水点'
    const stop = b.fetched ? '今天已取过水' : spare <= 0 ? '原水容器已满' : ''
    const amount = Math.min(
      spare,
      bag.bucket || g.built.includes('filter') || g.built.includes('rain') || mounted('W01') ? 9 : 6
    )
    const collect = (n: number) => {
      b.raw += n
      b.fetched = true
      b.outings++
    }
    add(
      'water',
      'fetch',
      '提水',
      '从' + waterSource + '带回 ' + amount + ' 份原水，每天一次。',
      {
        time: Math.ceil(route.time * 0.56) + 22,
        energy: energyCost(g, 12 + Math.floor(route.energy / 2)),
        noise: 2,
        stop,
      },
      () => collect(amount)
    )
    if (ready('W04'))
      add(
        'water',
        'W04',
        '手压取水',
        '原水 +' + Math.min(14, spare) + '，与其他取水方式共用当日水源。',
        {
          device: 'W04',
          time: 32,
          energy: 8,
          noise: 1,
          stop,
        },
        () => {
          collect(Math.min(14, spare))
          wear(g, 'W04', 3)
        }
      )
    if (bag.W05)
      add(
        'water',
        'W05',
        '电泵取水',
        '原水 +' + Math.min(spare, 22) + '，大容量容器可多装水。',
        {
          device: 'W05',
          time: 26,
          energy: 3,
          watts: 3,
          socket: 'pump',
          noise: 6,
          stop: stop || (!condition(g, 'W05') && '需要检修水泵'),
        },
        () => {
          collect(Math.min(22, spare))
          wear(g, 'W05', 6)
        }
      )
  }
  if (grid)
    add(
      'water',
      'tap',
      '储存自来水',
      '灾前填满可用原水容器。',
      { time: 20, energy: 2, stop: spare <= 0 && '容器已满' },
      () => {
        b.raw = rawCapacity(g)
      }
    )
  if (g.built.includes('filter') || mounted('W06'))
    add(
      'water',
      'filter',
      '装入滤芯',
      '增加 80 份净化余量，沉淀后的原水会减少磨损。',
      {
        time: 15,
        energy: 2,
        need: { filter: 1 },
        stop: b.cartridge > 20 && '滤芯余量仍高于 20',
      },
      () => {
        b.cartridge += 80
      }
    )

  if (g.built.includes('garden')) {
    const free = lot.maxBeds - b.beds.length
    const extraWater = (n: number) => (b.watered ? irrigationNeed(g, b.beds.length + n) - irrigationNeed(g) : 0)
    const watering = (n: number) => (extraWater(n) ? '今日已浇水，另需 ' + extraWater(n) + ' 份原水。' : '')
    const plant = (n: number) => {
      b.raw -= extraWater(n)
      b.clearRaw = Math.min(b.raw, b.clearRaw)
      b.beds.push(...Array(n).fill(15))
    }
    add(
      'garden',
      'sow',
      '手工补种',
      '一包种子种一块地，可收 15 茬。' + watering(1),
      {
        time: 35,
        energy: 8,
        need: { seeds: 1 },
        stop: free === 0 ? '没有空位' : extraWater(1) > b.raw ? '补种缺原水' : '',
      },
      () => plant(1)
    )
    if (post)
      add(
        'garden',
        'retain',
        '留种育苗',
        '现有菜园收成 ' + b.produce + ' 份。消耗 2 份换 1 包蔬菜种子，计入今日消耗。',
        { time: 25, energy: 5, stop: b.produce < 2 ? '需 2 份菜园收成' : '' },
        () => {
          b.produce = tenths(b.produce - 2)
          g.loose.food = tenths(g.loose.food - 2)
          g.campaign.retained += 2
          put(bag, 'seeds')
        }
      )
    if (bag.A06) {
      const n = Math.max(2, Math.min(free, bag.seeds || 0, 4))
      add(
        'garden',
        'A06',
        '机械播种',
        '一次种下 ' + n + ' 块地。' + watering(n),
        {
          device: 'A06',
          time: 40,
          energy: 10,
          need: { seeds: n },
          stop: !lot.field
            ? '没有连片农田'
            : free < 2
              ? '至少需要两块空地'
              : !condition(g, 'A06')
                ? '播种机待修'
                : extraWater(n) > b.raw
                  ? '补种缺原水'
                  : '',
        },
        () => {
          plant(n)
          wear(g, 'A06', 10)
        }
      )
    }
    const need = irrigationNeed(g)
    add(
      'garden',
      'water',
      '浇灌菜园',
      '使用 ' + need + ' 份原水，供今晚收成。',
      {
        time: ready('A01') ? 8 : 24,
        energy: ready('A01') ? 1 : 5,
        stop: !post
          ? '危机爆发后开始收获'
          : !b.beds.length
            ? '需补种'
            : b.watered || g.weather === 'rain'
              ? '今日无需浇灌'
              : b.raw < need
                ? '原水不够'
                : '',
      },
      () => {
        b.raw -= need
        b.clearRaw = Math.min(b.clearRaw, b.raw)
        b.watered = true
        if (ready('A01')) wear(g, 'A01', 5)
      }
    )
    if (!ready('A02'))
      add(
        'garden',
        'soil',
        '查看土壤',
        '检查墒情和连作减产。',
        { time: 10, energy: 2, stop: b.checkedSoil && '今日已检查' },
        () => {
          b.checkedSoil = true
        }
      )
    if (mounted('A03'))
      add(
        'garden',
        'timer',
        '更换电池',
        '可自动浇灌 10 次，雨天和手动浇水后不触发。',
        {
          device: 'A03',
          time: 8,
          need: { battery: 1 },
          stop: b.timer > 0 && '电池还有余量',
        },
        () => {
          b.timer = 10
        }
      )
    add(
      'garden',
      'rotate',
      '轮作松土',
      '消除连续种植造成的减产。',
      { time: 32, energy: 8, stop: b.soil < 6 && '当前土壤肥力正常' },
      () => {
        b.soil = 0
      }
    )
  }

  if (g.built.includes('generator') && (g.structures.generator ?? 100) > 0)
    add(
      'power',
      'crank',
      '手摇发电',
      '补满 3 格低压电。',
      { time: 36, energy: 11, noise: 1, stop: b.charge.hand >= 3 && '低压电已满' },
      () => {
        b.charge.hand = 3
      }
    )
  if (ready('P05'))
    add(
      'power',
      'fuel',
      '启动发电机',
      '获得 10 格当日临时电力，入夜后关机。',
      {
        device: 'P05',
        time: 33,
        energy: 4,
        noise: 9,
        need: { fuel: 1 },
        stop: b.charge.motor > 0 ? '发电机仍在运行' : grid ? '市电正常' : '',
      },
      () => {
        b.charge.motor = 10
        wear(g, 'P05', 12)
      }
    )
  for (const [device, key, max] of [
    ['P01', 'portable', 10],
    ['P02', 'bank', 12],
  ] as const) {
    if (!ready(device)) continue
    const extra = Math.min(max - b.charge[key], grid ? max : b.charge.motor)
    add(
      'power',
      'fill:' + device,
      '充电',
      '由' + (grid ? '市电' : '发电机') + '补充 ' + extra + ' 格。',
      { device, time: 28, stop: b.charge[key] >= max ? '已经充满' : extra <= 0 ? '需燃油发电机，或等待光伏补电' : '' },
      () => {
        if (!grid) b.charge.motor -= extra
        b.charge[key] += extra
      }
    )
  }
  if (bag.powerbank && post) {
    const addend = Math.min(
      bag.powerbank * 4 - b.charge.pack,
      b.charge.hand + b.charge.motor + (ready('P01') ? b.charge.portable : 0) + (ready('P02') ? b.charge.bank : 0)
    )
    add(
      'power',
      'recharge',
      '给移动电源充电',
      '转存其他电源的余电，保留给低压设备。',
      { time: 12, stop: addend <= 0 && '无空位或其他储能不足' },
      () => {
        let left = addend
        for (const id of ['motor', 'hand', 'portable', 'bank'] as const) {
          if ((id === 'portable' && !ready('P01')) || (id === 'bank' && !ready('P02'))) continue
          const used = Math.min(left, b.charge[id])
          left -= used
          b.charge[id] -= used
          b.charge.pack += used
        }
      }
    )
  }
  if (bag.F02)
    add(
      'kitchen',
      'cold',
      '补充冷源',
      '外出携带保温箱，保鲜 2 天，占 1 个背包格。',
      {
        device: 'F02',
        time: 20,
        energy: 2,
        watts: grid ? 0 : 1,
        socket: 'dc',
        stop: post && !ready('F01') ? '需要运行中的车载冰箱' : b.cold > 0 ? '仍在保温' : '',
      },
      () => {
        b.cold = 2
      }
    )
  if (ready('F03')) {
    for (const item of ['rice', 'cereal'] as const)
      add(
        'kitchen',
        'seal:' + item,
        '密封' + items[item].name,
        '转存 ' + items[item].food + ' 份密封口粮，每次用一个袋子。',
        {
          device: 'F03',
          time: 22,
          energy: 2,
          watts: 1,
          socket: 'ac',
          need: { [item]: 1, ...(b.bags ? {} : { F04: 1 }) },
        },
        () => {
          if (!b.bags) b.bags = 20
          b.bags--
          b.sealed = tenths(b.sealed + items[item].food!)
        }
      )
  }
  if (ready('F05')) {
    for (const item of ['apple', 'potato'] as const)
      add(
        'kitchen',
        'dry:' + item,
        '烘干' + items[item].name,
        '得到 ' + items[item].food + ' 份耐储藏干粮。',
        { device: 'F05', time: 52, energy: 2, watts: 4, socket: 'ac', need: { [item]: 1 } },
        () => {
          b.sealed = tenths(b.sealed + items[item].food!)
          wear(g, 'F05', 6)
        }
      )
    add(
      'kitchen',
      'dry:crop',
      '烘干收成',
      '将 4 份散装食物转为干粮。',
      { device: 'F05', time: 44, watts: 3, socket: 'ac', stop: g.loose.food < 4 && '需 4 份散装食物' },
      () => {
        g.loose.food = tenths(g.loose.food - 4)
        b.produce = Math.min(b.produce, g.loose.food)
        b.sealed += 4
        wear(g, 'F05', 6)
      }
    )
  }
  if (ready('F06'))
    add(
      'kitchen',
      'mill',
      '磨粉开灶',
      '一份谷物加工为 4 份可配给的口粮。',
      { device: 'F06', time: 38, energy: 9, need: { grain: 1 }, noise: 1 },
      () => {
        g.loose.food += 4
      }
    )

  if (post) {
    if (!b.contact)
      add(
        'security',
        'meet',
        '结识邻居',
        '在附近发出联系信号，开启邻里交换。',
        { time: 55, energy: 8, noise: 3 },
        () => {
          b.contact = true
        }
      )
    const rotation = (g.day - PREP_DAYS) % 5
    for (const [id, n, cost] of [
      ['wood', 2, 7],
      ['cookies', 2, 8],
      ['seeds', 1, 6],
      ['filter', 1, 12],
      ['bandage', 1, 8],
    ] as const) {
      if (!g.pool.includes(id)) continue
      const stop = !b.contact
        ? '先结识邻居'
        : g.campaign.traded
          ? '本轮已交换，' + (5 - rotation) + ' 天后重开'
          : g.loose.water < cost
            ? '需要散装饮水 ' + cost + ' 份'
            : ''
      add(
        'security',
        'trade:' + id,
        '换取' + items[id].name + ' ×' + n,
        '给邻居 ' + cost + ' 份散装饮水。每 5 天限换一次，水量从今日自给盈余扣除。',
        { time: 24, energy: 4, noise: 1, stop },
        () => {
          g.loose.water = tenths(g.loose.water - cost)
          g.campaign.sharedWater += cost
          g.campaign.traded = true
          put(bag, id, n)
        }
      )
    }
  }
  if (bag.S01)
    add(
      'security',
      'call',
      '询问邻居',
      '获知附近几处地点路况，今天到这些地点遇袭率降低 5 个百分点。',
      {
        device: 'S01',
        time: 12,
        need: { battery: 1 },
        stop: !post ? '灾后可用' : !b.contact ? '先在店内踩点、打工或帮助邻居' : b.radioUsed ? '今天已联系过' : '',
      },
      () => {
        b.radioUsed = true
        for (const s of g.world.sites
          .filter((s) => s.id !== 'home')
          .sort((a, b) => a.distance - b.distance)
          .slice(0, 3))
          b.intel[s.id] = Math.max(b.intel[s.id] || 0, 5)
      }
    )
  if (ready('S02')) {
    add(
      'security',
      'alarm',
      '更换电池',
      '可值守 7 夜。',
      { device: 'S02', time: 10, need: { battery: 1 }, stop: b.alarm > 0 && '门磁仍有电' },
      () => {
        b.alarm = 7
      }
    )
    add(
      'security',
      'ring',
      b.alarmLoud ? '切换静音' : '切换外放',
      b.alarmLoud ? '静音时提前约 10 分钟预警。' : '外放时提前约 14 分钟预警，入夜噪声 +3。',
      { device: 'S02' },
      () => {
        b.alarmLoud = !b.alarmLoud
      }
    )
  }
  if (bag.S04)
    for (const site of g.world.sites.slice(1)) {
      add(
        'security',
        'watch:' + site.id,
        '观察' + site.name,
        '查看附近道路，今天到这里遇袭率降低 8 个百分点。',
        {
          device: 'S04',
          time: 16,
          energy: 2,
          stop: !post
            ? '灾后可用'
            : g.weather === 'fog'
              ? '浓雾遮蔽'
              : b.curtain >= 2
                ? '两面窗户均被遮住'
                : g.seconds < 50
                  ? '天色太暗'
                  : site.distance > 2300
                    ? '目标在视野外'
                    : !clearView(g, site.gate)
                      ? '建筑或山体遮挡'
                      : (b.intel[site.id] || 0) >= 8
                        ? '今天已观察'
                        : '',
        },
        () => {
          b.intel[site.id] = 8
        }
      )
    }
  if (bag.S05)
    add(
      'security',
      'gps',
      grid ? '预载地图' : '更新路线',
      '预载覆盖全部地点。灾后仅使用走过的路线，减少迷路时间。',
      {
        device: 'S05',
        time: 18,
        need: grid ? {} : { battery: 1 },
        stop: b.navigation >= 6 ? '导航电量充足' : post && !b.visited.length ? '先走访至少一处地点' : '',
      },
      () => {
        b.navigation = 6
        if (grid) b.visited = g.world.sites.slice(1).map((s) => s.id)
      }
    )
  if (mounted('S06') || b.recordings.length)
    add(
      'security',
      'review',
      '回看入口',
      '复查最近记录，降低今日噪声 3 点。断电仍可读取存档。',
      {
        device: 'S06',
        time: 10,
        stop: !b.recordings.length ? '还没有外出录像' : b.reviewed ? '已经回看' : '',
      },
      () => {
        b.reviewed = true
        g.noise = Math.max(0, g.noise - 3)
      }
    )

  if (bag.M01) {
    add(
      'tools',
      'mode:drill',
      b.workMode === 'drill' ? '改用手工' : '优先电钻',
      '木作和装配节省 24 分钟，施工噪声额外 +3。',
      { device: 'M01', stop: b.workMode !== 'drill' && !b.drill && '电池耗尽' },
      () => {
        b.workMode = b.workMode === 'drill' ? 'hand' : 'drill'
      }
    )
    add(
      'tools',
      'drill',
      '电钻充电',
      '充满后可连续施工 3 次。',
      { device: 'M01', time: 25, watts: 2, socket: 'dc', stop: b.drill >= 3 && '电池已满' },
      () => {
        b.drill = 3
      }
    )
  }
  if (bag.M02)
    add(
      'tools',
      'saw',
      '回收家具',
      '获得木板 ×1，剩余可拆家具 ' + b.salvage + ' 件。',
      {
        device: 'M02',
        time: bag.hammer ? 25 : 46,
        energy: 9,
        noise: 1,
        stop: !b.salvage ? '已拆完可回收家具' : !condition(g, 'M02') ? '锯刃严重受损' : '',
      },
      () => {
        b.salvage--
        put(bag, 'wood')
        wear(g, 'M02', 15)
      }
    )
  if (bag.M04)
    for (const id of ['axe', 'shovel', 'M02'] as const)
      if (bag[id]) {
        const n = condition(g, id)
        add(
          'tools',
          'sharpen:' + id,
          '修磨' + items[id].name,
          '恢复 40 点耐久。',
          {
            device: 'M04',
            time: ready('M03') ? 12 : 22,
            energy: 4,
            stop: n === 100 ? '无需修磨' : !n ? '严重损坏，无法修磨' : '',
          },
          () => {
            wear(g, id, -40)
          }
        )
      }
  if (bag.M05)
    add(
      'tools',
      'winch',
      '清理路障',
      '当天第一次清障可用，消除当日瓦砾路段额外消耗。',
      {
        device: 'M05',
        time: 40,
        energy: bag.T01 ? 6 : 11,
        noise: 4,
        need: { rope: 1 },
        stop: b.cleared ? '已经清理' : !post ? '灾后可用' : !hasObstacle(g) ? '附近没有可清理的瓦砾' : '',
      },
      () => {
        b.cleared = true
        b.outings++
      }
    )
  if (bag.M06)
    add(
      'tools',
      'mode:rivet',
      b.workMode === 'rivet' ? '改用手工' : '优先铆接',
      '金属修缮节省 12 分钟并降低噪声，余 ' + b.rivets + ' 组铆钉。',
      {
        device: 'M06',
        stop: !b.rivets && b.workMode !== 'rivet' && '铆钉已耗尽',
      },
      () => {
        b.workMode = b.workMode === 'rivet' ? 'hand' : 'rivet'
      }
    )
  for (const id of Object.keys(b.wear) as ItemId[]) {
    const inUse = (id === 'blanket' && g.built.includes('bed')) || (id === 'cloth' && g.built.includes('curtains'))
    if ((!bag[id] && !mounted(id as DeviceId) && !inUse) || condition(g, id) >= 100) continue
    const fabric = id === 'cloth' || id === 'blanket' || items[id].slots || items[id].armor || id === 'T03'
    if ((fabric && !bag.H06) || ['axe', 'shovel', 'M02'].includes(id)) continue
    const simple = id === 'W02' || id === 'A01'
    const rivet = id === 'W01' && b.workMode === 'rivet' && b.rivets > 0
    const units = ready('M03') ? 1 : 2
    const need: Inventory = fabric
      ? { cloth: 1 }
      : simple || rivet
        ? {}
        : (bag.parts || 0) >= units
          ? { parts: units }
          : { tape: units }
    add(
      fabric ? 'comfort' : 'tools',
      'service:' + id,
      (simple ? '清理' : fabric ? '缝补' : '检修') + items[id].name,
      '恢复全部耐久。',
      { time: simple ? 20 : 32, energy: 6, need, device: fabric ? 'H06' : undefined },
      () => {
        b.wear[id] = 100
        if (rivet) b.rivets--
      }
    )
  }

  for (const choice of ['cart', 'trike'] as const) {
    const id = choice === 'cart' ? 'T01' : 'T06'
    if (!bag[id] || (choice === 'trike' && !mounted('T06'))) continue
    const used = b.haul === choice
    add(
      'transport',
      'mode:' + choice,
      used ? '停放在家' : '下次出行使用',
      choice === 'cart' ? '平路增加搬运量，泥泞和便桥限制载重。' : '三轮车需铺装路或土路。小径和便桥需要折叠车转运。',
      {
        device: id,
        stop: !used && choice === 'trike' && !b.trike && '请先充电',
      },
      () => {
        b.haul = used ? 'auto' : choice
      }
    )
  }
  if (mounted('T06'))
    add(
      'transport',
      'chargeBike',
      '车辆充电',
      '充满可出行 4 趟。',
      { device: 'T06', time: 42, watts: 5, socket: 'pump', stop: b.trike >= 4 && '已充满' },
      () => {
        b.trike = 4
      }
    )
  if (bag.T04)
    add(
      'transport',
      'air',
      '打气',
      '胎压恢复正常。',
      {
        device: 'T04',
        time: 12,
        energy: 2,
        stop: !bag.bike ? '没有自行车' : !b.tire ? '先补胎' : b.tire >= 6 ? '胎压正常' : '',
      },
      () => {
        b.tire = 6
      }
    )
  if (bag.bike)
    add(
      'transport',
      'patch',
      '修补车胎',
      '修复破损后仍需补气。',
      { device: 'T05', time: 24, energy: 4, need: { T05: 1 }, stop: b.tire > 0 ? '轮胎没有破损' : '' },
      () => {
        b.tire = 1
      }
    )
  if (bag.bike && b.tire < 6) {
    const service = g.world.sites.find((s) => s.id === 'garage') || g.world.sites.find((s) => s.id === 'hardware')!
    const ride = journeyFor(g, service, { strategy: 'fast', bike: false })
    if (grid)
      add(
        'transport',
        'shopBike',
        '去修车铺',
        '步行推车到' + service.name + '检修并打气，花费 ¥35。',
        { time: ride.time + 20, energy: ride.energy + 3, stop: g.money < 35 && '资金不足' },
        () => {
          g.money = yuan(g.money - 35)
          g.stats.spent = yuan(g.stats.spent + 35)
          b.tire = 6
          b.outings++
        }
      )
    else if (b.garage || service.scouted || b.visited.includes(service.id))
      add(
        'transport',
        'fixBike',
        '借用维修工具',
        b.garage ? '在自家车库检修轮胎。' : '步行推车到' + service.name + '检修并打气。',
        {
          time: b.garage ? 38 : ride.time + 38,
          energy: b.garage ? 6 : ride.energy + 5,
          noise: 2,
          need: !b.tire ? { tape: 1 } : {},
        },
        () => {
          b.tire = 6
          if (!b.garage) b.outings++
        }
      )
  }
  if (ready('H01')) {
    if (b.curtain === 1 && (bag.H01 || 0) > 1)
      add(
        'comfort',
        'cover',
        '覆盖观察窗',
        '遮挡更多灯光，也会挡住望远镜。撕下后不可回收。',
        { device: 'H01', time: 12, energy: 2, need: { H01: 1 } },
        () => {
          b.curtain = 2
        }
      )
    if (b.curtain === 2)
      add('comfort', 'uncover', '留出观察窗', '恢复望远镜视野。', { device: 'H01', time: 10 }, () => {
        b.curtain = 1
      })
  }
  if (ready('H03'))
    add(
      'comfort',
      'clean',
      '清理坐便器',
      '换袋后可使用 4 晚。',
      { device: 'H03', time: 18, energy: 3, need: { liners: 1 }, stop: !b.dirty && '已经清理过' },
      () => {
        b.dirty = 0
      }
    )
  if (ready('H04'))
    add(
      'comfort',
      'dryMat',
      '晾晒隔热垫',
      '恢复雨夜保温效果。',
      { device: 'H04', time: 20, stop: b.dryMat ? '垫子是干的' : g.weather === 'rain' ? '还在下雨' : '' },
      () => {
        b.dryMat = true
      }
    )
  if (bag.H05) {
    add(
      'comfort',
      'chargeLight',
      '给灯充电',
      '充满可照明 3 夜。',
      { device: 'H05', time: 15, watts: 1, stop: b.lantern >= 3 && '电池已满' },
      () => {
        b.lantern = 3
      }
    )
    add(
      'comfort',
      'light',
      '开启营地灯',
      '今晚精神 +4，未遮光时更易被发现。',
      { device: 'H05', stop: !post ? '灾后可用' : b.nightLight ? '已经打开' : !b.lantern ? '请先充电' : '' },
      () => {
        b.nightLight = true
        b.lantern--
      }
    )
  }
  return list
}
export function clearView(g: Game, gate: number) {
  const atlas = atlasFor(g.world)
  const home = g.world.sites[0].gate
  const dx = col(gate) - col(home),
    dy = row(gate) - row(home)
  const steps = Math.max(Math.abs(dx), Math.abs(dy))
  for (let i = 1; i < steps; i++) {
    const x = Math.round(col(home) + (dx * i) / steps)
    const y = Math.round(row(home) + (dy * i) / steps)
    if (atlas.terrain[at(x, y)] === Rock) return false
    if (atlas.plots[at(x, y)]) {
      const building = [...atlas.blocks, ...g.world.sites.slice(1)].find(
        (lot) => lot.gate !== gate && x >= lot.left && x < lot.left + lot.w && y >= lot.top && y < lot.top + lot.h
      )
      if (building && (!('id' in building) || !['park', 'farm', 'orchard'].includes(building.id))) return false
    }
  }
  return true
}
function conditionUsed(g: Game, id: DeviceId) {
  return g.home.wear[id] !== undefined
}
function hasObstacle(g: Game) {
  return atlasFor(g.world).zones.some((z) => z.type === 'debris' && activeZone(z, g.day))
}
// Use exactly the same operations for single steps, preview and batched care.
export function dailyChores(source: Game, commit = false) {
  const g = commit
    ? source
    : { ...source, hero: { ...source.hero }, inventory: { ...source.inventory }, home: structuredClone(source.home) }
  const chosen: Operation[] = []
  const attempt = (code: string) => {
    const row = operations(g).find((o) => o.code === code)
    if (row && !row.blocked) {
      row.run()
      chosen.push(row)
      return true
    }
    return false
  }
  if (g.day >= PREP_DAYS && g.home.source) {
    const plan = farmPlan(g)
    const shouldWater = g.home.beds.length && g.weather !== 'rain' && !g.home.watered
    if (g.home.raw + plan.rainIn < 5 + (shouldWater ? plan.cost : 0) && !g.home.fetched) {
      if (!attempt('W04')) attempt('fetch')
    }
    if (g.home.soil >= 6 && g.home.beds.length) attempt('rotate')
    if (shouldWater && !farmPlan(g).auto) attempt('water')
  }
  return {
    actions: chosen.map((row) => row.label),
    time: chosen.reduce((n, row) => n + row.time, 0),
    energy: chosen.reduce((n, row) => n + row.energy, 0),
    noise: chosen.reduce((n, row) => n + row.noise, 0),
    preview: farmPlan(g),
  }
}
export function perform(g: Game, code: string) {
  if (code === 'routine') {
    const run = dailyChores(g, true)
    if (!run.actions.length) return { text: '', error: '目前没有可执行的日常事务。' }
    return {
      error: '',
      text:
        run.actions.join('、') +
        '已完成。今晚预计产粮 ' +
        run.preview.food +
        ' 份、净水 ' +
        run.preview.water +
        ' 份。',
    }
  }
  const op = operations(g).find((o) => o.code === code)
  if (!op || op.blocked) return { error: op?.blocked || '当前无法操作', text: '' }
  op.run()
  return { error: '', text: op.label + (op.device ? ' · ' + devices[op.device].name : '') + '。' + op.detail }
}
