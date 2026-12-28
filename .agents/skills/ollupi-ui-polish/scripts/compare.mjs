// Render matched screenshots side by side and save an offline review page.
import { createRequire } from 'node:module'
import { resolve, join } from 'node:path'
import { readFile, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const [project, output] = process.argv.slice(2)
assert(project && output, 'Expected desktop root and output directory')
const out = resolve(output)
const { chromium } = createRequire(resolve(project, 'apps/desktop/package.json'))('playwright-core')
const data = async (phase) => JSON.parse(await readFile(join(out, phase, 'metrics.json'), 'utf8'))
const [before, after] = await Promise.all(['before', 'after'].map(data))
const key = (m) => [m.scene, m.width, m.locale, m.colorScheme].join('-')
const names = { approval: '审批卡片', timeline: '对话时间线', sidebar: '侧边栏' }
let html = `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Ollupi · 界面对比</title>
<style>
*{box-sizing:border-box}body{margin:0;font:14px -apple-system,"PingFang SC",sans-serif;background:#eeecf2;color:#292436}
header,section{width:fit-content;max-width:100%;margin:auto;padding:22px 24px}
header{text-align:center}h1{font-size:22px}button{margin:3px;padding:8px 14px;border:none;border-radius:9px;background:white;color:inherit;cursor:pointer}button[aria-pressed=true]{background:#3d3768;color:white}
section{background:#eeecf2}h2{margin:0 0 16px;font-weight:600;font-size:16px;display:flex;align-items:center;justify-content:space-between;gap:12px}
small,figcaption{font-size:12px;color:#625b73;font-weight:500;font-variant-numeric:tabular-nums}
.pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}figure{margin:0;min-width:0}figcaption{margin:0 0 8px 2px}img{width:100%;display:block;border-radius:12px}
@media(max-width:700px){.pair{grid-template-columns:1fr}section{padding:14px}h2{flex-wrap:wrap}}
</style>
<header><h1>Ollupi · 桌面组件对比</h1><p>固定演示数据 · 暮色主题 · 窗口宽度按 CSS 像素计</p>`
const config = (m) => key(m).slice(m.scene.length + 1)
const label = (m) =>
  m.width + ' px · ' + (m.locale === 'en' ? 'English' : '中文') + ' · ' + (m.colorScheme === 'light' ? '浅色' : '深色')
for (const m of after.filter((m) => m.scene === 'approval'))
  html += '<button data-mode="' + config(m) + '">' + label(m) + '</button>'
html += '</header>'
for (const m of after) {
  const old = before.find((x) => key(x) === key(m))
  assert(old && old.size.width === m.size.width)
  html +=
    '<section data-mode="' +
    config(m) +
    '" id="' +
    key(m) +
    '"><h2>' +
    names[m.scene] +
    '<small>' +
    label(m) +
    '</small></h2><div class="pair" style="width:' +
    (m.size.width * 2 + 16) +
    'px;max-width:100%">'
  for (const phase of ['before', 'after']) {
    const png = await readFile(join(out, phase, key(m) + '.png'))
    const caption = phase === 'before' ? '调整前' : '调整后'
    html +=
      '<figure><figcaption>' +
      caption +
      '</figcaption><img alt="' +
      names[m.scene] +
      caption +
      '" src="data:image/png;base64,' +
      png.toString('base64') +
      '"></figure>'
  }
  html += '</div></section>'
}
html += `<script>
const buttons=[...document.querySelectorAll('button')]
for(const b of buttons)b.onclick=()=>{
 for(const el of document.querySelectorAll('section'))el.hidden=el.dataset.mode!==b.dataset.mode
 for(const other of buttons)other.setAttribute('aria-pressed',String(other===b))
}
buttons[0].click()
</script></html>`
await writeFile(join(out, 'index.html'), html)
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage({ viewport: { width: 1350, height: 1000 }, deviceScaleFactor: 1.5 })
  await page.setContent(html)
  await page.evaluate(() => Promise.all([...document.images].map((img) => img.decode())))
  for (const section of await page.locator('section:visible').all()) {
    await section.screenshot({ path: join(out, (await section.getAttribute('id')).split('-')[0] + '.png') })
  }
  for (const button of await page.locator('button').all()) {
    await button.click()
    assert.equal(await page.locator('section:visible').count(), 3)
    assert.equal(await page.locator('section:visible img').count(), 6)
  }
} finally {
  await browser.close()
}
