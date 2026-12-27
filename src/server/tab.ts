import type { IncomingMessage, ServerResponse } from 'node:http'
import type { EditorAnswer, EditorAsk } from '../core/remote.ts'
import { BodyError, readJson, rejectForeign, rejectSite, reply } from './guard.ts'

type Page = 'scene' | 'plan'
interface Client { page: Page; res: ServerResponse; /** When its window was last in use. */ at: number }
const PATIENCE = 120_000, MOST = 16_000_000

export class NoTabError extends Error {}

/** Pages of the app that are open now. The server talks to them by events, they answer by requests. */
export class Tabs {
  private readonly clients = new Map<string, Client>()
  private readonly waiting = new Map<number, { tab: string; done: (a: EditorAnswer) => void }>()
  private sequence = 0
  private clock = 0

  /** The 3D page used last, or any page. */
  private latest(any = false): [string, Client] | undefined { return [...this.clients].filter(([, c]) => any || c.page === 'scene').sort(([, a], [, b]) => b.at - a.at)[0] }
  get open(): boolean { return !!this.latest() }

  private send(c: Client, event: string, data: unknown): void { c.res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`) }

  /** `tab` is the page that wants it for itself; without it the page used last is asked. */
  ask(ask: EditorAsk, tab?: string | null): Promise<EditorAnswer> {
    const own = tab ? this.clients.get(tab) : undefined, any = ask.do === 'look', to: [string, Client] | undefined = own && (any || own.page === 'scene') ? [tab!, own] : this.latest(any)
    if (!to) return Promise.reject(new NoTabError(any ? 'Ни одна страница редактора не открыта.' : 'Страница 3D не открыта.'))
    const id = ++this.sequence
    return new Promise(ok => {
      const late = setTimeout(() => this.settle(id, { error: 'Страница 3D не ответила за две минуты.' }), PATIENCE)
      this.waiting.set(id, { tab: to[0], done: a => { clearTimeout(late); ok(a) } })
      this.send(to[1], 'ask', { id, ask })
    })
  }
  private settle(id: number, a: EditorAnswer): void { this.waiting.get(id)?.done(a); this.waiting.delete(id) }

  /** Tells the plan pages that a town is another one now. */
  changed(town: string): void { for (const c of this.clients.values()) if (c.page === 'plan') this.send(c, 'town', { id: town }) }

  /** Tells the plan pages that something new is known from a collection of sources. */
  sources(id: string): void { for (const c of this.clients.values()) if (c.page === 'plan') this.send(c, 'sources', { id }) }

  /** Tells the 3D pages that the library of own models is another one now. */
  library(): void { for (const c of this.clients.values()) if (c.page === 'scene') this.send(c, 'models', {}) }

  handle = async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    if (req.method === 'GET') {
      const foreign = rejectSite(req.headers), q = new URL(req.url ?? '/', 'http://localhost').searchParams, tab = q.get('tab') ?? '', page = q.get('page')
      if (foreign) return reply(res, 403, { error: foreign })
      if (!/^[\w-]{8,40}$/.test(tab) || (page !== 'scene' && page !== 'plan')) return reply(res, 400, { error: 'Нужны tab и page.' })
      if (this.clients.size >= 40) return reply(res, 429, { error: 'Слишком много вкладок.' })
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' })
      res.write(': hello\n\n')
      const beat = setInterval(() => res.write(': \n\n'), 20_000), me: Client = { page, res, at: ++this.clock }
      this.clients.set(tab, me)
      res.on('close', () => {
        clearInterval(beat)
        // The same tab may have come back already.
        if (this.clients.get(tab) !== me) return
        this.clients.delete(tab)
        for (const [id, w] of this.waiting) if (w.tab === tab) this.settle(id, { error: 'Страница 3D закрылась или перезагрузилась, не ответив.' })
      })
      return
    }
    if (req.method !== 'POST') return reply(res, 405, { error: 'Нужен GET или POST.' })
    const foreign = rejectForeign(req.headers)
    if (foreign) return reply(res, 403, { error: foreign })
    try {
      const body = await readJson(req, MOST) as { tab?: string; focus?: boolean; id?: number; answer?: EditorAnswer }, me = this.clients.get(String(body.tab))
      if (body.focus && me) me.at = ++this.clock
      // Only the page that was asked may answer.
      if (typeof body.id === 'number' && body.answer && this.waiting.get(body.id)?.tab === body.tab) this.settle(body.id, body.answer)
      reply(res, 200, {})
    } catch (e) { if (e instanceof BodyError) reply(res, 400, { error: e.message }); else throw e }
  }
}
