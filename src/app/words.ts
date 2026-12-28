import { isLang, language, LANGS, useWords, type Lang, type Words } from '../core/lang.ts'

/** The dictionaries, each loaded only when its language is chosen. */
const SHELF = import.meta.glob<Words>('../words/*.json', { import: 'default' }), KEPT = 'language'

/** Loads the words of a language. Modules with words are imported after this. */
export async function speak(lang: Lang): Promise<void> {
  if (lang === 'en') return useWords('en')
  // Without its dictionary the page still works, in English.
  try { useWords(lang, await SHELF[`../words/${lang}.json`]!()) } catch (e) { console.error(e); useWords('en') }
}

/** The language of the address, then the one chosen before, then what the browser asks for. */
export function wanted(asked: string | null, kept: string | null, browser: readonly string[]): Lang {
  if (isLang(asked)) return asked
  if (isLang(kept)) return kept
  const all = Object.keys(LANGS) as Lang[]
  for (const b of browser) { const l = all.find(l => l.toLowerCase() === b.toLowerCase()) ?? all.find(l => l.split('-')[0] === b.split('-')[0]!.toLowerCase()); if (l) return l }
  return 'en'
}

const kept = (): string | null => { try { return localStorage.getItem(KEPT) } catch { return null } }
/** The first thing a page does. */
export async function begin(page: () => Promise<unknown>): Promise<void> {
  const asked = new URLSearchParams(location.search).get('lang')
  await speak(wanted(asked, kept(), navigator.languages))
  document.documentElement.lang = language()
  await page()
}
/** Words are read when modules load, so another language needs the page anew. */
export function choose(lang: Lang): void {
  try { localStorage.setItem(KEPT, lang) } catch { /* the address carries it then */ }
  const url = new URL(location.href)
  if (url.searchParams.has('lang') || kept() !== lang) url.searchParams.set('lang', lang)
  if (url.href === location.href) location.reload(); else { history.replaceState(null, '', url); location.reload() }
}

/** Tells a new worker its language; `awaken` on the other side waits for it. */
export function speaking(worker: Worker): Worker { worker.postMessage({ speak: language() }); return worker }
/** The first thing a worker does. What comes before its work is loaded is kept for it. */
export function awaken(work: () => Promise<unknown>): void {
  const early: MessageEvent[] = []
  let begun = false
  self.onmessage = (e: MessageEvent) => {
    if (begun) { early.push(e); return }
    begun = true
    void speak((e.data as { speak: Lang }).speak).then(work).then(() => { for (const m of early) self.onmessage!.call(self as never, m) })
  }
}
