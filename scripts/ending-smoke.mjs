/** Replay isolated functional examples, then use the same versioned fixtures in a clean browser. */
import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const all = JSON.parse(await readFile('.verify/review.json', 'utf8'))
const examples = [all[3], ...all.slice(-3)]
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome', headless: true })
const errors = []
const game = pathToFileURL(resolve('末日前五天.html')).href
const review = pathToFileURL(resolve('末日前五天-快速验收.html')).href
const key = 'five-days-left.game',
  profile = 'five-days-left.growth'
const titles = ['再接一班', '自给自足', '黎明计划', '百日生还']
const endings = ['', '长久的家', '血清问世', '救援抵达']
const get = async (url, trial) => {
  const p = await browser.newPage({ offline: true, viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })
  p.on('request', (req) => {
    if (/^https?:/.test(req.url())) errors.push(req.url())
  })
  p.on('pageerror', (e) => errors.push(e.message))
  p.setDefaultTimeout(5200)
  if (trial)
    await p.addInitScript(() => {
      for (const k of ['game', 'growth', 'options']) localStorage.setItem('five-days-left.' + k, 'untouched')
    })
  await p.goto(url)
  return p
}
let p
const button = (name) => p.getByRole('button', { name, exact: true })
const click = (name) => button(name).click()
const dialog = () => p.locator('dialog[open]').last()
const hit = (name) => dialog().getByRole('button', { name, exact: true }).click()
const snap = async (label) => {
  await p.mouse.move(1, 1)
  await p.waitForTimeout(200)
  await p.screenshot({ path: '.verify/' + label + '.png' })
}
const check = async (label) => {
  const widths = await p.evaluate(() =>
    [
      document.documentElement,
      ...document.querySelectorAll(
        '.review-choices, .review-choices section button, .review-intro, .review-intro>span, dialog[open], .modal-body, .modal-actions, .goal-clues, .daily-changes, .ending-stats, .reward-box'
      ),
    ]
      .filter((el) => el.scrollWidth > el.clientWidth + 2)
      .map((el) => [el.className, el.scrollWidth - el.clientWidth])
  )
  assert.deepEqual(widths, [], label + ' overflows ' + JSON.stringify(widths))
}
async function finish(i, record = false) {
  if (i < 3) {
    await p.locator('.field-rail [aria-label="生存目标"]').click()
    await check('goals')
    if (record) await snap('ready-' + i)
    await hit('完成「' + titles[i] + '」')
  } else {
    await click('进入夜晚')
    await hit('确认入夜')
    await dialog().locator('.report-list').waitFor()
    assert.match(await dialog().innerText(), /100/)
    await hit('查看结局')
  }
  await dialog().locator('.ending-stats').waitFor()
  assert.ok((await dialog().innerText()).includes(endings[i]))
  await check('victory')
  if (record) await snap('victory-' + i)
}
const read = async (k) => p.evaluate((k) => JSON.parse(localStorage.getItem(k) || 'null'), k)
try {
  p = await get(review, true)
  await button('乡村小院').waitFor()
  await snap('review')
  for (const [width, height] of [
    [320, 680],
    [390, 844],
    [820, 720],
    [1280, 720],
  ]) {
    await p.setViewportSize({ width, height })
    await check('review')
    if (width === 390) await snap('review390')
  }
  for (let i = 0; i < 4; i++) {
    await click(i === 0 ? '生存与经营' : '结局验证')
    await click(titles[i])
    if (i === 0) {
      await click('打零工')
      const accept = button('在综合市场打工')
      assert.match(await dialog().innerText(), /熟悉度 1\/5/)
      await accept.click()
      await p.locator('.travel-modal .primary').click()
      await click('进入卸货仓')
      await click('打零工')
      await accept.click()
      assert.ok(await accept.isDisabled())
      assert.match(await dialog().innerText(), /熟悉度 2\/5/)
      await hit('关闭')
      await click('返回家中')
    } else {
      if (i === 2) await p.setViewportSize({ width: 360, height: 740 })
      if (i === 3) await p.setViewportSize({ width: 1440, height: 900 })
      await finish(i, true)
      await hit('返回开局')
      if (i === 1) {
        await click('局外成长')
        await hit('通用')
        await hit('升级应急存款')
        await hit('乡村')
        await hit('升级粮水储备')
        await snap('skill-up')
        await hit('返回开局')
      }
    }
    await click('返回选段')
  }
  for (const k of [key, profile, 'five-days-left.options'])
    assert.equal(await p.evaluate((k) => localStorage.getItem(k), k), 'untouched')
  await p.close()
  p = await get(game, false)
  for (let i = 1; i < 4; i++) {
    await p.evaluate(([k, g]) => localStorage.setItem(k, JSON.stringify({ version: 4, game: g })), [key, examples[i]])
    await p.reload()
    await p.locator('.resume-game').click()
    await hit('继续生存')
    await finish(i)
    const { profile: wallet } = await read(profile)
    assert.equal(wallet.wins, i)
    assert.equal(wallet.claimed.length, i)
    assert.equal(wallet.gems, [0, 2, 4, 7][i])
    assert.equal(wallet.last.shards, Math.floor(wallet.last.elapsed / 60))
    assert.equal(await read(key), null)
    await hit('返回开局')
    await p.evaluate(([k, g]) => localStorage.setItem(k, JSON.stringify({ version: 4, game: g })), [key, examples[i]])
    await p.reload()
    await p.locator('.launch-shell').waitFor()
    assert.equal(await p.locator('.resume-game').count(), 0, 'A paid run must never be resumed.')
    assert.deepEqual((await read(profile)).profile, wallet)
  }
  await click('局外成长')
  await hit('通用')
  await hit('升级应急存款')
  await hit('乡村')
  await hit('升级粮水储备')
  await hit('返回开局')
  await p.reload()
  await click('乡村')
  await click('标准')
  await click('下一步 · 选择人物')
  await click('锁定并开始生存')
  await p.locator('.dock').waitFor()
  const next = (await read(key)).game
  assert.equal(next.money, Math.round(2250 * 1.25))
  assert.equal(next.upgrades.home.pantry, 1)
  assert.equal((await read(profile)).profile.regions.city.pantry, 0)
  assert.deepEqual(errors, [])
  console.log('独立验收与正式文件通过。三种结局、重复领奖拦截、升级跨局生效、结算不串档。')
} catch (err) {
  if (p && !p.isClosed()) {
    console.error(errors, (await dialog().allInnerTexts()).join(' ').slice(0, 230))
    await snap('ending-error')
  }
  throw err
} finally {
  await browser.close()
}
