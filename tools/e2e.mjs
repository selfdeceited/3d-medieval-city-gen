// Walks through the city-source and customization scenarios in real Edge: node tools/e2e.mjs [out-dir] [--live]
// --live also asks the real MFCG page for one small city.
import { mkdir, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright-core'

const live = process.argv.includes('--live'), out = process.argv.slice(2).find(a => !a.startsWith('--')) ?? 'artifacts/e2e', base = process.env.APP_URL ?? 'http://127.0.0.1:5173/'
await mkdir(out, { recursive: true })
await writeFile(`${out}/bad.json`, 'not json')
await writeFile(`${out}/foreign.json`, JSON.stringify({ type: 'FeatureCollection', features: [] }))
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const failures = []
const check = (name, ok, info = '') => { console.log(ok ? 'ok  ' : 'FAIL', name, info); if (!ok) failures.push(name) }

async function scenario(name, run) {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } }), errors = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => { if (m.type() === 'error' && !/status of 5\d\d/.test(m.text())) errors.push(m.text().slice(0, 300)) })
  const name$ = () => page.textContent('#city-name')
  const built = () => page.waitForFunction('window.built', null, { timeout: 40000 })
  /** Runs an action and waits until the scene has been rebuilt. */
  const rebuilt = async action => { await page.evaluate('window.built = 0'); await action(); await built() }
  try {
    await page.goto(base); await built()
    await run({ page, name: name$, rebuilt })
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
    for (const title of ['Южный берег', 'Северная земля', 'Каменная столица']) {
      await rebuilt(() => page.click(`.presets button:text-is("${title}")`))
      const now = await shape()
      check(`preset ${title} changes the models`, now !== last, now)
      last = now
    }
    await page.evaluate(() => document.querySelectorAll('details').forEach(d => { d.open = true }))
    const dead = []
    for (const input of await page.$$('#panel-body details input, #panel-body details select')) {
      const label = await input.evaluate(e => e.ariaLabel || e.closest('label').textContent), sent = await page.evaluate(() => JSON.stringify(window.engine.options))
      await rebuilt(() => input.evaluate(e => {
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
