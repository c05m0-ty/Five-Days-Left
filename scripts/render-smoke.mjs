/** The timings are observations for this machine, never a speed or balance gate. */
import { chromium } from 'playwright'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { mkdir, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

await mkdir('.verify', { recursive: true })
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome', headless: true })
const p = await browser.newPage({
  viewport: { width: 1440, height: 900 },
  offline: true,
  reducedMotion: 'no-preference',
})
p.setDefaultTimeout(6400)
const errors = []
p.on('pageerror', (e) => errors.push(e.message))
const button = (name) => p.getByRole('button', { name, exact: true }).first()
const tap = (name) => button(name).click()
const wait = (ms) => p.waitForTimeout(ms)
const samples = {}
// Downsample locally to compare the two rasterisation paths without retaining pixels.
async function version() {
  const terrain = p.locator('.terrain.ready')
  await terrain.waitFor()
  return terrain.evaluate((el) => {
    const c = document.createElement('canvas')
    c.width = 96
    c.height = 64
    const ctx = c.getContext('2d')
    ctx.drawImage(el, 0, 0, c.width, c.height)
    const rgb = Array.from(ctx.getImageData(0, 0, c.width, c.height).data).filter((_, i) => i % 4 !== 3)
    return { kind: el.dataset.renderer, rgb }
  })
}
const measure = async (group, op) => {
  await p.evaluate(() => {
    window.clickProbe = undefined
  })
  await op()
  await p.waitForFunction(() => Number.isFinite(window.clickProbe))
  const ms = await p.evaluate(() => window.clickProbe)
  ;(samples[group] ??= []).push(Math.round(ms))
}
const layer = async (on) => {
  await p.waitForFunction((on) => {
    const c = document.querySelector('.motion-layer')
    return !!c && c.dataset.detail === String(on) && (on ? c.width > 1 : c.width === 1)
  }, on)
}
try {
  await p.addInitScript(() => {
    localStorage.setItem('five-days-left.options', JSON.stringify({ motion: true, speed: 1, sound: false }))
    document.addEventListener(
      'click',
      () => {
        const start = performance.now()
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            window.clickProbe = performance.now() - start
          })
        )
      },
      true
    )
  })
  await p.goto(pathToFileURL(resolve('末日前五天-快速验收.html')).href)
  await tap('城区公寓')
  await p.locator('.room-sheet').waitFor()
  await wait(350)
  assert.equal(await p.locator('.terrain').count(), 0)
  for (let i = 0; i < 2; i++)
    for (const name of ['厨房', '卧室与工坊', '露台', '客厅']) await measure('room', () => tap(name))
  for (let i = 0; i < 2; i++)
    for (const name of ['物资仓库', '房屋加固', '居家休整', '设施管理']) {
      await measure('open', () => tap(name))
      await measure('close', () => tap('关闭'))
    }
  await measure('firstMap', () => p.locator('[data-world]').click())
  const fast = await version()
  assert.equal(fast.kind, 'worker')
  assert.ok(new Set(fast.rgb).size > 60)
  await layer(false)
  await tap('放大地图')
  await layer(true)
  await tap('暂停游戏')
  await layer(false)
  await tap('继续生存')
  await layer(true)
  await tap('复位视角')
  await layer(false)
  await p.locator('[data-world]').click()
  assert.equal(await p.locator('.terrain').count(), 0)
  await measure('returnMap', () => p.locator('[data-world]').click())
  await layer(false)
  await p.locator('[data-world]').click()
  await tap('返回选段')
  await tap('生存与经营')
  await tap('窗外的黑影')
  for (let i = 0; i < 6; i++) {
    await measure('event', () => tap('处理突发事件'))
    await measure('close', () => tap('关闭'))
  }
  await measure('event', () => tap('处理突发事件'))
  await measure('resolve', () => p.locator('.choice-list button').last().click())
  assert.equal(await p.locator('.alert-chip').count(), 0)
  await tap('返回选段')
  await tap('住宅样板')
  await tap('郊区住宅')
  await tap('线下采购')
  await p.locator('.travel-modal .primary').click()
  await p.locator('.passage.travel').waitFor()
  await tap('跳过过场')
  await p.locator('.venue.overview').waitFor()
  await tap('进入摊主柜台')
  await tap('柜台采购')
  await p.getByRole('searchbox').fill('袋装大米')
  for (let i = 0; i < 4; i++) for (const verb of ['添加', '减少']) await measure('cart', () => tap(verb + '袋装大米'))
  await tap('关闭')
  assert.equal(await p.locator('.terrain').count(), 0)
  assert.deepEqual(errors, [])
  const groups = Object.fromEntries(
    Object.entries(samples).map(([k, a]) => {
      const sorted = a.slice().sort((v, w) => v - w)
      return [k, { n: a.length, median: sorted[Math.floor((a.length - 1) / 2)], max: sorted.at(-1) }]
    })
  )
  await p.addInitScript(() => {
    Object.defineProperty(window, 'Worker', { configurable: true, value: undefined })
  })
  await p.reload()
  await tap('城区公寓')
  await p.locator('[data-world]').click()
  const simple = await version()
  assert.equal(simple.kind, 'canvas')
  const diff = fast.rgb.reduce((sum, n, i) => sum + Math.abs(n - simple.rgb[i]), 0) / simple.rgb.length
  assert.ok(diff < 2, 'worker vs canvas delta ' + diff)
  await writeFile(
    '.verify/frames.json',
    JSON.stringify({ browser: browser.version(), delta: diff, groups, samples }, null, 2)
  )
  console.log('动态层按缩放和遮挡启停，出行过场正常。点击后至第二帧的中位数及最大值，单位毫秒', JSON.stringify(groups))
} catch (e) {
  console.error(errors)
  await p.screenshot({ path: '.verify/frame-error.png' })
  throw e
} finally {
  await browser.close()
}
