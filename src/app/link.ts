import { fromServer, tr } from '../core/lang.ts'
import type { TownLook } from '../core/look.ts'
import { SITE } from './home.ts'

/** Random, also on a page that another device opened by plain http: `crypto.randomUUID` is missing there. */
export function uuid(): string {
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6]! & 15) | 64
  b[8] = (b[8]! & 63) | 128
  return [...b].map((v, i) => ([4, 6, 8, 10].includes(i) ? '-' : '') + v.toString(16).padStart(2, '0')).join('')
}
/** Number of this page for the server. */
export const TAB = uuid()

export interface Line { say: (body: object) => Promise<void>; /** Only the view on the screen hears the server. */ listen: (on: boolean) => void }
/** The line from the local server to a view of this page. Without the server the page works as before. */
export function link(page: 'scene' | 'plan', on: { [event: string]: (data: never) => void }): Line {
  if (SITE) return { say: async () => {}, listen: () => {} }
  let source: EventSource | null = null
  const say = async (body: object): Promise<void> => {
    try { await fetch('/api/editor', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tab: TAB, ...body }) }) } catch { /* the server is gone, nobody waits for this */ }
  }
  // Of several open pages the one used last gets the commands.
  window.addEventListener('focus', () => { if (source) void say({ focus: true }) })
  const listen = (hear: boolean): void => {
    source?.close()
    source = null
    if (!hear) return
    source = new EventSource(`/api/editor?tab=${TAB}&page=${page}`)
    for (const [event, go] of Object.entries(on)) source.addEventListener(event, e => go(JSON.parse((e as MessageEvent<string>).data) as never))
    source.addEventListener('open', () => { if (document.hasFocus()) void say({ focus: true }) })
  }
  return { say, listen }
}

export interface SavedTown { id: string; name: string; brief: unknown; sources?: string; idea?: string; look?: TownLook }
/** Saves a plan of this page as a town that Claude can change; gives its number. */
export async function saveTown(name: string, brief: unknown): Promise<string> {
  const r = await fetch('/api/towns', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, brief }) }), body = await r.json() as { id?: string; error?: string }
  if (!r.ok || !body.id) throw new Error((body.error && fromServer(body.error)) ?? tr('The plan was not saved on the server.'))
  return body.id
}
export async function savedTown(id: string): Promise<SavedTown> {
  if (SITE) throw new Error(tr('This city is not in this browser. Open it where it was made, or send its file.'))
  let r: Response, body: Partial<SavedTown> & { error?: string }
  try { r = await fetch(`/api/towns?id=${encodeURIComponent(id)}`); body = await r.json() as typeof body } catch { throw new Error(tr('The app server does not answer. Start it with npm start.')) }
  if (!r.ok || !body.brief) throw new Error((body.error && fromServer(body.error)) ?? tr('The city was not found.'))
  return body as SavedTown
}
