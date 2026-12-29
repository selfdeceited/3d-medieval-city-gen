import type { Browser } from 'playwright-core'
import { launch, NoBrowserError } from './browser.ts'

export interface Frame { svg: string; title: string }
const REST = 120_000
let browser: Promise<Browser> | null = null, rest: NodeJS.Timeout | undefined, line: Promise<unknown> = Promise.resolve()
const plain = (s: string) => s.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`)

async function shoot(frames: readonly Frame[]): Promise<Buffer> {
  clearTimeout(rest)
  browser ??= launch()
  try {
    const columns = frames.length === 1 ? 1 : frames.length === 2 || frames.length === 4 ? 2 : 3, side = frames.length === 1 ? 1180 : columns === 2 ? 640 : 520
    // Nothing on the page may run or load: it only shows our own drawing.
    const page = await (await browser).newPage({ viewport: { width: columns * (side + 12) + 12, height: 400 }, javaScriptEnabled: false, offline: true })
    try {
      await page.setContent(`<meta charset="utf-8"><style>body{margin:12px;display:grid;grid-template-columns:repeat(${columns},${side}px);gap:12px;background:#fff;font:600 20px Georgia,serif;color:#33302b}svg{display:block;width:${side}px;height:${side}px}p{margin:0 0 6px}</style>${frames.map(f => `<div>${f.title ? `<p>${plain(f.title)}</p>` : ''}${f.svg}</div>`).join('')}`)
      return await page.screenshot({ type: 'jpeg', quality: 84, fullPage: true })
    } finally { await page.close() }
  } catch (e) {
    void browser?.then(b => b.close()).catch(() => {})
    browser = null
    throw e
  } finally {
    // The hidden browser goes away when nobody asks for pictures.
    rest = setTimeout(() => { void browser?.then(b => b.close()).catch(() => {}); browser = null }, REST)
    rest.unref()
  }
}

/** Plans side by side as one JPEG, drawn by the hidden browser of the user. Null when there is no browser. */
export function picture(frames: readonly Frame[]): Promise<Buffer | null> {
  // A browser that slept or was closed from outside fails once; a second try starts a fresh one. Without any browser there is nothing to repeat.
  const mine = line.then(() => shoot(frames)).catch((e: unknown) => { if (e instanceof NoBrowserError) throw e; return shoot(frames) }).catch((e: unknown) => { console.error('The picture of the plan failed:', (e as Error).message); return null })
  line = mine
  return mine
}
