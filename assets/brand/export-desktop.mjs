// Run on macOS from an installed workspace with Google Chrome available.
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const desktop = createRequire(new URL('../../apps/desktop/package.json', import.meta.url))
const { chromium } = desktop('playwright-core')
const brand = fileURLToPath(new URL('./', import.meta.url))
const master = readFileSync(join(brand, 'app-icon-dusk.svg'), 'utf8')
// iOS applies its own mask. Remove the desktop corner radius and keyline.
const square = master
  .replace(/<clipPath id="tile">.*?<\/clipPath>/, '')
  .replace(' clip-path="url(#tile)"', '')
  .replace(/ *<rect x="\.65".*?\/>\n/, '')
  .replace(/^ +$/gm, '')
const dark = square
  .replace('#60558E', '#393258')
  .replace('#AD9CD5', '#796BA3')
  .replace('#EFD0CD', '#A98AA7')
  .replace('#FFECCE', '#B4A7D3')
  .replace('#FFC399', '#6F638F')
  .replace('#FFF4DE', '#D9CEEB')
// Tinted artwork is a luminance mask. Retain contrast between the two eyes.
const tinted = dark.replace(/#([\dA-F]{6})\b/gi, (hex, rgb) => {
  if (hex === '#F2C06B') return '#C4C4C4'
  if (hex === '#72C5FF') return '#F8F8F8'
  const [r, g, b] = rgb.match(/../g).map(channel => parseInt(channel, 16))
  const value = Math.round(0.2126 * r + 0.7152 * g + 0.0722 * b)
  return '#' + value.toString(16).padStart(2, '0').repeat(3)
})
const tmp = mkdtempSync(join(tmpdir(), 'ollupi-icons-'))
const iconset = join(tmp, 'Ollupi.iconset')
const browser = await chromium.launch({ channel: 'chrome' })
try {
  mkdirSync(iconset)
  const page = await browser.newPage()
  const png = await page.evaluate(async (svg) => {
    const img = new Image()
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
    await img.decode()
    function render(size, dock) {
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = size
      const ctx = canvas.getContext('2d')
      const inset = dock ? size * 100 / 1024 : 0
      if (dock) {
        ctx.shadowColor = 'rgba(22,16,44,.22)'
        ctx.shadowBlur = size * .036
        ctx.shadowOffsetY = size * .022
      }
      ctx.drawImage(img, inset, inset, size - 2 * inset, size - 2 * inset)
      return canvas.toDataURL('image/png').split(',')[1]
    }
    return {
      dock: Object.fromEntries([16, 32, 64, 128, 256, 512, 1024].map(s => [s, render(s, true)])),
      mark: render(1024, false),
      fav16: render(16, false),
      fav32: render(32, false),
    }
  }, master)
  for (const size of [16, 32, 128, 256, 512]) {
    const stem = join(iconset, 'icon_' + size + 'x' + size)
    writeFileSync(stem + '.png', png.dock[size], 'base64')
    writeFileSync(stem + '@2x.png', png.dock[size * 2], 'base64')
  }
  execFileSync('iconutil', ['-c', 'icns', iconset, '-o', join(brand, 'Ollupi.icns')])

  // Preserve the existing names for all desktop themes and consumers.
  for (const name of ['app-icon', 'app-icon-16', 'app-icon-small', 'app-icon-dusk-small', 'mark', 'mark-dusk', 'favicon']) {
    writeFileSync(join(brand, name + '.svg'), master)
  }
  writeFileSync(join(brand, 'app-icon-dusk-square.svg'), square)
  writeFileSync(join(brand, 'app-icon-dusk-dark-square.svg'), dark)
  writeFileSync(join(brand, 'app-icon-dusk-tinted-square.svg'), tinted)
  const save = (name, data) => writeFileSync(join(brand, 'png', name + '.png'), data, 'base64')
  for (const [size, data] of Object.entries(png.dock)) save('app-icon-' + size, data)
  save('app-icon-dusk-1024', png.dock[1024])
  save('mark-1024', png.mark)
  save('mark-dusk-1024', png.mark)
  save('favicon-16', png.fav16)
  save('favicon-32', png.fav32)
} finally {
  await browser.close()
  rmSync(tmp, { recursive: true, force: true })
}
