// Checks the pages for a web host: npm run site, then node tools/site-check.mjs [out-dir]
// BROWSER is the channel of playwright-core, msedge by default; CI has chrome.
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { preview } from 'vite'

const out = process.argv[2] ?? 'artifacts/site', server = await preview({ mode: 'site', build: { outDir: 'dist-site' }, preview: { host: '127.0.0.1', port: 5198, strictPort: true } }), url = 'http://127.0.0.1:5198/'
const browser = await chromium.launch({ channel: process.env.BROWSER ?? 'msedge', args: process.env.CI ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const context = await browser.newContext({ viewport: { width: 1500, height: 900 } }), errors = [], strays = [], failures = [], wait = { timeout: 120_000 }
const check = (name, ok, info = '') => { console.log(ok ? 'ok  ' : 'FAIL', name, info); if (!ok) failures.push(name) }
const open = async path => {
  const p = await context.newPage()
  p.on('pageerror', e => errors.push(e.message))
  p.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
  // The site has only its own files, and tells nobody who visits it.
  p.on('request', r => { const u = new URL(r.url()); if (u.protocol.startsWith('http') && (u.origin !== new URL(url).origin || /^\/(api|mcp)/.test(u.pathname))) strays.push(r.url()) })
  await p.goto(url + path)
  return p
}
const built = p => p.waitForFunction(() => window.built, null, wait), ready = p => p.waitForFunction(() => document.body.dataset.ready === 'yes', null, wait)
await mkdir(out, { recursive: true })
try {
  const p = await open('?graphics=simple')
  await built(p)
  check('the 3D page shows a city', (await p.textContent('#city-facts')).length > 10 && await p.isVisible('#elsewhere') && !await p.locator('.chat-line').count())
  await p.screenshot({ path: `${out}/scene.png` })
  await p.click('#open-city'); await p.click('#watabou summary'); await p.locator('#samples button').first().click()
  await p.waitForFunction(() => !document.querySelector('dialog[open]'), null, wait)
  check('an example opens, and the generator of watabou is not offered', !await p.locator('#generate').count())
  await p.close()

  const q = await open('plan.html')
  await ready(q); await q.locator('.variant').first().click(); await q.waitForSelector('#town-name')
  await q.fill('#town-name', 'Trial'); await q.press('#town-name', 'Enter'); await q.waitForFunction(() => location.search.includes('draft='), null, wait)
  await q.screenshot({ path: `${out}/plan.png` })
  await q.goto(`${url}plan.html?sheet=drafts`); await ready(q)
  check('a draft is kept in the browser', (await q.locator('.variant .name').allTextContents()).includes('Trial'))
  await q.locator('.variant').first().click(); await q.waitForSelector('#to-3d'); await q.click('#to-3d'); await built(q)
  check('and opens in 3D', await q.textContent('#city-name') === 'Trial')
  await q.goto(`${url}?graphics=simple&town=t1`); await q.waitForFunction(() => /not in this browser/.test(document.querySelector('#notice')?.textContent ?? ''), null, wait)
  check('a town of another computer is explained', true)
} catch (e) { check('the walk comes to its end', false, e.message) }
check('nothing is asked of a server or of other sites', !strays.length, strays.join(' '))
check('no errors on the pages', !errors.length, errors.join(' | '))
console.log(failures.length ? `${failures.length} failed` : 'all passed')
await browser.close()
await server.close()
process.exit(failures.length ? 1 : 0)
