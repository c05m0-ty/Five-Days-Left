/** Verify the shipped offline file by operating the same controls as the player. */
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright'

const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome', headless: true })
const desktop = { width: 1440, height: 900 }
const page = await browser.newPage({ viewport: desktop, offline: true })
const errors = []
page.setDefaultTimeout(5500)
page.on('pageerror', (e) => errors.push(e.message))
page.on('request', (req) => {
  if (/^https?:/.test(req.url())) errors.push(req.url())
})
const hit = (name) => page.getByRole('button', { name, exact: true }).click()
const getSave = () => page.evaluate(() => JSON.parse(localStorage.getItem('five-days-left.game')).game)
const core = () => page.locator('.traveller-map .route-core').getAttribute('points')
const settle = () =>
  page.evaluate(async () => {
    for (let i = 0; i < 3; i++) await new Promise((resolve) => requestAnimationFrame(resolve))
  })
async function snapshot(name) {
  await page.mouse.move(0, 0)
  await page.waitForTimeout(310)
  await page.screenshot({ path: '.verify/map-' + name + '.png' })
}
async function loadSeed(region, seed) {
  if (await page.locator('.dock').isVisible()) {
    await hit('暂停游戏')
    await hit('保存并返回开局')
  }
  await hit(region)
  await page.locator('#seed').fill(String(seed))
  await hit('下一步 · 选择人物')
  const replace = await page.evaluate(() => !!localStorage.getItem('five-days-left.game'))
  assert.equal(await page.locator('.terrain').count(), 0)
  await hit('锁定并开始生存')
  if (replace) await hit('确认开局')
  await page.locator('.room-sheet').waitFor()
  assert.equal(await page.locator('.terrain').count(), 0)
  await page.locator('[data-world]').click()
  await page.waitForSelector('.terrain.ready')
  await page.mouse.move(0, 0)
  await settle()
  assert.equal((await getSave()).config.seed, seed)
}
async function checkPins() {
  await settle()
  const missed = await page.locator('.map-view .marker').evaluateAll((pins) =>
    pins
      .filter((pin) => {
        const r = pin.getBoundingClientRect()
        const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
        return !pin.parentElement.contains(hit)
      })
      .map((pin) => pin.parentElement.getAttribute('aria-label'))
  )
  assert.deepEqual(missed, [])
}
try {
  await mkdir('.verify', { recursive: true })
  await page.addInitScript(() =>
    localStorage.setItem('five-days-left.options', JSON.stringify({ motion: false, sound: false, speed: 1 }))
  )
  await page.goto(pathToFileURL(resolve('末日前五天.html')).href)
  await loadSeed('乡村', 0)
  await checkPins()
  await hit('地图详情')
  assert.match(await page.locator('dialog[open]').innerText(), /地图编号 0/)
  await hit('关闭')
  await hit('前往农场')
  const fast = await core()
  await snapshot('rural')
  await hit('选择备选绕行')
  assert.notEqual(await core(), fast)
  await hit('关闭')
  await loadSeed('乡村', 3)
  await hit('隐藏地标')
  assert.equal(await page.locator('.marker').count(), 0)
  await snapshot('ridge')
  await hit('显示地标')
  await hit('前往农场')
  assert.notEqual(await core(), fast)
  await hit('关闭')
  await loadSeed('乡村', 0)
  await hit('前往农场')
  assert.equal(await core(), fast)
  await hit('关闭')
  await loadSeed('城区', 1)
  await hit('路况图层')
  assert.ok(await page.locator('.risk-spot').count())
  await snapshot('city')
  await hit('前往中心医院')
  await hit('选择低暴露')
  await hit('关闭')
  await hit('放大地图')
  await hit('放大地图')
  await hit('隐藏地标')
  await settle()
  const move = async (dx, dy) => {
    const view = page.locator('.map-view')
    const { x, y, width, height } = await view.boundingBox()
    const startX = Math.round(x + width * 0.43),
      startY = Math.round(y + height * 0.39)
    const pos = () =>
      page.locator('.map-stage').evaluate((el) => {
        const m = new DOMMatrixReadOnly(getComputedStyle(el).transform)
        return { x: m.m41, y: m.m42 }
      })
    const before = await pos()
    await page.mouse.move(startX, startY)
    await page.mouse.down()
    await page.mouse.move(startX + dx, startY + dy, { steps: 8 })
    await page.mouse.up()
    await page.waitForTimeout(240)
    const after = await pos()
    assert.ok(
      Math.abs(after.x - before.x - dx) <= 1 && Math.abs(after.y - before.y - dy) <= 1,
      JSON.stringify({ dx, dy, before, after })
    )
  }
  await move(61, 0)
  await move(0, -54)
  await move(-33, 16)
  await hit('显示地标')
  const position = () => page.locator('.map-stage').getAttribute('style')
  const start = await position()
  await page.locator('.map-mini').click({ position: { x: 20, y: 30 } })
  assert.notEqual(await position(), start)
  await hit('复位视角')
  await hit('路况图层')
  for (const seed of [5, 15, 18, 19]) {
    await page.setViewportSize(desktop)
    await loadSeed('城区', seed)
    for (const [width, height] of [
      [1280, 720],
      [820, 670],
      [390, 844],
      [320, 730],
    ]) {
      await page.setViewportSize({ width, height })
      await checkPins()
    }
  }
  await page.setViewportSize(desktop)
  await loadSeed('郊区', 3)
  await checkPins()
  const before = await getSave()
  assert.equal(before.config.seed, 3)
  await hit('前往综合市场')
  await page.locator('.traveller-map').click({ position: { x: 200, y: 100 } })
  await page.waitForSelector('.traveller-map .path-dot.via')
  const spans = await page.locator('.journey-options button[aria-pressed=true] span').allTextContents()
  assert.equal(spans[0], '自定途经')
  await snapshot('via')
  await page.locator('.travel-modal .primary').click()
  await page.locator('.venue.overview').waitFor()
  const arrived = await getSave()
  assert.equal(arrived.visit.way.strategy, 'via')
  assert.equal(before.hero.stamina - arrived.hero.stamina, Number(spans[3]))
  assert.ok(before.seconds > arrived.seconds)
  await hit('进入摊主柜台')
  await hit('柜台采购')
  await page.getByRole('searchbox').fill('袋装大米')
  await hit('添加袋装大米')
  await hit('付款入库')
  await settle()
  const paid = await getSave()
  assert.equal(paid.inventory.rice, (before.inventory.rice || 0) + 1)
  assert.equal(paid.visit.way.strategy, 'via')
  assert.ok(paid.hero.stamina <= arrived.hero.stamina)
  await hit('关闭')
  await hit('返回家中')
  assert.equal((await getSave()).visit, null)
  for (let i = 0; i < 5; i++) {
    await hit('结束今天')
    await hit('确认结束')
    await hit(i === 4 ? '开始求生' : '进入下一天')
  }
  await page.keyboard.press('m')
  await page.waitForSelector('.terrain.ready')
  await checkPins()
  assert.deepEqual((await getSave()).world.sites, before.world.sites)
  await hit('前往中心医院')
  await hit('选择低暴露')
  await snapshot('crisis')
  await page.locator('.travel-modal .primary').click()
  await hit('进入门诊药房')
  await hit('搜索这里')
  await hit('开始搜索')
  if ((await getSave()).battle) await page.locator('.combat-modal').waitFor()
  for (let n = 0; n < 30 && (await getSave()).battle; n++) await hit('快速攻击')
  await page.waitForSelector('.expedition .trip-note')
  assert.equal((await getSave()).trip.way.strategy, 'quiet')
  await hit('带回家')
  assert.deepEqual(errors, [])
  console.log('地图验收通过。编号复现、地标点击、横向、纵向和斜向拖动、缩放定位、两阶段选路和途经点采购均正常。')
} catch (e) {
  await snapshot('error')
  console.error(errors)
  throw e
} finally {
  await browser.close()
}
