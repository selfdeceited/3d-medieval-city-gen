// Walks through the city-source and customization scenarios in real Edge: node tools/e2e.mjs [out-dir] [--live]
// ONLY=fantasy,land runs the named scenarios. --live also asks the real MFCG page for one small city.
import { mkdir, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright-core'

const live = process.argv.includes('--live'), out = process.argv.slice(2).find(a => !a.startsWith('--')) ?? 'artifacts/e2e', base = process.env.APP_URL ?? 'http://127.0.0.1:5173/'
const folder = out
await mkdir(out, { recursive: true })
await writeFile(`${out}/bad.json`, 'not json')
await writeFile(`${out}/foreign.json`, JSON.stringify({ type: 'FeatureCollection', features: [] }))
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const failures = []
const check = (name, ok, info = '') => { console.log(ok ? 'ok  ' : 'FAIL', name, info); if (!ok) failures.push(name) }

async function scenario(name, run) {
  if (process.env.ONLY && !process.env.ONLY.split(',').includes(name)) return
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } }), errors = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => { if (m.type() === 'error' && !/status of 5\d\d/.test(m.text())) errors.push(m.text().slice(0, 300)) })
  const name$ = () => page.textContent('#city-name')
  const built = () => page.waitForFunction('window.built', null, { timeout: 40000 })
  /** Runs an action and waits until the scene has been rebuilt. */
  const rebuilt = async action => { await page.evaluate('window.built = 0'); await action(); await built() }
  try {
    // The simple picture keeps many pages at once fast; the look has a scenario of its own.
    await page.goto(`${base}?graphics=simple`); await built()
    await run({ page, name: name$, rebuilt, built })
  } catch (e) { check(name, false, e.message.split('\n')[0]) }
  check(`${name}: no page errors`, errors.length === 0, errors.join(' | '))
  await page.close()
}

