import { language, tr } from '../core/lang.ts'
import { speaking } from './words.ts'
import { BriefError, readBrief, type Brief } from '../plan/brief.ts'
import type { Job, MapAnswer } from './plans.worker.ts'

declare const __BUILD__: string

export type ReadyMap = Extract<MapAnswer, { map: string }>
/** Maps of the last towns wait in the browser: working one out takes seconds, and a town is mostly opened more than once. */
const KEPT = 8, NAME = 'city-upscale-3d maps', STORE = 'maps'

/** Which generator makes the maps. A built page has its own mark; while the code is being changed the server is asked. Null means that nothing can be kept. */
async function code(): Promise<string | null> {
  if (__BUILD__) return __BUILD__
  try { const r = await fetch('/api/code'); return r.ok ? ((await r.json()) as { code: string }).code : null } catch { return null }
}
const asked = <T>(r: IDBRequest<T>): Promise<T> => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error) })
async function shelf(): Promise<IDBDatabase> {
  const r = indexedDB.open(NAME, 1)
  r.onupgradeneeded = () => { r.result.createObjectStore(STORE) }
  return asked(r)
}
async function take(key: string): Promise<ReadyMap | null> {
  try { const db = await shelf(), got = await asked(db.transaction(STORE).objectStore(STORE).get(key)) as { map: ReadyMap } | undefined; db.close(); return got?.map ?? null } catch { return null }
}
async function put(key: string, map: ReadyMap): Promise<void> {
  try {
    const db = await shelf(), s = db.transaction(STORE, 'readwrite').objectStore(STORE), [keys, all] = await Promise.all([asked(s.getAllKeys()), asked(s.getAll())]) as [string[], { at: number }[]]
    keys.map((k, i) => ({ k, at: all[i]!.at })).filter(o => o.k !== key).sort((a, b) => b.at - a.at).slice(KEPT - 1).forEach(o => { s.delete(o.k) })
    await asked(s.put({ map, at: Date.now() }, key))
    db.close()
  } catch { /* storage is closed or full; the map is worked out again next time */ }
}

export interface Making { map: Promise<ReadyMap>; /** Stops the work; the promise then never settles. */ stop: () => void }
/** Maps that are being made. The plan begins them ahead, and the city takes the same one over. */
const running = new Map<string, { making: Making; holders: number }>()
/** The map of a plan as the 3D scene reads it: from the shelf, or worked out beside the page. It stops when nobody wants it any more. */
export function mapOfPlan(text: string, name: string): Making {
  const key = JSON.stringify([name, text]), known = running.get(key), one = known ?? { making: make(text, name), holders: 0 }
  one.holders++
  if (!known) { running.set(key, one); const done = () => { if (running.get(key) === one) running.delete(key) }; one.making.map.then(done, done) }
  let mine = true
  return { map: one.making.map, stop: () => { if (!mine) return; mine = false; if (--one.holders) return; one.making.stop(); if (running.get(key) === one) running.delete(key) } }
}
function make(text: string, name: string): Making {
  let worker: Worker | null = null, stopped = false
  const work = async (): Promise<ReadyMap> => {
    let brief: Brief
    try { brief = readBrief(JSON.parse(text)) } catch (e) { throw new Error(e instanceof BriefError ? tr('The plan in the address does not work. {0}', e.message) : tr('The plan in the address is broken.')) }
    const mark = await code(), key = JSON.stringify([mark, language(), name, brief]), ready = mark === null ? null : await take(key)
    if (ready) return ready
    if (stopped) return new Promise(() => {})
    const own = worker = speaking(new Worker(new URL('./plans.start.ts', import.meta.url), { type: 'module' }))
    const map = await new Promise<ReadyMap>((ok, no) => {
      own.onmessage = (e: MessageEvent<MapAnswer>) => { own.terminate(); if ('error' in e.data) no(new Error(e.data.error)); else ok(e.data) }
      own.onerror = e => { own.terminate(); no(new Error(tr('The plan could not be built: {0}', e.message))) }
      own.postMessage({ key: '', brief, map: name } satisfies Job)
    })
    if (mark !== null) void put(key, map)
    return map
  }
  return { map: work(), stop: () => { stopped = true; worker?.terminate() } }
}
