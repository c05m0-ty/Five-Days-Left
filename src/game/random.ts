/** Seeded, serializable pseudo-random streams for reproducible runs and maps. */
export class Random {
  state: number
  constructor(seed: number) {
    this.state = seed >>> 0
  }
  float() {
    let t = this.state = (this.state + 0x6d2b79f5) >>> 0
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  int(lo: number, hi: number) {
    return lo + Math.floor(this.float() * (hi - lo + 1))
  }
  chance(p: number) {
    return this.float() < p
  }
  pick<T>(list: readonly T[]): T {
    return list[this.int(0, list.length - 1)]
  }
  shuffle<T>(list: readonly T[]): T[] {
    const result = list.slice()
    for (let i = result.length - 1; i > 0; i--) {
      const j = this.int(0, i)
      ;[result[i], result[j]] = [result[j], result[i]]
    }
    return result
  }
}

export const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n))
export const freshSeed = () => Math.floor(Math.random() * 900000) + 100000
