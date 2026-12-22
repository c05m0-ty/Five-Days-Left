/** End-to-end checks for shopping drafts, freight, upgrades at home and work at a map location. */
import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' })
const page = await browser.newPage({ offline: true, viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce' })
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('request', (req) => {
  if (/^https?:/.test(req.url())) errors.push(req.url())
})
page.setDefaultTimeout(5500)
const dialog = page.locator('dialog[open]').last()
const tap = (name) => page.getByRole('button', { name, exact: true }).click()
const hit = (name) => dialog.getByRole('button', { name, exact: true }).click()
const read = () => page.evaluate(() => JSON.parse(localStorage.getItem('five-days-left.game') || 'null')?.game)
const snap = async (name) => {
  await page.mouse.move(0, 0)
  await page.waitForTimeout(200)
  await page.screenshot({ path: '.verify/' + name + '.png' })
}
const check = async (label) => {
  await page.waitForTimeout(120)
  const bad = await page.evaluate(() =>
    [
      document.documentElement,
      ...document.querySelectorAll(
        'dialog[open],.modal-body,.modal-actions,.prepare section,.supply-actions button,.posting,.job-title,.job-actions,.basket,.basket-row,.freight-choice,.checkout-bar,.supplies-note,.dock button,.op-row,.op-more,.workshop button[aria-pressed],.site-intro'
      ),
    ]
      .filter((e) => e.scrollWidth > e.clientWidth + 2)
      .map((e) => [e.className, e.scrollWidth - e.clientWidth, e.innerText.slice(0, 18)])
  )
  assert.deepEqual(bad, [], label + ' ' + JSON.stringify(bad))
}
const go = async () => {
  await tap('结束今天')
  await hit('确认结束')
  await hit('进入下一天')
}
try {
  await mkdir('.verify', { recursive: true })
  await page.goto(pathToFileURL(resolve('末日前五天.html')).href)
  await tap('郊区')
  await tap('标准')
  await page.locator('#seed').fill('3')
  await tap('下一步 · 选择人物')
  await tap('锁定并开始生存')
  await page.locator('.room-sheet').waitFor()
  const before = await read()
  await tap('备灾清单')
  await check('checklist')
  await snap('checklist')
  await page.setViewportSize({ width: 360, height: 740 })
  await check('checklist narrow')
  await snap('checklist-narrow')
  await dialog.getByRole('button', { name: /五金店.*加入/ }).click()
  await dialog.locator('.basket').waitFor()
  const cart = await dialog.locator('.basket').innerText()
  assert.match(cart, /净水滤芯/)
  assert.equal((await read()).money, before.money)
  await check('basket')
  await snap('checklist-basket')
  await hit('关闭')
  await tap('备灾清单')
  await dialog.getByRole('button', { name: /五金店.*查看/ }).click()
  assert.equal(await dialog.locator('.basket').innerText(), cart)
  await dialog.locator('.freight-choice button').click()
  await hit('前往门店')
  await tap('进入五金柜台')
  await tap('柜台采购')
  const freight = dialog.locator('.freight-choice button')
  assert.equal(await freight.getAttribute('aria-pressed'), 'true', 'freight preference follows the cart to the counter')
  await hit('付款入库')
  await hit('关闭')
  await tap('返回家中')
  const paid = await read()
  assert.ok(paid.stats.spent > 0)
  assert.equal(Math.round((before.money - paid.money) * 100), Math.round(paid.stats.spent * 100))
  assert.equal(paid.inventory.filter, (before.inventory.filter || 0) + 1)
  await tap('备灾清单')
  await hit('房屋加固')
  await hit('建造净水站')
  await hit('关闭')
  assert.equal((await read()).home.cartridge, 80)
  await go()
  await page.locator('[data-world]').click()
  await tap('前往综合市场')
  await dialog.locator('.primary').click()
  await tap('进入卸货仓')
  await tap('打零工')
  await check('local job')
  await dialog.locator('.posting').scrollIntoViewIfNeeded()
  await snap('local-job')
  await hit('在综合市场打工')
  assert.equal((await read()).jobs[0].site, 'market')
  await hit('关闭')
  await tap('返回家中')
  await tap('打零工')
  assert.ok(await dialog.getByRole('button', { name: '在综合市场打工' }).isDisabled())
  await hit('关闭')
  await go()
  await tap('备灾清单')
  await hit('设施管理')
  for (const name of ['储水净化', '种植', '供电', '厨房', '侦察值守', '工坊', '运输', '居家']) {
    await dialog
      .locator('.workshop')
      .getByRole('button', { name: new RegExp('^' + name) })
      .first()
      .click()
    await check('workshop ' + name)
    await dialog.locator('.op-more').click()
    await check('devices ' + name)
  }
  await hit('关闭')
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.locator('[data-world]').click()
  await tap('前往综合市场')
  await dialog.locator('.primary').click()
  await tap('进入卸货仓')
  await tap('打零工')
  assert.match(await dialog.innerText(), /熟悉度 1\/5/)
  assert.match(await dialog.locator('.posting').innerText(), /熟悉度 \+8%/)
  await hit('在综合市场打工')
  await hit('关闭')
  const again = await read()
  assert.equal(again.jobs.length, 2)
  const expected = again.money
  await page.reload()
  await page.locator('.resume-game').click()
  await hit('继续生存')
  assert.equal((await read()).money, expected)
  assert.deepEqual((await read()).jobs, again.jobs)
  assert.deepEqual(errors, [])
  console.log('材料清单、加急货运、建造、八组设施页、地图打工与岗位状态持久化通过。')
} catch (e) {
  console.error(errors, (await dialog.allInnerTexts()).join(' ').slice(0, 250))
  await snap('checklist-fail')
  throw e
} finally {
  await browser.close()
}
