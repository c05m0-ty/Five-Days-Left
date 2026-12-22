/** Mobile/offline regression for layout, a late order, voluntary choices and defeat. */
import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { mkdir, readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome', headless: true })
const page = await browser.newPage({
  viewport: { width: 390, height: 844 },
  offline: true,
  isMobile: true,
  hasTouch: true,
})
const errors = []
page.on('pageerror', (err) => errors.push(err.message))
page.on('request', (req) => {
  if (/^https?:/.test(req.url())) errors.push(req.url())
})
page.setDefaultTimeout(6000)
const dialog = page.locator('dialog[open]').last()
const tap = (name) => page.getByRole('button', { name, exact: true }).first().tap()
const hit = (name) => dialog.getByRole('button', { name, exact: true }).tap()
const read = () => page.evaluate(() => JSON.parse(localStorage.getItem('five-days-left.game') || 'null')?.game)
const snapshot = async (name) => {
  await page.waitForTimeout(260)
  await page.screenshot({ path: '.verify/phone-' + name + '.png' })
}
async function checkWidth(label) {
  await page.waitForTimeout(140)
  const failures = await page.evaluate(() => {
    const list = [
      document.documentElement,
      ...document.querySelectorAll(
        'dialog[open], .modal-body, .modal-actions, .scene-bar, .field-rail, .scene-dock, .scene-body, .item-card, .checkout-bar, .site-intro, .topbar, .dock'
      ),
    ]
    return list
      .filter((el) => el.scrollWidth > el.clientWidth + 2)
      .map((el) => [el.className || el.tagName, el.scrollWidth - el.clientWidth])
  })
  assert.deepEqual(failures, [], label + ' overflows: ' + JSON.stringify(failures))
}
async function sizes(label) {
  for (const [width, height] of [
    [360, 780],
    [390, 844],
    [820, 1100],
    [1024, 768],
    [1280, 720],
    [1366, 768],
    [1440, 900],
    [1920, 1080],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height })
    await checkWidth(label + ' ' + width)
  }
}
async function endPrep() {
  await tap('结束今天')
  await hit('确认结束')
  await dialog.locator('.report-list').waitFor()
  await dialog.locator('.modal-actions .primary').tap()
}
await mkdir('.verify', { recursive: true })
try {
  await page.addInitScript(() =>
    localStorage.setItem('five-days-left.options', JSON.stringify({ motion: false, sound: false, speed: 1 }))
  )
  await page.goto(pathToFileURL(resolve('末日前五天.html')).href)
  await page.waitForSelector('.launch-shell')
  await sizes('setup')
  await tap('城区')
  await tap('绝境')
  await tap('局外成长')
  await checkWidth('growth')
  await hit('关闭')
  await page.locator('#seed').fill('3')
  await tap('下一步 · 选择人物')
  await sizes('people')
  await tap('锁定并开始生存')
  await page.waitForSelector('.dock')
  await snapshot('begin')
  assert.equal(await page.evaluate(() => window.scrollY), 0, 'Starting a run should reveal home')
  await sizes('game')
  for (const name of ['物资仓库', '房屋加固', '居家休整', '线下采购', '网上购物', '打零工']) {
    await tap(name)
    await checkWidth(name)
    if (name === '打零工') {
      await sizes('jobs')
      await snapshot('jobs')
    }
    if (name === '房屋加固') await snapshot('build')
    if (name === '线下采购') {
      await page.locator('.travel-modal .primary').tap()
      await tap('进入摊主柜台')
      await tap('柜台采购')
      await hit('讨价还价')
      await checkWidth('bargaining')
      await snapshot('haggle')
    }
    await hit('关闭')
    if (name === '线下采购') await tap('返回家中')
  }
  for (let i = 0; i < 4; i++) await endPrep()
  await tap('网上购物')
  await dialog.getByRole('searchbox').fill('压缩饼干')
  await hit('添加压缩饼干')
  // Reproduce the visibilitychange transition in headless Chrome without modifying game state.
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
    delete document.hidden
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await hit('继续生存')
  assert.match(await dialog.locator('.basket-toggle').innerText(), /1 件/)
  await hit('提交订单')
  assert.equal((await read()).orders.length, 0)
  await checkWidth('late checkout')
  await snapshot('late')
  await hit('仍要下单')
  await checkWidth('order confirmation')
  await snapshot('checkout')
  assert.equal((await read()).orders.length, 1)
  await hit('关闭')
  await endPrep()
  assert.equal((await read()).stats.lost, 1)
  assert.equal(await page.evaluate(() => window.scrollY), 0, 'Outbreak should reveal the changed home')
  await tap('设施管理')
  await checkWidth('workshop')
  await snapshot('workshop')
  await hit('关闭')
  await tap('外出搜索')
  await checkWidth('explore')
  await dialog.locator('.site-list button').first().tap()
  await checkWidth('travel')
  await snapshot('plan')
  await hit('关闭')
  await tap('进入夜晚')
  await checkWidth('ration')
  await hit('确认入夜')
  await tap('处理突发事件')
  await checkWidth('decision')
  await snapshot('event')
  await hit('暂停')
  const before = await read()
  assert.ok(before.event.reviewing && before.event.closing)
  await page.reload()
  await page.locator('.resume-game').tap()
  await page.waitForTimeout(1200)
  assert.deepEqual((await read()).event, before.event)
  await hit('继续生存')
  await dialog.locator('.choice-list button').last().tap()
  await dialog.locator('.report-list').waitFor()
  await hit('进入下一天')
  // Controlled failure case. No survival curve or wait for attrition.
  await tap('暂停游戏')
  await hit('保存并返回开局')
  const fixture = JSON.parse(await readFile('.verify/review.json', 'utf8'))[6]
  fixture.hero.hp = 1
  fixture.gear.suit = null
  fixture.battle.weapon = null
  await page.evaluate(
    (g) => localStorage.setItem('five-days-left.game', JSON.stringify({ version: 4, game: g })),
    fixture
  )
  await page.reload()
  await page.locator('.resume-game').tap()
  await hit('继续生存')
  await checkWidth('battle')
  await hit('快速攻击')
  await dialog.locator('.ending-stats').waitFor()
  await snapshot('defeat')
  assert.match(await dialog.innerText(), /这一次，我没能活下来/)
  assert.equal(await read(), undefined)
  await hit('返回开局')
  await page.getByRole('button', { name: '下一步 · 选择人物' }).waitFor()
  await checkWidth('reset')
  assert.deepEqual(errors, [])
  console.log('Offline mobile flow passed, including active-event reload, late shipment, defeat and reset.')
} catch (e) {
  console.error(e, errors, (await dialog.allInnerTexts()).join(' ').slice(0, 160))
  await snapshot('error')
  process.exitCode = 1
} finally {
  await browser.close()
}
