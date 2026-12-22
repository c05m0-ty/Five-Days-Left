import { slots } from './persistence'
import { allowed, districts, freshProfile, nodes, skillKeys, type Branch, type Profile } from './growth'
import { RESCUE_NIGHTS, type Region } from './world'

export const profileKey = 'five-days-left.growth'
const natural = (n: number, limit = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(n) && n >= 0 && n <= limit
export function validBranch(b: Branch, region: Region) {
  return (
    !!b &&
    skillKeys.every((id) => {
      if (!natural(b[id], nodes[id].costs.length)) return false
      if (!b[id]) return true
      return allowed(region, id) && Object.entries(nodes[id].requires).every(([k, n]) => b[k as keyof Branch] >= n)
    })
  )
}
export const validId = (id: string) => typeof id === 'string' && /^[a-zA-Z0-9_-]{4,128}$/.test(id)
export function parseProfile(raw: string): Profile | null {
  try {
    const { version, profile: p }: { version: number; profile: Profile } = JSON.parse(raw)
    if (version !== 1 || !p || !natural(p.gems) || !natural(p.shards) || !natural(p.cash, nodes.cash.costs.length))
      return null
    if (
      !Array.isArray(p.claimed) ||
      !p.claimed.every(validId) ||
      new Set(p.claimed).size !== p.claimed.length ||
      !natural(p.wins, p.claimed.length)
    )
      return null
    if (!districts.every((k) => validBranch(p.regions[k], k) && natural(p.best[k], RESCUE_NIGHTS))) return null
    const last = p.last
    if (
      last !== null &&
      (!last ||
        last.id !== p.claimed.at(-1) ||
        !districts.includes(last.region) ||
        !['won', 'lost', 'retired'].includes(last.outcome) ||
        ![last.gems, last.shards, last.elapsed, last.nights].every((n) => natural(n)))
    )
      return null
    return p
  } catch {
    return null
  }
}
export function loadProfile() {
  try {
    return parseProfile(slots().getItem(profileKey) || '') || freshProfile()
  } catch {
    return freshProfile()
  }
}
export function storeProfile(profile: Profile) {
  try {
    const old = slots().getItem(profileKey)
    if (old && !parseProfile(old)) slots().setItem(profileKey + '.backup', old)
    slots().setItem(profileKey, JSON.stringify({ version: 1, profile }))
    return true
  } catch {
    return false
  }
}
