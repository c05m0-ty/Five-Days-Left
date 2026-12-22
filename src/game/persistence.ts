// The standalone trial deliberately cannot read or write a player's real slots.
// The production game uses the original keys so old offline saves can migrate.
type Slots = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
const data = new Map<string, string>()
const temporary: Slots = {
  getItem: (key) => data.get(key) ?? null,
  setItem: (key, value) => {
    data.set(key, value)
  },
  removeItem: (key) => {
    data.delete(key)
  },
}
export function slots(): Slots {
  return import.meta.env?.MODE === 'review' ? temporary : localStorage
}
