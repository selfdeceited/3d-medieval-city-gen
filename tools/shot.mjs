// Screenshots of the running app: node tools/shot.mjs <out-dir> name=query [name=query ...]
// Example: node tools/shot.mjs artifacts/shots gate="city=lowfair&view=330,-10,30,274,-4,5"
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright-core'

const [out, ...shots] = process.argv.slice(2), base = process.env.APP_URL ?? 'http://127.0.0.1:5173/'
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
let failed = false
await Promise.all(shots.map(async s => {
  const i = s.indexOf('='), name = s.slice(0, i), page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
  page.on('console', m => { if (m.type() === 'error' || (m.type() === 'warning' && !m.text().includes('GPU stall'))) console.log(`[${name}] ${m.type()}: ${m.text().slice(0, 600)}`) })
  page.on('pageerror', e => { failed = true; console.log(`[${name}] pageerror: ${e.message}`) })
  await page.goto(`${base}?${process.env.UI ? "" : "bare&"}${s.slice(i + 1)}`)
  try {
    await page.waitForFunction('window.built', null, { timeout: 40000 })
    await page.waitForTimeout(400)
    const stats = await page.evaluate(() => {
      const gl = window.scene.renderer.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info')
      return `build ${Math.round(window.built)} ms, ${window.scene.renderer.info.render.triangles} triangles, ${window.scene.renderer.info.render.calls} calls, ${gl.getParameter(e.UNMASKED_RENDERER_WEBGL)}`
    })
    await page.screenshot({ path: `${out}/${name}.png` })
    console.log(`${out}/${name}.png: ${stats}`)
  } catch (e) { failed = true; console.log(`[${name}] ${e.message.split('\n')[0]}`) }
  await page.close()
}))
await browser.close()
process.exit(failed ? 1 : 0)
