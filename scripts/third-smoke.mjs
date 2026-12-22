/** Third iteration. Run only against offline builds in isolated Chromium contexts. */
import assert from 'node:assert/strict'
import { readFile, mkdir } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { chromium } from 'playwright'

const review = pathToFileURL(resolve('末日前五天-快速验收.html')).href
const game = pathToFileURL(resolve('末日前五天.html')).href
const chapters = JSON.parse(await readFile('.verify/review.json', 'utf8'))
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome', headless: true })
const errors = []
const shots = process.argv.includes('--screenshots')
const size = { width: 1440, height: 900 }
let p
const button = (name) => p.getByRole('button', { name, exact: true })
const tap = (name) => button(name).first().click()
const modal = () => p.locator('dialog[open]').last()
const hit = (name) => modal().getByRole('button', { name, exact: true }).click()
const save = () => p.evaluate(() => JSON.parse(localStorage.getItem('five-days-left.game') || 'null')?.game)
const snap = async (name) => {
  if (!shots) return
  await p.mouse.move(0, 0)
  await p.waitForTimeout(320)
  await p.screenshot({ path: 'docs/第三轮-' + name + '.png', fullPage: true })
}
async function page(reducedMotion = 'reduce') {
  const q = await browser.newPage({ viewport: size, offline: true, reducedMotion })
  q.on('pageerror', (e) => errors.push(String(e)))
  q.on('request', (r) => {
    if (/^https?:/.test(r.url())) errors.push(r.url())
  })
  q.setDefaultTimeout(5000)
  q.setDefaultNavigationTimeout(30000)
  return q
}
async function check(name) {
  const bad = await p.evaluate(() => {
    const rows = [
      document.documentElement,
      ...document.querySelectorAll(
        '.scene-bar,.topbar,.game-main,.scene-dock,.modal-body,.modal-actions,.dinner-tools,.gear-type,.battle-options,.modal-heading,.app.review,.review-intro,.scene-frame'
      ),
    ]
    return rows
      .filter((e) => e.clientWidth && e.scrollWidth > e.clientWidth + 2)
      .map((e) => [e.className, e.scrollWidth - e.clientWidth])
  })
  assert.deepEqual(bad, [], name + ' width ' + JSON.stringify(bad))
}
async function restore(i, clock = false) {
  if (p && !p.isClosed()) await p.close()
  p = await page()
  if (clock) {
    const t = new Date('2026-06-06T06:00:00Z')
    await p.clock.install({ time: t })
    await p.clock.pauseAt(new Date(+t + 2500))
  }
  await p.goto(game)
  await p.evaluate(
    (g) => localStorage.setItem('five-days-left.game', JSON.stringify({ game: g, version: 4 })),
    chapters[i]
  )
  await p.reload()
  await p.locator('.resume-game').click()
  await hit('继续生存')
}
async function skip(ms) {
  await p.clock.fastForward(ms)
  await p.waitForTimeout(70)
}

