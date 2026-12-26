// How long a slider change takes on a city and whether the page stays responsive: node tools/restyle.mjs [city] [control ...]
import { chromium } from 'playwright-core'

const [city = 'ashhill', ...only] = process.argv.slice(2), base = process.env.APP_URL ?? 'http://127.0.0.1:5173/'
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--force_high_performance_gpu'] })
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } })
await page.goto(`${base}?city=${city}`)
await page.waitForFunction('window.built', null, { timeout: 40000 })
await page.waitForTimeout(1000)
for (const label of only.length ? only : ['Высота этажа', 'Мелкие холмы', 'Трава', 'Высота этажа', 'Мелкие холмы', 'Трава']) {
  console.log(await page.evaluate(async label => {
    const input = [...document.querySelectorAll('#panel-body input')].find(e => e.ariaLabel === label || e.closest('label')?.textContent.startsWith(label))
    let worst = 0, last = performance.now()
    const start = last
    window.built = 0
    if (input.type === 'color') input.value = input.value === '#7a9a50' ? '#86a05a' : '#7a9a50'
    else input.value = input.value === input.max ? input.min : input.max
    input.dispatchEvent(new Event('input', { bubbles: true }))
    while (!window.built) { await new Promise(requestAnimationFrame); const now = performance.now(); worst = Math.max(worst, now - last); last = now }
    await new Promise(requestAnimationFrame)
    const end = performance.now()
    return `${label}: shown after ${Math.round(end - start)} ms (worker ${Math.round(window.built)} ms), longest freeze ${Math.round(Math.max(worst, end - last))} ms`
  }, label))
}
await browser.close()
