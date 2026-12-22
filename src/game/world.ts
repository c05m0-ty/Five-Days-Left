import { DAY_SECONDS } from './time'
import { Random } from './random'

export const PREP_DAYS = 5
export const RESCUE_NIGHTS = 100
export const PREP_TIME = DAY_SECONDS
export const SURVIVAL_TIME = DAY_SECONDS
export const WATER_RATION = 2

export const regions = {
  rural: {
    name: '乡村',
    place: '柳溪村',
    cash: 2250,
    freight: [2, 4],
    swarm: 0.7,
    tech: 0.36,
    supply: '食物充足，科技稀缺',
    danger: '较少',
  },
  suburb: {
    name: '郊区',
    place: '青枫镇',
    cash: 3200,
    freight: [1, 3],
    swarm: 1,
    tech: 0.8,
    supply: '各类物资均衡',
    danger: '适中',
  },
  city: {
    name: '城区',
    place: '临江市',
    cash: 4350,
    freight: [1, 2],
    swarm: 1.32,
    tech: 1,
    supply: '物资丰富，科技发达',
    danger: '密集',
  },
} as const
export type Region = keyof typeof regions
export const difficulties = {
  easy: { name: '轻松', supply: 1.32, swarm: 0.72, budget: 1.18, tip: '物资更充足，尸群更少，适合首次生存。' },
  normal: { name: '标准', supply: 1, swarm: 1, budget: 1, tip: '常规物资与尸群，谨慎分配每一天。' },
  hard: { name: '绝境', supply: 0.7, swarm: 1.38, budget: 0.8, tip: '物资紧缺，尸群密集，每次选择都很关键。' },
} as const
export type Difficulty = keyof typeof difficulties
export interface Config {
  region: Region
  difficulty: Difficulty
  seed: number
  heroSeed: number
}
export const startingCash = (c: Config) =>
  Math.round((regions[c.region].cash * difficulties[c.difficulty].budget) / 10) * 10
export const swarmFactor = (c: Config) => regions[c.region].swarm * difficulties[c.difficulty].swarm

export const perks = {
  craft: { name: '木工', text: '施工与修缮耗时减少 30%' },
  sales: { name: '店员', text: '线下采购价格降低 10%' },
  medic: { name: '护士', text: '医疗品恢复的健康增加 50%' },
  runner: { name: '骑手', text: '外出行动的体力消耗降低 30%' },
  scout: { name: '摄影师', text: '擅长观察，搜索遇袭率降低 9%' },
  night: { name: '保安', text: '每晚抵挡额外 5 点冲击' },
  chef: { name: '厨师', text: '精打细算，隔夜少消耗 1 份食物' },
}
export type Perk = keyof typeof perks
export function generateHero(seed: number) {
  const r = new Random(seed)
  const identity = r.pick([
    ['林远', 0],
    ['沈青', 1],
    ['陆川', 2],
    ['夏宁', 3],
    ['周野', 4],
    ['程雪', 5],
    ['陈默', 0],
    ['许知夏', 3],
    ['方启', 4],
    ['江晚', 1],
    ['戚然', 5],
    ['邱阳', 2],
  ] as const)
  const perk = r.pick(Object.keys(perks) as Perk[])
  const food = r.pick([2, 3, 3, 3, 4])
  return {
    name: identity[0],
    face: identity[1],
    age: r.int(21, 38),
    perk,
    hp: r.int(81, 100),
    stamina: r.int(76, 94) + (food - 2) * 3,
    mind: r.int(63, 94),
    food,
  }
}
export type Hero = ReturnType<typeof generateHero>
export function candidates(firstSeed: number) {
  const list = [{ seed: firstSeed, hero: generateHero(firstSeed) }]
  const rng = new Random(firstSeed ^ 0x837126)
  for (let n = 0; list.length < 3 && n < 512; n++) {
    const seed = rng.int(100000, 999999),
      hero = generateHero(seed)
    if (!list.some((row) => row.hero.face === hero.face || row.hero.perk === hero.perk)) list.push({ seed, hero })
  }
  return list
}

export { placeInfo, type PlaceId } from './places'
export { generateWorld, type Site, type World } from './map'
export { MW, MH } from './land'

export const weatherData = {
  clear: { name: '晴朗', help: '视野良好，适合行动。' },
  rain: { name: '降雨', help: '雨声掩护，遇袭率降低 6%。集雨桶额外产水。' },
  fog: { name: '浓雾', help: '视线受阻，遇袭率增加 8%。手电筒可抵消。' },
  heat: { name: '酷暑', help: '灾后今晚多消耗 1 份水。' },
}
export type Weather = keyof typeof weatherData
