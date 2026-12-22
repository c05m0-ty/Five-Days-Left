import { freshSeed, Random } from './random'
import { makeLand, reserveFields, separation, type Land, type Profile } from './land'
import { placeLots, type Site, type Block } from './lots'
import { layRoads, walkGraph, type Network } from './roads'
import type { Config, Region } from './world'
export type { Site } from './lots'

export interface World {
  sites: Site[]
  seed: number
  region: Region
  profile: Profile
  revision: 2
}
export interface Atlas extends Land, Network {
  sites: Site[]
  blocks: Block[]
}
type Origin = Pick<Config, 'seed' | 'region'>

// Static terrain, private lots and all road edges stay outside the autosave and
// structuredClone hot path. Each generated game receives its own mutable copy of the sites.
const cache = new Map<string, Atlas>()
export function buildAtlas({ seed, region }: Origin): Atlas {
  const r = new Random(seed ^ (region === 'city' ? 0x2d18c7 : region === 'rural' ? 0x731bc2 : 0x43acf1))
  for (let attempt = 0; attempt < 16; attempt++) {
    const land = makeLand(seed, region, r)
    const lots = placeLots(land, r)
    if (
      !lots ||
      (land.profile === 'forks' && land.crossings.length < 3) ||
      (land.profile === 'river' && land.crossings.length < 2)
    )
      continue
    reserveFields(land)
    const network = layRoads(land, lots.sites, lots.blocks, r)
    const { D } = walkGraph(network, lots.sites[0].gate, (e) => e.meters)
    for (const s of lots.sites) s.distance = D[s.gate]
    if (lots.sites.every((s) => Number.isFinite(s.distance))) return { ...land, ...lots, ...network }
  }
  throw new Error('未找到可达的地块布局')
}
export function atlasFor(c: Origin) {
  const key = c.region + '-' + c.seed
  let atlas = cache.get(key)
  if (!atlas) {
    atlas = buildAtlas(c)
    if (cache.size >= 5) cache.delete(cache.keys().next().value!)
    cache.set(key, atlas)
  }
  return atlas
}
export function generateWorld(c: Config): World {
  const { seed, region, profile, sites } = atlasFor(c)
  return { seed, region, profile, revision: 2, sites: sites.map((s) => ({ ...s })) }
}

// An explicit reroll should move the player into a recognisably different landscape.
// Limit attempts so repeated random values cannot block the setup screen.
export function nextMapSeed(current: World, draw = freshSeed) {
  let best = (current.seed + 1) % 1000000,
    bestScore = -1
  for (let attempt = 0; attempt < 6; attempt++) {
    const seed = draw()
    if (seed === current.seed) continue
    const candidate = atlasFor({ seed, region: current.region })
    const moved = separation(current.sites[0].gate, candidate.sites[0].gate)
    const different = candidate.profile !== current.profile
    if (different && moved >= 15) return seed
    const score = (different ? 150 : 0) + moved
    if (score > bestScore) {
      best = seed
      bestScore = score
    }
  }
  return best
}
