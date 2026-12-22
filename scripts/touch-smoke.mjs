/** Optional narrow-screen touch check, run against the standalone review HTML. */
import { chromium } from 'playwright'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' })
try {
  const p = await browser.newPage({
    offline: true,
    isMobile: true,
    hasTouch: true,
    viewport: { width: 360, height: 740 },
    reducedMotion: 'reduce',
  })
  p.setDefaultTimeout(4800)
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  const hit = (name) => p.getByRole('button', { name, exact: true }).first().tap()
  const close = () => hit('关闭')
  const width = async () => {
    const widths = await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth])
    assert.equal(widths[0], widths[1])
  }
  await p.goto(pathToFileURL(resolve('末日前五天-快速验收.html')).href)
  await hit('乡村小院')
  await hit('后院')
  await width()
  await p.locator('.mounted [aria-expanded="false"]').tap()
  await p.locator('.mounted [title="滴灌软管套装"]').tap()
  await p.locator('.selected-device[data-device=A01]').waitFor()
  await width()
  await close()
  await hit('展开行动记录')
  await p.locator('.full-log').waitFor()
  await close()
  await hit('返回选段')
  await hit('生存与经营')
  await hit('今晚吃什么')
  await hit('清空选择')
  await hit('增加压缩饼干')
  assert.equal(await p.getByLabel('压缩饼干份数').inputValue(), '0.1')
  await width()
  await hit('退出片段')
  await hit('医院遭遇')
  await p.locator('dialog.combat-modal').waitFor()
  await width()
  await p.locator('.battle-options button').first().tap()
  await hit('退出片段')
  assert.deepEqual(errors, [])
  console.log('触屏功能通过。360×740 设备展开、滴灌定位、日志、配餐、遭遇战、退出片段。')
} finally {
  await browser.close()
}
