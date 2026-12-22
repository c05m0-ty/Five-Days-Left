import { test } from 'node:test'
import assert from 'node:assert/strict'
import { catalog, catalogPage, cleanFilter, filterRows, lookup, type SearchRow } from '../src/game/catalog'
import { allItems } from '../src/game/items'
import { drawScene, sceneIndex, scenes, type Scene } from '../src/game/events'
import { createGame } from '../src/game/engine'
import { Random } from '../src/game/random'

test('物品全部有唯一子类和用途标签，可用施工名、用途和中文搜索', () => {
  assert.equal(catalog.length, allItems.length)
  assert.ok(catalog.every((r) => r.sub && r.tags.length))
  assert.deepEqual(
    filterRows(catalog, { ...cleanFilter, query: '科技 监控系统', sub: '安防与通讯' }).map((row) => row.id),
    ['camera']
  )
  assert.ok(lookup.tape.tags.includes('事件用途'))
  assert.ok(lookup.bow.tags.includes('低噪声'))
  assert.deepEqual(
    filterRows(catalog, { ...cleanFilter, tag: '修缮', cat: 'material' })
      .map((row) => row.id)
      .sort(),
    ['brick', 'iron', 'tape', 'wood']
  )
})

test('扩展压力测试：600 个独立索引项的组合筛选与完整分页，仅用测试数据', () => {
  const rows = Array.from({ length: 600 }, (_, i): SearchRow => ({ ...catalog[i % catalog.length], id: 'fixture' + i }))
  const matches = filterRows(rows, { ...cleanFilter, query: '自动装备' })
  const expected = rows.filter((row) => row.search.includes('自动装备'))
  assert.ok(matches.length > 0 && matches.length < rows.length)
  assert.deepEqual(matches, expected)
  const ids = Array.from({ length: 50 }, (_, i) => catalogPage(rows, i + 1).rows)
    .flat()
    .map((r) => r.id)
  assert.equal(new Set(ids).size, 600)
  assert.equal(catalogPage(rows, 55).current, 50)
  assert.equal(catalogPage([], 3).current, 1)
})

test('扩展压力测试：64 个事件不重复抽取，按地区、天气和天数筛选，拒绝重复编号', () => {
  const g = createGame({ seed: 1, heroSeed: 10, difficulty: 'normal', region: 'suburb' })
  g.day = 5
  const pool = Array.from(
    { length: 64 },
    (_, i): Scene => ({
      ...scenes[i % scenes.length],
      earliest: undefined,
      weather: undefined,
      when: undefined,
      regions: undefined,
      id: 'test' + i,
      weight: i + 1,
    })
  )
  assert.equal(sceneIndex(pool).size, 64)
  assert.throws(() => sceneIndex([...pool, pool[0]]))
  assert.throws(() => sceneIndex([{ ...pool[0], options: [] }]))
  const r = new Random(11)
  for (let i = 0; i < pool.length; i++) g.eventsSeen.push(drawScene(g, r, pool)!.id)
  assert.equal(new Set(g.eventsSeen).size, 64)
  assert.ok(drawScene(g, r, pool))
  assert.equal(
    drawScene(g, r, [
      { ...pool[0], regions: ['rural'] },
      { ...pool[1], earliest: 2 },
      { ...pool[2], weather: ['rain'] },
    ]),
    undefined
  )
})
