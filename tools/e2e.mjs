// Walks through the city-source and customization scenarios in real Edge: node tools/e2e.mjs [out-dir] [--live]
// ONLY=fantasy,land runs the named scenarios. --live also asks the real MFCG page for one small city.
import { inflateRawSync } from 'node:zlib'
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import validator from 'gltf-validator'
import { chromium } from 'playwright-core'
import { readBrief } from '../src/plan/brief.ts'
import { greenRings } from '../src/plan/greens.ts'
import { buildPlan } from '../src/plan/plan.ts'
import { town as drawnTown } from '../tests/kings/drawing.ts'

const live = process.argv.includes('--live'), out = process.argv.slice(2).find(a => !a.startsWith('--')) ?? 'artifacts/e2e', base = process.env.APP_URL ?? 'http://127.0.0.1:5173/'
const folder = out
await mkdir(out, { recursive: true })
await writeFile(`${out}/bad.json`, 'not json')
await writeFile(`${out}/drawn_town.mommap`, drawnTown())
await writeFile(`${out}/cut.mommap`, drawnTown().slice(0, 900))
await writeFile(`${out}/foreign.json`, JSON.stringify({ type: 'FeatureCollection', features: [] }))
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const failures = []
const check = (name, ok, info = '') => { console.log(ok ? 'ok  ' : 'FAIL', name, info); if (!ok) failures.push(name) }

/** Takes one of a few choices, or a side of the world. */
const choose = (page, field, value) => page.locator(`${field} label:has(input[value="${value}"])`).click()
/** Takes a tool from the strip under the map. */
const addTool = async (page, kind) => {
  const b = page.locator(`[data-add="${kind}"]`)
  if (!await b.isVisible()) await page.locator('.add [data-stop]').nth(await b.evaluate(e => [...document.querySelectorAll('.flyout')].indexOf(e.closest('.flyout')))).click()
  await b.click()
}
/** Takes a line of the “Save” menu. */
const keep = async (page, line) => { await page.click('#keep'); await page.click(line) }
/** Unfolds the assistant in the bar of the page. */
const openAi = async page => { if (await page.getAttribute('#ai', 'aria-expanded') !== 'true') await page.click('#ai') }
/** Opens a tab of the panel of the city by its name. */
const openPart = async (page, title) => {
  const at = await page.locator(`.part[data-part="${title}"]`).evaluate(e => ({ page: [...document.querySelectorAll('#panel .page')].indexOf(e.closest('.page')), closed: e.closest('.page').hidden || !!e.closest('.closed') }))
  if (at.closed) await page.locator('#panel .rail button').nth(at.page).click()
  const chip = page.locator('#panel .page').nth(at.page).locator('.chips button', { hasText: new RegExp(`^${title}$`) })
  if (await chip.count()) await chip.click()
}
/** Shows all tabs of the panel at once, below each other. */
const openAll = page => page.evaluate(() => { document.querySelectorAll('#panel .page, #panel .part, #panel-body').forEach(e => { e.hidden = false }); document.querySelectorAll('#panel .thing-group').forEach(d => { d.open = true }); const f = document.createElement('style'); f.textContent = '#panel-body { overflow: auto; display: block !important } #panel .page { display: block !important } .page-body { overflow: visible !important }'; document.head.append(f) })
/** Opens the page of the brief that holds a field. */
const openField = async (page, field) => {
  const id = await page.locator(field).evaluate(e => { const p = e.closest('.fields[hidden]'); return p ? [...document.querySelectorAll('#brief > .fields')].indexOf(p) : -1 })
  if (id >= 0) await page.locator('#plan-rail button').nth(id).click()
}
/** What a saved picture is like: its size, the share of dark pixels, the colour of its rim, and how much a step of `piece` columns stands out from the ones beside it. */
const measure = (page, png, piece = 0) => page.evaluate(async ([data, piece]) => {
  const i = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob()), { width: w, height: h } = i, c = new OffscreenCanvas(w, h), g = c.getContext('2d', { willReadFrequently: true })
  g.drawImage(i, 0, 0)
  const d = g.getImageData(0, 0, w, h).data, rim = [0, 0, 0], thin = Math.round(h * 0.006), step = x => { let s = 0; for (let y = 0; y < h; y++) for (let k = 0; k < 3; k++) s += Math.abs(d[(y * w + x) * 4 + k] - d[(y * w + x - 1) * 4 + k]); return s }
  let dark = 0, seam = 0
  for (let a = 0; a < d.length; a += 4) if (d[a] * 0.3 + d[a + 1] * 0.59 + d[a + 2] * 0.11 < 60) dark++
  for (let a = 0; a < thin * w * 4; a += 4) for (let k = 0; k < 3; k++) rim[k] += d[a + k] / (thin * w)
  if (piece) for (let x = piece; x < w; x += piece) seam = Math.max(seam, step(x) / ([-3, -2, -1, 1, 2, 3].reduce((s, o) => s + step(x + o), 0) / 6))
  return { w, h, dark: dark / (w * h), rim: rim.map(Math.round), seam }
}, [png.toString('base64'), piece])
async function scenario(name, run) {
  if (process.env.ONLY && !process.env.ONLY.split(',').includes(name)) return
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } }), errors = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => { if (m.type() === 'error' && !/status of 5\d\d/.test(m.text())) errors.push(`${m.text().slice(0, 300)} ${m.location().url.slice(0, 160)}`) })
  // Some scenarios talk to the server, each to its own page.
  let tab = ''
  page.on('request', q => { tab = /\/api\/editor\?tab=([\w-]+)/.exec(q.url())?.[1] ?? tab })
  /** A command of the assistant for this page. */
  const call = async (tool, args = {}) => {
    const c = new Client({ name: 'e2e', version: '1' })
    await c.connect(new StreamableHTTPClientTransport(new URL(`mcp?tab=${tab}`, base)))
    try { const r = await c.callTool({ name: tool, arguments: args }); return { bad: !!r.isError, text: r.content.filter(b => b.type === 'text').map(b => b.text).join('\n'), picture: r.content.find(b => b.type === 'image')?.data } } finally { await c.close() }
  }
  if (!['assistant', 'chat', 'marks', 'models', 'site', 'sources', 'walls'].includes(name)) await page.route('**/api/editor**', r => r.fulfill({ status: 204 }))
  const name$ = () => page.textContent('#city-name')
  const built = () => page.waitForFunction('window.built', null, { timeout: 40000 })
  /** Runs an action and waits until the scene has been rebuilt. */
  const rebuilt = async action => { await page.evaluate('window.built = 0'); await action(); await built() }
  try {
    // The simple picture keeps many pages at once fast; the look has a scenario of its own.
    await page.goto(`${base}?city=lowfair&graphics=simple`); await built()
    await run({ page, name: name$, rebuilt, built, call })
  } catch (e) { check(name, false, e.message.split('\n')[0]) }
  check(`${name}: no page errors`, errors.length === 0, errors.join(' | '))
  await page.close()
}

