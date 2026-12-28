// Usage: node capture.mjs /path/to/ollupi-desktop /path/to/output before|after
import { createRequire } from 'node:module'
import { resolve, join } from 'node:path'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const [project, output, phase] = process.argv.slice(2)
assert(project && output && ['before', 'after'].includes(phase), 'Expected desktop root, output directory and before|after')
const root = resolve(project, 'apps/desktop'),
  out = resolve(output, phase)
const require = createRequire(join(root, 'package.json'))
const { createServer } = await import(require.resolve('vite'))
const { chromium } = require('playwright-core')
const scenes = await readFile(new URL('./scenes.tsx', import.meta.url), 'utf8')
await mkdir(out, { recursive: true })
process.chdir(root)
const vite = await createServer({
  configFile: 'vite.renderer.config.ts',
  logLevel: 'error',
  server: { port: 0, host: '127.0.0.1', strictPort: false, open: false, hmr: false },
  plugins: [
    {
      name: 'isolated-preview',
      enforce: 'pre',
      load(id) {
        if (id === join(root, 'src/renderer/preview.tsx')) return scenes
      },
    },
  ],
})
let browser
try {
  await vite.listen()
  browser = await chromium.launch({ channel: 'chrome' })
  const errors = [],
    metrics = []
  for (const [width, locale, colorScheme] of [
    [860, 'zh-CN', 'light'],
    [860, 'en', 'dark'],
    [1280, 'zh-CN', 'dark'],
    [1280, 'en', 'light'],
  ]) {
    const page = await browser.newPage({
      viewport: { width, height: width === 860 ? 560 : 850 },
      locale,
      colorScheme,
      deviceScaleFactor: 2,
      reducedMotion: 'reduce',
      timezoneId: 'Asia/Shanghai',
    })
    page.on('pageerror', (e) => {
      errors.push(e.message)
      console.error(e)
    })
    await page.clock.setFixedTime('2026-12-28T10:45:00+08:00')
    await page.goto(vite.resolvedUrls.local[0] + 'preview.html')
    await page.locator('.thread-row').first().waitFor({ timeout: 12000 })
    await page.evaluate(async () => {
      document.activeElement?.blur()
      await document.fonts.ready
    })
    await page.mouse.move(width - 1, 2)
    for (const scene of ['approval', 'timeline', 'sidebar']) {
      const el = page.locator('#' + scene)
      await el.screenshot({
        path: join(out, [scene, width, locale, colorScheme].join('-') + '.png'),
        animations: 'disabled',
      })
      const size = await el.evaluate((e) => ({
        width: e.offsetWidth,
        height: e.offsetHeight,
        overflow: e.scrollWidth - e.clientWidth,
      }))
      metrics.push({ scene, width, locale, colorScheme, ...{ size } })
      assert(size.overflow <= 1, JSON.stringify(metrics.at(-1)))
    }
    if (phase === 'after') await verify(page)
    await page.close()
  }
  assert.deepEqual(errors, [])
  await writeFile(join(out, 'metrics.json'), JSON.stringify(metrics, null, 2))
  console.log('Captured', metrics.length, 'screens in', out)
} finally {
  await browser?.close()
  await vite.close()
}

async function verify(page) {
  page.setDefaultTimeout(4000)
  const approval = page.locator('#approval')
  const details = approval.locator('button[aria-expanded]')
  assert((await approval.locator('h3').innerText()).includes('发布前检查清单.md'))
  const actions = approval.locator('section > div:last-child > button')
  const tops = await actions.evaluateAll((buttons) => buttons.map((b) => b.offsetTop))
  assert.equal(tops.length, 3)
  assert.equal(new Set(tops).size, 1, 'Approval choices wrapped')
  await details.click()
  assert((await approval.innerText()).includes('/发布计划/发布前检查清单.md'))
  await details.click()
  await approval.locator('button[data-default]').press('Enter')
  assert.equal(await page.locator('body').getAttribute('data-decision'), 'accept')
  await details.press('Escape')
  assert.equal(await page.locator('body').getAttribute('data-decision'), 'decline')
  const timeline = page.locator('#timeline'),
    list = timeline.locator('ul')
  const more = timeline.locator('ul + button[aria-expanded]')
  assert.equal(await list.locator('li').count(), 3)
  await more.press('Enter')
  assert.equal(await list.locator('li').count(), 4)
  await more.click()
  assert.equal(await list.locator('li').count(), 3)
  const processRow = timeline.locator('button.group\\/row').first()
  await processRow.click()
  assert.equal(await processRow.getAttribute('aria-expanded'), 'true')
  await processRow.click()
  const sidebar = page.locator('#sidebar'),
    rows = sidebar.locator('.thread-row')
  assert.equal((await rows.nth(2).boundingBox()).height, 36)
  const labels = await sidebar.locator('[data-waiting] .thread-row > span:last-child').allTextContents()
  assert.equal(new Set(labels).size, 2)
  const initial = (await sidebar.boundingBox()).height
  // Trigger rename without an openThread click or a gateway.
  await rows.nth(2).dispatchEvent('dblclick')
  await sidebar.locator('input').waitFor()
  assert.equal((await sidebar.boundingBox()).height, initial)
  await sidebar.locator('input').press('Escape')
  const collapse = sidebar.locator('button[aria-expanded]')
  await collapse.click()
  assert.equal(await rows.count(), 0)
  await collapse.click()
  assert.equal(await rows.count(), 6)
  await page.goto(vite.resolvedUrls.local[0] + 'preview.html?check=no-answer')
  await more.waitFor()
  assert.equal(await list.locator('li').count(), 3)
  await page.goto(vite.resolvedUrls.local[0] + 'preview.html?check=live')
  const live = timeline.locator('button[aria-label="读取移动端验收报告.md"]')
  await live.waitFor()
  assert((await live.innerText()).includes('读取移动端验收报告.md'))
  assert.equal(await list.count(), 0)
  await live.click()
  assert.equal(await live.getAttribute('aria-expanded'), 'true')
  await page.goto(vite.resolvedUrls.local[0] + 'preview.html?check=long')
  await approval.locator('h3').waitFor()
  assert(
    await approval
      .locator('h3 span:last-child')
      .evaluate((e) => e.textContent.includes('.txt') && e.scrollWidth <= e.clientWidth && e.scrollHeight <= e.clientHeight),
  )
  await page.goto(vite.resolvedUrls.local[0] + 'preview.html?check=access')
  await approval.locator('button[data-default]:focus').waitFor()
  assert.equal(await actions.count(), 2)
  await page.keyboard.press('Enter')
  assert.equal(await page.locator('body').getAttribute('data-decision'), 'decline')
}
