import { fromServer, tr } from '../../core/lang.ts'
import { Store } from '../ui/store.ts'

export interface SourceCard { n: number; kind: 'text' | 'picture'; title: string; from?: string; text?: string }
export interface FindingCard { topic: string; text: string; from: number[]; sure: 'source' | 'guess' | 'conflict' }
export interface CollectionCard { id: string | null; title?: string; sources: SourceCard[]; findings: FindingCard[] }
type Item = { url: string } | { text: string; title: string } | { data: string; title: string }

const LARGEST = 2000, LONG = 1500
export const pictureUrl = (id: string, n: number): string => `/api/sources/picture?id=${id}&n=${n}`
export const isSource = (f: File): boolean => f.type.startsWith('image/') || /\.(txt|md)$/i.test(f.name)
export const linksIn = (text: string): string[] => [...new Set([...text.matchAll(/https?:\/\/[^\s<>«»"]+/g)].map(m => m[0].replace(/[.,;:!?)]+$/, '')))]

export async function collection(id: string): Promise<CollectionCard> {
  const r = await fetch(`/api/sources?id=${encodeURIComponent(id)}`), b = await r.json() as CollectionCard & { error?: string }
  if (!r.ok) throw new Error((b.error && fromServer(b.error)) ?? tr('The sources did not open.'))
  return b
}
const base64 = (b: Blob) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] ?? ''); r.onerror = () => no(new Error(tr('the file could not be read'))); r.readAsDataURL(b) })
/** Pictures go to the server no larger than Claude can use. */
async function packed(f: File): Promise<Item> {
  if (!f.type.startsWith('image/')) return { title: f.name, text: (await f.text()).slice(0, 60_000) }
  let map: ImageBitmap
  try { map = await createImageBitmap(f) } catch { throw new Error(tr('{0}: the picture did not open', f.name)) }
  const k = Math.min(1, LARGEST / Math.max(map.width, map.height))
  if (k === 1 && f.size < 3e6 && /png|jpe?g|webp/.test(f.type)) return { title: f.name, data: await base64(f) }
  const c = Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(map.width * k)), height: Math.max(1, Math.round(map.height * k)) }), ctx = c.getContext('2d')!
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, c.width, c.height)
  ctx.drawImage(map, 0, 0, c.width, c.height)
  return { title: f.name, data: await base64(await new Promise<Blob>((ok, no) => c.toBlob(b => (b ? ok(b) : no(new Error(tr('{0}: the picture could not be compressed', f.name)))), 'image/jpeg', 0.9))) }
}

/** The sources that lie with the talk: files, pasted pictures, long texts and links, as many as the user likes. */
export class Attachments {
  readonly state: Store<{ all: CollectionCard; /** Requests on their way. */ waiting: number; note: string; open: boolean }> = new Store({ all: { id: null, sources: [], findings: [] } as CollectionCard, waiting: 0, note: '', open: false })
  /** Numbers that Claude has been told about. */
  private told: number[] = []
  private line: Promise<unknown> = Promise.resolve()
  private readonly changed: () => void

  constructor(kept: { id: string | null; told: number[] }, changed: () => void) {
    this.changed = changed
    this.told = kept.told
    if (kept.id) collection(kept.id).then(all => this.state.set({ all }), () => { this.told = [] })
  }
  get kept(): { id: string | null; told: number[] } { return { id: this.state.now.all.id, told: this.told } }
  /** Another talk, another collection. */
  clear(): void { this.told = []; this.state.set({ all: { id: null, sources: [], findings: [] }, open: false, note: '' }); this.changed() }
  toggle(): void { this.state.set({ open: !this.state.now.open }) }

  /** Takes addresses that were written by hand; false when there is none. */
  links(text: string): boolean {
    const u = linksIn(text)
    if (u.length) void this.send(u.map(url => ({ url }))); else this.state.set({ note: tr('Paste the whole link, with https://') })
    return u.length > 0
  }
  async files(all: readonly File[]): Promise<void> {
    if (!all.length) return
    const ready: Item[] = [], faults: string[] = []
    this.state.set({ open: true })
    for (const f of all) { if (!isSource(f)) { faults.push(tr('{0}: only pictures, .txt and .md work{1}', f.name, /\.pdf$/i.test(f.name) ? tr('. Attach a PDF page as a screenshot') : '')); continue } try { ready.push(await packed(f)) } catch (e) { faults.push((e as Error).message) } }
    // One by one: a dozen large pictures would not fit into one request.
    for (const i of ready) await this.send([i], faults)
    if (!ready.length) this.state.set({ note: faults.join('. ') })
  }
  /** A paste is a source when it is a picture or long. */
  paste(data: DataTransfer): boolean {
    const files = [...data.files].filter(isSource), text = data.getData('text/plain')
    if (files.length) { void this.files(files); return true }
    if (text.length <= LONG) return false
    void this.send([{ text: text.slice(0, 60_000), title: '' }])
    return true
  }
  send(items: Item[], faults: string[] = []): Promise<void> {
    this.state.set({ waiting: this.state.now.waiting + 1, open: true, note: tr('Reading…') })
    const mine = this.line.then(async () => {
      const { id } = this.state.now.all
      try {
        const r = await fetch('/api/sources', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...(id ? { collection: id } : {}), items }) }), b = await r.json() as CollectionCard & { faults: string[]; error?: string }
        if (!r.ok) throw new Error((b.error && fromServer(b.error)) ?? tr('The server did not accept the source.'))
        if (b.id) this.state.set({ all: b })
        faults.push(...b.faults.map(fromServer))
      } catch (e) { faults.push(e instanceof TypeError ? tr('The app server does not answer') : (e as Error).message) }
      this.state.set({ waiting: this.state.now.waiting - 1, note: faults.length ? tr('Not added. {0}', faults.join(' ')) : '' })
      this.changed()
    })
    this.line = mine
    return mine
  }
  async drop(n: number): Promise<void> {
    const r = await fetch('/api/sources', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ collection: this.state.now.all.id, remove: n }) }).catch(() => null)
    if (r?.ok) this.state.set({ all: await r.json() as CollectionCard })
    this.changed()
  }
  /** Links of the message join the sources; then tells Claude what lies here. Waits for what is still being read. */
  async about(text: string): Promise<string> {
    const known = new Set(this.state.now.all.sources.map(s => s.from)), links = linksIn(text).filter(u => !known.has(u) && new URL(u).host !== location.host)
    if (links.length) await this.send(links.map(url => ({ url }))); else await this.line
    const { all: { id, sources }, note } = this.state.now
    if (!id || !sources.length) return note ? tr('The source could not be read: {0}', note) : ''
    const fresh = sources.filter(s => !this.told.includes(s.n))
    this.told = sources.map(s => s.n)
    this.state.set({ open: false })
    this.changed()
    return `A collection of sources ${id} is attached to the talk, ${sources.length} in all: ${sources.map(s => `${s.n} (${s.kind === 'picture' ? 'picture' : 'text'} “${s.title}”)`).join(', ')}. ${fresh.length ? `New ones, not looked at yet: ${fresh.map(s => s.n).join(', ')}.` : 'No new ones.'}${note ? ` ${note}` : ''}`
  }
}