await Promise.all([
  scenario('files', async ({ page, name, rebuilt }) => {
    check('a sample opens by its address', await name() === 'Lowfair')
    await page.click('#open-city')
    await page.screenshot({ path: `${out}/dialog.png` })
    for (const [file, text] of [['bad.json', 'is not JSON'], ['foreign.json', 'not an export'], ['cut.mommap', 'is damaged']]) {
      await page.setInputFiles('#file', `${out}/${file}`)
      await page.waitForFunction(t => document.querySelector('#dialog-error').textContent.includes(t), text)
      check(`${file} is explained, the old city stays`, await name() === 'Lowfair')
    }
    await rebuilt(() => page.setInputFiles('#file', 'tests/fixtures/haunted_field.json'))
    check('a file opens', await name() === 'Haunted Field' && !(await page.evaluate(() => document.querySelector('#city-dialog').open)))
    await rebuilt(() => page.setInputFiles('#file', `${out}/drawn_town.mommap`))
    check('a map of Canvas of Kings opens', await name() === 'Drawn Town')
    await page.click('#open-city'); await page.click('#watabou summary')
    await rebuilt(() => page.click('#samples button:first-child'))
    check('a sample opens', await name() === 'Blackgrove')
    // A dropped file goes through the same loader.
    await rebuilt(() => page.evaluate(async () => {
      const text = await (await fetch('/samples/lowfair.json')).text(), data = new DataTransfer()
      data.items.add(new File([text], 'dropped_town.json'))
      window.dispatchEvent(new DragEvent('drop', { dataTransfer: data, bubbles: true, cancelable: true }))
    }))
    check('a dropped file opens', await name() === 'Dropped Town')
  }),
  scenario('generator', async ({ page, name, rebuilt }) => {
    const asked = []
    await page.route('**/api/mfcg', async r => {
      asked.push(r.request().postDataJSON())
      if (asked.length === 1) return r.fulfill({ status: 502, json: { error: 'The page of the generator did not open. Check your internet connection.' } })
      const text = await (await fetch(`${base}samples/blackgrove.json`)).text()
      return r.fulfill({ json: { file: 'new_town.json', text, link: '' } })
    })
    await page.click('#open-city'); await page.click('#watabou summary')
    await page.click('#generate button[type=submit]')
    await page.waitForFunction(() => document.querySelector('#dialog-error').textContent.includes('did not open'))
    check('an unreachable generator is explained', await name() === 'Lowfair')
    await page.fill('#by-link input', 'https://example.com/?seed=1')
    await page.click('#by-link button')
    await page.waitForFunction(() => document.querySelector('#dialog-error').textContent.includes('The link must look like'))
    check('a foreign link is refused without a request', asked.length === 1)
    await page.click('#generate .sizes label:nth-of-type(3)')
    await page.fill('#generate [name=seed]', '4242')
    await page.check('#generate [value=river]')
    await rebuilt(() => page.click('#generate button[type=submit]'))
    check('parameters are sent', asked[1].seed === 4242 && asked[1].size === 'large' && asked[1].features.includes('river'), JSON.stringify(asked[1]))
    check('the seed is shown', (await page.textContent('#city-facts')).includes('seed 4242'))
    await page.click('#open-city')
    await page.fill('#by-link input', 'https://watabou.github.io/city-generator/?seed=777&tags=small,walls')
    await rebuilt(() => page.click('#by-link button'))
    check('a permalink is read', asked[2].seed === 777 && asked[2].size === 'small')
  }),
  scenario('styles', async ({ page, rebuilt }) => {
    const shape = () => page.evaluate(() => { let n = 0, z = 0; window.scene.city.traverse(o => { if (o.geometry && !o.isInstancedMesh) { const p = o.geometry.attributes.position; n += p.count; o.geometry.computeBoundingBox(); z = Math.max(z, o.geometry.boundingBox.max.z) } }); return `${n}/${z.toFixed(1)}` })
    let last = await shape()
    for (const title of ['Southern coast', 'Northern land', 'Desert city', 'White islands', 'Brick port', 'Dark gothic', 'Wooden city', 'Northern fjord', 'Mountain city', 'Japanese city', 'Chinese city', 'Balkan city', 'Tuscan hills', 'Stone capital']) {
      await rebuilt(() => page.click(`.presets button:text-is("${title}")`))
      const now = await shape()
      check(`preset ${title} changes the models`, now !== last, now)
      last = now
    }
    await openAll(page)
    const dead = []
    for (const input of await page.$$('#panel-body .part:not(#graphics) input:not(#land-shape input), #panel-body .part:not(#graphics) select:not([data-tool])')) {
      // One other choice of a group speaks for all of them.
      if (await input.evaluate(e => e.type === 'radio' && (e.checked || !!e.closest('fieldset').dataset.tried || !(e.closest('fieldset').dataset.tried = 'yes')))) continue
      const label = await input.evaluate(e => e.ariaLabel || e.closest('label').textContent), sent = await page.evaluate(() => JSON.stringify(window.engine.options))
      // Roads, snow and the night are drawn anew without a build; only the width of roads moves things.
      const roads = await input.evaluate(e => e.closest('.part').dataset.part === 'Roads' && !e.closest('label')?.textContent.startsWith('Width') || e.closest('label')?.textContent.startsWith('Snow') || e.closest('.part').dataset.part === 'Night' || ['Weather', 'Water'].includes(e.closest('.part').dataset.part))
      await (roads ? f => f() : rebuilt)(() => input.evaluate(e => {
        if (e.type === 'checkbox' || e.type === 'radio') return e.click()
        if (e.type === 'range') e.value = e.value === e.max ? e.min : e.max
        else if (e.type === 'color') e.value = e.value === '#ff0000' ? '#00ff00' : '#ff0000'
        else e.selectedIndex = (e.selectedIndex + 1) % e.options.length
        e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true }))
      })).catch(e => { throw new Error(`${label}: ${e.message}`) })
      if (await page.evaluate(() => JSON.stringify(window.engine.options)) === sent) dead.push(label)
    }
    check('every control changes the options', dead.length === 0, dead.join(', '))
    await rebuilt(() => page.click('#panel-body .tools button:last-child'))
    check('reset returns the preset', await shape() === last)
    // White stone among the logs: the whole city first, then one church by its card.
    await rebuilt(() => page.click('.presets button:text-is("Wooden city")'))
    const temples = () => page.evaluate(() => [...window.engine.facts.values()].filter(f => f.temple).map(f => `${f.kind}:${f.style}`).sort().join()), logs = await temples()
    await openPart(page, 'Castle and temples')
    const style = page.locator('.part[data-part="Castle and temples"] label', { hasText: /^Temples/ }).locator('select')
    await rebuilt(() => style.selectOption('whitestone'))
    check('temples of a wooden city become white stone', !logs.includes('whitestone') && !(await temples()).includes('tented'), `${logs} -> ${await temples()}`)
    await rebuilt(() => style.selectOption('tented'))
    await openPart(page, 'Trades')
    await page.click('#kinds [data-kind=church]'); await page.waitForFunction(() => !window.scene.flight)
    await rebuilt(() => page.locator('#card label', { hasText: /^Temple style/ }).locator('select').selectOption('whitestone'))
    check('one church can be of white stone', (await temples()).split('whitestone').length === 2, await temples())
    await page.screenshot({ path: `${out}/white-church.png` })
    await page.fill('#hour', '23')
    await page.waitForTimeout(300)
    await page.screenshot({ path: `${out}/night.png` })
  }),
  scenario('editing', async ({ page, name, rebuilt }) => {
    const facts = () => page.evaluate(() => Object.fromEntries(window.engine.facts)), title = () => page.textContent('#card h2'), shown = () => page.isVisible('#card')
    const before = await facts()
    await openPart(page, 'Trades')
    await page.click('#kinds [data-kind=hospital]')
    await page.waitForFunction(() => !window.scene.flight)
    check('the list leads to a hospital', await title() === 'Hospital' && await shown())
    await page.screenshot({ path: `${out}/hospital.png` })
    // A click on the picture itself, at the projected top of the wall of the first carpenter.
    await page.click('#close-card')
    check('the card closes', !await shown())
    await page.click('#kinds [data-kind=carpenter]')
    await page.waitForFunction(() => !window.scene.flight)
    const id = await page.evaluate(() => {
      const { engine, scene } = window, [id] = [...engine.facts].find(([k]) => { const p = engine.info.plots[k].door, t = scene.controls.target; return Math.hypot(p[0] - t.x, -p[1] - t.z) < 0.1 })
      return id
    })
    await page.click('#close-card')
    const at = await page.evaluate(id => {
      const { engine, scene } = window, { door } = engine.info.plots[id], v = scene.controls.target.clone().set(door[0], scene.controls.target.y - 3.5, -door[1]).project(scene.camera)
      return { x: ((v.x + 1) / 2) * innerWidth, y: ((1 - v.y) / 2) * innerHeight }
    }, id)
    await page.mouse.click(at.x, at.y)
    check('a click selects the building', await shown() && await title() === 'Carpentry', await title())
    await page.mouse.move(at.x, at.y); await page.mouse.down(); await page.mouse.move(at.x + 60, at.y + 10, { steps: 4 }); await page.mouse.up()
    check('a drag keeps the selection', await shown() && await title() === 'Carpentry')
    const turret = () => page.locator('#card label', { hasText: /^Turret on the roof/ }).locator('select'), size = () => page.locator('#card label', { hasText: /^Turret size/ }).locator('input')
    await rebuilt(() => turret().selectOption('star'))
    const small = (await facts())[id], sized = await size().count() === 1
    await rebuilt(() => size().fill('1.5'))
    const wide = (await facts())[id]
    await page.screenshot({ path: `${out}/turret.png` })
    check('a house gets a turret of a chosen shape and size', small.turret === 'star' && small.turretSize === 1 && sized && wide.turretSize === 1.5, JSON.stringify(wide))
    await rebuilt(() => turret().selectOption('none'))
    check('a house without a turret has no size for it', await size().count() === 0 && (await facts())[id].turret === 'none')
    await rebuilt(() => page.click('.page:not([hidden]) .reset'))
    await rebuilt(() => page.selectOption('#card select >> nth=0', 'church'))
    let now = await facts()
    check('a changed setting can be returned on its own', await page.locator('#card .changed').count() === 1 && await page.locator('#card .undo').count() === 1)
    check('one building becomes a church, the rest stay', now[id].kind === 'church' && Object.keys(now).every(k => k === String(id) || JSON.stringify(now[k]) === JSON.stringify(before[k])))
    await page.screenshot({ path: `${out}/church.png` })
    await rebuilt(() => page.selectOption('#card select >> nth=0', 'tavern'))
    await page.click('.tabs button:nth-child(2)')
    await rebuilt(() => page.locator('#card .page:not([hidden]) input[type=range]').nth(1).fill('7'))
    now = await facts()
    const district = await page.evaluate(id => window.engine.info.plots.map(p => p.district === window.engine.info.plots[id].district), id)
    check('a district edit stays in the district', Object.keys(now).every(k => district[k] || JSON.stringify(now[k]) === JSON.stringify(before[k])) && Object.keys(now).some(k => k !== String(id) && JSON.stringify(now[k]) !== JSON.stringify(before[k])))
    check('edits are counted', (await page.textContent('.edit-line span')).includes('1 building, 1 district'))
    await page.screenshot({ path: `${out}/district.png` })
    const [file] = await Promise.all([page.waitForEvent('download'), keep(page, '#save')])
    await file.saveAs(`${out}/project.json`)
    await rebuilt(() => page.click('.page:not([hidden]) .reset'))
    await page.click('.tabs button:first-child')
    await rebuilt(() => page.click('.page:not([hidden]) .reset'))
    check('reset on both levels returns the city', JSON.stringify(await facts()) === JSON.stringify(before))
    // Unsaved changes ask before they are lost.
    let asked = 0, answer = false
    page.on('dialog', d => { asked++; return answer ? d.accept() : d.dismiss() })
    await page.click('#open-city')
    await page.setInputFiles('#file', 'tests/fixtures/haunted_field.json')
    await page.waitForFunction(() => document.querySelector('#dialog-error').textContent.includes('Save'))
    check('unsaved edits are guarded', asked === 1 && await name() === 'Lowfair')
    answer = true
    await rebuilt(() => page.setInputFiles('#file', 'tests/fixtures/haunted_field.json'))
    await page.click('#open-city')
    await rebuilt(() => page.setInputFiles('#file', `${out}/project.json`))
    check('a project returns the city with its edits', await name() === 'Lowfair' && JSON.stringify(await facts()) === JSON.stringify(now))
  }),
  scenario('fantasy', async ({ page, name, rebuilt }) => {
    const row = text => page.locator('#panel-body label', { hasText: text }), glow = () => page.evaluate(() => { let n = 0; window.scene.city.traverse(o => { if (o.material?.name === 'glow') n += o.geometry.index.count }); return n })
    const state = () => page.evaluate(() => window.engine.options.fantasy), slider = row(/^Strength/).locator('input')
    check('an ordinary city has no magic', await glow() === 0 && (await state()).degree === 0)
    await openPart(page, 'Fantasy')
    await rebuilt(() => choose(page, '#fantasy-kind', 'arcane'))
    const some = await glow()
    check('choosing a character brings some magic', (await state()).degree === 0.5 && some > 0, `${some}`)
    await rebuilt(() => slider.fill('1'))
    const full = await glow()
    check('the slider brings more', full > some, `${some} -> ${full}`)
    await page.screenshot({ path: `${out}/fantasy.png` })
    await openPart(page, 'Style')
    await rebuilt(() => page.click('.presets button:text-is("Dark gothic")'))
    check('a style keeps the fantasy', JSON.stringify(await state()) === '{"kind":"arcane","degree":1}' && await glow() > 0)
    check('the style button stays pressed', (await page.textContent('.presets [aria-pressed=true], .presets .on, .presets .active').catch(() => '')) === 'Dark gothic')
    const kinds = group => page.evaluate(async g => { const { THINGS } = await import('/src/core/things.ts'); return window.scene.things.all.filter(t => THINGS[t.kind].group === g).length }, group)
    check('a style and a tale bring their own things', await kinds('gothic') > 5 && await kinds('fable') > 5, `${await kinds('gothic')}, ${await kinds('fable')}`)
    await openPart(page, 'Fantasy')
    await rebuilt(() => slider.fill('0'))
    check('degree 0 removes it', await glow() === 0 && await kinds('fable') === 0)
    // One house, then its district.
    await openPart(page, 'Trades')
    await page.click('#kinds [data-kind=hospital]')
    await page.waitForFunction(() => !window.scene.flight)
    const facts = () => page.evaluate(() => Object.fromEntries(window.engine.facts)), before = await facts(), own = () => page.locator('#card .page:not([hidden]) label', { hasText: 'Fantasy strength' }).locator('input')
    await rebuilt(() => own().fill('1'))
    // Not every house gets a light, so ask for the degree and the colours.
    const one = await glow(), after = await facts(), changed = Object.keys(after).filter(k => JSON.stringify(after[k]) !== JSON.stringify(before[k]))
    check('one house can be magical, the rest stay', changed.length === 1 && after[changed[0]].fantasy === 1 && after[changed[0]].roofColour !== before[changed[0]].roofColour, changed.join())
    await page.screenshot({ path: `${out}/fantasy-house.png` })
    await page.click('.tabs button:nth-child(2)')
    await rebuilt(() => own().fill('0.9'))
    const many = await glow()
    check('a district can be magical', many > one, `${one} -> ${many}`)
    await openPart(page, 'Fantasy')
    await rebuilt(() => slider.fill('0.4'))
    const [file] = await Promise.all([page.waitForEvent('download'), keep(page, '#save')]), saved = await glow()
    await file.saveAs(`${out}/fantasy.json`)
    await rebuilt(() => slider.fill('0'))
    await page.click('#open-city')
    await rebuilt(() => page.setInputFiles('#file', `${out}/fantasy.json`))
    check('a project keeps the fantasy', await name() === 'Lowfair' && (await state()).degree === 0.4 && await glow() === saved, `${saved}`)
  }),
  scenario('roads', async ({ page }) => {
    const group = page.locator('.part[data-part="Roads"]')
    await openPart(page, 'Roads')
    const look = () => page.evaluate(() => { const g = window.scene.renderer.getContext(), s = window.scene; s.dirty = true; s.frame(performance.now()); const p = new Uint8Array(40 * 40 * 4); g.readPixels(g.drawingBufferWidth >> 1, g.drawingBufferHeight >> 1, 40, 40, g.RGBA, g.UNSIGNED_BYTE, p); return [0, 1, 2].map(c => p.reduce((v, x, i) => (i % 4 === c ? v + x / 1600 : v), 0)) })
    // Straight down at the main square.
    await page.evaluate(() => { const s = window.scene, t = s.controls.target.clone().set(8, 0, 6); s.lookFrom(t.clone().add({ x: 0, y: 22, z: 4 }), t, false); window.built = 0 })
    const before = await look()
    await group.locator('label', { hasText: /^Square/ }).locator('select').selectOption('brick')
    const after = await look()
    check('a new surface shows on the ground at once', after[0] - after[2] > before[0] - before[2] + 25, `${before.map(Math.round)} -> ${after.map(Math.round)}`)
    check('it brings its own colour', await page.evaluate(() => window.engine.options.roads.squareColour) === '#b4694b')
    await page.waitForTimeout(400)
    check('roads change without a rebuild', await page.evaluate(() => window.built) === 0)
    // One square on its own.
    await page.mouse.click(720, 450)
    const card = page.locator('#card'), own = () => page.evaluate(() => window.engine.edits.squares ?? null), edge = card.locator('label', { hasText: /^Softness of the edge/ }).locator('input')
    check('a click on a square opens its paving', await card.locator('label', { hasText: /^Paving/ }).locator('select').inputValue() === 'brick')
    await card.locator('label', { hasText: /^Paving/ }).locator('select').selectOption('planks'); await card.locator('input[type=color]').fill('#2040c0'); await edge.fill('0.8')
    const blue = await look(), id = Object.keys(await own())[0]
    check('one square takes another surface at once', blue[2] > blue[0] + 20, `${blue.map(Math.round)}`)
    check('it is kept as a change of this square', JSON.stringify((await own())[id]) === '{"paving":"planks","colour":"#2040c0","blend":0.8}', JSON.stringify(await own()))
    await page.waitForTimeout(400)
    check('a square changes without a rebuild', await page.evaluate(() => window.built) === 0)
    await page.click('#square-reset')
    const back = await look()
    check('a square returns to the city', await own() === null && Math.abs(back[0] - after[0]) < 3, `${back.map(Math.round)}`)
    // One road on its own: a point of a main road far from squares, gates and houses, right under the eye.
    await page.click('#close-card')
    const spot = await page.evaluate(() => {
      const { land, spots, plots } = window.engine.info, far = (p, r) => r.every(q => Math.hypot(p[0] - q[0], p[1] - q[1]) > 22), s = window.scene
      for (const { pts } of land.streets.slice(0, land.main)) for (let i = 1; i < pts.length; i++) for (let t = 0.1; t < 1; t += 0.2) {
        const p = [0, 1].map(k => pts[i - 1][k] + (pts[i][k] - pts[i - 1][k]) * t)
        if (Math.hypot(...p) > 900 || spots.some(o => !far(p, o.ring)) || plots.some(h => h.ring.some(q => Math.hypot(p[0] - q[0], p[1] - q[1]) < 9)) || land.rivers.some(l => !far(p, l.pts))) continue
        const to = s.controls.target.clone().set(p[0], s.ground(...p), -p[1]); s.lookFrom(to.clone().add({ x: 0, y: 22, z: 4 }), to, false); return p
      }
      return null
    })
    check('there is a road to click', spot !== null)
    const grey = await look(), kept = () => page.evaluate(() => window.engine.edits.ways ?? null)
    await page.mouse.click(720, 450)
    await card.locator('label', { hasText: /^Paving/ }).locator('select').selectOption('brick'); await edge.fill('0.6')
    const red = await look(), key = Object.keys(await kept() ?? {})[0]
    check('one road takes another surface at once', red[0] - red[2] > grey[0] - grey[2] + 20, `${grey.map(Math.round)} -> ${red.map(Math.round)}`)
    check('it is kept as a change of this road', JSON.stringify((await kept())?.[key]) === '{"paving":"brick","blend":0.6}', JSON.stringify(await kept()))
    check('and told under the settings', /1 road/.test(await page.locator('.edit-line').innerText()))
    await page.waitForTimeout(400)
    check('a road changes without a rebuild', await page.evaluate(() => window.built) === 0)
    await page.click('#way-reset')
    const grey2 = await look()
    check('a road returns to the city', await kept() === null && Math.abs(grey2[0] - grey[0]) < 3, `${grey2.map(Math.round)}`)
  }),
  scenario('things', async ({ page, name, rebuilt }) => {
    const all = () => page.evaluate(() => window.scene.things.all.map(t => [t.place, t.kind, t.x, t.y, t.turn, t.z].join())), at = (list, place) => list.filter(t => t.startsWith(`${place},`)), kinds = list => list.map(t => t.split(',')[1])
    const still = () => page.waitForFunction(() => !window.scene.flight), tool = text => page.locator('.thing-tools button', { hasText: new RegExp(`^${text}$`) })
    /** Screen point of a place on the map. */
    const screen = (x, y, z) => page.evaluate(([x, y, z]) => { const s = window.scene, v = s.controls.target.clone().set(x, z, -y).project(s.camera); return { x: ((v.x + 1) / 2) * innerWidth, y: ((1 - v.y) / 2) * innerHeight } }, [x, y, z])
    const before = await all()
    await openPart(page, 'Objects')
    await page.locator('.thing-group summary', { hasText: 'Goods and carts' }).click()
    await page.click('.thing-kind button[aria-label^="Group of barrels"]')
    await still()
    const chosen = await page.evaluate(() => { const t = window.scene.things.all.filter(t => t.kind === 'barrels'), c = window.scene.controls.target; return t.find(o => Math.hypot(o.x - c.x, -o.y - c.z) < 0.1) }), place = chosen.place
    check('the counter leads to a thing and its place', await page.isVisible('#card') && await page.isVisible('.thing-tools') && await page.locator('.thing-list > button[aria-pressed=true]').textContent() === 'Group of barrels')
    await page.screenshot({ path: `${out}/things.png` })
    await page.click('#close-card')
    const p = await screen(chosen.x, chosen.y, chosen.z + 0.5)
    await page.mouse.click(p.x, p.y)
    check('a click selects the thing', await page.locator('.thing-list > button[aria-pressed=true]').textContent().catch(() => '') === 'Group of barrels')
    await rebuilt(() => tool('Left').click())
    let now = await all()
    const others = list => list.filter(t => !t.startsWith(`${place},`)).join('|')
    check('turning keeps the rest', at(now, place).length === at(before, place).length && at(now, place).filter(t => !before.includes(t)).length === 1 && others(now) === others(before))
    await tool('Move').click()
    // A free spot of ground next to it.
    const spot = await page.evaluate(({ x, y }) => { const s = window.scene; for (let r = 2.5; r < 9; r += 0.5) for (let a = 0; a < 6.28; a += 0.4) { const p = [x + Math.cos(a) * r, y + Math.sin(a) * r], v = s.controls.target.clone().set(p[0], s.ground(...p), -p[1]).project(s.camera), sx = ((v.x + 1) / 2) * innerWidth, sy = ((1 - v.y) / 2) * innerHeight, h = s.pick(sx, sy); if (sx > 350 && sx < 1240 && sy > 60 && sy < 800 && h && !h.thing && Math.hypot(h.at[0] - p[0], h.at[1] - p[1]) < 0.3) return { x: sx, y: sy, p } } return null }, chosen)
    await rebuilt(() => page.mouse.click(spot.x, spot.y))
    now = await all()
    check('a thing moves to the click', at(now, place).some(t => { const [, k, x, y] = t.split(','); return k === 'barrels' && Math.hypot(x - spot.p[0], y - spot.p[1]) < 0.4 }))
    await rebuilt(() => page.selectOption('.thing-tools select', 'crates'))
    check('a thing is replaced', kinds(at(await all(), place)).filter(k => k === 'crates').length > kinds(at(before, place)).filter(k => k === 'crates').length)
    await page.focus('#view')
    await rebuilt(() => page.keyboard.press('Delete'))
    now = await all()
    check('Delete removes it', at(now, place).length === at(before, place).length - 1)
    const kept = at(now, place).join('|')
    const amount = page.locator('label', { hasText: 'How many objects' }).locator('input')
    await rebuilt(() => amount.fill('0'))
    check('no amount leaves only the edited place', at(await all(), place).join('|') === kept && (await all()).length === at(now, place).length)
    await rebuilt(() => amount.fill('1'))
    check('the settings bring the same things back', others(await all()) === others(now))
    const barrel = page.locator('label', { hasText: /^Barrel(?!s)/ }).locator('input')
    await rebuilt(() => barrel.fill('0'))
    check('one kind disappears', !(await all()).some(t => t.split(',')[1] === 'barrel' && !t.startsWith(place)))
    await rebuilt(() => barrel.fill('1'))
    await rebuilt(() => page.locator('#card .thing-all button', { hasText: 'Remove all' }).click())
    check('a place is cleared', at(await all(), place).length === 0 && (await page.textContent('.edit-line span')).includes('objects in 1 place'))
    const [file] = await Promise.all([page.waitForEvent('download'), keep(page, '#save')])
    await file.saveAs(`${out}/things.json`)
    const saved = (await all()).join('|')
    await rebuilt(() => page.locator('#card .thing-all button', { hasText: 'Bring back' }).click())
    check('a place returns', (await all()).join('|') === before.join('|'))
    page.on('dialog', d => d.accept())
    await page.click('#open-city')
    await rebuilt(() => page.setInputFiles('#file', `${out}/things.json`))
    check('a project keeps the things', await name() === 'Lowfair' && (await all()).join('|') === saved)
  }),
  scenario('land', async ({ page, name, rebuilt }) => {
    const row = text => page.locator('#panel-body label', { hasText: text }), ground = (x, y) => page.evaluate(([x, y]) => window.scene.ground(x, y), [x, y])
    const land = () => page.evaluate(() => { const { centre } = window.engine.info, s = window.scene; return { top: s.terrain.heights.reduce((m, z) => Math.max(m, z), 0), centre: s.ground(...centre), eye: s.camera.position.y - s.ground(s.camera.position.x, -s.camera.position.z) } })
    await openPart(page, 'Terrain')
    check('a plain hides the mountain settings', !await row('Height difference').isVisible() && await row(/^Castle hill/).isVisible())
    const castle = await page.evaluate(() => { const f = [...window.engine.facts].find(([, f]) => f.kind === 'castle')[0]; return window.engine.info.plots[f].centre }), low = await ground(...castle)
    await rebuilt(() => row(/^Castle hill/).locator('input').fill('60'))
    check('the castle rises', await ground(...castle) > low + 40, `${low.toFixed(0)} -> ${(await ground(...castle)).toFixed(0)} m`)
    await rebuilt(() => row('Terrain').locator('select').selectOption('foothill'))
    const mountain = await land()
    check('a mountain stands by the town', mountain.top > 130 && mountain.centre < 60 && mountain.eye > 2, JSON.stringify(mountain))
    check('its settings appear', await row('Height difference').isVisible() && await row('Snow on the peaks').isVisible())
    await page.screenshot({ path: `${out}/mountain.png` })
    const peak = () => page.evaluate(() => { const { heights: h, shape: s } = window.scene.terrain, k = h.reduce((m, z, i) => (z > h[m] ? i : m), 0); return [s.x0 + (k % s.nx) * s.cell - window.engine.info.centre[0], s.y0 + Math.floor(k / s.nx) * s.cell - window.engine.info.centre[1]] })
    await rebuilt(() => choose(page, '#land-side', 'e'))
    check('it moves to the chosen side', (await peak())[0] > 200)
    const [file] = await Promise.all([page.waitForEvent('download'), keep(page, '#save')])
    await file.saveAs(`${out}/land.json`)
    await rebuilt(() => row('Terrain').locator('select').selectOption('plain'))
    const flat = await land()
    check('the plain returns, and only the castle hill is left', flat.top < 80 && flat.centre < flat.top - 10, JSON.stringify(flat))
    await page.click('#open-city')
    await rebuilt(() => page.setInputFiles('#file', `${out}/land.json`))
    check('a project keeps the land', await name() === 'Lowfair' && (await peak())[0] > 200 && await ground(...castle) > 40)
  }),
  scenario('lamps and signs', async ({ page, rebuilt }) => {
    const hour = h => page.locator('#hour').evaluate((e, h) => { e.value = h; e.dispatchEvent(new Event('input', { bubbles: true })) }, String(h))
    /** Mean warmth (red minus blue) of the picture around its middle. */
    const warmth = () => page.evaluate(async () => {
      await new Promise(r => setTimeout(r, 300))
      const s = window.scene, c = document.createElement('canvas'), x = c.getContext('2d')
      c.width = c.height = 40
      await new Promise(done => { const old = s.onFrame; s.setHour(s.hour); s.onFrame = ms => { const v = s.renderer.domElement; x.drawImage(v, v.width * 0.4, v.height * 0.4, v.width * 0.2, v.height * 0.2, 0, 0, 40, 40); s.onFrame = old; old?.(ms); done() } })
      const d = x.getImageData(0, 0, 40, 40).data
      let sum = 0
      for (let i = 0; i < d.length; i += 4) sum += d[i] - d[i + 2]
      return sum / 1600
    })
    const lamp = await page.evaluate(() => { const t = window.scene.things.all.find(t => t.kind === 'lamp' && t.place[0] === 's'), V = window.scene.camera.position.constructor; window.scene.lookFrom(new V(t.x + 6, t.z + 14, -t.y + 6), new V(t.x, t.z, -t.y), false); return t.place })
    await hour(23)
    const lit = await warmth()
    const slider = text => page.locator('#panel-body label', { hasText: text }).locator('input')
    await openPart(page, 'Night')
    await page.evaluate('window.built = 0')
    await slider('Light of lamps and fires').fill('0')
    const out = await warmth()
    check('a lamp lights the ground at night', lamp && lit > out + 25, `${out.toFixed(0)} -> ${lit.toFixed(0)}`)
    check('the night changes without a rebuild', await page.evaluate('window.built') === 0)
    await slider('Light of lamps and fires').fill('1')
    await openPart(page, 'Objects')
    await rebuilt(() => page.evaluate(() => { const o = structuredClone(window.engine.options); o.things.kinds.lamp = 0; window.engine.restyle(o) }))
    check('without the lamp its light is gone', await warmth() < out + 12)
    await rebuilt(() => page.evaluate(() => { const o = structuredClone(window.engine.options); o.things.kinds.lamp = 1; window.engine.restyle(o) }))
    await hour(12)
    const day = await warmth()
    await openPart(page, 'Night')
    await slider('Light of lamps and fires').fill('2')
    check('lamps do nothing by day', Math.abs(await warmth() - day) < 2)

    const sign = await page.evaluate(() => { const t = window.scene.things.all.find(t => t.kind === 'signpost' && t.place[0] === 'w'); return { ...t } })
    check('signposts at crossings name places', sign.arms.length > 1, sign.arms.map(a => a.text).join(', '))
    await rebuilt(() => page.evaluate(t => { const s = window.engine, e = structuredClone(s.edits), far = window.scene.things.all.find(o => o.kind === 'signpost' && o.place[0] === 'g'); e.places.x0 = [{ kind: 'signpost', x: far.x + 1, y: far.y + 1, turn: 0, v: 1 }]; s.restyle(s.options, e) }, sign))
    check('a signpost put by hand has names too', await page.evaluate(() => window.scene.things.of('x0')[0].arms.length) > 0)

    await page.evaluate(([x, y]) => window.walk.start([x + 4, y], [x, y], window.engine.info.plots), [sign.x, sign.y])
    await page.waitForTimeout(400)
    const castle = await page.evaluate(() => { const w = window.walk, g = window.engine.goals.find(g => g.title === 'Castle').at[0]; w.turn = Math.atan2(g[1] - w.at[1], g[0] - w.at[0]); return w.facing })
    await page.waitForTimeout(300)
    await page.evaluate(async () => { for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame) })
    const middle = await page.evaluate(() => { const m = [...document.querySelectorAll('#compass .goal')].find(e => e.textContent.startsWith('Castle') && !e.hidden)?.getBoundingClientRect(), s = document.querySelector('#compass .strip').getBoundingClientRect(); return m && Math.abs(m.x + m.width / 2 - s.x - s.width / 2) })
    check('the compass shows the castle straight ahead', middle !== undefined && middle < 3, `${castle.toFixed(2)} rad, ${middle} px`)
    await page.screenshot({ path: `${folder}/compass.png` })
    await page.keyboard.press('c')
    check('the compass can be hidden', !await page.isVisible('#compass') && await page.isVisible('#toggle-compass'))
  }),
  scenario('walking', async ({ page }) => {
    const pose = () => page.evaluate(() => ({ at: window.walk.at, eye: window.scene.camera.position.y, ground: window.walk.at && window.scene.terrain.height(...window.walk.at), look: window.scene.camera.getWorldDirection(window.scene.camera.position.clone()).toArray() }))
    const gap = (a, b) => Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1]), hold = async (key, ms) => { await page.keyboard.down(key); await page.waitForTimeout(ms); await page.keyboard.up(key); await page.waitForTimeout(250) }
    await openPart(page, 'Trades')
    await page.click('#kinds [data-kind=smithy]')
    await page.waitForFunction(() => !window.scene.flight)
    await page.click('#walk')
    await page.waitForTimeout(300)
    const start = await pose()
    check('the walk starts at eye level and hides the panels', Math.abs(start.eye - start.ground - 1.7) < 0.6 && !await page.isVisible('#panel') && !await page.isVisible('#card'))
    await page.screenshot({ path: `${out}/walk.png` })
    await hold('KeyW', 3000)
    const wall = await pose()
    await hold('KeyW', 1000)
    const inside = p => page.evaluate(([x, y]) => window.engine.info.plots.some(({ ring }) => { let c = false; ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length]; if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) c = !c }); return c }), p.at)
    check('a wall stops the walker', gap(start, wall) > 1 && !await inside(await pose()), `${gap(start, wall).toFixed(1)} m`)
    // A busy machine may draw no frame for a while, so the key is pressed until it has had time to work.
    for (let i = 0; i < 6 && gap(wall, await pose()) <= 1; i++) await hold('KeyS', 1500)
    check('keys move the walker', gap(wall, await pose()) > 1, `${gap(wall, await pose()).toFixed(1)} m`)
    const before = await pose()
    await page.mouse.move(800, 400); await page.mouse.down(); await page.mouse.move(1000, 380, { steps: 5 }); await page.mouse.up()
    check('the mouse looks around', Math.abs((await pose()).look[0] - before.look[0]) + Math.abs((await pose()).look[2] - before.look[2]) > 0.1)
    await page.evaluate(() => document.exitPointerLock())
    await page.click('#to-city')
    await page.waitForFunction(() => !window.scene.flight)
    check('the end returns the overview', await page.evaluate(() => !window.walk.active && window.scene.controls.enabled && window.scene.camera.fov === 42) && await page.isVisible('#panel'))
  }),
  scenario('table', async ({ page }) => {
    page.setDefaultTimeout(20000)
    const before = await page.evaluate(() => window.scene.viewpoint), ink = () => page.evaluate(() => { const c = document.querySelector('#over'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++; return n })
    check('no names at first', await ink() === 0)
    await page.click('#names')
    await page.waitForFunction(() => { const c = document.querySelector('#over'); return c.getContext('2d').getImageData(0, 0, c.width, c.height).data.some(v => v) })
    await page.screenshot({ path: `${out}/names.png` })
    check('names of the city and its quarters', await ink() > 500)
    await page.click('#names')
    await page.waitForTimeout(300)
    check('names go away', await ink() === 0)
    await page.click('#table')
    await page.waitForFunction(() => window.scene.table)
    await page.waitForTimeout(800)
    check('the flat view leaves only its tools', !await page.isVisible('#panel') && await page.isVisible('#table-shot') && await page.textContent('#table-size') === '2800×2100 pixels')
    await page.screenshot({ path: `${out}/table.png` })
    const at = () => page.evaluate(() => window.scene.table), first = await at()
    await page.mouse.move(800, 300); await page.mouse.down(); await page.mouse.move(900, 340, { steps: 4 }); await page.mouse.up()
    const moved = await at()
    check('the map slides under the grid', Math.abs(first.at[0] - moved.at[0] - 100 / first.scale) < 0.01 && Math.abs(moved.at[1] - first.at[1] - 40 / first.scale) < 0.01)
    await page.mouse.wheel(0, -300)
    check('the wheel zooms', (await at()).scale > first.scale)
    const shot = async file => { const [d] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.click('#table-shot')]); await d.saveAs(`${out}/${file}`); const b = await readFile(`${out}/${file}`); await page.waitForFunction(() => document.querySelector('#table-shot').textContent === 'Save picture'); return { name: d.suggestedFilename(), size: [b.readUInt32BE(16), b.readUInt32BE(20)], data: b.toString('base64') } }
    const dots = (data, xs) => page.evaluate(async ([data, xs]) => { const i = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob()), c = new OffscreenCanvas(i.width, i.height), g = c.getContext('2d'); g.drawImage(i, 0, 0); return xs.map(x => { const d = g.getImageData(x, 0, 1, i.height).data; let s = 0; for (let k = 0; k < d.length; k += 4) s += d[k] + d[k + 1] + d[k + 2]; return s / i.height / 3 }) }, [data, xs])
    const pic = await shot('board.png')
    check('a picture of 40 by 30 cells', pic.size.join() === '2800,2100' && pic.name.endsWith('40x30.png'), `${pic.size} ${pic.name}`)
    const cols = [4, 13, 22, 31], on = await dots(pic.data, cols.map(c => c * 70)), beside = await dots(pic.data, cols.map(c => c * 70 + 3))
    check('grid lines lie on the edges of the cells', on.every((v, i) => v < beside[i] * 0.85), `${on.map(Math.round)} / ${beside.map(Math.round)}`)
    await page.fill('#table-cell', ''); await page.press('#table-cell', 'Enter')
    check('an empty number gives way to the old one', await page.inputValue('#table-cell') === '1.5')
    await page.uncheck('#table-grid'); await page.fill('#table-turn', '30'); await page.press('#table-turn', 'Enter'); await page.fill('#table-cols', '20'); await page.press('#table-cols', 'Enter')
    const plain = await shot('board-turned.png'), near = await dots(plain.data, [280, 283])
    check('without the grid, turned and smaller', plain.size.join() === '1400,2100' && near[0] > near[1] * 0.85 && (await at()).turn === 30)
    // The scene for Foundry comes as a zip: the pictures first, then the scene and the guide.
    const pack = async () => {
      const [d] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.click('#table-foundry')])
      await d.saveAs(`${out}/foundry.zip`)
      await page.waitForFunction(() => document.querySelector('#table-foundry').textContent === 'Foundry scene')
      const b = await readFile(`${out}/foundry.zip`), files = new Map()
      for (let at = 0; b.readUInt32LE(at) === 0x04034b50;) { const size = b.readUInt32LE(at + 18), name = at + 30, from = name + b.readUInt16LE(at + 26), body = b.subarray(from, from + size); files.set(b.toString('utf8', name, from), b.readUInt16LE(at + 8) ? inflateRawSync(body) : body); at = from + size }
      const json = [...files.keys()].find(n => n.endsWith('.json'))
      return { name: d.suggestedFilename(), files, scene: JSON.parse(files.get(json).toString('utf8')) }
    }
    await page.fill('#table-turn', '0'); await page.press('#table-turn', 'Enter'); await page.fill('#table-cols', '40'); await page.press('#table-cols', 'Enter')
    await page.evaluate(() => { const t = window.table, { plots } = window.engine.info, h = plots.find(p => p.role === 'house' && !p.gone); t.board = { ...t.board, at: h.centre }; t.place() })
    const made = await pack(), { scene } = made, image = made.files.get(scene.background.src)
    check('a scene for Foundry with its pictures', made.name.endsWith('40x30.foundry.zip') && made.files.size === 4 && image?.toString('latin1', 8, 12) === 'WEBP' && made.files.has(scene.thumb) && [scene.width, scene.height, scene.grid.size, scene.grid.distance].join() === '2800,2100,70,5', `${[...made.files.keys()]}`)
    const middle = scene.walls.filter(w => Math.hypot((w.c[0] + w.c[2]) / 2 - 1400, (w.c[1] + w.c[3]) / 2 - 1050) < 1000), doors = scene.walls.filter(w => w.door)
    check('walls around the house in the middle, with doors', middle.length > 3 && doors.length > 0 && scene.walls.every(w => w.c.every((v, i) => Number.isInteger(v) && v >= 0 && v <= (i % 2 ? 2100 : 2800))), `${scene.walls.length} walls, ${doors.length} doors`)
    check('the page tells what is in the scene', (await page.textContent('#table-told')).startsWith(`Walls ${scene.walls.length},`))
    for (const id of ['doors', 'lamps', 'places']) await page.uncheck(`#table-${id}`)
    await page.selectOption('#table-units', 'm')
    const bare = (await pack()).scene
    check('doors, lamps and pins can stay out, and metres can stay', bare.walls.length > 0 && !bare.walls.some(w => w.door && !w.ds) && !bare.lights.length && !bare.notes.length && bare.grid.distance === 1.5 && bare.grid.units === 'm')
    // The same map drawn by hand; it is made of pieces, and they must not show.
    await page.fill('#table-cell', '3'); await page.press('#table-cell', 'Enter')
    await page.selectOption('#table-grade', 'paper'); await page.fill('#table-lines', '0')
    const paint = await measure(page, Buffer.from((await shot('board-paint.png')).data, 'base64'))
    await page.fill('#table-lines', '1')
    await page.waitForTimeout(400)
    await page.screenshot({ path: `${out}/table-paper.png` })
    const late = Date.now()
    const sheet = await shot('board-paper.png'), took = Date.now() - late, seen3 = await measure(page, Buffer.from(sheet.data, 'base64'), 960)
    check('a map on paper has ink and a brown rim', sheet.size.join() === '2800,2100' && seen3.dark > paint.dark + 0.005 && seen3.rim[0] > seen3.rim[2] + 40, `${paint.dark.toFixed(3)} / ${seen3.dark.toFixed(3)}, ${seen3.rim}, ${took} ms`)
    check('no seams between the pieces', seen3.seam < 1.6, seen3.seam.toFixed(2))
    const drawn = (await pack()).files, kept = await page.evaluate(() => localStorage.getItem('city-upscale-3d map look'))
    check('the scene for Foundry takes the filter too, and it is remembered', [...drawn.keys()].some(n => n.endsWith('.webp')) && JSON.parse(kept).grade === 'paper' && await page.evaluate(() => window.scene.effects.grade === 'natural'))
    await page.fill('#table-cols', '300'); await page.press('#table-cols', 'Enter')
    check('a picture that is too large is refused', await page.isDisabled('#table-shot') && await page.isDisabled('#table-foundry'))
    await page.locator('#view').focus()
    await page.keyboard.press('Escape')
    await page.waitForTimeout(500)
    const after = await page.evaluate(() => window.scene.viewpoint)
    check('the usual view is back', await page.isVisible('#panel') && after.every((v, i) => Math.abs(v - before[i]) < 0.5))
  }),
  scenario('photo', async ({ page, rebuilt }) => {
    page.setDefaultTimeout(15000)
    const pose = () => page.evaluate(() => window.scene.viewpoint), gap = (a, b) => Math.max(...a.map((v, i) => Math.abs(v - b[i]))), still = () => page.waitForFunction(() => !window.scene.flight), full = () => page.evaluate(() => !!document.fullscreenElement)
    const seen = async ids => (await Promise.all(ids.map(i => page.isVisible(i)))).join()
    const pull = async () => { await page.mouse.move(800, 300); await page.mouse.down(); await page.mouse.move(950, 360, { steps: 6 }); await page.mouse.up(); await page.mouse.move(800, 300); await page.mouse.wheel(0, -400); await page.waitForTimeout(700) }
    await page.mouse.click(800, 450)
    await page.click('#photo')
    await page.waitForFunction(() => !!document.fullscreenElement)
    const chrome = ['#panel', '#card', '#compass', '#hint', '.title', '#overview', '#walk', '#photo'], tools = ['#hour', '#run-time', '.sky select', '#fix-camera', '#keep-shot', '#music', '#leave-photo']
    check('photo mode fills the screen and leaves only its tools', !(await seen(chrome)).includes('true') && !(await seen(tools)).includes('false'), `${await seen(chrome)} / ${await seen(tools)}`)
    check('music plays', await page.evaluate(() => window.photo.music.playing) && await page.getAttribute('#music', 'aria-pressed') === 'true')
    await page.screenshot({ path: `${out}/photo.png` })
    await page.mouse.move(700, 300)
    await page.waitForFunction(() => document.body.classList.contains('still') && getComputedStyle(document.querySelector('.dock')).opacity === '0', null, { timeout: 15000 })
    await page.screenshot({ path: `${out}/photo-still.png` })
    await page.mouse.move(720, 320)
    await page.waitForFunction(() => getComputedStyle(document.querySelector('.dock')).opacity === '1')
    check('controls leave an idle picture and come back', true)
    const free = await pose()
    await pull()
    check('the free camera moves', gap(free, await pose()) > 1)
    await page.click('#fix-camera')
    const fixed = await pose()
    await pull()
    await page.locator('#hour').evaluate(e => { e.value = '20'; e.dispatchEvent(new Event('input', { bubbles: true })) })
    await page.selectOption('.sky select', 'rain')
    await page.waitForTimeout(300)
    check('the fixed camera stays', gap(fixed, await pose()) < 1e-6 && await page.evaluate(() => window.engine.options.weather.kind) === 'rain')
    await page.click('#fix-camera')
    await pull()
    await page.click('#keep-shot')
    const first = await pose()
    check('the new point has the focus', await page.evaluate(() => document.activeElement === document.querySelector('#shots button')))
    check('a saved point fixes the camera', await page.isDisabled('#keep-shot') && await page.textContent('#fix-camera') === 'Release camera' && await page.locator('#shots [aria-pressed=true]').count() === 1)
    await page.click('#fix-camera')
    await pull(); await pull()
    const moved = gap(first, await pose())
    await page.click('#shots button')
    await still()
    check('the point brings the camera back', moved > 1 && gap(first, await pose()) < 0.02, `${moved.toFixed(1)} m, then ${gap(first, await pose()).toFixed(3)}`)
    await pull()
    check('and it is fixed there', gap(first, await pose()) < 0.02)
    await page.click('#music')
    await page.keyboard.press('Escape')
    // In a real browser Esc closes the full screen by itself; both ways end the mode.
    await page.waitForFunction(() => !document.fullscreenElement && !window.photo.active)
    check('Esc returns the panels and frees the camera', await page.isVisible('#panel') && await page.isVisible('#walk') && await page.evaluate(() => window.scene.controls.enabled) && await page.evaluate(() => [...document.querySelectorAll('#panel select')].some(s => s.value === 'rain')))
    // On foot.
    await page.click('#walk'); await still()
    await page.waitForFunction(() => window.walk.active)
    // The mouse belongs to the view on foot.
    await page.keyboard.press('KeyP')
    await page.waitForFunction(() => !!document.fullscreenElement)
    check('music that was switched off stays off', await page.getAttribute('#music', 'aria-pressed') === 'false' && !await page.isVisible('#walk-hint') && !await page.isVisible('#compass'))
    const look = await pose()
    await pull()
    const turned = await pose()
    check('a drag looks around without taking the mouse', gap(look, turned) > 0.1 && await page.evaluate(() => !document.pointerLockElement))
    await page.click('#keep-shot')
    const street = await pose()
    await pull(); await page.keyboard.down('KeyS'); await page.waitForTimeout(600); await page.keyboard.up('KeyS')
    check('a fixed walker neither turns nor walks', gap(street, await pose()) < 1e-6)
    await page.screenshot({ path: `${out}/photo-street.png` })
    await page.mouse.move(790, 310)
    await page.click('#shots button:nth-child(1)'); await still()
    check('from the street to a point above', gap(first, await pose()) < 0.02 && await page.evaluate(() => !window.walk.active))
    await page.click('#shots button:nth-child(2)')
    await page.waitForTimeout(300)
    // The point keeps the direction; the length of the sight line is not part of the view.
    const eye = await pose(), way = v => { const d = [3, 4, 5].map(i => v[i] - v[i - 3]), l = Math.hypot(...d); return d.map(x => x / l) }
    check('and back to the street', gap(street.slice(0, 3), eye.slice(0, 3)) < 0.02 && gap(way(street), way(eye)) < 0.01, gap(way(street), way(eye)).toFixed(4))
    await page.click('#leave-photo')
    await page.waitForFunction(() => !document.fullscreenElement && !window.photo.active)
    check('a walk goes on after the photo mode', await page.evaluate(() => window.walk.active && !window.photo.active))
    await page.click('#to-city')
    await still()
    // The points travel in the city file.
    const [file] = await Promise.all([page.waitForEvent('download'), keep(page, '#save')])
    await file.saveAs(`${out}/points.json`)
    await page.click('#photo')
    await page.click('#shots button:nth-child(1)'); await page.click('#drop-shot')
    check('a point can be deleted', await page.locator('#shots button').count() === 1 && !await page.isVisible('#drop-shot'))
    await page.click('#leave-photo')
    await page.waitForFunction(() => !window.photo.active && !document.fullscreenElement)
    let asked = ''
    page.once('dialog', d => { asked = d.message(); d.accept() })
    await page.click('#open-city')
    await rebuilt(() => page.setInputFiles('#file', `${out}/points.json`))
    check('unsaved points are mentioned before another city opens', asked.includes('saved shots'), asked)
    check('the file returns the points', await page.evaluate(() => window.photo.points.map(p => p.foot).join()) === 'false,true')
    // Full screen may be refused, and the mode works without it.
    await page.evaluate(() => { document.documentElement.requestFullscreen = () => Promise.reject(new TypeError('no')) })
    await page.click('#photo')
    await page.waitForTimeout(200)
    check('works in a window', !await full() && !await page.isVisible('#panel') && await page.isVisible('#leave-photo'))
    // The pen: dark pixels along the edges of things, in the picture that is saved.
    const wake = async () => { await page.mouse.move(690, 300); await page.mouse.move(700, 310); await page.waitForTimeout(600) }
    const picture = async file => { await wake(); const [d] = await Promise.all([page.waitForEvent('download'), page.click('#photo-shot')]); await d.saveAs(`${out}/${file}`); return measure(page, await readFile(`${out}/${file}`)) }
    await page.evaluate(() => { window.scene.overview(false) })
    const bare = await picture('photo-plain.png')
    await wake(); await page.selectOption('#photo-grade', 'paper'); await page.fill('#photo-lines', '0')
    const faint = await picture('photo-paint.png')
    await wake(); await page.fill('#photo-lines', '1.5')
    const strong = await picture('photo-paper.png')
    check('a photo is a large picture without the tools', bare.w >= 3840 && Math.abs(bare.w / bare.h - 1600 / 900) < 0.01, `${bare.w}×${bare.h}`)
    check('the paper filter draws dark edges, as strong as is asked', strong.dark > faint.dark + 0.03, [faint, strong].map(v => v.dark.toFixed(3)).join(' / '))
    check('an old sheet has a brown rim', strong.rim[0] > strong.rim[2] + 40, `${strong.rim}`)
    await wake(); await page.uncheck('#photo-worn')
    const clean = await picture('photo-new.png')
    check('and a new one has none', clean.rim[0] - clean.rim[2] < strong.rim[0] - strong.rim[2] - 25, `${clean.rim}`)
    await page.screenshot({ path: `${out}/photo-filter.png` })
    await page.keyboard.press('Escape')
    check('the panel shows the same filter', await page.evaluate(() => { const s = [...document.querySelectorAll('#graphics select')].find(e => [...e.options].some(o => o.value === 'paper')); return s.value === 'paper' && !document.querySelector('#graphics input[type=range]').closest('label').hidden && document.querySelector('#graphics input[type=range]').value === '1.5' }))
    check('Esc ends it there too', await page.isVisible('#panel'))
    if (!base.includes(':5173')) return
    const heard = await page.evaluate(async () => {
      const { render } = await import('/src/app/music.ts'), b = await render(7, 45), l = b.getChannelData(0), r = b.getChannelData(1), part = []
      let peak = 0, bad = 0, step = 0
      for (let s = 0; s < 45; s += 5) { let e = 0; for (let i = s * 44100; i < (s + 5) * 44100; i++) e += l[i] ** 2 + r[i] ** 2; part.push(Math.sqrt(e / 441000)) }
      for (let i = 1; i < l.length; i++) { peak = Math.max(peak, Math.abs(l[i]), Math.abs(r[i])); step = Math.max(step, Math.abs(l[i] - l[i - 1])); if (!Number.isFinite(l[i] + r[i])) bad++ }
      return { peak, bad, step, part }
    })
    check('music sounds evenly, without clipping or clicks', heard.bad === 0 && heard.peak < 0.9 && heard.step < 0.12 && Math.min(...heard.part) > 0.01, `peak ${heard.peak.toFixed(2)}, step ${heard.step.toFixed(3)}, rms ${heard.part.map(v => v.toFixed(3)).join(' ')}`)
  }),
  scenario('plans', async ({ page }) => {
    const ready = () => page.waitForSelector('body[data-ready=yes]', { timeout: 40000 }), changed = async action => { await page.evaluate(() => { document.body.dataset.ready = '' }); await action(); await ready() }, cards = () => page.locator('.variant .picture svg').count()
    await page.click('#open-city'); await page.click('dialog a[href="/plan.html"]')
    await ready()
    check('the dialog leads to six plans', await cards() === 6)
    const first = await page.locator('.variant .picture').first().innerHTML()
    await openField(page, '#site'); await changed(() => page.selectOption('#site', 'cape'))
    check('another site gives other plans', await cards() === 6 && await page.locator('.variant .picture').first().innerHTML() !== first && page.url().includes('site=cape'))
    await page.screenshot({ path: `${out}/plans.png` })
    await changed(() => page.locator('.variant').nth(2).click())
    const picture = () => page.locator('#one .picture').innerHTML(), shown = await picture(), text = await page.textContent('#one')
    check('a plan opens with its numbers', /Population8,000/.test(text) && /Area\d+ ha/.test(text) && await page.locator('.districts li').count() > 5)
    check('the districts wait on a page of their own', !await page.isVisible('.districts'))
    await page.click('[data-tab=parts]'); await page.hover('.districts li:first-child')
    check('a district is marked on the plan', await page.locator('#one .marked').count() === 1)
    await page.mouse.move(5, 5)
    await page.screenshot({ path: `${out}/plan.png` })
    await page.reload(); await ready()
    check('the address opens the same plan', await picture() === shown)
    await openField(page, '#river'); await changed(() => page.selectOption('#river', 'ford'))
    check('a river joins the sea of the cape', page.url().includes('river=ford') && await page.locator('#sea').inputValue() === 'cape')
    await openField(page, '#town'); await changed(() => page.selectOption('#town', 'istanbul'))
    check('a real town fills the brief', /Galata/.test(await page.textContent('.centres')) && await page.locator('#site').inputValue() === 'straits' && await page.locator('#centres').inputValue() === 'own')
    await page.screenshot({ path: `${out}/plan-town.png` })
    const town = await picture()
    await page.reload(); await ready()
    check('the address keeps its centres', await picture() === town && await page.locator('#town').inputValue() === 'istanbul')
    // Streets and houses follow their sliders, roads and walls stay.
    const number = async title => Number((await page.textContent('#one')).split(title)[1].match(/[\d,]+/)[0].replace(/,/g, '')), slide = (title, v) => page.locator('label.field', { hasText: title }).locator('input').evaluate((i, x) => { i.value = String(x); i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })) }, v)
    const homes = await number('Houses'), wall = await number('Length of walls')
    await changed(() => slide('Building density', 60))
    check('the density slider changes houses and not walls', homes > 1000 && await number('Houses') < 0.9 * homes && await number('Length of walls') === wall && page.url().includes('density=0.6'), `${homes} → ${await number('Houses')}`)
    await openField(page, '#site'); await changed(() => page.selectOption('#site', 'plain'))
    check('other land drops them', await page.locator('.centres li').count() >= 1 && !/Galata/.test(await page.textContent('.centres')) && await page.locator('#town').inputValue() === '')
    await openField(page, '#harbour-side'); await changed(() => choose(page, '#harbour-side', 'n'))
    check('a condition that cannot be met is named', (await page.textContent('.issues')).includes('Harbour'), await page.textContent('.issues'))
    await changed(() => page.click('#back'))
    check('and on the sheet', await cards() === 6 && await page.locator('.variant .issue').count() === 6)
    await page.goto(`${base}plan.html?site=moon`); await ready()
    check('a wrong address is explained', (await page.textContent('#fault')).includes('moon') && await cards() === 6)
  }),
  scenario('drafts', async ({ page }) => {
    const ready = () => page.waitForSelector('body[data-ready=yes]', { timeout: 40000 }), url = () => page.url(), changed = async action => { const old = url(); await action(); await page.waitForFunction(o => location.href !== o && document.body?.dataset.ready === 'yes', old, { timeout: 40000 }) }
    const keys = () => page.locator('.handle[data-key]').evaluateAll(l => l.map(e => e.dataset.key)), centre = async key => { const b = await page.locator(`.handle[data-key="${key}"]`).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2] }, map = async (u, v) => { const b = await page.locator('#one .picture > svg').boundingBox(); return [b.x + b.width * u, b.y + b.height * v] }
    const drag = async (key, dx, dy) => { const [x, y] = await centre(key); await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + dx, y + dy, { steps: 4 }); await page.mouse.up() }, note = () => page.textContent('.edit-note'), picture = () => page.locator('#one .picture > svg > :not(.handles)').evaluateAll(l => l.map(e => e.outerHTML).join(''))
    await page.goto(`${base}plan.html?site=bay&epochs=2&population=8000&from=11&seed=11`); await ready()
    const before = await keys(), first = await picture(), [mx, my] = await centre('market')
    await changed(() => drag('market', 45, 35))
    const [nx, ny] = await centre('market')
    check('the market goes where it is dragged', Math.hypot(nx - mx - 45, ny - my - 35) < 4 && url().includes('draft=') && await page.inputValue('#town-name') === 'Draft 1', `${nx - mx} ${ny - my}`)
    await addTool(page, 'market')
    await changed(async () => page.mouse.click(...await map(0.33, 0.4)))
    const added = (await keys()).filter(k => !before.includes(k))
    check('a market is added and selected', added.length === 1 && await page.locator('.place input[type=text]').count() === 1, added.join())
    await changed(async () => { await page.fill('.place input[type=text]', 'Haymarket'); await page.press('.place input[type=text]', 'Enter') })
    check('it takes a new name', (await page.textContent('.centres')).includes('Haymarket'))
    await addTool(page, 'quay'); await page.mouse.click(...await map(0.2, 0.2))
    await page.waitForSelector('.edit-note.bad')
    check('a harbour on dry land is refused with a reason', (await note()).includes('no shore nearby') && (await keys()).filter(k => k.startsWith('harbour')).length === 1, await note())
    await addTool(page, 'quay')
    await changed(async () => page.mouse.click(...await map(0.63, 0.66)))
    check('a second harbour stands on the shore', (await keys()).includes('harbour:1'))
    await addTool(page, 'river')
    for (const [u, v] of [[0.03, 0.8], [0.3, 0.76], [0.62, 0.78]]) await page.mouse.click(...await map(u, v))
    await changed(() => page.click('#finish'))
    check('a river is laid through the points', (await keys()).includes('river:0') && await page.locator('.handle.bend').count() >= 3)
    await page.screenshot({ path: `${out}/draft.png` })
    const bridges = async () => (await keys()).filter(k => k.startsWith('bridge')).length, crossed = await bridges()
    await addTool(page, 'bridge')
    await changed(async () => page.mouse.click(...await map(0.12, 0.79)))
    check('a bridge is put over the river', await bridges() === crossed + 1 && await page.locator('.place input[type=range]').count() === 1, `${crossed} → ${await bridges()}`)
    await addTool(page, 'bridge'); await page.mouse.click(...await map(0.4, 0.3))
    await page.waitForFunction(() => document.querySelector('.edit-note.bad')?.textContent.includes('neither a river'))
    check('a bridge away from rivers is refused', await bridges() === crossed + 1)
    await page.click('[data-tab=parts]'); await page.locator('.districts button').first().click()
    await changed(() => page.locator('#district-density').evaluate(e => { e.value = '200'; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })) }))
    check('a district gets its own density', (await page.locator('.districts button').first().textContent()).includes('density 200%') && await page.locator('.picture .chosen').count() === 1)
    const quarter = async () => (await page.locator('.districts button').first().textContent()), usual = await page.locator('#district-ward option').first().textContent()
    await changed(() => page.selectOption('#district-ward', 'poor'))
    check('a district gets other people and keeps its density', usual.startsWith('By place: ') && (await quarter()).includes('poor') && (await quarter()).includes('density 200%') && await page.locator('[data-ward=poor]').count() > 0, usual)
    await changed(() => page.selectOption('#district-ward', ''))
    await changed(async () => { await page.fill('#district-name', 'Dragon Corner'); await page.press('#district-name', 'Enter') })
    check('a district gets a name of its own', (await quarter()).includes('Dragon Corner') && await page.inputValue('#district-name') === 'Dragon Corner')
    await changed(async () => { await page.fill('#district-name', ''); await page.press('#district-name', 'Enter') })
    check('an empty name gives the usual one back', !(await quarter()).includes('Dragon Corner') && (await page.inputValue('#district-name')).length > 3)
    check('its place decides again', (await page.locator('#district-ward option').first().textContent()) === usual)
    await page.screenshot({ path: `${out}/draft-bridge.png` })
    await addTool(page, 'hill')
    await changed(async () => { await page.keyboard.press('Shift+ArrowUp'); for (let i = 0; i < 9; i++) await page.keyboard.press('Shift+ArrowLeft'); await page.keyboard.press('Enter') })
    check('a hill is placed from the keyboard', (await keys()).includes('hill:0'))
    const full = await picture()
    await changed(() => page.keyboard.press('Delete'))
    check('Delete takes away the selected place', !(await keys()).includes('hill:0'))
    await changed(() => page.keyboard.press('Control+z'))
    check('an edit is undone', await picture() === full)
    await page.reload(); await ready()
    check('the address keeps the draft', await picture() === full && await page.inputValue('#town-name') === 'Draft 1')
    await changed(() => page.locator('#population').evaluate(e => { e.value = '95'; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })) }))
    check('the town grows on the same land', !(await page.textContent('#one dl')).includes('Population8,000'))
    await page.fill('#town-name', 'Not that'); await page.press('#town-name', 'Escape')
    check('Esc leaves the old name', await page.inputValue('#town-name') === 'Draft 1' && !await page.evaluate(() => document.activeElement?.id === 'town-name'))
    await changed(() => page.click('#back'))
    check('the focus comes back to the card', await page.evaluate(() => document.activeElement?.getAttribute('aria-label')) === 'Draft 1')
    check('the draft waits on a sheet of its own', await page.locator('.variant .picture svg').count() === 1 && (await page.locator('.variant .name').first().textContent()) === 'Draft 1' && !await page.isVisible('#more') && page.url().includes('sheet=drafts'))
    await page.reload(); await ready()
    check('and the address keeps the sheet', await page.locator('.variant').count() === 1)
    await changed(() => page.click('[data-sheet=new]'))
    await changed(() => page.click('.variant[aria-label="Variant 11"]'))
    check('the variant stays as it was', await picture() === first)
    await changed(() => page.click('#back'))
    const seeds = () => page.locator('.variant .name').allTextContents(), old = await seeds()
    await changed(() => page.click('#more'))
    check('the die gives other towns', (await seeds()).length === 6 && !(await seeds()).some(n => old.includes(n)))
    await changed(() => page.click('[data-sheet=drafts]'))
    await changed(() => page.click('.variant[aria-label="Draft 1"]'))
    page.once('dialog', d => d.accept())
    await changed(() => page.click('#drop-draft'))
    check('a draft is deleted after a question', await page.locator('.variant').count() === 0 && /No drafts yet/.test(await page.textContent('#sheet')))
  }),
  scenario('islands', async ({ page, built }) => {
    const ready = () => page.waitForSelector('body[data-ready=yes]', { timeout: 40000 }), changed = async action => { const old = page.url(); await action(); await page.waitForFunction(o => location.href !== o && document.body?.dataset.ready === 'yes', old, { timeout: 40000 }) }
    const centre = async key => { const b = await page.locator(`.handle[data-key="${key}"]`).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2] }, drag = async (key, x, y) => { await page.mouse.move(...await centre(key)); await page.mouse.down(); await page.mouse.move(x, y, { steps: 4 }); await page.mouse.up() }, draft = () => JSON.parse(new URL(page.url()).searchParams.get('draft'))
    await page.goto(`${base}plan.html?site=bay&epochs=2&population=8000&from=6&seed=6`); await ready()
    const b = await page.locator('#one .picture > svg').boundingBox(), [x, y] = [b.x + b.width * 0.24, b.y + b.height * 0.62]
    await addTool(page, 'isle')
    await changed(() => page.mouse.click(x, y))
    check('an island rises from the sea', draft().isles.length === 1 && await page.locator('.place input[type=range]').count() === 1)
    await changed(() => drag('castle', x, y))
    const castle = () => draft().pins.find(p => p.what === 'castle').at, was = castle()
    await changed(async () => drag('isle:0', (await centre('isle:0'))[0] - 30, (await centre('isle:0'))[1] + 20))
    check('the castle moves with its island', Math.hypot(castle()[0] - was[0], castle()[1] - was[1]) > 20, `${was} → ${castle()}`)
    const radius = draft().isles[0].radius
    await page.locator('.handle[data-key="isle:0"]').focus(); await page.keyboard.press('Enter')
    await changed(() => page.locator('.place input[type=range]').evaluate(e => { e.value = String(Math.log(Math.exp(Number(e.value)) * 1.2)); e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })) }))
    check('the island grows', draft().isles[0].radius > radius * 1.1)
    await page.click('#remove'); await page.waitForSelector('.edit-note.bad')
    check('an island with a castle stays', (await page.textContent('.edit-note')).includes('there are: Castle') && draft().isles.length === 1)
    await page.screenshot({ path: `${out}/island-draft.png` })
    await page.click('#to-3d'); await built()
    // The map waits in the browser, so the same town opens without a new plan.
    const again = await page.evaluate(() => new Promise(ok => { const r = indexedDB.open('city-upscale-3d maps'); r.onsuccess = () => { const g = r.result.transaction('maps').objectStore('maps').getAll(); g.onsuccess = () => { r.result.close(); ok(g.result.length) } } }))
    check('the map is kept for the next time', again > 0)
    check('the island opens in 3D', await page.evaluate(a => window.built && !document.querySelector('#notice:not([hidden])'), 0))
    await page.screenshot({ path: `${out}/island-3d.png` })
    // A building between others and the water has no room to grow.
    await page.goto(`${base}plan.html?site=bay&epochs=2&population=8000&from=6&seed=6&works=true`); await ready()
    await page.locator('.handle[data-key="hall:4"]').focus(); await page.keyboard.press('Enter')
    const deep = page.locator('.place input[type=range]').first(), usual = await deep.inputValue()
    await deep.evaluate(e => { e.value = e.max; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })) })
    await page.waitForSelector('.edit-note.bad')
    check('a refused size goes back to the real one', await deep.inputValue() === usual && Number(usual) < 140, `${usual} → ${await deep.inputValue()}`)
  }),
  scenario('canals', async ({ page, built }) => {
    const ready = () => page.waitForSelector('body[data-ready=yes]', { timeout: 40000 }), changed = async action => { const old = page.url(); await action(); await page.waitForFunction(o => location.href !== o && document.body?.dataset.ready === 'yes', old, { timeout: 40000 }) }
    const keys = kind => page.locator('.handle[data-key]').evaluateAll((l, k) => l.map(e => e.dataset.key).filter(o => o.startsWith(k)), kind), draft = () => JSON.parse(new URL(page.url()).searchParams.get('draft')), picture = () => page.locator('#one .picture > svg > :not(.handles)').evaluateAll(l => l.map(e => e.outerHTML).join(''))
    await page.goto(`${base}plan.html?site=plain&epochs=2&population=8000&from=5&seed=5`); await ready()
    const b = await page.locator('#one .picture > svg').boundingBox()
    await addTool(page, 'canal')
    for (const [u, v] of [[0.3, 0.42], [0.5, 0.43], [0.7, 0.42]]) await page.mouse.click(b.x + b.width * u, b.y + b.height * v)
    await changed(() => page.click('#finish'))
    check('a canal is dug through the town and gets bridges', draft().canals.length === 1 && (await keys('river')).includes('river:0') && (await keys('bridge')).length > 0, (await keys('bridge')).join())
    const drawn = await picture()
    await page.reload(); await ready()
    check('the address keeps the canal', await picture() === drawn)
    const thin = (await keys('bridge')).length
    await changed(() => page.locator('#spans').evaluate(e => { e.value = '60'; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })) }))
    check('the step of the bridges can be changed', draft().spans === 60 && (await keys('bridge')).length > thin, `${thin} → ${(await keys('bridge')).length}`)
    const bridges = (await keys('bridge')).length
    await page.locator('.handle[data-key="bridge:0"]').focus(); await page.keyboard.press('Enter')
    await changed(() => page.click('#remove'))
    check('a bridge that was taken away does not come back', (await keys('bridge')).length === bridges - 1)
    await page.screenshot({ path: `${out}/canal-draft.png` })
    await page.click('#to-3d'); await built()
    check('the town with a canal opens in 3D', await page.evaluate(() => window.built && !document.querySelector('#notice:not([hidden])')))
    await page.screenshot({ path: `${out}/canal-3d.png` })
  }),
  scenario('border', async ({ page, built }) => {
    const ready = () => page.waitForSelector('body[data-ready=yes]', { timeout: 40000 }), changed = async action => { const old = page.url(); await action(); await page.waitForFunction(o => location.href !== o && document.body?.dataset.ready === 'yes', old, { timeout: 40000 }) }
    const draft = () => JSON.parse(new URL(page.url()).searchParams.get('draft')), picture = () => page.locator('#one .picture > svg > :not(.handles)').evaluateAll(l => l.map(e => e.outerHTML).join(''))
    const centre = async key => { const b = await page.locator(`.handle[data-key="${key}"]`).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2] }
    await page.goto(`${base}plan.html?site=plain&epochs=2&population=8000&from=5&seed=5`); await ready()
    const b = await page.locator('#one .picture > svg').boundingBox()
    await addTool(page, 'avenue')
    for (const [u, v] of [[0.3, 0.42], [0.5, 0.43], [0.7, 0.42]]) await page.mouse.click(b.x + b.width * u, b.y + b.height * v)
    await changed(() => page.click('#finish'))
    check('a main street is laid', draft().avenues.length === 1 && await page.locator('.handle[data-key="avenue:0"]').count() === 1)
    await changed(() => page.locator('.place input[type=range]').evaluate(e => { e.value = e.max; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })) }))
    check('the street gets wider', draft().avenues[0].width === 20, String(draft().avenues[0].width))
    await changed(() => addTool(page, 'outline'))
    const ring = draft().outline[0], east = ring.reduce((a, q, i) => (q[0] > ring[a][0] ? i : a), 0)
    check('the present border is fixed', draft().outline.length >= 1 && ring.length > 8 && await page.locator('.place input[type=range]').count() === 0, `${ring.length}`)
    const [x, y] = await centre(`outline:0:${east}`)
    await changed(async () => { await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 25, y, { steps: 4 }); await page.mouse.up() })
    check('a point of the border moves', draft().outline[0][east][0] > ring[east][0] + 20, `${ring[east]} → ${draft().outline[0][east]}`)
    const drawn = await picture()
    await page.reload(); await ready()
    check('the address keeps the street and the border', await picture() === drawn)
    await page.screenshot({ path: `${out}/border-draft.png` })
    await page.click('#to-3d'); await built()
    check('the town with a drawn border opens in 3D', await page.evaluate(() => window.built && !document.querySelector('#notice:not([hidden])')))
    await page.screenshot({ path: `${out}/border-3d.png` })
    await page.goBack(); await ready()
    await page.locator('.handle[data-key="outline:0"]').focus(); await page.keyboard.press('Enter')
    await changed(() => page.click('#remove'))
    check('the border is let go', !draft().outline?.length && draft().avenues.length === 1)
  }),
  scenario('squares', async ({ page, built }) => {
    const ready = () => page.waitForSelector('body[data-ready=yes]', { timeout: 40000 }), changed = async action => { const old = page.url(); await action(); await page.waitForFunction(o => location.href !== o && document.body?.dataset.ready === 'yes', old, { timeout: 40000 }) }
    const draft = () => JSON.parse(new URL(page.url()).searchParams.get('draft')), hold = 'e2e-hall-zz11', model = { id: hold, title: 'Palace of checks', sort: 'building', parts: [{ shape: 'box', skin: 'plaster', colour: '#eeeeee', size: [20, 34, 12] }, { shape: 'door', at: [10, 0, 0], size: [2, 4] }] }
    await page.route('**/api/models', r => r.fulfill({ json: { models: [model] } }))
    await page.route('**/api/models/picture?*', r => r.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg"/>' }))
    const centre = async key => { const b = await page.locator(`.handle[data-key="${key}"]`).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2] }
    await page.goto(`${base}plan.html?site=plain&epochs=2&population=8000&from=5&seed=5`); await ready()
    const [x, y] = await centre('market')
    await page.click('.add [data-stop=halls]')
    check('one page of tools is open', await page.isVisible('[data-add=monastery]') && !await page.isVisible('[data-add=market]') && await page.locator('.flyout:visible').count() === 1)
    await page.keyboard.press('Escape')
    check('Esc closes it', await page.locator('.flyout:visible').count() === 0)
    await addTool(page, 'square')
    for (const [u, v] of [[-60, -14], [60, -14], [60, 18], [-60, 18]]) await page.mouse.click(x + u, y + v)
    await changed(() => page.click('#finish'))
    check('a square is drawn around the market', draft().squares.length === 1 && draft().squares[0].length === 4)
    await addTool(page, 'hall')
    await changed(() => page.mouse.click(x - 45, y + 2))
    check('a building gets a place', draft().halls.length === 1 && await page.locator('#one .hall').count() === 1)
    await page.waitForSelector(`#hall-model option[value=${hold}]`, { state: 'attached' })
    await changed(() => page.selectOption('#hall-model', 'form:townhall'))
    check('a building takes a ready look', draft().halls[0].form === 'townhall' && !draft().halls[0].model, JSON.stringify(draft().halls[0]))
    await changed(() => page.selectOption('#hall-model', hold))
    check('the place takes the size of its model', draft().halls[0].model === hold && draft().halls[0].size.join() === '21,34', JSON.stringify(draft().halls[0]))
    const was = draft().halls[0].at, [a, b] = await centre('square:0')
    await changed(async () => { await page.mouse.move(a, b); await page.mouse.down(); await page.mouse.move(a + 12, b + 12, { steps: 4 }); await page.mouse.up() })
    check('the building goes with its square', draft().halls[0].at[0] > was[0] + 10 && draft().halls[0].at[1] < was[1] - 10, `${was} → ${draft().halls[0].at}`)
    await page.screenshot({ path: `${out}/square-draft.png` })
    const at = draft().halls[0].at
    await page.click('#to-3d'); await built(); await page.waitForFunction(() => window.engine.edits.places.x0?.length === 1)
    const thing = await page.evaluate(() => window.engine.edits.places.x0[0])
    check('the building stands there in 3D', thing.kind === `own:${hold}` && Math.hypot(thing.x - at[0], thing.y - at[1]) < 0.1 && await page.evaluate(() => !document.querySelector('#notice:not([hidden])')), JSON.stringify(thing))
    await page.screenshot({ path: `${out}/square-3d.png` })
  }),
  scenario('parks', async ({ page, built }) => {
    const ready = () => page.waitForSelector('body[data-ready=yes]', { timeout: 40000 }), changed = async action => { const old = page.url(); await action(); await page.waitForFunction(o => location.href !== o && document.body?.dataset.ready === 'yes', old, { timeout: 40000 }) }
    const draft = () => JSON.parse(new URL(page.url()).searchParams.get('draft')), // The page scrolls to its buttons, so the place is measured after the click.
    draw = async (kind, dx, dy, a, b) => { await addTool(page, kind); const [x, y] = (await centre('market')).map((v, i) => v + [dx, dy][i]); for (const [u, v] of [[-a, -b], [a, -b], [a, b], [-a, b]]) await page.mouse.click(x + u, y + v); await changed(() => page.click('#finish')) }
    const centre = async key => { const b = await page.locator(`.handle[data-key="${key}"]`).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2] }
    await page.goto(`${base}plan.html?site=plain&epochs=2&population=8000&from=5&seed=5`); await ready()
    await draw('green', 80, 0, 40, 40)
    check('a park is drawn', draft().greens?.length === 1 && draft().greens[0].kind === 'park' && await page.locator('#one .green').count() === 1)
    await draw('pond', 80, 0, 14, 12)
    check('a pond is drawn in it', draft().ponds?.length === 1 && await page.locator('#one .pond').count() === 1)
    const was = draft().ponds[0][0], [a, b] = await centre('green:0')
    await changed(async () => { await page.mouse.move(a, b); await page.mouse.down(); await page.mouse.move(a + 12, b + 12, { steps: 4 }); await page.mouse.up() })
    check('the pond goes with its park', draft().ponds[0][0][0] > was[0] + 10 && draft().ponds[0][0][1] < was[1] - 10, `${was} → ${draft().ponds[0][0]}`)
    await draw('green', -80, 10, 30, 30)
    await changed(() => choose(page, '#green-kind', 'cemetery'))
    check('a green becomes a graveyard', draft().greens[1]?.kind === 'cemetery' && await page.locator('#one .green[data-kind=cemetery]').count() === 1)
    await page.screenshot({ path: `${out}/parks-draft.png` })
    const pond = draft().ponds[0]
    await page.click('#to-3d'); await built()
    const water = await page.evaluate(ring => { const c = [0, 1].map(k => ring.reduce((s, p) => s + p[k], 0) / ring.length); return { c, wet: window.scene.pond(...c), pools: window.scene.terrain.pools.length } }, pond)
    check('the pond holds water in 3D', water.wet && water.pools === 1, JSON.stringify(water))
    await page.waitForFunction(() => window.scene.things.all.filter(t => t.kind === 'graves').length > 20, null, { timeout: 20000 })
    await page.evaluate(ring => { const w = window.walk, x = Math.min(...ring.map(p => p[0])), y = ring.reduce((s, p) => s + p[1], 0) / ring.length; w.start([x - 6, y], [x + 30, y], []) }, pond)
    await page.waitForFunction(() => window.walk.active)
    await page.keyboard.down('KeyW'); await page.waitForTimeout(6000); await page.keyboard.up('KeyW')
    const end = await page.evaluate(() => ({ at: window.walk.at, wet: window.scene.pond(...window.walk.at) }))
    check('nobody walks into a pond', !end.wet && end.at[0] < water.c[0], JSON.stringify(end))
    await page.screenshot({ path: `${out}/parks-3d.png` })
    // The surroundings: a camp, a wood and a tourney ground with buttons of their own.
    await page.goto(`${base}plan.html?site=plain&epochs=2&population=3000&from=5&seed=5`); await ready()
    await draw('camp', 230, 0, 45, 45)
    await draw('wood', 0, 230, 60, 40)
    await draw('tourney', -230, 0, 45, 45)
    check('a camp, a wood and a tourney ground are drawn', draft().greens?.map(g => g.kind).join() === 'camp,wood,tourney' && await page.locator('#one .green').count() === 3, JSON.stringify(draft().greens?.map(g => g.kind)))
    check('the panel offers every kind of land', await page.locator('#green-kind button, #green-kind [role=radio], #green-kind label').count() >= 6)
    await draw('orchard', 0, -240, 45, 35)
    check('an orchard is drawn', draft().greens?.at(-1)?.kind === 'orchard' && await page.locator('#one .green[data-kind=orchard]').count() === 1)
    await page.screenshot({ path: `${out}/grounds-draft.png` })
    const planted = draft().greens.at(-1).line
    const { gate, ring } = greenRings(buildPlan(readBrief(draft()))).find(o => o.kind === 'camp')
    await page.click('#to-3d'); await built()
    const fruit = await page.evaluate(line => { const [x0, x1, y0, y1] = [0, 1].flatMap(k => [Math.min(...line.map(p => p[k])), Math.max(...line.map(p => p[k]))]); let n = 0; for (const o of window.scene.city.children) { const { kind, data } = o.userData; if (data && ['apple', 'pear', 'plum', 'vine'].includes(kind)) for (let i = 0; i < data.length; i += 6) if (data[i] > x0 && data[i] < x1 && data[i + 1] > y0 && data[i + 1] < y1) n++ } return n }, planted)
    check('the orchard has rows of fruit trees', fruit > 15, String(fruit))
    const way = await page.evaluate(([g, r]) => { const c = [0, 1].map(k => r.reduce((s, p) => s + p[k], 0) / r.length), l = Math.hypot(c[0] - g[0], c[1] - g[1]), d = [(c[0] - g[0]) / l, (c[1] - g[1]) / l]; window.walk.start([g[0] - d[0] * 7, g[1] - d[1] * 7], c, []); return { g, d } }, [gate, ring])
    await page.waitForFunction(() => window.walk.active)
    await page.keyboard.down('KeyW'); await page.waitForTimeout(6000); await page.keyboard.up('KeyW')
    const walked = await page.evaluate(({ g, d }) => (window.walk.at[0] - g[0]) * d[0] + (window.walk.at[1] - g[1]) * d[1], way)
    check('one walks into the camp through its gate', walked > 4, String(walked))
    await page.screenshot({ path: `${out}/camp-gate.png` })
  }),
  scenario('castles', async ({ page, built }) => {
    const ready = () => page.waitForSelector('body[data-ready=yes]', { timeout: 40000 }), changed = async action => { const old = page.url(); await action(); await page.waitForFunction(o => location.href !== o && document.body?.dataset.ready === 'yes', old, { timeout: 40000 }) }
    const draft = () => JSON.parse(new URL(page.url()).searchParams.get('draft')), centre = async key => { const b = await page.locator(`.handle[data-key="${key}"]`).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2] }
    const click = async (x, y) => { const p = await page.evaluate(([x, y]) => { const s = document.querySelector('#one .picture svg'), b = s.getBoundingClientRect(), v = s.viewBox.baseVal; return [b.left + ((x - v.x) / v.width) * b.width, b.top + ((-y - v.y) / v.height) * b.height] }, [x, y]); await page.mouse.click(...p) }
    await page.goto(`${base}plan.html?site=plain&epochs=2&population=9000&castle=true&from=5&seed=5`); await ready()
    await page.click('.handle[data-key="castle"]')
    await changed(() => page.click('#castle-outline'))
    const own = draft().castles?.[0]?.line
    check('the castle of the city gets an outline of its own', draft().castles?.length === 1 && await page.locator('.handle.bend').count() === own.length && await page.locator('.handle[data-key="castle"]').count() === 0, JSON.stringify(own))
    // A pentagon over the old castle, away from the town.
    const [cx, cy] = [0, 1].map(k => own.reduce((s, q) => s + q[k], 0) / own.length), l = Math.hypot(cx, cy), m = [cx * (1 + 60 / l), cy * (1 + 60 / l)], star = Array.from({ length: 5 }, (_, i) => { const a = Math.atan2(cy, cx) + (i / 5) * 2 * Math.PI; return [m[0] + 130 * Math.cos(a), m[1] + 130 * Math.sin(a)] })
    await changed(() => page.click('#remove'))
    check('it can be removed', !draft().castles && draft().castle === false)
    await addTool(page, 'citadel'); for (const q of star) await click(...q)
    await changed(() => page.click('#finish'))
    check('a large castle is drawn', draft().castles?.length === 1 && await page.inputValue('#castle-name') === '' && await page.locator('#castle-yards option:checked').textContent().then(t => /By size: [23]/.test(t)), await page.textContent('#one .place').catch(() => ''))
    await changed(() => page.selectOption('#castle-yards', '2'))
    await changed(() => page.locator('.place label', { hasText: 'Bastions' }).click())
    await changed(async () => { await page.fill('#castle-name', 'Pentagon'); await page.press('#castle-name', 'Enter') })
    check('it takes yards, bastions and a name', JSON.stringify({ ...draft().castles[0], line: 0 }) === '{"line":0,"yards":2,"bastions":true,"name":"Pentagon"}' || (draft().castles[0].yards === 2 && draft().castles[0].bastions === true && draft().castles[0].name === 'Pentagon'), JSON.stringify(draft().castles[0]))
    const was = draft().castles[0].line[0], [a, b] = await centre('citadel:0')
    await changed(async () => { await page.mouse.move(a, b); await page.mouse.down(); await page.mouse.move(a + 6, b, { steps: 4 }); await page.mouse.up() })
    check('it moves by its label', draft().castles[0].line[0][0] > was[0] + 4 && Math.abs(draft().castles[0].line[0][1] - was[1]) < 3, `${was} → ${draft().castles[0].line[0]}`)
    const ring = draft().castles[0].line, mid = (i, j, t = 0.5) => [ring[i][0] + (ring[j][0] - ring[i][0]) * t, ring[i][1] + (ring[j][1] - ring[i][1]) * t]
    await addTool(page, 'bailey'); await click(...mid(0, 1, 0.4)); await click(...mid(2, 3, 0.4))
    await changed(() => page.click('#finish'))
    check('a wall is drawn inside, beside the one that was there', draft().castles[0].walls?.length === 2 && await page.locator('.handle[data-key="bailey:1"]').count() === 1, JSON.stringify(draft().castles[0].walls))
    await page.click('.handle[data-key="citadel:0"]')
    await changed(() => page.locator('.place label', { hasText: 'Only my own' }).click())
    check('and the castle can be left without buildings', draft().castles[0].bare === true && await page.locator('#one .lodge').count() === 0)
    await page.screenshot({ path: `${out}/castles-draft.png` })
    await page.click('#to-3d'); await built()
    const forts = await page.evaluate(() => window.scene.city?.circuits?.filter(c => c.bastions?.length).map(c => c.bastions.length) ?? null)
    check('and stands in 3D', await page.evaluate(() => !document.querySelector('#notice:not([hidden])')), JSON.stringify(forts))
    await page.screenshot({ path: `${out}/castles-3d.png` })
  }),
  scenario('marsh', async ({ page, built }) => {
    const ready = () => page.waitForSelector('body[data-ready=yes]', { timeout: 40000 }), changed = async action => { const old = page.url(); await action(); await page.waitForFunction(o => location.href !== o && document.body?.dataset.ready === 'yes', old, { timeout: 40000 }) }
    const draft = () => JSON.parse(new URL(page.url()).searchParams.get('draft')), centre = async key => { const b = await page.locator(`.handle[data-key="${key}"]`).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2] }
    await page.goto(`${base}plan.html?site=plain&epochs=2&population=3000&from=5&seed=5`); await ready()
    // Around the straight road in the west, from the edge of the town outwards.
    await addTool(page, 'marsh')
    const [mx, my] = await centre('market'), [ex, ey] = (await Promise.all([0, 1, 2].map(i => centre(`entry:${i}`)))).sort((a, b) => a[0] - b[0])[0], l = Math.hypot(ex - mx, ey - my), u = [(ex - mx) / l, (ey - my) / l], at = (far, side) => [mx + u[0] * far * l - u[1] * side * l, my + u[1] * far * l + u[0] * side * l]
    for (const [far, side] of [[0.4, -0.3], [0.86, -0.3], [0.86, 0.3], [0.4, 0.3]]) await page.mouse.click(...at(far, side))
    await changed(() => page.click('#finish'))
    check('a marsh is drawn with a causeway', draft().marshes?.length === 1 && await page.locator('#one .marsh').count() === 1 && await page.locator('#one .dyke').count() >= 1, JSON.stringify(draft().marshes))
    check('the length of the causeway is told', /Causeways through the marsh\s*[\d,]+ m/.test(await page.textContent('#one')))
    const was = draft().marshes[0][0], [a, b] = await centre('marsh:0')
    await changed(async () => { await page.mouse.move(a, b); await page.mouse.down(); await page.mouse.move(a + 6, b + 6, { steps: 4 }); await page.mouse.up() })
    check('the marsh can be moved', draft().marshes[0][0][0] > was[0] + 5, `${was} → ${draft().marshes[0][0]}`)
    await page.screenshot({ path: `${out}/marsh-draft.png` })
    const way = await page.locator('#one .dyke').first().evaluate(e => { const l = e.getTotalLength(), at = s => { const p = e.getPointAtLength(s); return [p.x, -p.y] }; return { at: at(l / 2), to: at(l / 2 + 10) } })
    await page.click('#to-3d'); await built()
    await page.evaluate(({ at, to }) => window.walk.start(at, to, []), way)
    await page.waitForFunction(() => window.walk.active)
    const high = () => page.evaluate(() => ({ at: window.walk.at, over: window.walk.walker.z - window.scene.ground(...window.walk.at) })), first = await high()
    await page.keyboard.down('KeyW'); await page.waitForTimeout(1500); await page.keyboard.up('KeyW')
    const end = await high()
    check('one walks on the causeway, above the marsh', first.over > 1 && end.over > 0.5 && Math.hypot(end.at[0] - first.at[0], end.at[1] - first.at[1]) > 0.5, JSON.stringify([first, end]))
    await page.screenshot({ path: `${out}/marsh-3d.png` })
  }),
  scenario('lands', async ({ page, built }) => {
    const ready = () => page.waitForSelector('body[data-ready=yes]', { timeout: 40000 }), changed = async action => { const old = page.url(); await action(); await page.waitForFunction(o => location.href !== o && document.body?.dataset.ready === 'yes', old, { timeout: 40000 }) }
    const draft = () => JSON.parse(new URL(page.url()).searchParams.get('draft')), start = { site: 'plain', relief: 'flat', epochs: 1, population: 2500, walls: 'none', castle: false, harbour: false, seed: 5, river: 'ford', rivers: [{ line: [[-2000, -250], [0, -252], [2000, -250]], width: 24 }], halls: [{ at: [-120, -190], size: [14, 14], form: 'lighthouse', name: 'Lighthouse' }], pins: [{ what: 'market', at: [0, 0] }] }
    await page.goto(`${base}plan.html?draft=${encodeURIComponent(JSON.stringify(start))}`); await ready()
    // Metres of the plan on the screen, by the box of the picture.
    const click = async (x, y) => { const p = await page.evaluate(([x, y]) => { const s = document.querySelector('#one .picture svg'), b = s.getBoundingClientRect(), v = s.viewBox.baseVal; return [b.left + ((x - v.x) / v.width) * b.width, b.top + ((-y - v.y) / v.height) * b.height] }, [x, y]); await page.mouse.click(...p) }
    const slide = (id, value) => changed(() => page.evaluate(([id, value]) => { const i = document.querySelector(id).matches('input') ? document.querySelector(id) : document.querySelector(`${id} input`); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, value); i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })) }, [id, value]))
    await addTool(page, 'ridge'); await click(-250, 300); await click(200, 330); await changed(() => page.click('#finish'))
    check('a ridge is drawn', draft().ridges?.length === 1 && await page.locator('#hill-top').count() === 1, JSON.stringify(draft().ridges))
    await changed(() => page.selectOption('#hill-top', 'flat')); await slide('#hill-steep', '2')
    check('and gets a form', draft().ridges[0].top === 'flat' && draft().ridges[0].steep === 2, JSON.stringify(draft().ridges))
    await addTool(page, 'ravine'); await click(230, 180); await click(240, -120); await changed(() => page.click('#finish'))
    check('a ravine is drawn', draft().ravines?.length === 1 && await page.locator('#one .ravine').count() > 0, JSON.stringify(draft().ravines))
    await addTool(page, 'oxbow'); await changed(() => click(-260, -60))
    check('an oxbow lake is set', draft().oxbows?.length === 1, JSON.stringify(draft().oxbows))
    const lay = draft().oxbows[0].line, box = await page.locator('.handle[data-key="oxbow:0"]').boundingBox(), [ox, oy] = [box.x + box.width / 2, box.y + box.height / 2]
    await changed(async () => { await page.mouse.move(ox, oy); await page.mouse.down(); await page.mouse.move(ox - 12, oy - 8, { steps: 4 }); await page.mouse.up() })
    const laid = draft().oxbows[0].line
    check('its label moves all of it', laid.length === lay.length && laid.every((q, i) => q[0] < lay[i][0] - 4 && q[1] > lay[i][1] + 2), JSON.stringify([lay[0], laid[0]]))
    await addTool(page, 'backwater'); await changed(() => click(90, -215))
    check('a backwater is set', draft().backwaters?.length === 1, JSON.stringify(draft().backwaters))
    await page.locator('.handle[data-key="river:0"]').click(); await slide('#river-banks', '10')
    check('the river gets steep banks', draft().rivers[0].banks === 10, JSON.stringify(draft().rivers))
    await page.screenshot({ path: `${out}/lands-draft.png` })
    const old = draft().oxbows[0].line, bed = old[old.length >> 1]
    check('the oxbow is a narrow bed of several points', old.length > 5 && draft().oxbows[0].width < 24, JSON.stringify(draft().oxbows))
    await page.click('#to-3d'); await built()
    const land = await page.evaluate(bed => { const g = (x, y) => window.scene.ground(x, y); return { ridge: g(-25, 316) - g(0, 0), ravine: g(195, 30) - Math.min(...Array.from({ length: 30 }, (_, i) => g(205 + i * 2, 30))), oxbow: g(bed[0], bed[1] + 22) - g(...bed), backwater: g(89, -170) - g(89, -218), notice: document.querySelector('#notice:not([hidden])')?.textContent } }, bed)
    check('all of it stands in 3D', land.ridge > 25 && land.ravine > 4 && land.oxbow > 0.5 && land.backwater > 2 && !land.notice, JSON.stringify(land))
    const lit = () => page.evaluate(() => { let on = false; window.scene.scene.traverse(o => { if (o.material?.uniforms?.turning && o.visible && o.parent.visible) on = true }); return on })
    const hour = h => page.evaluate(h => { const i = document.querySelector('#hour'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, h); i.dispatchEvent(new Event('input', { bubbles: true })) }, h)
    await hour('12'); await page.waitForTimeout(800); const day = await lit()
    await hour('23'); await page.waitForTimeout(800); const night = await lit()
    check('the lighthouse shines at night only', !day && night, JSON.stringify([day, night]))
    await page.screenshot({ path: `${out}/lands-3d.png` })
  }),
  scenario('shore', async ({ page, built }) => {
    const ready = () => page.waitForSelector('body[data-ready=yes]', { timeout: 40000 }), changed = async action => { const old = page.url(); await action(); await page.waitForFunction(o => location.href !== o && document.body?.dataset.ready === 'yes', old, { timeout: 40000 }) }
    const draft = () => JSON.parse(new URL(page.url()).searchParams.get('draft')), start = { site: 'plain', relief: 'flat', epochs: 2, population: 3000, walls: 'none', castle: false, harbour: false, seed: 5, facing: 'n', seas: [[[-4000, 150], [4000, 150], [4000, 310], [-4000, 310]]], pins: [{ what: 'market', at: [0, 0] }] }
    await page.goto(`${base}plan.html?draft=${encodeURIComponent(JSON.stringify(start))}`); await ready()
    // Metres of the plan on the screen, by the box of the picture.
    const click = async (x, y) => { const p = await page.evaluate(([x, y]) => { const s = document.querySelector('#one .picture svg'), b = s.getBoundingClientRect(), v = s.viewBox.baseVal; return [b.left + ((x - v.x) / v.width) * b.width, b.top + ((-y - v.y) / v.height) * b.height] }, [x, y]); await page.mouse.click(...p) }
    await addTool(page, 'wharf'); await click(-150, 145); await click(0, 145)
    await changed(() => page.click('#finish'))
    const jetties = Number(/Jetties\s*(\d+)/.exec(await page.textContent('#one'))?.[1])
    check('jetties line the shore', draft().wharves?.length === 1 && jetties > 2 && await page.locator('#one .wharf').count() > 0, `${jetties}`)
    await addTool(page, 'mole'); await click(-230, 140); await click(-230, 230)
    await changed(() => page.click('#finish'))
    check('a breakwater stands in the water', draft().moles?.length === 1 && await page.locator('#one .mole').count() >= 1, JSON.stringify(draft().moles))
    // Two points are all a ferry needs.
    await addTool(page, 'ferry'); await click(80, 145)
    await changed(() => click(80, 315))
    check('a ferry is laid by its second point', draft().ferries?.length === 1 && await page.locator('#one .ferry').count() >= 1, JSON.stringify(draft().ferries))
    check('a ferry has two ends and no bends', await page.locator('.handle.bend').count() === 2 && await page.locator('.handle.half').count() === 0)
    await page.screenshot({ path: `${out}/shore-draft.png` })
    await page.click('#to-3d'); await built()
    await page.evaluate(() => window.walk.start([-230, 158], [-230, 200], []))
    await page.waitForFunction(() => window.walk.active)
    await page.keyboard.down('KeyW'); await page.waitForTimeout(6000); await page.keyboard.up('KeyW')
    const end = await page.evaluate(() => ({ at: window.walk.at, z: window.walk.walker.z, bed: window.scene.ground(...window.walk.at) }))
    check('one walks out along the breakwater', end.at[1] > 165 && end.z - end.bed > 1, JSON.stringify(end))
    await page.screenshot({ path: `${out}/shore-3d.png` })
  }),
  scenario('port', async ({ page, built }) => {
    const ready = () => page.waitForSelector('body[data-ready=yes]', { timeout: 40000 }), changed = async action => { const old = page.url(); await action(); await page.waitForFunction(o => location.href !== o && document.body?.dataset.ready === 'yes', old, { timeout: 40000 }) }
    const draft = () => JSON.parse(new URL(page.url()).searchParams.get('draft')), start = { site: 'plain', relief: 'flat', epochs: 2, population: 3000, walls: 'none', castle: false, harbour: false, seed: 5, facing: 'n', seas: [[[-4000, 150], [4000, 150], [4000, 310], [-4000, 310]]], pins: [{ what: 'market', at: [0, 0] }] }
    await page.goto(`${base}plan.html?draft=${encodeURIComponent(JSON.stringify(start))}`); await ready()
    const click = async (x, y) => { const p = await page.evaluate(([x, y]) => { const s = document.querySelector('#one .picture svg'), b = s.getBoundingClientRect(), v = s.viewBox.baseVal; return [b.left + ((x - v.x) / v.width) * b.width, b.top + ((-y - v.y) / v.height) * b.height] }, [x, y]); await page.mouse.click(...p) }
    await addTool(page, 'embankment'); await click(-100, 145); await click(60, 145)
    await changed(() => page.click('#finish'))
    check('an embankment lies along the shore', draft().embankments?.length === 1 && await page.locator('#one .embankment').count() === 1)
    await addTool(page, 'dock'); await changed(() => click(-190, 140))
    check('a shipyard stands at the water', draft().docks?.length === 1 && await page.locator('#one .dock').count() === 1)
    await addTool(page, 'fort'); await changed(() => click(190, 230))
    check('a fort stands in the water', draft().forts?.length === 1 && await page.locator('#one .fort').count() === 1)
    await addTool(page, 'chain'); await click(110, 145); await changed(() => click(110, 315))
    check('a chain is laid by its second point', draft().chains?.length === 1 && await page.locator('#one .chain').count() === 1)
    await page.screenshot({ path: `${out}/port-draft.png` })
    await page.click('#to-3d'); await built()
    await page.evaluate(() => window.walk.start([-60, 150], [20, 150], []))
    await page.waitForFunction(() => window.walk.active)
    await page.keyboard.down('KeyW'); await page.waitForTimeout(3000); await page.keyboard.up('KeyW')
    const end = await page.evaluate(() => ({ at: window.walk.at, over: window.walk.walker.z - window.scene.ground(...window.walk.at) }))
    check('one walks along the embankment', end.at[0] > -57 && end.over > 0.1, JSON.stringify(end))
    await page.screenshot({ path: `${out}/port-3d.png` })
    await page.goto(`${base}plan.html?site=plain&population=3000&from=5&seed=5&epochs=2`); await ready()
    await addTool(page, 'monastery')
    const mark = await page.locator('.handle[data-key="market"]').boundingBox()
    await changed(() => page.mouse.click(mark.x - 200, mark.y - 150))
    check('a monastery has a button of its own', draft().halls[0].form === 'abbey' && draft().halls[0].size.join() === '68,58' && await page.locator('#one .abbey').count() === 1, JSON.stringify(draft().halls))
    await addTool(page, 'barracks'); await changed(() => page.mouse.click(mark.x + 190, mark.y - 120))
    await addTool(page, 'arsenal'); await changed(() => page.mouse.click(mark.x + 170, mark.y + 130))
    check('barracks and an arsenal have buttons', draft().halls.slice(1).map(h => h.form).join() === 'barracks,arsenal' && await page.locator('#one .barracks').count() === 1, JSON.stringify(draft().halls))
    for (const [i, key] of ['market-hall', 'guild', 'customs', 'granary'].entries()) { await addTool(page, key); await changed(() => page.mouse.click(mark.x + [-70, 10, 220, 95][i], mark.y + [45, 105, 45, -80][i])) }
    check('trade has buttons of its own', draft().halls.slice(3).map(h => h.form).join() === 'market,guild,customs,granary', JSON.stringify(draft().halls))
    await addTool(page, 'leper'); await changed(() => page.mouse.click(mark.x - 330, mark.y + 60))
    await addTool(page, 'quarry'); await changed(() => page.mouse.click(mark.x - 300, mark.y + 240))
    check('a leper house and a quarry have buttons', draft().halls.at(-1).form === 'leper' && draft().quarries?.length === 1 && await page.locator('#one .leper').count() === 1 && await page.locator('#one .quarry').count() === 1, JSON.stringify([draft().halls.at(-1), draft().quarries]))
    await page.goto(`${base}plan.html?site=plain&population=3000&seed=3&epochs=1&walls=full&harbour=false`); await ready()
    await addTool(page, 'arena'); await changed(() => click(560, -60))
    await addTool(page, 'dome'); await changed(() => click(90, 90))
    check('an arena and a domed temple have buttons', draft().halls.map(h => [h.form, ...h.size].join()).join(' ') === 'arena,96,116 dome,64,64' && await page.locator('#one .arena').count() === 1 && await page.locator('#one .dome').count() === 1, JSON.stringify(draft().halls))
    await addTool(page, 'round'); await changed(() => click(-100, -90))
    check('a round hall has a button', draft().halls.at(-1).form === 'round' && await page.locator('#one .round').count() === 1, JSON.stringify(draft().halls.at(-1)))
    const { at: heart, turn = 180 } = draft().halls[0], a = (turn * Math.PI) / 180, gate = [heart[0] + Math.cos(a) * 54, heart[1] + Math.sin(a) * 54]
    await page.click('#to-3d'); await built()
    await page.evaluate(([g, h]) => window.walk.start(g, h, []), [gate, heart]); await page.waitForFunction(() => window.walk.active)
    await page.keyboard.down('KeyW'); await page.waitForTimeout(6000); await page.keyboard.up('KeyW')
    const sand = await page.evaluate(() => [...window.walk.at])
    check('one walks through the gate onto the sand', Math.hypot(sand[0] - heart[0], sand[1] - heart[1]) < 40, JSON.stringify([sand, heart, turn]))
    await page.screenshot({ path: `${out}/arena.png` })
    await page.goto(`${base}plan.html?site=plain&population=4000&seed=3&epochs=1&walls=full&harbour=false`); await ready()
    const before = await page.locator('[data-district^="s-"]').count()
    await addTool(page, 'village'); await changed(() => click(600, 420))
    check('a village has a button', draft().villages?.length === 1 && await page.locator('[data-district="v-1"]').count() === 1, JSON.stringify(draft().villages))
    await page.locator('.handle[data-key="village:0"]').click()
    await changed(async () => { await page.fill('#outer-name', 'Elm End'); await page.keyboard.press('Enter') })
    check('a village takes a name', draft().villages[0].name === 'Elm End' && (await page.locator('#one svg').first().textContent()).includes('Elm End'))
    await openField(page, '#epochs')
    const roomy = draft(), away = b => { const at = k => b.pins.find(o => o.what === k)?.at, c = at('castle'), m = at('market'); return c ? Math.hypot(c[0] - m[0], c[1] - m[1]) : 0 }
    await changed(() => page.locator('.tick', { hasText: 'Compact small town' }).click())
    check('an open draft becomes compact and its castle comes nearer', draft().compact === true && draft().ground === roomy.ground && (!away(roomy) || away(draft()) < away(roomy)), JSON.stringify([away(roomy), away(draft())]))
    await changed(() => page.keyboard.press('Control+z'))
    check('and an undo brings the old one back', !draft().compact && away(draft()) === away(roomy))
    await page.click('[data-tab=parts]'); await page.click('.districts [data-id="s-1"]')
    await changed(() => page.click('#suburb-outline'))
    check('suburbs of the town become outlines', draft().suburbs?.length === before && await page.locator('.handle[data-key="suburb:0"]').count() === 1, JSON.stringify([before, draft().suburbs?.length]))
    await page.screenshot({ path: `${out}/suburbs-draft.png` })
    await page.click('#to-3d'); await built()
    check('a village stands in 3D', await page.evaluate(() => window.scene !== undefined))
    await page.goto(`${base}plan.html?site=ford&population=8000&epochs=1&seed=1&walls=land&moats=all&works=true`); await ready()
    check('a town on a river trades', await page.locator('#one .mill').count() === 2)
    check('and has inns, a leper house and a quarry before its gates', await page.locator('#one .inn').count() > 0 && await page.locator('#one .leper').count() === 1 && await page.locator('#one .quarry').count() === 1)
    check('a town digs its ditches, with bridges at the gates', await page.locator('#one .moat').count() > 0 && await page.locator('#one .drawbridge').count() > 1)
    await page.goto(`${base}plan.html`); await ready()
    check('a new sheet equips its ports', new URL(page.url()).searchParams.get('works') === 'true')
    await page.goto(`${base}plan.html?site=bay&population=10000&works=true&epochs=1&seed=1006`); await ready()
    check('a large port gets an embankment and a shipyard by itself', await page.locator('#one .embankment').count() > 0 && await page.locator('#one .dock').count() === 1)
    check('and a monastery', await page.locator('#one .abbey').count() > 0)
    await page.goto(`${base}plan.html?site=bay&population=10000&epochs=1&seed=1006`); await ready()
    check('an address from before keeps its town', await page.locator('#one .embankment').count() + await page.locator('#one .dock').count() + await page.locator('#one .abbey').count() === 0)
  }),
  scenario('model file', async ({ page, built, rebuilt }) => {
    const brief = { site: 'plain', relief: 'flat', epochs: 1, population: 2500, walls: 'none', castle: false, harbour: false, seed: 5, facing: 'n', seas: [[[-4000, 150], [4000, 150], [4000, 4000], [-4000, 4000]]], forts: [{ at: [190, 230], radius: 18 }], chains: [[[60, 145], [190, 230]]], halls: [{ at: [-40, 40], size: [40, 44], name: 'Old Yard' }] }
    await page.goto(`${base}?graphics=simple&t=1#${new URLSearchParams({ plan: JSON.stringify(brief), name: 'Trial' })}`); await built()
    const seen = async text => await page.locator('#panel label', { hasText: text }).count() === 1
    check('the watch has a switch for the chain, and none for bridges that are not there', await seen('Harbour chain raised') && !await seen('Drawbridges raised'))
    await rebuilt(() => page.locator('#panel label', { hasText: 'Harbour chain raised' }).locator('input').evaluate(e => e.click()))
    check('the chain is let down', await page.evaluate(() => window.engine.options.watch.chains === false))
    const spot = await page.evaluate(async () => { const s = window.scene, V = (x, y, z) => s.controls.target.clone().set(x, z + s.ground(x, y), -y); s.lookFrom(V(-85, -30, 45), V(-40, 40, 4), false); await new Promise(ok => setTimeout(ok, 500)); return s.project([-40, 58, s.ground(-40, 58) + 9]) })
    await page.mouse.click(...spot); await page.waitForSelector('#hall-form')
    check('a click on a big building opens its card', (await page.textContent('#card')).includes('Old Yard') && await page.inputValue('#hall-form') === 'palace')
    await rebuilt(() => page.selectOption('#hall-form', 'arsenal'))
    check('another look is chosen on the spot', await page.evaluate(() => window.engine.edits.halls?.[0]) === 'arsenal')
    await page.screenshot({ path: `${out}/hall-look.png` })
    await rebuilt(() => page.click('#card button:has-text("Back to the look from the plan")'))
    check('and given back', await page.evaluate(() => window.engine.edits.halls) === undefined)
    const [file] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), keep(page, '#export')])
    await file.saveAs(`${out}/city.glb`)
    const bytes = new Uint8Array(await readFile(`${out}/city.glb`)), { issues } = await validator.validateBytes(bytes, { ignoredIssues: ['MESH_PRIMITIVE_GENERATED_TANGENT_SPACE'] }), json = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + new DataView(bytes.buffer).getUint32(12, true)))), groups = json.nodes.find(n => n.name === 'city').children.map(i => json.nodes[i].name)
    check('the city is saved as a sound GLB', file.suggestedFilename() === 'Trial.glb' && issues.numErrors === 0 && issues.numWarnings === 0, JSON.stringify(issues.messages.slice(0, 3)))
    check('with its parts in named groups', ['buildings', 'landmarks', 'waterfront', 'trees', 'things', 'ground', 'water'].every(g => groups.includes(g)), groups.join())
    await rm(`${out}/city.glb`)
  }),
  scenario('own city', async ({ page, name, rebuilt, built }) => {
    const ready = () => page.waitForSelector('body[data-ready=yes]', { timeout: 40000 })
    await page.goto(`${base}plan.html?site=ford&population=3000&from=3&seed=3`); await ready()
    const homes = Number((await page.textContent('#one')).split('Houses')[1].match(/[\d,]+/)[0].replace(/,/g, ''))
    await page.click('#to-3d'); await built()
    const count = async () => Number((await page.textContent('#city-facts')).match(/^[\d\s]+/)[0].replace(/\s/g, '')), shown = await count(), title = await name()
    check('a plan opens in 3D with all its houses', shown > homes && shown < homes + 12 && title === 'Variant 3', `${homes}, ${shown}, ${title}`)
    await page.screenshot({ path: `${out}/own-city.png` })
    await page.reload(); await built()
    check('the address opens the same city', await count() === shown && await name() === title)
    const stairs = page.locator('#panel-body label', { hasText: 'Stairs on lanes' })
    const straw = () => page.evaluate(() => [...window.engine.facts.values()].filter(f => f.cover === 'thatch').length), poor = await straw()
    const differ = v => rebuilt(() => page.locator('#panel-body label', { hasText: 'Difference between districts' }).locator('input').evaluate((e, v) => { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })) }, v))
    await differ('0'); const even = await straw(); await differ('1')
    check('poor districts have straw roofs until the difference is off', poor > 20 && even === 0 && await straw() === poor, `${poor}, ${even}`)
    check('own lanes have the slider of stairs', await stairs.count() === 1)
    await page.click('#walk'); await page.waitForFunction(() => window.walk.active)
    const from = await page.evaluate(() => window.walk.at); await page.keyboard.down('KeyW'); await page.waitForTimeout(1200); await page.keyboard.up('KeyW')
    check('it can be walked', await page.evaluate(a => Math.hypot(window.walk.at[0] - a[0], window.walk.at[1] - a[1]), from) > 0.5)
    await page.screenshot({ path: `${out}/own-walk.png` })
    await page.evaluate(() => document.exitPointerLock())
    await page.click('#to-city')
    const [file] = await Promise.all([page.waitForEvent('download'), keep(page, '#save')])
    await file.saveAs(`${out}/own.json`)
    await page.click('#open-city'); await page.click('#watabou summary'); await rebuilt(() => page.click('#samples button:nth-child(1)'))
    check('another city clears the address', !page.url().includes('plan='), page.url())
    check('a city without own lanes has no slider of stairs', await stairs.count() === 0)
    await page.click('#open-city'); await rebuilt(() => page.setInputFiles('#file', `${out}/own.json`))
    check('a saved own city comes back', await count() === shown && await name() === title)
    await page.goto(`${base}?plan=${encodeURIComponent('{"site":"moon"}')}`); await page.waitForSelector('#notice:not([hidden])')
    check('a wrong plan is explained', (await page.textContent('#notice')).includes('moon'))
  }),
  scenario('first start', async ({ page, name, rebuilt, built }) => {
    const ready = () => page.waitForSelector('body[data-ready=yes]', { timeout: 40000 }), houses = () => page.evaluate(() => window.engine.info.buildings)
    await page.goto(`${base}?graphics=simple`); await built()
    check('the first town comes from our own generator', await name() === 'Old Ford' && page.url().includes('plan=') && /draft=/.test(await page.getAttribute('#to-plan', 'href')))
    const first = await houses()
    await page.reload(); await built()
    check('the address keeps it', await houses() === first)
    await openPart(page, 'Terrain')
    check('the relief of a planned town is the plan\'s', await page.isVisible('.by-plan a') && await page.isVisible('#land-shape') && !await page.locator('.choice', { hasText: 'Terrain' }).isVisible())
    await rebuilt(() => choose(page, '#land-shape', 'foothill'))
    check('and mountains may stand behind it', await page.isVisible('#land-side') && await page.evaluate(() => window.scene.terrain.heights.reduce((m, z) => Math.max(m, z), 0)) > 100)
    await rebuilt(() => choose(page, '#land-shape', 'plain'))
    await page.click('#open-city')
    check('the generator of watabou is folded away', await page.isVisible('#make') && !await page.isVisible('#generate'))
    await page.screenshot({ path: `${out}/dialog-own.png` })
    await page.fill('#make [name=seed]', 'three'); await page.click('#make button[type=submit]')
    await page.waitForFunction(() => document.querySelector('#dialog-error').textContent.includes('whole number'))
    check('a wrong seed is explained', await name() === 'Old Ford')
    await page.click('#make .sizes label:nth-of-type(1)'); await page.selectOption('#make [name=site]', 'bay'); await page.fill('#make [name=seed]', '12'); await page.uncheck('#make [value=walls]')
    check('plans take over the same wishes', /site=bay.*population=2500.*walls=none/.test(await page.getAttribute('#see-plans', 'href')))
    await rebuilt(() => page.click('#make button[type=submit]'))
    const invented = await name(), sea = await page.evaluate(() => window.engine.info.sea)
    check('a town without a name gets one', /^\S+ (Haven|Bay|Port)$/.test(invented) && sea, invented)
    await page.click('#to-plan'); await ready()
    check('the plan of the same town opens as a draft', page.url().includes('draft=') && await page.inputValue('#town-name') === invented)
    await page.screenshot({ path: `${out}/town-name.png` })
    await page.fill('#town-name', 'Fox "Haven"'); await page.press('#town-name', 'Enter'); await ready()
    await page.reload(); await ready()
    check('the name stays with the draft', await page.inputValue('#town-name') === 'Fox "Haven"')
    await page.click('#back'); await ready()
    check('and stands on its card', (await page.locator('.variant .name').first().textContent()) === 'Fox "Haven"')
    await page.locator('.variant').first().click(); await ready()
    await page.click('#to-3d'); await built()
    check('and over the town in 3D', await name() === 'Fox "Haven"')
    await page.goto(`${base}plan.html?site=ford&population=2500&from=3&seed=3`); await ready()
    await page.fill('#town-name', 'Fishwick'); await page.press('#town-name', 'Enter')
    await page.waitForFunction(() => location.search.includes('draft=')); await ready()
    check('a variant with a name becomes a draft', await page.inputValue('#town-name') === 'Fishwick')
    await page.fill('#town-name', ''); await page.press('#town-name', 'Enter'); await ready()
    await page.waitForFunction(() => document.querySelector('#town-name').value.startsWith('Draft'))
    check('an empty name gives the usual one back', true)
    await page.goto(`${base}?city=lowfair&graphics=simple`); await built()
    await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(300)
    check('the assistant waits folded in the bar', !await page.isVisible('.chat-line') && await page.locator('#bar #ai').isVisible())
    check('on a phone the buttons fit the screen', await page.evaluate(() => [...document.querySelectorAll('#bar button, #bar a, #side button, #view-tools button')].every(e => { const r = e.getBoundingClientRect(); return !r.width || e.closest('.rail') || (r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight) })))
    await page.click('#ai')
    check('and the field for words has a line of its own', await page.evaluate(() => { const c = document.querySelector('.chat-line').getBoundingClientRect(), d = document.querySelector('#side').getBoundingClientRect(); return c.width > 340 && c.bottom <= d.top && document.querySelector('.chat-line textarea').clientHeight > 30 }))
    await page.keyboard.press('Escape')
    check('Esc folds it again', !await page.isVisible('.chat-line') && await page.evaluate(() => document.activeElement.id) === 'ai')
    check('a town of watabou has no plan to go to', await name() !== 'Old Ford' && await page.isDisabled('#to-plan') && (await page.getAttribute('#to-plan', 'title')).includes('without a plan'), await name())
  }),
  scenario('names', async ({ page, built }) => {
    await page.goto(`${base}#${new URLSearchParams({ plan: JSON.stringify({ site: 'ford', population: 4000, seed: 3, walls: 'land', works: true }), name: 'Ford' })}`); await built()
    const { streets, districts } = await page.evaluate(() => { const { streets, districts } = window.engine.info; return { streets, districts } }), names = streets.map(s => s.name)
    check('every street and quarter has a name of its own', names.length > 20 && new Set(names).size === names.length && new Set(districts.map(d => d.name)).size === districts.length, `${names.length}, ${districts.length}`)
    // Somebody walks in the middle of a main street and reads where they are.
    const main = streets.find(s => s.main), [a, b] = [main.pts[main.pts.length >> 1], main.pts[(main.pts.length >> 1) - 1]]
    await page.evaluate(([a, b]) => window.walk.start(a, b, window.engine.info.plots), [a, b])
    await page.waitForFunction(n => document.querySelector('#compass p').textContent.includes(n), main.name)
    check('the compass names the street', true, await page.textContent('#compass p'))
    await page.evaluate(() => window.walk.stop())
    await page.click('#table'); await page.waitForFunction(() => window.scene.table)
    for (const [k, v] of Object.entries({ cell: 3, cols: 90, rows: 70, pixels: 20 })) { await page.fill(`#table-${k}`, String(v)); await page.press(`#table-${k}`, 'Enter') }
    const said = () => page.evaluate(() => { const c = document.querySelector('#over').getContext('2d'), out = [], old = c.fillText; c.fillText = function (t, ...r) { out.push(t); return old.call(this, t, ...r) }; window.table.drawn = ''; window.table.draw(); c.fillText = old; return out })
    if (!(await said()).length) await page.click('#names')
    const shown = await said()
    check('streets and quarters are written on the map', names.filter(n => shown.includes(n)).length > 3 && districts.some(d => shown.includes(d.name)), shown.join(', '))
    await page.screenshot({ path: `${out}/names-streets.png` })
    const [d] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.click('#table-foundry')]); await d.saveAs(`${out}/names.zip`)
    const b2 = await readFile(`${out}/names.zip`), files = new Map()
    for (let at = 0; b2.readUInt32LE(at) === 0x04034b50;) { const size = b2.readUInt32LE(at + 18), name = at + 30, from = name + b2.readUInt16LE(at + 26), body = b2.subarray(from, from + size); files.set(b2.toString('utf8', name, from), b2.readUInt16LE(at + 8) ? inflateRawSync(body) : body); at = from + size }
    const notes = JSON.parse(files.get([...files.keys()].find(n => n.endsWith('.json'))).toString('utf8')).notes.map(n => n.text)
    check('and stand in the scene for Foundry', names.filter(n => notes.includes(n)).length > 3 && districts.some(d => notes.includes(d.name)), notes.join(', ').slice(0, 300))
  }),
  scenario('own-names', async ({ page, built }) => {
    const ready = () => page.waitForSelector('body[data-ready=yes]', { timeout: 40000 }), changed = async action => { await page.evaluate(() => { document.body.dataset.ready = '' }); await action(); await ready() }, call = async (id, name) => changed(async () => { await page.fill(id, name); await page.press(id, 'Enter') })
    const written = () => page.locator('#one .picture > svg text').allTextContents(), handles = () => page.locator('.handle').evaluateAll(all => all.map(e => e.dataset.key))
    await page.goto(`${base}plan.html?site=ford&population=4000`); await ready()
    await changed(() => page.locator('.variant').first().click())
    await page.click('[data-tab=ways]')
    const row = page.locator('.streets button').first(), given = (await row.textContent()).trim()
    check('streets are listed', await page.locator('.streets li').count() > 15, given)
    await row.click()
    check('a chosen street is drawn over the plan', await page.locator('.traced').count() === 1 && await page.inputValue('#street-name') === given)
    await call('#street-name', 'King’s Way')
    check('a street gets a name of its own', (await row.textContent()).startsWith('King’s Way') && (await written()).includes('King’s Way') && await page.inputValue('#street-name') === 'King’s Way')
    const gate = (await handles()).find(k => k?.startsWith('gate:'))
    await page.locator(`.handle[data-key="${gate}"]`).press('Enter')
    check('a gate has a name before anyone gives it one', / Gate$/.test(await page.getAttribute('#place-name', 'placeholder')) && !await page.locator('#remove').count(), await page.getAttribute('#place-name', 'placeholder'))
    await call('#place-name', 'Lion Gate')
    await addTool(page, 'label')
    const box = await page.locator('#one .picture').boundingBox()
    await changed(() => page.mouse.click(box.x + box.width * 0.16, box.y + box.height * 0.2))
    check('a new name waits for its words', await page.inputValue('#place-name') === 'New name')
    await call('#place-name', 'Crow Heath')
    const now = await written()
    check('and written there', ['King’s Way', 'Lion Gate', 'Crow Heath'].every(n => now.includes(n)), now.filter(t => /[a-z]/.test(t)).join(', '))
    await page.screenshot({ path: `${out}/own-names-plan.png` })
    // Close to the plan a street can be hit itself.
    const mid = [box.x + box.width / 2, box.y + box.height / 2]
    await page.mouse.move(...mid); for (let i = 0; i < 8; i++) await page.mouse.wheel(0, -240)
    let hit = null
    for (let i = 0; i < 80 && !hit; i++) { await page.mouse.click(mid[0] - 150 + (i % 10) * 33, mid[1] - 120 + Math.floor(i / 10) * 33); if (await page.locator('#street-name').count()) hit = await page.inputValue('#street-name') }
    check('a click on a street close by chooses it', !!hit, hit)
    await page.screenshot({ path: `${out}/own-names-near.png` })
    await page.click('#to-3d'); await built()
    const info = await page.evaluate(() => ({ labels: window.engine.info.labels.map(l => l.name), streets: window.engine.info.streets.map(s => s.name), goals: window.engine.goals.map(g => g.title) }))
    check('the names come into 3D', info.labels.includes('Lion Gate') && info.labels.includes('Crow Heath') && info.streets.includes('King’s Way') && info.goals.includes('Lion Gate'), info.labels.join(', '))
    await page.click('#names'); await page.waitForTimeout(500)
    const over = await page.evaluate(() => { const c = document.querySelector('#over').getContext('2d'), out = [], old = c.fillText; c.fillText = function (t, ...r) { out.push(t); return old.call(this, t, ...r) }; window.table.drawn = ''; window.table.draw(); c.fillText = old; return out })
    check('and stand over the scene before all others', ['Lion Gate', 'Crow Heath', 'King’s Way'].every(n => over.includes(n)), over.join(', '))
    await page.screenshot({ path: `${out}/own-names-3d.png` })
  }),
  scenario('atmosphere', async ({ page, rebuilt, built }) => {
    const hour = h => page.locator('#hour').evaluate((e, h) => { e.value = h; e.dispatchEvent(new Event('input', { bubbles: true })) }, String(h)), /** Frames are slow while many pages run, so count them as well. */
      later = async () => { await page.waitForTimeout(300); await page.evaluate(async () => { for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame) }) }
    const row = text => page.locator('#panel-body label', { hasText: text })
    const state = () => page.evaluate(() => { const s = window.scene, u = s.air.uniforms, boat = [...s.things.batches.values()].find(b => b.water && b.shown.length), at = s.things.list[boat.shown[0]]; return { level: s.level, wet: u.wetness.value, snow: u.snowing.value, rain: s.air.fall.visible, time: u.airTime.value, boat: boat.meshes[0].instanceMatrix.array[14], bed: s.ground(at.x, at.y), effects: { ...s.effects } } })
    await openAll(page); await page.evaluate(() => { window.built = 0 })
    check('simple graphics stand still', !(await state()).effects.motion)
    await page.click('#gear')
    await page.locator('#graphics button', { hasText: 'Normal' }).click()
    await row(/^Weather/).locator('select').selectOption('rain'); await later()
    const rain = await state()
    check('rain wets the city and falls', rain.wet > 0.5 && rain.rain)
    await page.locator('#graphics button', { hasText: 'High' }).click()
    await row(/^Weather/).locator('select').selectOption('snow'); await later()
    check('snow lies on the city', (await state()).snow > 0.5 && (await state()).wet === 0)
    await page.screenshot({ path: `${folder}/snow.png` })
    check('time goes on while nothing is touched', (await state()).time > rain.time)

    await hour(4); await later()
    const flood = await state()
    await hour(10); await later()
    const ebb = await state()
    check('the tide rises and falls without flooding the land', flood.level - ebb.level > 0.9 && flood.level < 0, `${flood.level.toFixed(2)} / ${ebb.level.toFixed(2)}`)
    check('boats follow the water', Math.abs(flood.boat - flood.level) < 0.2 && Math.abs(ebb.boat - Math.max(ebb.level, ebb.bed + 0.25)) < 0.2, `${flood.boat.toFixed(2)} / ${ebb.boat.toFixed(2)}`)
    check('weather and water need no rebuild', await page.evaluate('window.built') === 0)
    await rebuilt(() => page.click('.presets button:text-is("Southern coast")'))
    check('a preset keeps the weather', await page.evaluate(() => window.engine.options.weather.kind) === 'snow')

    // Ground that the tide covers and leaves.
    const beach = await page.evaluate(([low, high]) => { const { plots, centre } = window.engine.info, s = window.scene; for (let r = 0; r < 500; r += 2) for (let a = 0; a < 6.28; a += 2 / (r + 1)) { const x = centre[0] + Math.cos(a) * r, y = centre[1] + Math.sin(a) * r, z = s.ground(x, y); if (z > low + 0.4 && z < high - 0.4 && window.walk.start([x, y], null, plots)) { if (s.ground(...window.walk.at) < high - 0.1) return window.walk.at; window.walk.stop() } } return null }, [ebb.level, flood.level])
    await hour(4); await later()
    const dry = await page.evaluate(() => ({ on: window.walk.active, z: window.walk.at && window.walk.walker.z, level: window.scene.level }))
    check('the tide drives a walker back to dry land', beach !== null && dry.on && dry.z > dry.level, `${beach} ${dry.z?.toFixed(2)} / ${dry.level.toFixed(2)}`)
    await page.evaluate(() => { window.walk.stop(); document.exitPointerLock() })

    await hour(12)
    await page.click('#run-time'); await page.waitForTimeout(1500); await page.click('#run-time')
    const now = await page.inputValue('#hour')
    await later()
    check('time runs and stops', Number(now) > 12.1 && await page.inputValue('#hour') === now, now)

    await page.goto(`${base}?city=lowfair`); await built()
    check('the browser remembers the graphics', (await state()).effects.mirror && (await state()).effects.corners)
    const leafy = () => page.evaluate(() => { const { plants: p, grass } = window.scene; return { on: p.on && p.group.visible && grass.meshes[0].visible, rings: grass.meshes.filter(m => m.visible).length, many: p.group.children.reduce((n, m) => n + m.count, 0) } })
    await page.evaluate(() => { const s = window.scene, o = s.city.children.find(o => o.userData.kind === 'broadleaf' || o.userData.kind === 'oak'), [x, y] = o.userData.data, V = s.camera.position.constructor; s.lookFrom(new V(x - 24, s.ground(x, y) + 32, -y + 24), new V(x, s.ground(x, y) + 2, -y), false) })
    await later()
    const grown = await leafy()
    check('trees have leaves and grass grows on the high level', grown.on && grown.rings === 3 && grown.many > 20, JSON.stringify(grown))
    await page.screenshot({ path: `${out}/leaves.png` })
    await page.goto(`${base}?city=blackgrove`); await built()
    await openAll(page)
    check('no tide without a sea', !await row('Tidal range').isVisible() && await row('Current speed').isVisible())
    await page.evaluate(() => localStorage.clear())
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto(`${base}?city=lowfair`); await built()
    check('less motion is respected', !(await state()).effects.motion && (await state()).effects.clouds)
  }),
  scenario('assistant', async ({ page, name, built, call }) => {
    const made = []
    /** Mean difference of two pictures, 0..255. */
    const differ = (a, b) => page.evaluate(async two => { const [p, q] = await Promise.all(two.map(async d => { const i = await createImageBitmap(await (await fetch(`data:image/jpeg;base64,${d}`)).blob()), c = new OffscreenCanvas(160, 100).getContext('2d'); c.drawImage(i, 0, 0, 160, 100); return c.getImageData(0, 0, 160, 100).data })); return p.reduce((s, v, i) => s + Math.abs(v - q[i]), 0) / p.length }, [a, b])
    try {
      const towns = await call('make_towns', { name: 'Check', conditions: { site: 'mouth', population: 1500, facing: 'w' }, variants: 2, seed: 5 })
      made.push(...[...towns.text.matchAll(/^(t\d+) “/gm)].map(m => m[1]))
      check('assistant: two towns with a picture', made.length === 2 && towns.picture?.length > 20000, made.join(' '))
      const opened = await call('open_in_editor', { town: made[0] })
      check('assistant: opens a town in the page', !opened.bad && await name() === 'Check, variant 1' && page.url().endsWith(`#town=${made[0]}`) && opened.picture?.length > 20000)
      const tavern = Number(/#(\d+) {2}tavern/.exec((await call('find_buildings', { kind: 'tavern' })).text)[1]), before = (await call('show_in_editor', { spot: { building: tavern } })).picture
      const changed = await call('change_editor', { houses: [{ house: tavern, set: { floors: 1, roofColour: '#2244cc' } }], options: { 'weather.kind': 'snow' }, hour: 10 })
      const seen = await page.evaluate(id => ({ floors: window.engine.facts.get(id).floors, sky: window.engine.options.weather.kind, hour: document.querySelector('#hour').value, told: document.querySelector('#told').hidden ? '' : document.querySelector('#told').textContent }), tavern)
      check('assistant: changes a house, the weather and the hour', !changed.bad && seen.floors === 1 && seen.sky === 'snow' && seen.hour === '10' && seen.told.startsWith('Claude: '), JSON.stringify(seen))
      check('assistant: the picture shows it', await differ(before, changed.picture) > 6)
      const refused = await call('open_in_editor', { town: made[1] })
      check('assistant: unsaved edits are safe', refused.bad && /unsaved/.test(refused.text) && await name() === 'Check, variant 1')
      const plain = await call('show_in_editor', { spot: { place: 'harbour:0' } })
      check('assistant: a key of the plan gets a helpful refusal', plain.bad && /key of the plan/.test(plain.text))
      const back = await call('undo_in_editor')
      check('assistant: takes its change back', !back.bad && await page.evaluate(() => window.engine.options.weather.kind === 'clear' && !Object.keys(window.engine.edits.houses).length))
      const paved = await call('change_editor', { squares: [{ square: 0, set: { paving: 'planks', blend: 0 } }] }), list = (await call('editor_state')).text
      check('assistant: paves one square', !paved.bad && JSON.stringify(await page.evaluate(() => window.engine.edits.squares)) === '{"0":{"paving":"planks","blend":0}}' && /Squares: 0 .*planks .* blend 0, changed by hand/.test(list), /Squares:.*/.exec(list)?.[0].slice(0, 160))
      await call('undo_in_editor')
      const at = await page.evaluate(() => { const { pts } = window.engine.info.land.streets[0]; return pts[pts.length >> 1] }), road = await call('change_editor', { roads: [{ at, set: { paving: 'earth', blend: 1 } }] })
      check('assistant: paves one road', !road.bad && Object.values(await page.evaluate(() => window.engine.edits.ways ?? {})).some(w => w.paving === 'earth' && w.blend === 1) && /changed by hand .*earth/.test((await call('editor_state')).text), road.text?.slice(0, 160))
      await call('undo_in_editor')
      check('assistant: another town opens then', !(await call('open_in_editor', { town: made[1] })).bad && await name() === 'Check, variant 2')
      // The plan page follows the assistant, and the assistant sees what was done by hand.
      await page.goto(`${base}plan.html?town=${made[0]}`)
      await page.waitForFunction(() => document.body?.dataset.ready === 'yes', null, { timeout: 40000 })
      const houses = () => page.evaluate(() => document.querySelector('.about dl').textContent), was = await houses()
      await call('change_town', { town: made[0], edits: [{ do: 'town', to: { density: 1.6 } }] })
      await page.waitForFunction(old => document.body?.dataset.ready === 'yes' && document.querySelector('.about dl')?.textContent !== old, was, { timeout: 40000 })
      check('assistant: the open plan follows', await page.inputValue('#density') === '160')
      await page.click('#undo')
      await page.waitForFunction(() => document.querySelector('#density')?.value === '100', null, { timeout: 40000 })
      await page.waitForTimeout(500)
      check('assistant: sees edits by hand', /edit by mouse/.test((await call('look_at_towns', { towns: [made[0]] })).text))
      await page.goto(`${base}?graphics=simple#town=${made[1]}`); await built()
      check('assistant: a short address opens the town in 3D', await name() === 'Check, variant 2')
    } finally { for (const town of made) await call('remove_town', { town }) }
  }),
  scenario('frame', async ({ page, name, built }) => {
    const at = id => page.locator(id).evaluate(e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom].map(Math.round) }), side = async id => { const [l, , r] = await at(id); return (l + r) / 2 < 800 ? 'left' : 'right' }
    const ready = () => page.waitForSelector('body[data-ready=yes]', { timeout: 40000 }), same = ['#to-plan', '#to-city', '#walk', '#photo', '#table', '#ai', '#gear'], places = () => Promise.all(same.map(at))
    await page.goto(`${base}plan.html?site=ford&population=1500&from=5&seed=5`); await ready()
    const plan = await places(), sides = [await side('#plan-rail'), await side('.about'), await side('.zoom')]
    await page.goto(`${base}plan.html?site=ford&population=1500&from=5`); await ready()
    check('without an open city only its plans are there', await page.isDisabled('#walk') && await page.isDisabled('#new-city') && await page.textContent('#city-name') === 'City plans')
    await page.locator('.variant').first().click(); await ready()
    check('the bar names the open city', await page.textContent('#city-name') === await page.inputValue('#town-name'))
    await page.click('#walk'); await built(); await page.waitForFunction(() => window.walk.active)
    check('the plan leads right into a walk', await name() === 'Variant 5' && await page.getAttribute('#walk', 'aria-current') === 'page' && !await page.isVisible('#panel'))
    await page.evaluate(() => document.exitPointerLock())
    await page.click('#table'); await page.waitForFunction(() => window.scene.table && !window.walk.active)
    check('a walk goes over into the map', await page.isVisible('#table-shot') && await page.getAttribute('#table', 'aria-current') === 'page')
    await page.click('#walk'); await page.waitForFunction(() => window.walk.active && !window.scene.table)
    await page.evaluate(() => document.exitPointerLock()); await page.click('#to-city'); await page.waitForFunction(() => !window.scene.flight)
    check('both pages have the same buttons in the same places', (await places()).every((p, i) => p.every((v, k) => Math.abs(v - plan[i][k]) < 3)), `${plan} / ${await places()}`)
    await openPart(page, 'Trades'); await page.locator('#kinds button').first().click(); await page.waitForFunction(() => !window.scene.flight); await page.waitForSelector('#card:not([hidden])')
    check('settings at the left, the chosen thing and the zoom at the right', `${sides}` === 'left,right,right' && await side('#panel') === 'left' && await side('#card') === 'right' && await side('#view-tools') === 'right' && (await at('#card'))[3] <= (await at('#view-tools'))[1], `${sides}`)
    await page.click('#gear')
    check('language and graphics are under the gear', await page.isVisible('#gear-sheet #graphics') && await page.locator('#gear-sheet .tongue').isVisible() && await page.locator('#panel .tongue').count() === 0)
    await page.keyboard.press('Escape')
    check('Esc closes the sheet and leaves the card', !await page.isVisible('#gear-sheet') && await page.isVisible('#card'))
    const far = () => page.evaluate(() => window.scene.camera.position.distanceTo(window.scene.controls.target)), still = () => page.waitForFunction(() => !window.scene.flight)
    await page.click('#overview'); await page.waitForTimeout(100); await still(); const whole = await far()
    await page.click('#closer'); await page.click('#closer'); await page.waitForTimeout(100); await still(); const near = await far()
    await page.click('#further'); await page.waitForTimeout(100); await still()
    check('the buttons zoom', Math.abs(whole / near - 1.96) < 0.05 && Math.abs(await far() / near - 1.4) < 0.03, `${whole} ${near} ${await far()}`)
    await page.setViewportSize({ width: 800, height: 700 }); await page.waitForTimeout(200)
    check('a narrow window holds the bar', await page.evaluate(() => [...document.querySelectorAll('#bar button, #bar a')].every(e => { const r = e.getBoundingClientRect(); return !r.width || (r.left >= 0 && r.right <= innerWidth && r.bottom <= 52) })))
  }),
  scenario('views', async ({ page, name, rebuilt }) => {
    const ready = () => page.waitForSelector('body[data-view=plan][data-ready=yes]', { timeout: 40000 }), city = () => page.waitForFunction(() => document.body.dataset.view === 'scene' && window.built, null, { timeout: 60000 }), still = () => page.waitForFunction(() => !window.scene.flight)
    const eye = () => page.evaluate(() => [...window.scene.camera.position, ...window.scene.controls.target].map(v => Math.round(v * 10) / 10)), near = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 0.5)
    await page.goto(`${base}plan.html?site=ford&population=1500&from=5&seed=5`); await ready()
    await page.evaluate(() => { window.mark = 1 })
    const same = () => page.evaluate(() => window.mark === 1), sheet = page.url()
    await page.click('#to-city'); await city(); await still()
    check('views: the plan goes over to the city without loading the page', await same() && await name() === 'Variant 5' && page.url().includes('#plan='), page.url().slice(0, 120))
    // A look and a place of the camera that must outlive the way there and back.
    await openPart(page, 'Style'); await page.click('#closer'); await page.click('#closer'); await page.waitForTimeout(100); await still()
    const at = await eye(), tab = await page.locator('#panel h2').first().textContent()
    await page.evaluate(() => { window.info = window.engine.info })
    await page.click('#to-plan'); await ready()
    check('views: back at the same plan', await same() && await page.locator('#town-name').isVisible() && !await page.locator('#panel').count() && await page.evaluate(() => getComputedStyle(document.querySelector('#view')).visibility === 'hidden'), page.url().slice(0, 160))
    const drawn = await page.evaluate(() => window.scene.renderer.info.render.frame); await page.waitForTimeout(400)
    check('views: the hidden city is not drawn', await page.evaluate(() => window.scene.renderer.info.render.frame) === drawn)
    for (const key of ['KeyP', 'KeyC', 'KeyM', 'Equal']) await page.keyboard.press(key)
    check('views: the keys belong to the view on the screen', near(await eye(), at) && await page.evaluate(() => !window.walk.active && !window.scene.table) && await page.evaluate(() => document.body.dataset.view) === 'plan')
    const t = Date.now(); await page.click('#to-city'); await city(); const took = Date.now() - t
    check('views: an unchanged city stands as it was left', took < 1500 && await page.evaluate(() => window.info === window.engine.info) && near(await eye(), at) && await page.locator('#panel h2').first().textContent() === tab, `${took} ms ${at} / ${await eye()}`)
    await page.goBack(); await ready(); await page.goForward(); await city()
    check('views: the buttons of the browser go over too', await same() && await page.evaluate(() => window.info === window.engine.info))
    // A changed plan builds the city anew, seen from the same place.
    await page.click('#to-plan'); await ready()
    const count = () => page.evaluate(() => window.engine.info.buildings)
    await openField(page, '#walls'); await choose(page, '#walls', 'none'); await ready(); await page.waitForTimeout(300); await ready()
    await page.click('#to-city'); await city(); await still()
    check('views: a changed plan is built anew and seen from the same place', await same() && await page.evaluate(() => window.info !== window.engine.info) && near(await eye(), at), `${await count()} ${at} / ${await eye()}`)
    for (const [mode, on] of [['#photo', () => document.querySelector('#photo').getAttribute('aria-current') === 'page'], ['#table', () => !!window.scene.table], ['#walk', () => window.walk.active]]) {
      await page.click('#to-plan'); await ready(); await page.click(mode); await city(); await page.waitForFunction(on)
      await page.evaluate(() => document.exitPointerLock())
      // The photo mode hides the bar.
      if (mode === '#photo') await page.keyboard.press('Escape')
    }
    await page.click('#to-plan'); await ready()
    check('views: the plan leads into every way of looking and ends it', await same() && await page.evaluate(() => !window.walk.active && !window.scene.table))
    // An edit of the city outlives the plan, and is not given away for another city without a question.
    const asked = [], kind = () => page.evaluate(() => [...window.engine.facts.values()].filter(f => f.turret === 'star').length)
    let answer = false
    page.on('dialog', d => { asked.push(d.type()); return answer ? d.accept() : d.dismiss() })
    await page.click('#to-city'); await city(); await openPart(page, 'Trades'); await page.locator('#kinds button').first().click(); await page.waitForSelector('#card:not([hidden])'); await still()
    await rebuilt(() => page.locator('#card label', { hasText: /^Turret on the roof/ }).locator('select').selectOption('star'))
    const mine = await kind(), title = await name()
    await page.click('#to-plan'); await ready(); await page.click('#to-city'); await city()
    check('views: edits outlive the way to the plan', mine > 0 && await kind() === mine && !asked.length, `${mine} ${asked}`)
    await page.goto(sheet).catch(() => {})
    check('views: closing the page asks about them', asked.length === 1 && asked[0] === 'beforeunload', `${asked}`)
    await page.click('#to-plan'); await ready(); await page.click('#new-city'); await page.waitForSelector('.variant'); await page.locator('.variant').nth(2).click(); await ready()
    await page.click('#to-city'); await page.waitForFunction(() => document.body.dataset.view === 'scene' && window.built, null, { timeout: 40000 })
    check('views: another city asks about them, and without a yes nothing is lost', asked.length === 2 && asked[1] === 'confirm' && await name() === title && await kind() === mine, `${asked} ${await name()}`)
    answer = true
    await page.goBack(); await ready(); await page.click('#to-city'); await page.waitForFunction(old => window.built && document.querySelector('#city-name').textContent !== old, title, { timeout: 40000 })
    check('views: a yes opens the other city', await same() && await kind() === 0 && asked.length === 3, `${asked} ${await name()}`)
  }),
  scenario('languages', async ({ page, built }) => {
    const plan = encodeURIComponent(JSON.stringify({ site: 'ford', population: 1500, seed: 5, walls: 'land' })), pages = [], faults = []
    // Words that stick out of what holds them, on every page of a strip of icons.
    const wide = () => page.evaluate(() => [...document.querySelectorAll('body *')].filter(e => { const r = e.getBoundingClientRect(); return r.width && !e.closest('svg') && e.tagName !== 'OPTION' && [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && (e.clientWidth && e.scrollWidth > e.clientWidth + 1 || r.right > innerWidth + 1) }).map(e => e.textContent.slice(0, 40)))
    const through = async (rail, chips) => { const n = await page.locator(rail).count(); for (let i = 0; i < n; i++) { if (i) await page.locator(rail).nth(i).click(); const all = page.locator(chips), k = await all.count(); for (let j = 0; j < Math.max(k, 1); j++) { if (k) await all.nth(j).click(); faults.push(...await wide()) } } }
    for (const [lang, word] of Object.entries({ ru: 'Стиль', de: 'Stil', fr: 'Style', es: 'Estilo', 'pt-BR': 'Estilo', pl: 'Styl', 'zh-CN': '风格', ja: 'スタイル' })) {
      await page.goto(`${base}?lang=${lang}&graphics=simple#plan=${plan}`); await built()
      if (await page.evaluate(() => document.documentElement.lang) !== lang || await page.locator('#panel h2').first().textContent() !== word) faults.push(`3D in ${lang}`)
      await through('#panel .rail button', '#panel .page:not([hidden]) .chips button')
      for (const b of ['#keep', '#gear']) { await page.click(b); faults.push(...await wide()) }
      await page.goto(`${base}plan.html?lang=${lang}&site=ford&population=1500&from=5&seed=5`); await page.waitForFunction(() => document.body?.dataset.ready === 'yes', null, { timeout: 40000 })
      await through('#plan-rail button', '#none')
      await page.click('#gear'); faults.push(...await wide())
      pages.push(await page.title())
    }
    check('every language opens both pages, and its words fit', !faults.length && new Set(pages).size === 8, [...new Set(faults)].join(' | ') || pages.join(', '))
    await page.goto(`${base}plan.html`); await page.waitForSelector('#language', { state: 'attached' })
    check('English comes first', await page.title() === 'City plans' && await page.inputValue('#language') === 'en')
    await page.click('#gear'); await page.selectOption('#language', 'fr'); await page.waitForFunction(() => document.documentElement.lang === 'fr')
    await page.goto(`${base}?city=lowfair&graphics=simple`); await built()
    check('the chosen language is kept', await page.inputValue('#language') === 'fr' && await page.locator('#open-city').textContent() === 'Nouvelle ville')
  }),
  scenario('models', async ({ page, name, rebuilt, built, call }) => {
    const made = [], example = async file => { const { id: _, ...m } = JSON.parse(await readFile(`tests/fixtures/models/${file}.json`, 'utf8')); return { name: `e2e ${file}`, ...m } }
    const make = async file => { const r = await call('make_model', await example(file)), id = /^([\w-]+) “/.exec(r.text)?.[1]; if (id) made.push(id); return { ...r, id } }
    const count = id => page.evaluate(id => window.scene.things.all.filter(t => t.kind === `own:${id}`).length, id), lamps = () => page.evaluate(() => window.scene.things.all.filter(t => t.kind === 'lamp').length)
    const row = title => page.locator('#own .own-model', { hasText: title })
    try {
      await page.waitForFunction(() => document.querySelector('#own'))
      await openPart(page, 'Own models')
      const mill = await make('windmill'), lantern = await make('lantern')
      check('models: made with a picture', !!mill.id && !!lantern.id && mill.picture?.length > 5000, mill.text)
      await row('Lamp').first().waitFor()
      await page.waitForFunction(() => [...document.querySelectorAll('#own .own-model img')].some(i => i.complete && i.naturalWidth > 20))
      check('models: the open page lists them with pictures', await row('Windmill').count() > 0)
      const before = await lamps(), house = await page.evaluate(() => { const i = window.engine.info, c = i.centre; return i.plots.map((h, id) => ({ id, d: Math.hypot(h.centre[0] - c[0], h.centre[1] - c[1]), r: h.role })).filter(h => h.r === 'house').sort((a, b) => a.d - b.d)[5].id })
      const swapped = await call('change_editor', { houses: [{ house, set: { model: mill.id } }], swaps: [{ kind: 'lamp', model: lantern.id }] })
      const fact = () => page.evaluate(id => window.engine.facts.get(id).model, house)
      check('models: a house and the lamps are replaced', !swapped.bad && (await fact())?.id === mill.id && await count(lantern.id) > before * 0.8 && await lamps() === 0, swapped.text)
      // By hand: the button of the list, then a click on free ground.
      await row('Windmill').locator('button', { hasText: 'Place' }).first().click()
      const free = await page.evaluate(() => { const s = window.scene, i = window.engine.info; for (let r = 0.75; r < 1.1; r += 0.05) for (let a = 0; a < 6.28; a += 0.2) { const p = [i.centre[0] + Math.cos(a) * i.radius * r, i.centre[1] + Math.sin(a) * i.radius * r], v = s.controls.target.clone().set(p[0], s.ground(...p), -p[1]).project(s.camera), x = ((v.x + 1) / 2) * innerWidth, y = ((1 - v.y) / 2) * innerHeight; if (x < 380 || x > innerWidth - 380 || y < 80 || y > innerHeight - 160 || v.z > 1 || document.elementFromPoint(x, y)?.id !== 'view' || i.plots.some(h => Math.hypot(h.centre[0] - p[0], h.centre[1] - p[1]) < 28)) continue; const h = s.pick(x, y); if (h && !h.thing && s.ground(...p) > s.level + 1 && Math.hypot(h.at[0] - p[0], h.at[1] - p[1]) < 1) return { x, y } } return null })
      check('models: there is free ground on the screen', !!free)
      await rebuilt(() => page.mouse.click(free.x, free.y))
      check('models: one is placed by hand', await count(mill.id) === 1 && await row('Windmill').locator('button').last().textContent() === '2', await row('Windmill').innerText())
      await page.screenshot({ path: `${out}/models.png` })
      const tall = await call('change_model', { model: lantern.id, parts: [{ do: 'add', part: { shape: 'ball', name: 'ball', at: [0, 0, 5], radius: 0.3 } }] })
      await page.waitForFunction(id => window.engine.edits.models[id].parts.some(p => p.name === 'ball'), lantern.id, { timeout: 40000 })
      check('models: a changed model changes in the open city', !tall.bad && await count(lantern.id) > before * 0.8, tall.text)
      // The file brings its models along.
      const [file] = await Promise.all([page.waitForEvent('download'), keep(page, '#save')]), path = `${out}/models.city3d.json`
      await file.saveAs(path)
      for (let gone = 1; made.length; gone++) {
        await call('remove_model', { model: made.pop() })
        await page.waitForFunction(n => [...document.querySelectorAll('#own .own-model button')].filter(b => b.textContent === 'To library').length === n, gone)
      }
      const uses = await count(lantern.id)
      await page.goto(`${base}?city=lowfair&graphics=simple`); await built()
      check('models: a fresh city has none', await count(lantern.id) === 0 && await lamps() === before)
      await rebuilt(() => page.setInputFiles('#file', path))
      check('models: a file brings them back without the library', await count(lantern.id) === uses && await count(mill.id) === 1 && (await fact())?.id === mill.id && await name() === 'Lowfair')
      await openPart(page, 'Own models')
      check('models: they can be kept from the file', await row('Windmill').locator('button', { hasText: 'To library' }).count() === 1)
      const back = page.locator('#own .thing-places button', { hasText: 'Bring back' })
      await rebuilt(() => back.first().click())
      check('models: the ordinary lamps come back', await lamps() === before && await count(lantern.id) === 0)
    } finally { for (const model of made) await call('remove_model', { model }) }
  }),
  scenario('sources', async ({ page, name, built, call }) => {
    const made = [], cards = () => page.locator('.chat-sources .source:not(.wait)')
    let asked = null
    await page.route('**/api/claude', r => { asked = r.request().postDataJSON(); return r.fulfill({ status: 200, contentType: 'application/x-ndjson', body: '{"text":"Done"}\n{"done":true}\n' }) })
    try {
      await page.goto(`${base}plan.html`); await page.waitForFunction(() => document.body?.dataset.ready === 'yes', null, { timeout: 40000 })
      const png = Buffer.from(await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 2600; c.height = 1300; const x = c.getContext('2d'); x.fillStyle = '#9cb'; x.fillRect(0, 0, 2600, 1300); x.fillStyle = '#333'; x.fillRect(1200, 550, 200, 200); return c.toDataURL('image/png').split(',')[1] }), 'base64')
      await openAi(page); await page.click('#attach')
      await page.setInputFiles('.source-add input[type=file]', [{ name: 'map.png', mimeType: 'image/png', buffer: png }, { name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('A town on a cape, the roofs are blue.') }, { name: 'book.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF') }])
      await cards().nth(1).waitFor()
      check('sources: several files at once, and the unfit one is named', await cards().count() === 2 && /book\.pdf/.test(await page.textContent('.chat-sources .note[role=status]')))
      await openAi(page); await page.focus('#chat textarea')
      await page.evaluate(() => { const d = new DataTransfer(); d.setData('text/plain', 'A long note about the town. '.repeat(90)); document.querySelector('#chat textarea').dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })) })
      await cards().nth(2).waitFor()
      check('sources: a long text that is pasted becomes a source', await page.inputValue('#chat textarea') === '')
      await page.evaluate(() => { const d = new DataTransfer(); d.items.add(new File(['The market is at the gate.'], 'market.md', { type: '' })); window.dispatchEvent(new DragEvent('drop', { dataTransfer: d, bubbles: true, cancelable: true })) })
      await cards().nth(3).waitFor()
      await page.click('[aria-label="Remove source 3"]')
      await page.waitForFunction(() => document.querySelectorAll('.chat-sources .source').length === 3)
      await page.screenshot({ path: `${out}/sources.png` })
      await page.fill('#chat textarea', 'Make a town http://127.0.0.1/secret'); await page.keyboard.press('Enter')
      await page.waitForFunction(() => /Done/.test(document.querySelector('.chat-log').textContent))
      const id = /collection of sources (s\d+) .*, 3 in all/.exec(asked.about)?.[1]
      check('sources: Claude learns of all of them, and an inner address is refused', !!id && /: 1, 2, 4/.test(asked.about) && /internal network/.test(asked.about), asked.about)
      await page.reload(); await page.waitForFunction(() => document.querySelector('#attach')?.dataset.count === '3')
      const shown = await call('fit_map', { collection: id, item: 1, fit: { middle: [50, 50], across: 1600 } })
      check('sources: a large picture is made smaller and fitted', !shown.bad && shown.picture?.length > 5000 && /2000 × 1000/.test((await call('look_at_sources', { collection: id, items: [2] })).text))
      await call('note_findings', { collection: id, title: 'Cape', findings: [{ topic: 'Roofs', text: 'Blue.', from: [2], sure: 'source' }, { topic: 'People', text: 'About a thousand.', from: [], sure: 'guess' }] })
      const town = await call('make_towns', { name: 'From sources', conditions: { site: 'cape', population: 1200 }, seed: 4, sources: id, idea: 'A castle by the sea', look: { preset: 'gothic', options: { 'weather.kind': 'rain' }, hour: 8 } }), t = /^(t\d+) “/.exec(town.text)?.[1]
      if (t) made.push(t)
      check('sources: a version is made', !!t, town.text)
      const both = await call('compare_with_map', { town: t, item: 1 })
      check('sources: the plan is laid over the map', !both.bad && both.picture?.length > 20000)
      await page.goto(`${base}plan.html?town=${t}`)
      await page.waitForSelector('.origin li')
      check('sources: the plan page tells what came from where', /In this version: A castle by the sea/.test(await page.textContent('.origin')) && /a guess/.test(await page.textContent('.origin')) && await page.locator('.origin img').count() === 1)
      await call('note_findings', { collection: id, findings: [{ topic: 'Market', text: 'At the gate.', from: [4], sure: 'source' }] })
      await page.waitForFunction(() => /At the gate/.test(document.querySelector('.origin')?.textContent ?? ''), null, { timeout: 40000 })
      check('sources: new findings show at once', true)
      await page.screenshot({ path: `${out}/origin.png` })
      await page.goto(`${base}?graphics=simple#town=${t}`); await built()
      check('sources: the version opens in its own look', await name() === 'From sources' && await page.evaluate(() => window.engine.options.weather.kind === 'rain' && document.querySelector('#hour').value === '8' && document.querySelector('#panel .presets [aria-pressed=true]')?.textContent === 'Dark gothic'))
      const stone = await call('make_model', { name: 'e2e stone', title: 'Stone', sort: 'thing', parts: [{ shape: 'box', size: [1, 1, 2] }] }), model = /^([\w-]+) “/.exec(stone.text)[1]
      try {
        await call('dress_town', { town: t, look: { preset: 'desert', things: [{ kind: `own:${model}`, at: [0, 0] }] } })
        for (let i = 0; i < 2; i++) await call('open_in_editor', { town: t })
        check('sources: a building of the look does not double when the town is opened again', await page.evaluate(k => window.scene.things.all.filter(o => o.kind === k).length, `own:${model}`) === 1)
      } finally { await call('remove_model', { model }) }
    } finally {
      for (const town of made) await call('remove_town', { town })
      // There is no command for this; the server runs in this folder.
      const id = /collection of sources (s\d+)/.exec(asked?.about)?.[1]
      if (id && /127\.0\.0\.1|localhost/.test(base)) await rm(`drafts/sources/${id}`, { recursive: true, force: true })
    }
  }),
  scenario('zoom', async ({ page }) => {
    await page.goto(`${base}plan.html?site=ford&population=9000&seed=5`)
    const ready = () => page.waitForFunction(() => document.body?.dataset.ready === 'yes' && !document.querySelector('#one .picture').hasAttribute('aria-busy'), null, { timeout: 40000 })
    await ready()
    // The field for words takes its place first.
    await page.waitForTimeout(400)
    const box = await page.locator('#one .picture').boundingBox(), wide = () => page.evaluate(() => document.querySelector('#one .picture > svg').getBoundingClientRect().width / document.querySelector('#one .picture').clientWidth)
    const mark = () => page.evaluate(() => { const b = document.querySelector('[data-key="market"] circle:not(.reach)').getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2, b.width] }), first = await mark()
    await page.mouse.move(first[0], first[1])
    for (let i = 0; i < 6; i++) await page.mouse.wheel(0, -120)
    await page.waitForTimeout(300)
    const near = await mark()
    check('zoom: the wheel comes closer to the pointer', await wide() > 2 && Math.hypot(near[0] - first[0], near[1] - first[1]) < 5, `${await wide()} ${first} ${near}`)
    check('zoom: marks keep their size', Math.abs(near[2] - first[2]) < 2, `${first[2]} ${near[2]}`)
    await page.mouse.move(first[0] + 60, first[1] + 60); await page.mouse.down(); await page.mouse.move(first[0] + 160, first[1] + 120, { steps: 5 }); await page.mouse.up()
    await page.waitForTimeout(200)
    const moved = await mark()
    check('zoom: a drag moves the plan and chooses nothing', Math.abs(moved[0] - near[0] - 100) < 4 && Math.abs(moved[1] - near[1] - 60) < 4 && !await page.locator('.picture .chosen').count(), `${near} ${moved}`)
    await page.screenshot({ path: `${out}/zoom.png` })
    // A handle dropped under the pointer has to land there when the plan is close.
    await page.mouse.move(moved[0], moved[1]); await page.mouse.down(); await page.mouse.move(moved[0] + 90, moved[1] + 30, { steps: 5 }); await page.mouse.up()
    await page.waitForTimeout(300); await ready()
    const put = await mark()
    check('zoom: a place is moved exactly and the plan stays close', await wide() > 2 && Math.hypot(put[0] - moved[0] - 90, put[1] - moved[1] - 30) < 25, `${moved} ${put}`)
    await page.click('#zoom-in'); const more = await wide(); await page.click('#zoom-out'); await page.click('#zoom-all')
    check('zoom: buttons', more > 2 && await wide() === 1 && await page.locator('#zoom-out').isDisabled() && box.width > 300)
    await page.locator('.picture').focus().catch(() => {})
    await page.keyboard.press('+'); check('zoom: keys', await wide() > 1.5); await page.keyboard.press('0')
  }),
  scenario('site', async ({ page, call, rebuilt }) => {
    const id = await page.evaluate(() => { const i = window.engine.info, c = i.centre; return i.plots.map((h, id) => ({ id, d: Math.hypot(h.centre[0] - c[0], h.centre[1] - c[1]), r: h.role })).filter(h => h.r === 'house' && h.d > 40).sort((a, b) => a.d - b.d)[0].id }), centre = () => page.evaluate(id => window.engine.info.plots[id].centre, id), start = await centre()
    let moved = null
    for (const by of [[6, 0], [0, 15], [25, 0], [-25, 0], [0, -30], [40, 20]]) { moved = await call('change_editor', { site: [{ do: 'move', house: id, by }] }); if (!moved.bad) break }
    const now = await centre()
    check('site: Claude moves a house', !moved.bad && /moved/.test(moved.text) && Math.hypot(now[0] - start[0], now[1] - start[1]) > 1.4, moved.text)
    const towers = await page.evaluate(() => window.engine.info.land.towers), t = towers.find(t => t.of === 'city')
    const razed = await call('change_editor', { site: [{ do: 'raze_tower', at: t.at }, { do: 'land', how: 'raise', at: start, radius: 20, by: 6 }], picture: false }), high = await page.evaluate(p => window.scene.ground(...p), start)
    check('site: a tower goes and the land rises', !razed.bad && /tower/.test(razed.text) && / by 6 m/.test(razed.text), razed.text)
    const wrong = await call('change_editor', { site: [{ do: 'raze_tower', at: start }] })
    check('site: a wrong place is explained', wrong.bad && /nearest/.test(wrong.text), wrong.text)
    const state = await call('editor_state'); check('site: the state tells of it', /[Mm]oved.*\d+/.test(state.text) && /raise 6 m/.test(state.text))
    await call('undo_in_editor'); check('site: and is taken back', await page.evaluate(p => window.scene.ground(...p), start) < high - 3)
    // The same by hand.
    await rebuilt(() => page.evaluate(id => { const e = window.engine; e.restyle(e.options, { districts: {}, houses: {}, places: {} }); return id }, id))
    const view = (at, off, up) => page.evaluate(([at, off, up]) => { const s = window.scene, V = (x, y, z) => s.controls.target.clone().set(x, z, -y), g = s.ground(...at); s.lookFrom(V(at[0] + off[0], at[1] + off[1], g + up), V(at[0], at[1], g + 3), false) }, [at, off, up]).then(() => page.waitForTimeout(500)), spot = (at, up = 0) => page.evaluate(([at, up]) => window.scene.project([at[0], at[1], window.scene.ground(...at) + up]), [at, up])
    await view(start, [10, -10], 90)
    await page.mouse.click(...await spot(start, 6)); await page.click('#house-move')
    const to = [start[0] + 25, start[1] + 5]
    await page.mouse.move(...await spot(to)); await page.waitForTimeout(300)
    await rebuilt(async () => { for (const [x, y] of [[25, 5], [-25, 5], [5, 30], [5, -30], [40, 0], [-40, 0]]) { await page.mouse.click(...await spot([start[0] + x, start[1] + y])); if (/moved/.test(await page.textContent('#handwork p'))) break } })
    check('site: a house by hand', /[Mm]oved by/.test(await page.textContent('#handwork p')), await page.textContent('#handwork p'))
    await page.screenshot({ path: `${out}/site.png` })
    await rebuilt(() => page.click('#handwork .ends button:nth-child(2)'))
    check('site: undone by hand', await page.evaluate(() => !window.engine.edits.site))
    await page.keyboard.press('Escape'); await page.keyboard.press('Escape')
    const c = await page.evaluate(() => window.engine.info.centre), d = [t.at[0] - c[0], t.at[1] - c[1]], l = Math.hypot(...d)
    await view(t.at, [(d[0] / l) * 50, (d[1] / l) * 50], 30); await page.mouse.click(...await spot(t.at, 6))
    await rebuilt(() => page.click('#handwork .ends button:first-child'))
    check('site: a tower by hand', await page.evaluate(() => window.engine.edits.site?.towers.length) === 1, await page.textContent('#handwork p'))
    await rebuilt(() => page.click('#handwork .ends button:first-child'))
    const slide = (i, v) => rebuilt(() => page.locator('#tower-look input[type=range]').nth(i).fill(String(v)))
    await slide(0, 1.3); await slide(0, 1.7); await slide(1, 1.2)
    const own = await page.evaluate(() => window.engine.edits.site?.looks)
    check('site: a tower grows and widens', own?.length === 1 && own[0].height === 1.7 && own[0].size === 1.2 && /170%/.test(await page.textContent('#tower-look')), JSON.stringify(own))
    await page.screenshot({ path: `${out}/tower.png` })
    const undo = () => rebuilt(() => page.locator('#handwork .ends button', { hasText: /^Undo/ }).click())
    await undo(); await undo()
    check('site: one way of a slider is one step back', await page.evaluate(() => !window.engine.edits.site?.looks))
    await page.keyboard.press('Escape'); await page.keyboard.press('Escape')
    // A house goes and comes back by a click on its empty place.
    await view(start, [10, -10], 90); await page.mouse.click(...await spot(start, 6))
    const gone = () => page.evaluate(id => window.engine.info.plots[id].gone === true, id)
    await rebuilt(() => page.click('#house-raze'))
    check('site: a house is removed by hand', await gone() && !await page.isVisible('#card') && await page.isVisible('#house-back'))
    await page.screenshot({ path: `${out}/razed.png` })
    await page.locator('#handwork .ends button', { hasText: /^Done/ }).click(); await page.mouse.click(...await spot(start))
    await rebuilt(() => page.click('#house-back'))
    check('site: a click on its place brings it back', !await gone())
    await page.keyboard.press('Escape'); await page.mouse.click(...await spot(start, 6)); await rebuilt(() => page.keyboard.press('Delete'))
    check('site: the key Delete removes it too', await gone())
  }),
  scenario('walls', async ({ page, call, rebuilt }) => {
    const own = () => page.evaluate(() => window.engine.edits.site?.walls ?? {}), text = () => page.textContent('#handwork p'), press = t => rebuilt(() => page.locator('#handwork button', { hasText: t }).first().click())
    const w = await page.evaluate(() => { const { land, centre: c } = window.engine.info, s = land.barriers.circuits.filter(o => o.role === 'city' && !o.solid).flatMap(o => o.spans).filter(([a, b]) => Math.hypot(a[0] - b[0], a[1] - b[1]) > 14), [a, b] = s[Math.floor(s.length / 2)], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], d = [m[0] - c[0], m[1] - c[1]], l = Math.hypot(...d); return { m, d: d.map(v => v / l) } })
    const view = () => page.evaluate(({ m, d }) => { const s = window.scene, z = s.ground(...m), V = (x, y, q) => s.controls.target.clone().set(x, q, -y); s.lookFrom(V(m[0] + d[0] * 120, m[1] + d[1] * 120, z + 90), V(m[0], m[1], z), false) }, w).then(() => page.waitForTimeout(500)), spot = (at, up = 0) => page.evaluate(([at, up]) => window.scene.project([at[0], at[1], window.scene.ground(...at) + up]), [at, up])
    await view(); await page.mouse.click(...await spot(w.m, 5))
    check('walls: a click takes a wall in hand', /^Wall/.test(await text()) && await page.isVisible('#wall-look') && await page.locator('.course .dot:visible, .course .tower:visible').count() > 1, await text())
    const dot = (await page.evaluate(() => [...document.querySelectorAll('.course button:not(.plus):not([hidden])')].map(b => { const r = b.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] }).filter(([x, y]) => x > innerWidth * 0.2 && x < innerWidth * 0.68 && y > innerHeight * 0.33 && y < innerHeight * 0.8)))[0]
    await rebuilt(async () => { await page.mouse.move(...dot); await page.mouse.down(); await page.mouse.move(dot[0] + 20, dot[1] + 90, { steps: 6 }); await page.mouse.up() })
    const [key, moved] = Object.entries(await own())[0] ?? []
    check('walls: a corner is pulled away', !!moved?.line && /Moved/.test(await text()), await text())
    await page.screenshot({ path: `${out}/walls.png` })
    await press('Remove this corner'); check('walls: a corner goes', (await own())[key].line.length === moved.line.length - 1, await text())
    await press('Undo'); await press('Undo'); check('walls: undone', !Object.keys(await own()).length)
    await page.mouse.click(...await spot(w.m, 5)); await press('Remove this stretch'); check('walls: a breach', (await own())[key]?.open?.length === 1, await text())
    await rebuilt(() => page.locator('#wall-look input[type=range]').first().fill('1.6')); check('walls: a height of its own', (await own())[key].height === 1.6)
    await press('As on the map'); await press('Remove the wall'); check('walls: a wall goes', (await own())[key]?.gone === true && await page.isVisible('#handwork'))
    await page.keyboard.press('Escape'); await page.mouse.click(...await spot(w.m)); await press('Bring it back'); check('walls: a click on its place brings it back', !Object.keys(await own()).length, await text())
    await page.keyboard.press('Escape')
    if (await page.locator('#panel-body').isHidden() || !await page.isVisible('#draw-wall')) { if (await page.locator('[data-stop=keep]').getAttribute('aria-expanded') !== 'true') await page.click('[data-stop=keep]'); await page.locator('.chips button', { hasText: 'Walls and towers' }).click() }
    await page.click('#draw-wall')
    const box = page.viewportSize(), at = (x, y) => [box.width * x, box.height * y]
    for (const p of [at(0.36, 0.7), at(0.47, 0.84), at(0.62, 0.72)]) { await page.mouse.click(...p); await page.waitForTimeout(500) }
    await rebuilt(() => page.click('#draw-end')); check('walls: a new wall by clicks', (await own()).n1?.sort === 'wall' && (await own()).n1.line.length === 3, await text())
    const state = await call('editor_state', { walls: true }); check('walls: the state lists them', state.text.includes('n1  wall') && /Fences \d+/.test(state.text), state.text.slice(-300))
    const made = await call('change_editor', { site: [{ do: 'wall', key: 'n1', set: { round: 1, top: 'swallow' } }, { do: 'build', sort: 'fence', line: [[w.m[0] + w.d[0] * 30, w.m[1] + w.d[1] * 30], [w.m[0] + w.d[0] * 60, w.m[1] + w.d[1] * 60]], set: { kind: 'hedge' } }], picture: false }), after = await own()
    check('walls: and Claude changes them', !made.bad && after.n1.round === 1 && after.n2?.kind === 'hedge', made.text)
    const wrong = await call('change_editor', { site: [{ do: 'wall', key: 'n2', set: { material: 'brick' } }], picture: false }); check('walls: a wrong wish is explained', wrong.bad && /no material/.test(wrong.text), wrong.text)
  }),
  scenario('marks', async ({ page, call }) => {
    /** Share of the ink of the pencil on a picture, in thousandths. */
    const ink = d => page.evaluate(async d => { const i = await createImageBitmap(await (await fetch(`data:image/jpeg;base64,${d}`)).blob()), c = new OffscreenCanvas(i.width, i.height).getContext('2d'); c.drawImage(i, 0, 0); const p = c.getImageData(0, 0, i.width, i.height).data; let n = 0; for (let k = 0; k < p.length; k += 4) if (p[k] > 225 && p[k + 1] < 95 && p[k + 2] < 85) n++; return (4000 * n) / p.length }, d)
    const stroke = async (...pts) => { await page.mouse.move(...pts[0]); await page.mouse.down(); for (const q of pts.slice(1)) await page.mouse.move(...q, { steps: 6 }); await page.mouse.up() }
    let made = null
    try {
      made = /^(t\d+) “/m.exec((await call('make_towns', { name: 'Marks', conditions: { site: 'ford', population: 1500 }, seed: 5 })).text)[1]
      const opened = await call('open_in_editor', { town: made })
      if (opened.bad) throw new Error(opened.text)
      const plain = await call('look_at_screen')
      if (!plain.picture) throw new Error(plain.text)
      check('marks: the screen without marks', !plain.bad && /no marks/i.test(plain.text) && await ink(plain.picture) < 0.2, String(await ink(plain.picture)))
      // From a street over a yard to the next street, where a new one can go.
      await page.evaluate(() => { const s = window.scene, c = window.engine.info.centre, V = (x, y, z) => s.controls.target.clone().set(x, z, -y), g = s.ground(...c); s.lookFrom(V(c[0], c[1] - 60, g + 170), V(c[0], c[1], g), false) })
      await page.waitForTimeout(600)
      const eye = await page.evaluate(() => window.scene.camera.position.toArray().map(Math.round).join())
      await openAi(page); await page.click('.pencil')
      await stroke([620, 330], [700, 360], [780, 400])
      await page.waitForTimeout(1000)
      await stroke([560, 250], [560, 251])
      check('marks: two strokes get two numbers and the view stands still', await page.locator('.marks g').count() === 2 && eye === await page.evaluate(() => window.scene.camera.position.toArray().map(Math.round).join()))
      const seen = await call('look_at_screen')
      check('marks: Claude sees them with their places', /Mark 1: a line of \d+ m, points \[/.test(seen.text) && /Mark 2: a point \[/.test(seen.text) && await ink(seen.picture) > 0.3, `${await ink(seen.picture)} ${seen.text.slice(0, 200)}`)
      await page.keyboard.press('Escape')
      const ways = await page.evaluate(() => {
        const { land, plots } = window.engine.info, near = p => { let b = null; for (const s of land.streets) for (const q of s.pts) { const d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d > 18 && d < 45 && (!b || d < b.d)) b = { q, d } } return b?.q }
        const [x, y] = window.engine.info.centre, all = land.streets.flatMap(s => s.pts).sort((a, b) => Math.hypot(a[0] - x, a[1] - y) - Math.hypot(b[0] - x, b[1] - y))
        return all.slice(0, 40).map(p => [p, near(p)]).filter(l => l[1] && plots.length)
      })
      let laid = null
      for (const line of ways) { laid = await call('change_editor', { streets: [{ do: 'lay', line, width: 3 }] }); if (!laid.bad) break }
      check('marks: a street goes along a line', laid && !laid.bad && /new street/.test(laid.text) && await page.evaluate(() => window.engine.edits.streets.ways.length) === 1, laid?.text.slice(0, 200))
      const back = await call('undo_in_editor')
      check('marks: and is taken back', !back.bad && await page.evaluate(() => !window.engine.edits.streets))
      await page.click('.marks-bar button:nth-of-type(2)')
      check('marks: wiped away', await page.locator('.marks g').count() === 0 && await page.locator('.marks-bar').isHidden())

      await page.goto(`${base}plan.html?town=${made}`)
      await page.waitForFunction(() => document.body?.dataset.ready === 'yes', null, { timeout: 40000 })
      const view = await page.evaluate(() => { const b = document.querySelector('#one .picture svg').getBoundingClientRect(); return [b.x, b.y, b.width] }), at = (u, v) => [view[0] + u * view[2], view[1] + v * view[2]]
      await openAi(page); await page.click('.pencil')
      await stroke(at(0.45, 0.45), at(0.5, 0.42), at(0.56, 0.44))
      const plan = await call('look_at_screen')
      check('marks: Claude sees the plan with a mark', !plan.bad && /plan page|page of plans|plans page/i.test(plan.text) && /Mark 1: a line/.test(plan.text) && /near/.test(plan.text) && await ink(plan.picture) > 0.3, `${await ink(plan.picture)} ${plan.text.slice(0, 300)}`)
      await page.keyboard.press('Escape')
      // The same by hand: a street point by point.
      const lanes = () => page.evaluate(() => new URLSearchParams(document.querySelector('#to-3d').hash.slice(1)).get('town')), half = await page.evaluate(() => document.querySelector('#one .picture svg').viewBox.baseVal.width / 2)
      let drawn = false
      for (const l of ways) {
        await addTool(page, 'street')
        for (const [x, y] of l) await page.mouse.click(...at((x + half) / (2 * half), (half - y) / (2 * half)))
        await page.click('#finish')
        await page.waitForFunction(() => document.body?.dataset.ready === 'yes' && !document.querySelector('#one .picture').hasAttribute('aria-busy'), null, { timeout: 40000 })
        if (await page.locator('[data-key="street:0"]').count()) { drawn = true; break }
      }
      check('marks: a street by hand on the plan', drawn && await lanes() === made, await page.locator('.edit-note').textContent())
      await page.waitForTimeout(500)
      const gone = await call('change_town', { town: made, edits: [{ do: 'remove', key: 'street:0' }] })
      check('marks: Claude can remove it', !gone.bad && !/street:0 /.test(gone.text), gone.text.slice(0, 200))
    } finally { if (made) await call('remove_town', { town: made }) }
  }),
  scenario('chat', async ({ page, name, built }) => {
    // Claude is played by the test: it answers the page and gives the commands over MCP to the tab that asked.
    const sent = [], made = []
    let play = async () => [{ done: true }]
    await page.route('**/api/claude', async r => { const m = r.request().postDataJSON(); sent.push(m); await r.fulfill({ contentType: 'application/x-ndjson', body: (await play(m)).map(e => JSON.stringify(e) + '\n').join('') }).catch(() => {}) })
    const call = async (tab, tool, args = {}) => { const c = new Client({ name: 'e2e', version: '1' }); await c.connect(new StreamableHTTPClientTransport(new URL(`mcp?tab=${tab}`, base))); const r = await c.callTool({ name: tool, arguments: args }); await c.close(); return r.content.filter(b => b.type === 'text').map(b => b.text).join('\n') }
    const write = async text => { await openAi(page); await page.fill('#chat textarea', text); await page.press('#chat textarea', 'Enter') }, free = () => page.waitForFunction(() => !document.querySelector('#chat').hasAttribute('data-busy'), null, { timeout: 40000 }), last = () => page.locator('.said').last().textContent()
    try {
      await openAll(page)
      await page.click('#kinds [data-kind=tavern]')
      await page.waitForFunction(() => !window.scene.flight)
      play = async m => { const id = Number(/building #(\d+)/.exec(m.about)[1]); return [{ call: { id: 'c1', name: 'change_editor' } }, { input: { id: 'c1', name: 'change_editor', input: { preset: '<b>roof</b>' }, args: '{"houses": []}' } }, { result: { id: 'c1', ok: true, text: 'Finished' } }, { call: { id: 'c2', name: 'look_at_screen' } }, { result: { id: 'c2', ok: false, text: 'No page' } }, { text: `**Done**, ${await call(m.tab, 'change_editor', { houses: [{ house: id, set: { roofColour: '#2244cc' } }] })}` }, { text: '\n\n[foreign](https://example.com/) [plan](/plan.html) <img src=x>' }, { done: true }] }
      await write('A blue roof for this house'); await free()
      check('chat: a selected house is changed by words', sent[0].fresh && /tavern/i.test(sent[0].about) && await page.evaluate(() => Object.values(window.engine.edits.houses).map(h => h.roofColour).join()) === '#2244cc', sent[0].about.replaceAll('\n', ' '))
      check('chat: the answer is text with own links only', await page.evaluate(() => { const e = [...document.querySelectorAll('.said')].at(-1); return !!e.querySelector('b') && !e.querySelector('img') && [...e.querySelectorAll('a')].map(a => new URL(a.href).pathname).join() === '/plan.html' && e.textContent.includes('foreign') && e.textContent.includes('<img src=x>') }))
      const calls = () => page.evaluate(() => [...document.querySelectorAll('.call')].map(e => `${e.dataset.state} ${e.querySelector('code').textContent} ${e.querySelector('.what').textContent}`).join('|'))
      check('chat: every command has its line', await calls() === 'ok change_editor Changing the look of the city: style: <b>roof</b>|bad look_at_screen Looking at the screen and marks', await calls())
      await page.locator('.call summary').first().click()
      check('chat: a line opens to the request and the answer', await page.locator('.call pre').first().isVisible() && /houses/.test(await page.locator('.call .more').first().textContent()) && /Finished/.test(await page.locator('.call .more').first().textContent()))
      await page.screenshot({ path: `${out}/chat.png` })
      await page.fill('#chat textarea', ''); await page.focus('#chat textarea'); await page.keyboard.type('pc')
      check('chat: letters do not start the photo mode', !await page.evaluate(() => document.body.classList.contains('photo')) && await page.inputValue('#chat textarea') === 'pc')
      play = () => new Promise(ok => setTimeout(() => ok([{ done: true }]), 8000))
      await write('Long work')
      await page.click('#chat button:text-is("Stop")'); await free()
      check('chat: stops at once', /Stopped/.test(await last()))
      play = async () => [{ error: 'Claude is not signed in' }]
      await write('More'); await free()
      check('chat: shows a fault and goes on', await last() === 'Claude is not signed in' && !sent.at(-1).fresh && sent.at(-1).chat === sent[0].chat)

      // A variant on the plan page becomes a town, and the talk is the same.
      page.once('dialog', d => d.accept())
      await page.goto(`${base}plan.html?site=mouth&population=1500&from=5&seed=6`)
      await page.waitForFunction(() => document.body?.dataset.ready === 'yes', null, { timeout: 40000 })
      check('chat: the talk goes over to the other page', await page.locator('.said').count() >= 5 && await page.locator('.call').count() === 2)
      const facts = () => page.evaluate(() => document.querySelector('.about dl').textContent), was = await facts()
      play = async m => { const town = /town is (t\d+)/.exec(m.about)[1]; made.push(town); return [{ text: await call(m.tab, 'change_town', { town, edits: [{ do: 'town', to: { density: 1.6 } }] }) }, { done: true }] }
      await write('Make it denser'); await free()
      await page.waitForFunction(old => document.body?.dataset.ready === 'yes' && document.querySelector('.about dl')?.textContent !== old, was, { timeout: 40000 })
      check('chat: a plan is changed by words', await page.inputValue('#density') === '160' && page.url().includes(`town=${made[0]}`))
      check('chat: the answer does not cover the plan', await page.evaluate(() => document.querySelector('#one .picture').getBoundingClientRect().bottom <= document.querySelector('#chat').getBoundingClientRect().top + 1))
      await page.screenshot({ path: `${out}/chat-plan.png` })
      // Arms are thought up by a button on their page.
      await page.click('#plan-rail [data-stop=arms]')
      const before = await page.textContent('#arms-preview')
      play = async m => [{ text: await call(m.tab, 'change_town', { town: made[0], edits: [{ do: 'town', to: { arms: { field: 'blue', charge: 'fish', ink: 'silver', division: 'plain' } } }] }) }, { done: true }]
      await page.fill('#arms-wish', 'fishermen'); await page.click('#arms-ai'); await free()
      await page.waitForFunction(old => document.body?.dataset.ready === 'yes' && document.querySelector('#arms-preview')?.textContent !== old, before, { timeout: 40000 })
      check('chat: arms are asked for and shown', /arms/.test(sent.at(-1).text) && /fishermen/.test(sent.at(-1).text) && /fish/i.test(await page.textContent('#arms-preview')), await page.textContent('#arms-preview'))
      await page.click('.ai')
      check('chat: the badge tells what it is', await page.isVisible('#chat-help') && /MCP/.test(await page.textContent('#chat-help')) && !await page.isVisible('.chat-box'))
      await page.locator('.examples button').first().click()
      check('chat: an example goes into the field', (await page.inputValue('#chat textarea')).length > 5 && !await page.isVisible('#chat-help'))
      await page.fill('#chat textarea', '')
      await page.click('#to-3d'); await built()
      play = async m => [{ text: m.about }, { done: true }]
      await write('What is open?'); await free()
      check('chat: 3D knows the plan it shows', (await last()).includes(made[0]) && await name() === 'Variant 6')
      await page.click('#chat button:text-is("New conversation")')
      await write('From the start'); await free()
      check('chat: a new talk begins', sent.at(-1).fresh && sent.at(-1).chat !== sent[0].chat && await page.locator('.said').count() === 2)

      // Another device opens the page by plain http, where a part of the browser is missing.
      await page.addInitScript(() => { Object.defineProperty(crypto, 'randomUUID', { value: undefined }) })
      await page.goto(`${base}?city=lowfair`); await built()
      check('chat: the page opens without a secure connection', await page.locator('#chat textarea').isVisible())
    } finally { for (const town of new Set(made)) await call('tab-e2e-end', 'remove_town', { town }) }
  }),
  live && scenario('live MFCG', async ({ page, name, rebuilt }) => {
    await page.click('#open-city'); await page.click('#watabou summary')
    await page.click('#generate .sizes label:nth-of-type(1)')
    await page.fill('#generate [name=seed]', '77')
    await page.fill('#generate [name=name]', 'Old Ford')
    await rebuilt(() => page.click('#generate button[type=submit]'))
    check('the real generator returns a city', await name() === 'Old Ford', await page.textContent('#city-facts'))
    await page.screenshot({ path: `${out}/live.png` })
  }),
])
await browser.close()
console.log(failures.length ? `${failures.length} failed` : 'all passed')
process.exit(failures.length ? 1 : 0)
