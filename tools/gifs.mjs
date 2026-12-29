// Films the moving pictures of the README from the running app: APP_URL=http://127.0.0.1:4173/ node tools/gifs.mjs docs/images [name ...]
import { mkdir, writeFile } from 'node:fs/promises'
import gifenc from 'gifenc'
import { chromium } from 'playwright-core'

const { GIFEncoder, applyPalette, quantize } = gifenc
const [out = 'docs/images', ...only] = process.argv.slice(2), base = process.env.APP_URL ?? 'http://127.0.0.1:4173/', W = 1280, H = 720
const browser = await chromium.launch({ channel: 'msedge', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const BAY = { site: 'bay', population: 9000, walls: 'land', castle: true, harbour: true, works: true, seed: 11 }
const plan = (brief, name) => `#${new URLSearchParams({ plan: JSON.stringify(brief), name })}`

/** Frames of one film. Pixels that did not change stay from the frame before, which keeps the file small. */
class Film {
  constructor(page, width, colours) { Object.assign(this, { page, width, colours, height: Math.round((width * H) / W), gif: GIFEncoder(), last: null }) }
  async frame(delay) {
    const png = (await this.page.screenshot()).toString('base64'), { width: w, height: h } = this
    this.desk ??= await browser.newPage()
    const data = new Uint8ClampedArray(Buffer.from(await this.desk.evaluate(async ([png, w, h]) => {
      const i = await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob(), { resizeWidth: w, resizeHeight: h, resizeQuality: 'high' }), c = new OffscreenCanvas(w, h), g = c.getContext('2d')
      g.drawImage(i, 0, 0)
      const d = g.getImageData(0, 0, w, h).data
      let s = ''
      for (let k = 0; k < d.length; k += 32768) s += String.fromCharCode(...d.subarray(k, k + 32768))
      return btoa(s)
    }, [png, w, h]), 'base64'))
    const palette = quantize(data, this.colours - 1), index = applyPalette(data, palette), clear = palette.length, first = !this.last
    palette.push([0, 0, 0])
    if (this.last) for (let i = 0; i < index.length; i++) { const k = i * 4, l = this.last; if (Math.abs(data[k] - l[k]) + Math.abs(data[k + 1] - l[k + 1]) + Math.abs(data[k + 2] - l[k + 2]) < 14) { index[i] = clear; data[k] = l[k]; data[k + 1] = l[k + 1]; data[k + 2] = l[k + 2] } }
    this.gif.writeFrame(index, w, h, { palette, delay, transparent: !first, transparentIndex: clear, dispose: 1 })
    this.last = data
  }
  async end(name) { this.gif.finish(); const b = this.gif.bytes(); await writeFile(`${out}/${name}.gif`, b); await this.desk.close(); console.log(`${name}.gif ${(b.length / 1e6).toFixed(1)} MB`) }
}
const open = async (path, ready = () => window.built) => {
  const page = await browser.newPage({ viewport: { width: W, height: H } })
  page.on('pageerror', e => console.log(e.message))
  await page.goto(base + path)
  await page.waitForFunction(ready, null, { timeout: 60_000 })
  await page.waitForTimeout(800)
  return page
}
const planned = () => document.body.dataset.ready === 'yes'
/** A pointer, since a screenshot has none. */
const pointer = page => page.evaluate(() => {
  const e = document.createElement('div')
  e.innerHTML = '<svg width="26" height="30" viewBox="0 0 26 30"><path d="M3 2v21l5.5-5 3.7 8.4 4-1.7-3.7-8.3H20z" fill="#fff" stroke="#111" stroke-width="1.6"/></svg>'
  e.style.cssText = 'position:fixed;left:-50px;top:0;z-index:99;pointer-events:none'
  document.body.append(e)
  addEventListener('pointermove', m => { e.style.left = `${m.clientX - 2}px`; e.style.top = `${m.clientY - 2}px` }, true)
})

const films = {
  /** Around a harbour town from the morning into the night. */
  async day() {
    const page = await open(`?bare&hour=8${plan(BAY, 'Gull Haven')}`), film = new Film(page, 720, 160), n = 40
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1), hour = 8 + 13.5 * t
      await page.evaluate(([t, hour]) => {
        const s = window.scene, c = s.info.centre, a = 0.9 + 1.5 * t, r = s.info.radius * (1.5 - 0.55 * t), V = s.controls.target.constructor, g = s.ground(...c)
        s.setHour(hour)
        s.lookFrom(new V(c[0] + Math.cos(a) * r, g + r * (0.62 - 0.22 * t), -c[1] + Math.sin(a) * r), new V(c[0], g, -c[1]), false)
      }, [t, hour])
      await page.waitForTimeout(120)
      await film.frame(i === n - 1 ? 1600 : 110)
    }
    await film.end('day')
    await page.close()
  },
  /** One town in all styles. */
  async styles() {
    const page = await open(`?hour=11${plan({ ...BAY, population: 3500 }, 'Gull Haven')}`), film = new Film(page, 800, 200)
    await page.evaluate(() => { const s = window.scene, c = s.info.centre, r = s.info.radius * 0.95, V = s.controls.target.constructor, g = s.ground(...c); s.lookFrom(new V(c[0] + r * 0.75, g + r * 0.5, -c[1] + r * 0.75), new V(c[0], g, -c[1]), false) })
    await pointer(page)
    const buttons = page.locator('#panel .page').first().locator('.presets button'), n = await buttons.count()
    for (let i = 0; i < n; i++) {
      const was = await page.evaluate(() => window.built)
      await buttons.nth(i).click()
      if (i) await page.waitForFunction(w => window.built !== w, was, { timeout: 30_000 }).catch(() => {})
      await page.waitForTimeout(900)
      await film.frame(1100)
    }
    await film.end('styles')
    await page.close()
  },
  /** From a sheet of variants to a changed plan and to the same city in 3D. */
  async plan() {
    const page = await open('plan.html?site=mouth&population=5000&castle=true&harbour=true&walls=land&from=21', planned), film = new Film(page, 800, 128)
    await pointer(page)
    await film.frame(1500)
    const card = page.locator('.variant').nth(1), at = await card.boundingBox()
    await page.mouse.move(at.x + at.width / 2, at.y + 120, { steps: 3 }); await film.frame(500)
    await card.click(); await page.waitForTimeout(400); await page.waitForFunction(planned, null, { timeout: 60_000 }); await page.waitForTimeout(500); await film.frame(1500)
    // The address tells that the change is there; the old plan stays on the screen until then.
    const changed = async act => { const was = page.url(); await act(); await page.waitForFunction(u => location.href !== u && document.body.dataset.ready === 'yes', was, { timeout: 60_000 }); await page.waitForTimeout(500) }
    const drag = async (selector, dx, dy) => {
      const b = await page.locator(selector).first().boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2
      await page.mouse.move(x, y); await film.frame(500); await page.mouse.down()
      for (let i = 1; i <= 5; i++) { await page.mouse.move(x + (dx * i) / 5, y + (dy * i) / 5); await film.frame(110) }
      await changed(() => page.mouse.up()); await film.frame(1400)
    }
    await drag('[data-key="market"]', -70, 30)
    await page.locator('#plan-rail button').nth(await page.locator('#density').evaluate(e => [...document.querySelectorAll('#brief > .fields')].indexOf(e.closest('.fields')))).click()
    for (const v of ['140', '190']) { await changed(() => page.locator('#density').evaluate((e, v) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, v); e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })) }, v)); await film.frame(1200) }
    const go = await page.locator('#to-3d').boundingBox()
    await page.mouse.move(go.x + go.width / 2, go.y + go.height / 2); await film.frame(700)
    await page.click('#to-3d'); await page.waitForFunction(() => window.built, null, { timeout: 60_000 }); await page.waitForTimeout(1500); await film.frame(2800)
    await film.end('plan')
    await page.close()
  },
  /** A battle map from above, and the picture that links to the project show. */
  async stills() {
    const save = async (page, name, clip) => { await writeFile(name === 'social' ? 'public/social.jpg' : `${out}/${name}.jpg`, await page.screenshot({ type: 'jpeg', quality: 84, clip })); await page.close(); console.log(`${name}.jpg`) }
    const [map, card] = await Promise.all([open(`?hour=12${plan({ ...BAY, population: 3500 }, 'Gull Haven')}`), open(`?bare&hour=17.9&preset=southern${plan(BAY, 'Gull Haven')}`)])
    await map.setViewportSize({ width: 1280, height: 1000 }); await map.click('#table'); await map.waitForFunction(() => window.scene.table); await map.waitForTimeout(3500)
    await card.setViewportSize({ width: 1280, height: 640 })
    await card.evaluate(() => { const s = window.scene, c = s.info.centre, r = s.info.radius, V = s.controls.target.constructor, g = s.ground(...c); s.lookFrom(new V(c[0] + r * 0.7, g + r * 0.34, -c[1] + r * 0.85), new V(c[0], g, -c[1]), false) })
    await card.waitForTimeout(1500)
    await save(map, 'battle-map', { x: 120, y: 60, width: 1040, height: 700 }); await save(card, 'social')
  },
  /** Along the main street, at the height of the eyes. */
  async walk() {
    const page = await open(`?bare&hour=12${plan({ ...BAY, population: 5000 }, 'Gull Haven')}`), film = new Film(page, 640, 160)
    const length = await page.evaluate(() => {
      const m = window.engine.info.streets.filter(s => s.main), long = s => s.pts.slice(1).reduce((l, p, i) => l + Math.hypot(p[0] - s.pts[i][0], p[1] - s.pts[i][1]), 0), c = window.scene.info.centre
      const best = m.map(s => ({ s, l: long(s), d: Math.min(...s.pts.map(p => Math.hypot(p[0] - c[0], p[1] - c[1]))) })).filter(o => o.l > 90).sort((a, b) => a.d - b.d)[0]
      window.route = best.s.pts
      return best.l
    })
    const n = 40, far = Math.min(64, length - 22)
    for (let i = 0; i < n; i++) {
      await page.evaluate(d => {
        const at = d => { for (let i = 1, l = 0; i < route.length; i++) { const [a, b] = [route[i - 1], route[i]], s = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l + s >= d) { const k = (d - l) / s; return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k] } l += s } return route.at(-1) }
        const mean = d => { const all = [-4, -2, 0, 2, 4].map(k => at(Math.max(0, d + k))); return [0, 1].map(k => all.reduce((s, p) => s + p[k], 0) / all.length) }
        const s = window.scene, V = s.controls.target.constructor, p = mean(d), q = mean(d + 14), z = s.ground(...p) + 1.9, v = new V(q[0] - p[0], s.ground(...q) + 2.6 - z, -(q[1] - p[1])).normalize()
        s.standAt(new V(p[0], z, -p[1]), v)
      }, 4 + (far * i) / (n - 1))
      await page.waitForTimeout(110)
      await film.frame(i === n - 1 ? 1200 : 110)
    }
    await film.end('walk')
    await page.close()
  },
}
await mkdir(out, { recursive: true })
await Promise.all(Object.entries(films).filter(([k]) => !only.length || only.includes(k)).map(([k, f]) => f().catch(e => { console.log(k, e.message); process.exitCode = 1 })))
await browser.close()