await Promise.all([
  scenario('files', async ({ page, name, rebuilt }) => {
    check('first start shows a sample', await name() === 'Lowfair')
    await page.click('#open-city')
    await page.screenshot({ path: `${out}/dialog.png` })
    for (const [file, text] of [['bad.json', 'не является JSON'], ['foreign.json', 'не экспорт города']]) {
      await page.setInputFiles('#file', `${out}/${file}`)
      await page.waitForFunction(t => document.querySelector('#dialog-error').textContent.includes(t), text)
      check(`${file} is explained, the old city stays`, await name() === 'Lowfair')
    }
    await rebuilt(() => page.setInputFiles('#file', 'tests/fixtures/haunted_field.json'))
    check('a file opens', await name() === 'Haunted Field' && !(await page.evaluate(() => document.querySelector('#city-dialog').open)))
    await page.click('#open-city')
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
      if (asked.length === 1) return r.fulfill({ status: 502, json: { error: 'Страница генератора не открылась.' } })
      const text = await (await fetch(`${base}samples/blackgrove.json`)).text()
      return r.fulfill({ json: { file: 'new_town.json', text, link: '' } })
    })
    await page.click('#open-city')
    await page.click('#generate button[type=submit]')
    await page.waitForFunction(() => document.querySelector('#dialog-error').textContent.includes('не открылась'))
    check('an unreachable generator is explained', await name() === 'Lowfair')
    await page.fill('#by-link input', 'https://example.com/?seed=1')
    await page.click('#by-link button')
    await page.waitForFunction(() => document.querySelector('#dialog-error').textContent.includes('Нужна ссылка'))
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
    for (const title of ['Южный берег', 'Северная земля', 'Пустынный город', 'Белые острова', 'Кирпичный порт', 'Мрачная готика', 'Деревянный город', 'Северный фьорд', 'Горный город', 'Дальний Восток', 'Каменная столица']) {
      await rebuilt(() => page.click(`.presets button:text-is("${title}")`))
      const now = await shape()
      check(`preset ${title} changes the models`, now !== last, now)
      last = now
    }
    await page.evaluate(() => document.querySelectorAll('details').forEach(d => { d.open = true }))
    const dead = []
    for (const input of await page.$$('#panel-body details:not(#graphics) input, #panel-body details:not(#graphics) select:not([data-tool])')) {
      const label = await input.evaluate(e => e.ariaLabel || e.closest('label').textContent), sent = await page.evaluate(() => JSON.stringify(window.engine.options))
      // Roads, snow and the night are drawn anew without a build; only the width of roads moves things.
      const roads = await input.evaluate(e => e.closest('details').querySelector('summary').textContent === 'Дороги' && !e.closest('label')?.textContent.startsWith('Ширина') || e.closest('label')?.textContent.startsWith('Снег') || e.closest('details').querySelector('summary').textContent === 'Ночь' || ['Погода', 'Вода'].includes(e.closest('details').querySelector('summary').textContent))
      await (roads ? f => f() : rebuilt)(() => input.evaluate(e => {
        if (e.type === 'checkbox') return e.click()
        if (e.type === 'range') e.value = e.value === e.max ? e.min : e.max
        else if (e.type === 'color') e.value = e.value === '#ff0000' ? '#00ff00' : '#ff0000'
        else e.selectedIndex = (e.selectedIndex + 1) % e.options.length
        e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true }))
      }))
      if (await page.evaluate(() => JSON.stringify(window.engine.options)) === sent) dead.push(label)
    }
    check('every control changes the options', dead.length === 0, dead.join(', '))
    await rebuilt(() => page.click('.tools button:last-child'))
    check('reset returns the preset', await shape() === last)
    await page.fill('#hour', '23')
    await page.waitForTimeout(300)
    await page.screenshot({ path: `${out}/night.png` })
  }),
  scenario('editing', async ({ page, name, rebuilt }) => {
    const facts = () => page.evaluate(() => Object.fromEntries(window.engine.facts)), title = () => page.textContent('#card h2'), shown = () => page.isVisible('#card')
    const before = await facts()
    await page.click('summary:text-is("Заведения")')
    await page.click('#kinds [data-kind=hospital]')
    await page.waitForFunction(() => !window.scene.flight)
    check('the list leads to a hospital', await title() === 'Больница' && await shown())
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
    check('a click selects the building', await shown() && await title() === 'Плотницкая', await title())
    await page.mouse.move(at.x, at.y); await page.mouse.down(); await page.mouse.move(at.x + 60, at.y + 10, { steps: 4 }); await page.mouse.up()
    check('a drag keeps the selection', await shown() && await title() === 'Плотницкая')
    await rebuilt(() => page.selectOption('#card select >> nth=0', 'church'))
    let now = await facts()
    check('one building becomes a church, the rest stay', now[id].kind === 'church' && Object.keys(now).every(k => k === String(id) || JSON.stringify(now[k]) === JSON.stringify(before[k])))
    await page.screenshot({ path: `${out}/church.png` })
    await rebuilt(() => page.selectOption('#card select >> nth=0', 'tavern'))
    await page.click('.tabs button:nth-child(2)')
    await rebuilt(() => page.locator('#card .page:not([hidden]) input[type=range]').nth(1).fill('7'))
    now = await facts()
    const district = await page.evaluate(id => window.engine.info.plots.map(p => p.district === window.engine.info.plots[id].district), id)
    check('a district edit stays in the district', Object.keys(now).every(k => district[k] || JSON.stringify(now[k]) === JSON.stringify(before[k])) && Object.keys(now).some(k => k !== String(id) && JSON.stringify(now[k]) !== JSON.stringify(before[k])))
    check('edits are counted', (await page.textContent('.edit-line span')).includes('1 здание, 1 квартал'))
    await page.screenshot({ path: `${out}/district.png` })
    const [file] = await Promise.all([page.waitForEvent('download'), page.click('#save')])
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
    await page.waitForFunction(() => document.querySelector('#dialog-error').textContent.includes('Сохраните'))
    check('unsaved edits are guarded', asked === 1 && await name() === 'Lowfair')
    answer = true
    await rebuilt(() => page.setInputFiles('#file', 'tests/fixtures/haunted_field.json'))
    await page.click('#open-city')
    await rebuilt(() => page.setInputFiles('#file', `${out}/project.json`))
    check('a project returns the city with its edits', await name() === 'Lowfair' && JSON.stringify(await facts()) === JSON.stringify(now))
  }),
  scenario('fantasy', async ({ page, name, rebuilt }) => {
    const row = text => page.locator('#panel-body label', { hasText: text }), glow = () => page.evaluate(() => { let n = 0; window.scene.city.traverse(o => { if (o.material?.name === 'glow') n += o.geometry.index.count }); return n })
    const state = () => page.evaluate(() => window.engine.options.fantasy), slider = row(/^Степень/).locator('input'), kind = row('Характер').locator('select')
    check('an ordinary city has no magic', await glow() === 0 && (await state()).degree === 0)
    await rebuilt(() => kind.selectOption('arcane'))
    const some = await glow()
    check('choosing a character brings some magic', (await state()).degree === 0.5 && some > 0, `${some}`)
    await rebuilt(() => slider.fill('1'))
    const full = await glow()
    check('the slider brings more', full > some, `${some} -> ${full}`)
    await page.screenshot({ path: `${out}/fantasy.png` })
    await rebuilt(() => page.click('.presets button:text-is("Мрачная готика")'))
    check('a style keeps the fantasy', JSON.stringify(await state()) === '{"kind":"arcane","degree":1}' && await glow() > 0)
    check('the style button stays pressed', (await page.textContent('.presets [aria-pressed=true], .presets .on, .presets .active').catch(() => '')) === 'Мрачная готика')
    const kinds = group => page.evaluate(async g => { const { THINGS } = await import('/src/core/things.ts'); return window.scene.things.all.filter(t => THINGS[t.kind].group === g).length }, group)
    check('a style and a tale bring their own things', await kinds('gothic') > 5 && await kinds('fable') > 5, `${await kinds('gothic')}, ${await kinds('fable')}`)
    await rebuilt(() => slider.fill('0'))
    check('degree 0 removes it', await glow() === 0 && await kinds('fable') === 0)
    // One house, then its district.
    await page.click('summary:text-is("Заведения")')
    await page.click('#kinds [data-kind=hospital]')
    await page.waitForFunction(() => !window.scene.flight)
    const facts = () => page.evaluate(() => Object.fromEntries(window.engine.facts)), before = await facts(), own = () => page.locator('#card .page:not([hidden]) label', { hasText: 'Степень фэнтези' }).locator('input')
    await rebuilt(() => own().fill('1'))
    // Not every house gets a light, so ask for the degree and the colours.
    const one = await glow(), after = await facts(), changed = Object.keys(after).filter(k => JSON.stringify(after[k]) !== JSON.stringify(before[k]))
    check('one house can be magical, the rest stay', changed.length === 1 && after[changed[0]].fantasy === 1 && after[changed[0]].roofColour !== before[changed[0]].roofColour, changed.join())
    await page.screenshot({ path: `${out}/fantasy-house.png` })
    await page.click('.tabs button:nth-child(2)')
    await rebuilt(() => own().fill('0.9'))
    const many = await glow()
    check('a district can be magical', many > one, `${one} -> ${many}`)
    await rebuilt(() => slider.fill('0.4'))
    const [file] = await Promise.all([page.waitForEvent('download'), page.click('#save')]), saved = await glow()
    await file.saveAs(`${out}/fantasy.json`)
    await rebuilt(() => slider.fill('0'))
    await page.click('#open-city')
    await rebuilt(() => page.setInputFiles('#file', `${out}/fantasy.json`))
    check('a project keeps the fantasy', await name() === 'Lowfair' && (await state()).degree === 0.4 && await glow() === saved, `${saved}`)
  }),
  scenario('roads', async ({ page }) => {
    const group = page.locator('details', { has: page.locator('summary', { hasText: /^Дороги$/ }) })
    await group.locator('summary').click()
    const look = () => page.evaluate(() => { const g = window.scene.renderer.getContext(), s = window.scene; s.dirty = true; s.frame(performance.now()); const p = new Uint8Array(40 * 40 * 4); g.readPixels(g.drawingBufferWidth >> 1, g.drawingBufferHeight >> 1, 40, 40, g.RGBA, g.UNSIGNED_BYTE, p); return [0, 1, 2].map(c => p.reduce((v, x, i) => (i % 4 === c ? v + x / 1600 : v), 0)) })
    // Straight down at the main square.
    await page.evaluate(() => { const s = window.scene, t = s.controls.target.clone().set(8, 0, 6); s.lookFrom(t.clone().add({ x: 0, y: 22, z: 4 }), t, false); window.built = 0 })
    const before = await look()
    await group.locator('label', { hasText: /^Площадь/ }).locator('select').selectOption('brick')
    const after = await look()
    check('a new surface shows on the ground at once', after[0] - after[2] > before[0] - before[2] + 25, `${before.map(Math.round)} -> ${after.map(Math.round)}`)
    check('it brings its own colour', await page.evaluate(() => window.engine.options.roads.squareColour) === '#b4694b')
    await page.waitForTimeout(400)
    check('roads change without a rebuild', await page.evaluate(() => window.built) === 0)
  }),
  scenario('things', async ({ page, name, rebuilt }) => {
    const all = () => page.evaluate(() => window.scene.things.all.map(t => [t.place, t.kind, t.x, t.y, t.turn, t.z].join())), at = (list, place) => list.filter(t => t.startsWith(`${place},`)), kinds = list => list.map(t => t.split(',')[1])
    const still = () => page.waitForFunction(() => !window.scene.flight), tool = text => page.locator('.thing-tools button', { hasText: text })
    /** Screen point of a place on the map. */
    const screen = (x, y, z) => page.evaluate(([x, y, z]) => { const s = window.scene, v = s.controls.target.clone().set(x, z, -y).project(s.camera); return { x: ((v.x + 1) / 2) * innerWidth, y: ((1 - v.y) / 2) * innerHeight } }, [x, y, z])
    const before = await all()
    await page.click('summary:text-is("Предметы")')
    await page.locator('.thing-group summary', { hasText: 'Грузы и повозки' }).click()
    await page.click('.thing-kind button[aria-label^="Бочки группой"]')
    await still()
    const chosen = await page.evaluate(() => { const t = window.scene.things.all.filter(t => t.kind === 'barrels'), c = window.scene.controls.target; return t.find(o => Math.hypot(o.x - c.x, -o.y - c.z) < 0.1) }), place = chosen.place
    check('the counter leads to a thing and its place', await page.isVisible('#card') && await page.isVisible('.thing-tools') && await page.locator('.thing-list > button[aria-pressed=true]').textContent() === 'Бочки группой')
    await page.screenshot({ path: `${out}/things.png` })
    await page.click('#close-card')
    const p = await screen(chosen.x, chosen.y, chosen.z + 0.5)
    await page.mouse.click(p.x, p.y)
    check('a click selects the thing', await page.locator('.thing-list > button[aria-pressed=true]').textContent().catch(() => '') === 'Бочки группой')
    await rebuilt(() => tool('Влево').click())
    let now = await all()
    const others = list => list.filter(t => !t.startsWith(`${place},`)).join('|')
    check('turning keeps the rest', at(now, place).length === at(before, place).length && at(now, place).filter(t => !before.includes(t)).length === 1 && others(now) === others(before))
    await tool('Передвинуть').click()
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
    const amount = page.locator('label', { hasText: 'Сколько предметов' }).locator('input')
    await rebuilt(() => amount.fill('0'))
    check('no amount leaves only the edited place', at(await all(), place).join('|') === kept && (await all()).length === at(now, place).length)
    await rebuilt(() => amount.fill('1'))
    check('the settings bring the same things back', others(await all()) === others(now))
    const barrel = page.locator('label', { hasText: /^Бочка/ }).locator('input')
    await rebuilt(() => barrel.fill('0'))
    check('one kind disappears', !(await all()).some(t => t.split(',')[1] === 'barrel' && !t.startsWith(place)))
    await rebuilt(() => barrel.fill('1'))
    await rebuilt(() => page.locator('#card .thing-all button', { hasText: 'Убрать все' }).click())
    check('a place is cleared', at(await all(), place).length === 0 && (await page.textContent('.edit-line span')).includes('предметы в 1 месте'))
    const [file] = await Promise.all([page.waitForEvent('download'), page.click('#save')])
    await file.saveAs(`${out}/things.json`)
    const saved = (await all()).join('|')
    await rebuilt(() => page.locator('#card .thing-all button', { hasText: 'Вернуть' }).click())
    check('a place returns', (await all()).join('|') === before.join('|'))
    page.on('dialog', d => d.accept())
    await page.click('#open-city')
    await rebuilt(() => page.setInputFiles('#file', `${out}/things.json`))
    check('a project keeps the things', await name() === 'Lowfair' && (await all()).join('|') === saved)
  }),
  scenario('land', async ({ page, name, rebuilt }) => {
    const row = text => page.locator('#panel-body label', { hasText: text }), ground = (x, y) => page.evaluate(([x, y]) => window.scene.ground(x, y), [x, y])
    const land = () => page.evaluate(() => { const { centre } = window.engine.info, s = window.scene; return { top: s.terrain.heights.reduce((m, z) => Math.max(m, z), 0), centre: s.ground(...centre), eye: s.camera.position.y - s.ground(s.camera.position.x, -s.camera.position.z) } })
    await page.locator('summary', { hasText: /^Рельеф$/ }).click()
    check('a plain hides the mountain settings', !await row('Перепад высоты').isVisible() && await row('Холм под замком').isVisible())
    const castle = await page.evaluate(() => { const f = [...window.engine.facts].find(([, f]) => f.kind === 'castle')[0]; return window.engine.info.plots[f].centre }), low = await ground(...castle)
    await rebuilt(() => row('Холм под замком').locator('input').fill('60'))
    check('the castle rises', await ground(...castle) > low + 40, `${low.toFixed(0)} -> ${(await ground(...castle)).toFixed(0)} m`)
    await rebuilt(() => row('Местность').locator('select').selectOption('foothill'))
    const mountain = await land()
    check('a mountain stands by the town', mountain.top > 130 && mountain.centre < 60 && mountain.eye > 2, JSON.stringify(mountain))
    check('its settings appear', await row('Перепад высоты').isVisible() && await row('Снег на вершинах').isVisible())
    await page.screenshot({ path: `${out}/mountain.png` })
    const peak = () => page.evaluate(() => { const { heights: h, shape: s } = window.scene.terrain, k = h.reduce((m, z, i) => (z > h[m] ? i : m), 0); return [s.x0 + (k % s.nx) * s.cell - window.engine.info.centre[0], s.y0 + Math.floor(k / s.nx) * s.cell - window.engine.info.centre[1]] })
    await rebuilt(() => row('С какой стороны').locator('select').selectOption('e'))
    check('it moves to the chosen side', (await peak())[0] > 200)
    const [file] = await Promise.all([page.waitForEvent('download'), page.click('#save')])
    await file.saveAs(`${out}/land.json`)
    await rebuilt(() => row('Местность').locator('select').selectOption('plain'))
    check('the plain returns', (await land()).centre < 15)
    await page.click('#open-city')
    await rebuilt(() => page.setInputFiles('#file', `${out}/land.json`))
    check('a project keeps the land', await name() === 'Lowfair' && (await peak())[0] > 200 && await ground(...castle) > 40)
  }),
  scenario('lamps and signs', async ({ page, rebuilt }) => {
    const hour = h => page.locator('#hour').evaluate((e, h) => { e.value = h; e.dispatchEvent(new Event('input')) }, String(h))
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
    await page.locator('summary', { hasText: /^Ночь$/ }).click()
    await page.evaluate('window.built = 0')
    await slider('Свет фонарей').fill('0')
    const out = await warmth()
    check('a lamp lights the ground at night', lamp && lit > out + 25, `${out.toFixed(0)} -> ${lit.toFixed(0)}`)
    check('the night changes without a rebuild', await page.evaluate('window.built') === 0)
    await slider('Свет фонарей').fill('1')
    await page.locator('summary', { hasText: /^Предметы$/ }).click()
    await rebuilt(() => page.evaluate(() => { const o = structuredClone(window.engine.options); o.things.kinds.lamp = 0; window.engine.restyle(o) }))
    check('without the lamp its light is gone', await warmth() < out + 12)
    await rebuilt(() => page.evaluate(() => { const o = structuredClone(window.engine.options); o.things.kinds.lamp = 1; window.engine.restyle(o) }))
    await hour(12)
    const day = await warmth()
    await slider('Свет фонарей').fill('2')
    check('lamps do nothing by day', Math.abs(await warmth() - day) < 2)

    const sign = await page.evaluate(() => { const t = window.scene.things.all.find(t => t.kind === 'signpost' && t.place[0] === 'w'); return { ...t } })
    check('signposts at crossings name places', sign.arms.length > 1, sign.arms.map(a => a.text).join(', '))
    await rebuilt(() => page.evaluate(t => { const s = window.engine, e = structuredClone(s.edits), far = window.scene.things.all.find(o => o.kind === 'signpost' && o.place[0] === 'g'); e.places.x0 = [{ kind: 'signpost', x: far.x + 1, y: far.y + 1, turn: 0, v: 1 }]; s.restyle(s.options, e) }, sign))
    check('a signpost put by hand has names too', await page.evaluate(() => window.scene.things.of('x0')[0].arms.length) > 0)

    await page.evaluate(([x, y]) => window.walk.start([x + 4, y], [x, y], window.engine.info.plots), [sign.x, sign.y])
    await page.waitForTimeout(400)
    const castle = await page.evaluate(() => { const w = window.walk, g = window.engine.goals.find(g => g.title === 'Замок').at[0]; w.turn = Math.atan2(g[1] - w.at[1], g[0] - w.at[0]); return w.facing })
    await page.waitForTimeout(300)
    await page.evaluate(async () => { for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame) })
    const middle = await page.evaluate(() => { const m = [...document.querySelectorAll('#compass .goal')].find(e => e.textContent.startsWith('Замок') && !e.hidden)?.getBoundingClientRect(), s = document.querySelector('#compass .strip').getBoundingClientRect(); return m && Math.abs(m.x + m.width / 2 - s.x - s.width / 2) })
    check('the compass shows the castle straight ahead', middle !== undefined && middle < 3, `${castle.toFixed(2)} rad, ${middle} px`)
    await page.screenshot({ path: `${folder}/compass.png` })
    await page.keyboard.press('c')
    check('the compass can be hidden', !await page.isVisible('#compass') && await page.isVisible('#toggle-compass'))
  }),
  scenario('walking', async ({ page }) => {
    const pose = () => page.evaluate(() => ({ at: window.walk.at, eye: window.scene.camera.position.y, ground: window.walk.at && window.scene.terrain.height(...window.walk.at), look: window.scene.camera.getWorldDirection(window.scene.camera.position.clone()).toArray() }))
    const gap = (a, b) => Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1]), hold = async (key, ms) => { await page.keyboard.down(key); await page.waitForTimeout(ms); await page.keyboard.up(key); await page.waitForTimeout(250) }
    await page.click('summary:text-is("Заведения")')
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
    await page.click('#walk')
    await page.waitForFunction(() => !window.scene.flight)
    check('the end returns the overview', await page.evaluate(() => !window.walk.active && window.scene.controls.enabled && window.scene.camera.fov === 42) && await page.isVisible('#panel'))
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
    await page.locator('#hour').evaluate(e => { e.value = '20'; e.dispatchEvent(new Event('input')) })
    await page.selectOption('.sky select', 'rain')
    await page.waitForTimeout(300)
    check('the fixed camera stays', gap(fixed, await pose()) < 1e-6 && await page.evaluate(() => window.engine.options.weather.kind) === 'rain')
    await page.click('#fix-camera')
    await pull()
    await page.click('#keep-shot')
    const first = await pose()
    check('a saved point fixes the camera', await page.isDisabled('#keep-shot') && await page.textContent('#fix-camera') === 'Отпустить камеру' && await page.locator('#shots [aria-pressed=true]').count() === 1)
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
    await page.click('#walk')
    await still()
    // The points travel in the city file.
    const [file] = await Promise.all([page.waitForEvent('download'), page.click('#save')])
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
    check('unsaved points are mentioned before another city opens', asked.includes('точки съёмки'), asked)
    check('the file returns the points', await page.evaluate(() => window.photo.points.map(p => p.foot).join()) === 'false,true')
    // Full screen may be refused, and the mode works without it.
    await page.evaluate(() => { document.documentElement.requestFullscreen = () => Promise.reject(new TypeError('no')) })
    await page.click('#photo')
    await page.waitForTimeout(200)
    check('works in a window', !await full() && !await page.isVisible('#panel') && await page.isVisible('#leave-photo'))
    await page.keyboard.press('Escape')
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
    await page.click('#open-city'); await page.click('a[href="/plan.html"]')
    await ready()
    check('the dialog leads to six plans', await cards() === 6)
    const first = await page.locator('.variant .picture').first().innerHTML()
    await changed(() => page.selectOption('#site', 'cape'))
    check('another site gives other plans', await cards() === 6 && await page.locator('.variant .picture').first().innerHTML() !== first && page.url().includes('site=cape'))
    await page.screenshot({ path: `${out}/plans.png` })
    await changed(() => page.locator('.variant').nth(2).click())
    const picture = () => page.locator('#one .picture').innerHTML(), shown = await picture(), text = await page.textContent('#one')
    check('a plan opens with its numbers', /Население8.000/.test(text) && /Площадь\d+ га/.test(text) && await page.locator('.districts li').count() > 5)
    await page.hover('.districts li:first-child')
    check('a district is marked on the plan', await page.locator('#one .marked').count() === 1)
    await page.mouse.move(5, 5)
    await page.screenshot({ path: `${out}/plan.png` })
    await page.reload(); await ready()
    check('the address opens the same plan', await picture() === shown)
    await changed(() => page.selectOption('#site', 'plain'))
    await changed(() => page.selectOption('#harbour-side', 'n'))
    check('a condition that cannot be met is named', (await page.textContent('.issues')).includes('Гавань'), await page.textContent('.issues'))
    await changed(() => page.click('#one button'))
    check('and on the sheet', await cards() === 6 && await page.locator('.variant .issue').count() === 6)
    await page.goto(`${base}plan.html?site=moon`); await ready()
    check('a wrong address is explained', (await page.textContent('#fault')).includes('moon') && await cards() === 6)
  }),
  scenario('atmosphere', async ({ page, rebuilt, built }) => {
    const hour = h => page.locator('#hour').evaluate((e, h) => { e.value = h; e.dispatchEvent(new Event('input')) }, String(h)), /** Frames are slow while many pages run, so count them as well. */
      later = async () => { await page.waitForTimeout(300); await page.evaluate(async () => { for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame) }) }
    const row = text => page.locator('#panel-body label', { hasText: text })
    const state = () => page.evaluate(() => { const s = window.scene, u = s.air.uniforms, boat = [...s.things.batches.values()].find(b => b.water && b.shown.length), at = s.things.list[boat.shown[0]]; return { level: s.level, wet: u.wetness.value, snow: u.snowing.value, rain: s.air.fall.visible, time: u.airTime.value, boat: boat.mesh.instanceMatrix.array[14], bed: s.ground(at.x, at.y), effects: { ...s.effects } } })
    await page.evaluate(() => { document.querySelectorAll('details').forEach(d => { d.open = true }); window.built = 0 })
    check('simple graphics stand still', !(await state()).effects.motion)
    await page.locator('#graphics button', { hasText: 'Обычная' }).click()
    await row(/^Погода/).locator('select').selectOption('rain'); await later()
    const rain = await state()
    check('rain wets the city and falls', rain.wet > 0.5 && rain.rain)
    await page.locator('#graphics button', { hasText: 'Повышенная' }).click()
    await row(/^Погода/).locator('select').selectOption('snow'); await later()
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
    await rebuilt(() => page.click('.presets button:text-is("Южный берег")'))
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

    await page.goto(base); await built()
    check('the browser remembers the graphics', (await state()).effects.mirror && (await state()).effects.corners)
    await page.goto(`${base}?city=blackgrove`); await built()
    await page.evaluate(() => document.querySelectorAll('details').forEach(d => { d.open = true }))
    check('no tide without a sea', !await row('Размах прилива').isVisible() && await row('Скорость течения').isVisible())
    await page.evaluate(() => localStorage.clear())
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto(base); await built()
    check('less motion is respected', !(await state()).effects.motion && (await state()).effects.clouds)
  }),
  live && scenario('live MFCG', async ({ page, name, rebuilt }) => {
    await page.click('#open-city')
    await page.click('#generate .sizes label:nth-of-type(1)')
    await page.fill('#generate [name=seed]', '77')
    await page.fill('#generate [name=name]', 'Старый Брод')
    await rebuilt(() => page.click('#generate button[type=submit]'))
    check('the real generator returns a city', await name() === 'Старый Брод', await page.textContent('#city-facts'))
    await page.screenshot({ path: `${out}/live.png` })
  }),
])
await browser.close()
console.log(failures.length ? `${failures.length} failed` : 'all passed')
process.exit(failures.length ? 1 : 0)
