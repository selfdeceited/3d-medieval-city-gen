import { fromServer, tr } from '../../core/lang.ts'
import type { ChatEvent, ChatMessage } from '../../core/remote.ts'
import { TAB, uuid } from '../link.ts'
import type { Marks } from '../marks.ts'
import { Store } from '../ui/store.ts'
import { briefOf, titleOf } from './calls.ts'
import { Attachments } from './sources.ts'

export interface Call { id: string; name: string; title: string; brief: string; args: string; /** Without it the command still runs or was stopped. */ ok?: boolean; result: string }
export type Said = { who: 'me' | 'claude' | 'fault'; text: string } | { who: 'call'; call: Call; /** Belongs to the answer that is still coming. */ live?: boolean } | { who: 'picture'; src: string }
interface Kept { chat: string; said: Said[]; /** The panel of the talk was open. */ shown?: boolean; /** The sources of the talk and which of them Claude knows. */ sources?: { id: string | null; told: number[] } }
const STORE = 'claude-chat', KEEP = 80

export interface ChatHost {
  /** What is open and selected, in words for Claude. */
  about: () => string | Promise<string>
  /** Wishes to begin with, shown with the explanation. */
  examples: readonly string[]
  /** Marks over the page go along with the message. */
  marks: Marks
}

function kept(): Kept {
  try {
    const k = JSON.parse(sessionStorage.getItem(STORE) ?? '') as Kept
    if (typeof k.chat === 'string' && Array.isArray(k.said)) return k
  } catch { /* nothing kept, or not ours */ }
  return { chat: uuid(), said: [] }
}

/** The talk with Claude: what was said, what is being done, and the sources that lie with it. */
export class Talk {
  /** The view on the screen. The talk goes on when another one comes. */
  host: ChatHost
  readonly sources: Attachments
  readonly state: Store<{ said: readonly Said[]; busy: boolean; /** The panel is unfolded. */ shown: boolean; /** The answers are in sight. */ open: boolean; help: boolean }>
  private chat: string
  private work: AbortController | null = null

  constructor(host: ChatHost) {
    const { chat, said, shown = false, sources } = kept()
    this.host = host
    this.chat = chat
    this.state = new Store({ said: said as readonly Said[], busy: false, shown, open: said.length > 0, help: false })
    this.sources = new Attachments(sources ?? { id: null, told: [] }, () => this.keep())
  }
  get busy(): boolean { return this.state.now.busy }
  open(on: boolean): void { this.state.set({ open: on }) }
  show(on: boolean): void { this.state.set({ shown: on }); this.keep() }
  explain(on: boolean): void { this.state.set(on ? { help: true, open: false } : { help: false }) }
  /** Files become sources of the talk. */
  attach(files: readonly File[]): void { this.show(true); void this.sources.files(files) }
  stop(): void { this.work?.abort() }
  renew(): void { this.chat = uuid(); this.sources.clear(); this.state.set({ said: [], open: false }); this.keep() }

  private keep(): void {
    // Pictures are too large to be kept.
    const said = this.state.now.said.filter(s => s.who !== 'picture').slice(-KEEP).map(s => (s.who === 'call' ? { who: s.who, call: s.call } : s))
    try { sessionStorage.setItem(STORE, JSON.stringify({ chat: this.chat, said, shown: this.state.now.shown, sources: this.sources.kept } satisfies Kept)) } catch { /* the talk lives until the page is closed */ }
  }
  private add(s: Said): void { this.state.set({ said: [...this.state.now.said, s] }) }
  /** Words go on in the paragraph they began, until a command comes between them. */
  private words(text: string): void {
    const { said } = this.state.now, last = said.at(-1)
    if (last?.who === 'claude') this.state.set({ said: [...said.slice(0, -1), { who: 'claude', text: last.text + text }] })
    else if (text.trim()) this.add({ who: 'claude', text })
  }
  private call(id: string, news: Partial<Call>): void { this.state.set({ said: this.state.now.said.map(s => (s.who === 'call' && s.live && s.call.id === id ? { ...s, call: { ...s.call, ...news } } : s)) }) }
  private take(e: ChatEvent): { ended: boolean; fault?: string } {
    if ('text' in e) this.words(e.text)
    else if ('call' in e) this.add({ who: 'call', call: { ...e.call, title: titleOf(e.call.name), brief: '', args: '', result: '' }, live: true })
    else if ('input' in e) this.call(e.input.id, { brief: briefOf(e.input.name, e.input.input), args: e.input.args })
    else if ('result' in e) this.call(e.result.id, { ok: e.result.ok, result: e.result.text })
    else if ('picture' in e) this.add({ who: 'picture', src: `data:image/${e.picture.startsWith('iVBOR') ? 'png' : 'jpeg'};base64,${e.picture}` })
    else return 'error' in e ? { ended: true, fault: fromServer(e.error) } : { ended: true }
    return { ended: false }
  }

  async ask(text: string): Promise<void> {
    if (this.busy) { this.open(true); return }
    const { marks } = this.host, mine = (this.work = new AbortController()), fresh = !this.state.now.said.length, drawn = marks.sent ? 0 : marks.list.length
    this.state.set({ busy: true, shown: true, help: false, open: true })
    this.add({ who: 'me', text: drawn ? tr('{0}\n(marks on the screen: {1})', text, drawn) : text })
    this.keep()
    let fault = '', ended = false
    try {
      const body: ChatMessage = { chat: this.chat, tab: TAB, text, about: [await this.host.about(), await this.sources.about(text)].filter(Boolean).join('\n'), fresh }
      marks.toggle(false)
      marks.sent = true
      marks.draw()
      const r = await fetch('/api/claude', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: mine.signal })
      if (!r.ok) throw new Error(fromServer(((await r.json().catch(() => ({}))) as { error?: string }).error ?? 'The app server did not accept the message.'))
      let rest = ''
      const stream = r.body!.pipeThrough(new TextDecoderStream()).getReader()
      for (let p = await stream.read(); !p.done; p = await stream.read()) {
        const all = (rest + p.value).split('\n')
        rest = all.pop()!
        for (const l of all) { const got = this.take(JSON.parse(l) as ChatEvent); ended ||= got.ended; fault = got.fault ?? fault }
      }
      if (!ended) throw new Error(tr('The connection to the app server was lost.'))
    } catch (e) {
      fault = mine.signal.aborted ? tr('Stopped. What was done stays; write “undo” to take it back.') : e instanceof TypeError ? tr('The app server does not answer. Start it with npm start.') : (e as Error).message
    }
    this.work = null
    this.state.set({ busy: false, said: this.state.now.said.map(s => (s.who === 'call' && s.live ? { who: s.who, call: s.call } : s)) })
    if (fault) this.add({ who: 'fault', text: fault })
    this.keep()
  }
}

let shared: Talk | null = null
/** The one talk of this page, whichever view it stands in. */
export const talkIn = (host: ChatHost): Talk => { if (shared) shared.host = host; else shared = new Talk(host); return shared }
