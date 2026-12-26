// Opens the public MFCG page in headless Edge and records whatever ?export=json produces.
import { chromium } from 'playwright-core'
import { writeFile } from 'node:fs/promises'

const url = process.argv[2]
const out = process.argv[3]
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const page = await (await browser.newContext({ acceptDownloads: true })).newPage()
page.on('console', m => console.log('[console]', m.type(), m.text().slice(0, 300)))
page.on('pageerror', e => console.log('[pageerror]', e.message.slice(0, 300)))
const dl = page.waitForEvent('download', { timeout: 45000 }).catch(() => null)
await page.goto(url, { waitUntil: 'load' })
const d = await dl
if (d) { await d.saveAs(out); console.log('downloaded', d.suggestedFilename(), '->', out) }
else console.log('no download')
await page.screenshot({ path: out + '.png' })
console.log('final url', page.url())
await browser.close()