try {
  await mkdir('.verify', { recursive: true })
  p = await page()
  await p.goto(review)
  await button('乡村小院').waitFor()
  await snap('选段')
  const names = ['乡村小院', '郊区住宅', '城区公寓']
  const found = new Set()
  for (const name of names) {
    await tap(name)
    await p.locator('.interior.living').waitFor()
    await p.evaluate(() => document.fonts.ready)
    assert.equal(await p.locator('.terrain').count(), 0)
    const walker = p.locator('.walker')
    const at = () => walker.evaluate((el) => parseFloat(el.style.left))
    const initial = await at()
    await p.keyboard.press('d')
    assert.ok((await at()) > initial)
    const room = await p.locator('.walkable').boundingBox()
    await p.mouse.click(room.x + room.width * 0.18, room.y + room.height * 0.83)
    assert.ok((await at()) < 25)
    await tap('隐藏交互提示')
    assert.equal(await p.locator('.pins-off').count(), 1)
    await tap('显示交互提示')
    await button('体力').hover()
    assert.match(await button('体力').getByRole('tooltip').innerText(), /体力|100/)
    await p.mouse.move(0, 0)
    for (const tab of ['客厅', '厨房', '卧室与工坊', name === '城区公寓' ? '露台' : '后院']) {
      await tap(tab)
      for (const id of await p.locator('.durability').evaluateAll((rows) => rows.map((x) => x.dataset.plan)))
        found.add(id)
      for (const [width, height] of [
        [360, 740],
        [1024, 768],
        [1440, 900],
      ]) {
        await p.setViewportSize({ width, height })
        await check(name + ' ' + tab)
        if (width === 360 && name === '乡村小院' && tab === '客厅') {
          await tap('展开行动记录')
          await modal().locator('.full-log').waitFor()
          await hit('关闭')
        }
      }
      if (
        (name === '乡村小院' && tab === '后院') ||
        (name === '郊区住宅' && tab === '厨房') ||
        (name === '城区公寓' && tab === '客厅')
      )
        await snap(name)
      if (tab === '后院' && name === '乡村小院') {
        const device = p.locator('.mounted button[title="滴灌软管套装"]')
        assert.match(await device.innerText(), /85%/)
        await p.locator('.mounted [aria-expanded="true"]').click()
        assert.equal(await device.count(), 0)
        await p.locator('.mounted [aria-expanded="false"]').click()
        await device.waitFor()
        await device.click()
        await modal().locator('[data-device=A01].selected-device').waitFor()
        assert.match(
          await modal().locator('nav[aria-label="设施分区"] button[aria-pressed="true"]').innerText(),
          /种植/
        )
        await hit('关闭')
      }
      if (tab === '卧室与工坊' && name === '郊区住宅') {
        await tap('衣柜')
        await hit('缝补衣物与背包')
        assert.match(
          await modal().locator('nav[aria-label="设施分区"] button[aria-pressed="true"]').innerText(),
          /居家/
        )
        await hit('关闭')
      }
      if (tab === '厨房') {
        assert.match(await p.locator('.stock-caption').last().innerText(), /粮.*份/)
        await tap('冰箱')
        assert.equal(await modal().getByRole('searchbox').inputValue(), '饮水')
        assert.ok(await modal().locator('[data-category=water]').count())
        await hit('关闭')
      }
    }
    await tap('返回选段')
  }
  assert.equal(found.size, 16)

  await tap('乡村小院')
  const door = p.locator('button[data-plan="door"]')
  assert.equal(await door.count(), 0)
  await tap('房屋加固')
  await modal().locator('.build-branch').first().waitFor()
  await hit('建造防盗门')
  await hit('关闭')
  await door.waitFor()
  await door.click()
  assert.ok(await modal().locator('[data-project="door"].installed').count())
  await snap('施工')
  await hit('关闭')
  await tap('返回选段')
  await tap('乡村小院')
  await tap('出门')
  await p.locator('.terrain.ready').waitFor()
  await tap('前往村小学')
  const go = () => p.locator('.travel-modal .primary')
  assert.equal(await go().isDisabled(), false, 'Saturday school access')
  await go().click()
  await p.locator('.venue.overview').waitFor()
  await tap('进入教学区教室')
  const lessons = await p.locator('.zone-stash').innerText()
  await tap('在此踩点')
  await button('已踩点').waitFor()
  await p.locator('.back-zones').click()
  assert.equal(await p.locator('.zone-pin.known').count(), 1)
  await snap('小学分区')
  await tap('进入体育器材室')
  assert.notEqual(await p.locator('.zone-stash').innerText(), lessons)
  assert.equal(await button('在此踩点').isEnabled(), true)
  await tap('返回家中')
  await tap('出门')
  await p.locator('.terrain.ready').waitFor()
  await tap('前往石灰岩洞')
  await go().click()
  await tap('进入勘探营地')
  await tap('在此踩点')
  await p.locator('.back-zones').click()
  assert.equal(await p.locator('.zone-pin.known').count(), 1)
  await tap('返回家中')
  await tap('返回选段')
  await tap('郊区住宅')
  await tap('出门')
  await p.locator('.terrain.ready').waitFor()
  await tap('前往实验小学')
  assert.equal(await go().isDisabled(), true, 'weekday primary school closed')
  assert.match(await modal().innerText(), /工作日/)
  await hit('返回')
  await tap('前往五金店')
  await go().click()
  await tap('进入建材仓库')
  await button('打零工').waitFor()
  assert.equal(await button('柜台采购').count(), 0)
  await snap('仓库')
  await p.locator('.back-zones').click()
  await tap('进入五金柜台')
  await tap('柜台采购')
  await modal().getByRole('searchbox').fill('铁钉')
  await snap('五金采购')
  await hit('添加铁钉')
  await hit('付款入库')
  await hit('关闭')
  await tap('返回家中')
  await tap('返回选段')
  await tap('生存与经营')
  await tap('医院遭遇')
  await p.locator('dialog.combat-modal').waitFor()
  await snap('战斗')
  await hit('退出片段')
  await tap('今晚吃什么')
  await hit('清空选择')
  const half = modal().getByLabel('压缩饼干份数')
  await half.focus()
  await half.pressSequentially('0.5')
  assert.equal(await half.inputValue(), '0.5')
  await hit('增加压缩饼干')
  assert.equal(await modal().getByLabel('压缩饼干份数').inputValue(), '0.6')
  await modal()
    .getByRole('button', { name: /饮水 .*份/ })
    .click()
  await modal().locator('[data-course=jug] .portion-max').click()
  await check('dinner')
  await snap('晚餐')
  await hit('退出片段')
  await tap('窗外的黑影')
  await p.locator('.alert-chip').waitFor()
  await snap('事件')
  assert.deepEqual(await p.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('five-days-left'))), [])
  await restore(4, true)
  assert.equal(await p.locator('dialog[open]').count(), 0)
  const start = await save()
  await skip(40000)
  assert.equal((await save()).seconds, start.seconds - 40)
  await tap('物资仓库')
  await modal().getByRole('searchbox').fill('绷带')
  await hit('处理突发事件')
  const paused = await save()
  await skip(90000)
  assert.deepEqual(await save(), paused)
  await hit('关闭')
  assert.equal(await modal().getByRole('searchbox').inputValue(), '绷带')
  await skip(5000)
  assert.equal((await save()).seconds, paused.seconds - 5)
  await hit('处理突发事件')
  await modal().locator('.choice-list button').last().click()
  const solved = await save()
  assert.equal(solved.stats.events, 1)
  assert.equal(solved.event, null)
  assert.equal(solved.seconds, paused.seconds - 5)
  await hit('关闭')
  await restore(7)
  await p.locator('.infection-alert').click()
  await modal()
    .getByRole('button', { name: /消毒酒精/ })
    .click()
  assert.ok((await save()).infection.clean)
  await modal()
    .getByRole('button', { name: /抗生素应急包/ })
    .click()
  assert.equal((await save()).infection, null)
  await hit('关闭')
  await restore(6)
  const arrival = await save()
  await hit('快速攻击')
  const first = await save()
  assert.ok(first.battle.round === 2)
  assert.ok(first.home.wear.bat < 100)
  assert.ok(first.home.wear.rescueSuit < arrival.home.wear.rescueSuit)
  assert.equal(first.hero.hp, arrival.hero.hp)
  await p.reload()
  await p.locator('.resume-game').click()
  await hit('继续生存')
  assert.deepEqual((await save()).battle, first.battle)
  await hit('蓄力攻击')
  const cleared = await save()
  assert.equal(cleared.battle, null)
  assert.equal(cleared.seconds, arrival.seconds)
  assert.match(cleared.trip.last, /击退.*掉落/)
  await modal().getByRole('button', { name: /装入/ }).first().click()
  await hit('带回家')
  assert.equal((await save()).visit, null)
  assert.ok((await save()).stats.gathered > 0)
  await restore(8)
  const siege = await save()
  await hit('架势防守')
  await p.reload()
  await p.locator('.resume-game').click()
  await hit('继续生存')
  assert.equal((await save()).battle.round, 2)
  assert.deepEqual((await save()).loose, siege.loose)
  for (let i = 0; i < 20 && (await save()).battle; i++) await hit('快速攻击')
  const dawn = await save()
  assert.equal(dawn.day, siege.day + 1)
  assert.equal(dawn.stats.nights, siege.stats.nights + 1)
  assert.equal(dawn.report.lines.filter((l) => l.text.includes('全天共摄入')).length, 1)
  await hit('进入下一天')
  await restore(5)
  await hit('清空选择')
  await modal().getByLabel('压缩饼干份数').fill('1')
  await hit('确认入夜')
  const ate = await save()
  assert.equal(ate.inventory.cookies, chapters[5].inventory.cookies - 1)
  assert.equal(ate.nutrition.open.cookies.amount, 0.8)
  assert.ok(ate.nutrition.maxStamina < 100 && ate.nutrition.maxMind < 100)
  await p.reload()
  await p.locator('.resume-game').click()
  await hit('进入下一天')
  assert.deepEqual((await save()).inventory, ate.inventory)
  await check('new day')
  assert.deepEqual(errors, [])
  console.log('第三轮场景、分区踩点与工作日准入、柜台采购、16 项工程、分餐、主动事件、战斗、感染和中途读档通过。')
} catch (e) {
  console.error(String(e).slice(0, 850), errors.slice(0, 5))
  console.error((await modal().allInnerTexts()).join(' ').slice(0, 220))
  if (!p?.isClosed()) await p.screenshot({ path: '.verify/third-issue.png', fullPage: true })
  throw e
} finally {
  await browser.close()
}
