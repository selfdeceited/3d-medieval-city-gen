import { el } from './form.ts'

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
  if (!r.ok) throw new Error(b.error ?? 'Источники не открылись.')
  return b
}
const base64 = (b: Blob) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] ?? ''); r.onerror = () => no(new Error('файл не прочитался')); r.readAsDataURL(b) })
/** Pictures go to the server no larger than Claude can use. */
async function packed(f: File): Promise<Item> {
  if (!f.type.startsWith('image/')) return { title: f.name, text: (await f.text()).slice(0, 60_000) }
  let map: ImageBitmap
  try { map = await createImageBitmap(f) } catch { throw new Error(`${f.name}: картинка не открылась`) }
  const k = Math.min(1, LARGEST / Math.max(map.width, map.height))
  if (k === 1 && f.size < 3e6 && /png|jpe?g|webp/.test(f.type)) return { title: f.name, data: await base64(f) }
  const c = el('canvas', { width: Math.max(1, Math.round(map.width * k)), height: Math.max(1, Math.round(map.height * k)) }), ctx = c.getContext('2d')!
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, c.width, c.height)
  ctx.drawImage(map, 0, 0, c.width, c.height)
  return { title: f.name, data: await base64(await new Promise<Blob>((ok, no) => c.toBlob(b => (b ? ok(b) : no(new Error(`${f.name}: картинка не сжалась`))), 'image/jpeg', 0.9))) }
}

/** The sources that lie with the talk: files, pasted pictures, long texts and links, as many as the user likes. */
export class Attachments {
  readonly button = el('button', { type: 'button', id: 'attach', title: 'Источники: картинки, карты, тексты, ссылки', ariaLabel: 'Приложить источники' })
  readonly bar = el('div', { className: 'chat-sources', hidden: true })
  private readonly list = el('div', { className: 'source-list' })
  private readonly note = el('p', { className: 'note', role: 'status' })
  private readonly file = el('input', { type: 'file', multiple: true, accept: 'image/*,.txt,.md', hidden: true })
  private readonly link = el('input', { type: 'url', placeholder: 'https:// ссылка на статью или картинку', ariaLabel: 'Ссылка на источник' })
  private now: CollectionCard = { id: null, sources: [], findings: [] }
  /** Numbers that Claude has been told about. */
  private told: number[] = []
  private line: Promise<unknown> = Promise.resolve()
  private waiting = 0
  private readonly changed: () => void

  constructor(kept: { id: string | null; told: number[] }, changed: () => void) {
    this.changed = changed
    this.told = kept.told
    this.button.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M13.500 7.200l-5.700 5.700a3.300 3.300 0 0 1-4.700-4.700l6-6a2.200 2.200 0 0 1 3.100 3.100l-5.900 5.900a1.100 1.100 0 0 1-1.500-1.500l5.200-5.300"/></svg>'
    this.button.onclick = () => { this.bar.hidden = !this.bar.hidden; this.show() }
    this.file.onchange = () => { void this.files([...this.file.files ?? []]); this.file.value = '' }
    const add = el('button', { type: 'button', onclick: () => { const u = linksIn(this.link.value); if (!u.length) { this.say('Вставьте ссылку целиком, с https://'); return } this.link.value = ''; void this.send(u.map(url => ({ url }))) } }, 'Добавить ссылку')
    this.link.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); add.click() } }
    this.bar.append(this.list, el('div', { className: 'source-add' }, el('button', { type: 'button', onclick: () => this.file.click() }, 'Выбрать файлы'), this.link, add, this.file), this.note)
    if (kept.id) collection(kept.id).then(c => { this.now = c; this.show() }, () => { this.told = [] })
    this.show()
  }
  get kept(): { id: string | null; told: number[] } { return { id: this.now.id, told: this.told } }
  /** Another talk, another collection. */
  clear(): void { this.now = { id: null, sources: [], findings: [] }; this.told = []; this.bar.hidden = true; this.say(''); this.show(); this.changed() }

  private say(text: string): void { this.note.textContent = text; this.note.hidden = !text }
  async files(all: readonly File[]): Promise<void> {
    if (!all.length) return
    const ready: Item[] = [], faults: string[] = []
    this.bar.hidden = false
    for (const f of all) { if (!isSource(f)) { faults.push(`${f.name}: подходят картинки, .txt и .md${/\.pdf$/i.test(f.name) ? '. Страницу PDF приложите снимком экрана' : ''}`); continue } try { ready.push(await packed(f)) } catch (e) { faults.push((e as Error).message) } }
    // One by one: a dozen large pictures would not fit into one request.
    for (const i of ready) await this.send([i], faults)
    if (!ready.length) this.say(faults.join('. '))
  }
  /** A paste is a source when it is a picture or long. */
  paste(e: ClipboardEvent): boolean {
    const files = [...e.clipboardData?.files ?? []].filter(isSource), text = e.clipboardData?.getData('text/plain') ?? ''
    if (files.length) { void this.files(files); return true }
    if (text.length <= LONG) return false
    void this.send([{ text: text.slice(0, 60_000), title: '' }])
    return true
  }
  send(items: Item[], faults: string[] = []): Promise<void> {
    this.waiting++
    this.bar.hidden = false
    this.say('Читаю…')
    this.show()
    const mine = this.line.then(async () => {
      try {
        const r = await fetch('/api/sources', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...(this.now.id ? { collection: this.now.id } : {}), items }) }), b = await r.json() as CollectionCard & { faults: string[]; error?: string }
        if (!r.ok) throw new Error(b.error ?? 'Сервер не принял источник.')
        if (b.id) this.now = b
        faults.push(...b.faults)
      } catch (e) { faults.push(e instanceof TypeError ? 'Сервер приложения не отвечает' : (e as Error).message) }
      this.waiting--
      this.say(faults.length ? `Не добавлено. ${faults.join(' ')}` : '')
      this.show()
      this.changed()
    })
    this.line = mine
    return mine
  }
  private async drop(n: number): Promise<void> {
    const r = await fetch('/api/sources', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ collection: this.now.id, remove: n }) }).catch(() => null)
    if (r?.ok) this.now = await r.json() as CollectionCard
    this.show()
    this.changed()
  }
  private show(): void {
    const { id, sources } = this.now
    this.button.dataset.count = sources.length ? String(sources.length) : ''
    this.button.setAttribute('aria-expanded', String(!this.bar.hidden))
    this.list.replaceChildren(...sources.map(s => el('div', { className: 'source', title: s.from ?? s.text ?? s.title }, s.kind === 'picture' ? el('img', { src: pictureUrl(id!, s.n), alt: '', loading: 'lazy' }) : el('span', { className: 'words' }, s.text ?? ''), el('span', {}, `${s.n}. ${s.title}`), el('button', { type: 'button', ariaLabel: `Убрать источник ${s.n}`, onclick: () => void this.drop(s.n) }, '×'))), ...(this.waiting ? [el('div', { className: 'source wait' }, 'Читаю…')] : sources.length ? [] : [el('p', { className: 'note' }, 'Приложите сразу несколько источников: карты, рисунки, описания, статьи. Их можно перетащить на страницу или вставить из буфера.')]))
  }
  /** Links of the message join the sources; then tells Claude what lies here. Waits for what is still being read. */
  async about(text: string): Promise<string> {
    const known = new Set(this.now.sources.map(s => s.from)), links = linksIn(text).filter(u => !known.has(u) && new URL(u).host !== location.host)
    if (links.length) await this.send(links.map(url => ({ url }))); else await this.line
    const { id, sources } = this.now
    if (!id || !sources.length) return this.note.textContent ? `Источник прочитать не удалось: ${this.note.textContent}` : ''
    const fresh = sources.filter(s => !this.told.includes(s.n))
    this.told = sources.map(s => s.n)
    this.bar.hidden = true
    this.show()
    this.changed()
    return `К разговору приложена подборка источников ${id}, всего ${sources.length}: ${sources.map(s => `${s.n} (${s.kind === 'picture' ? 'картинка' : 'текст'} «${s.title}»)`).join(', ')}. ${fresh.length ? `Новые, ещё не просмотренные: ${fresh.map(s => s.n).join(', ')}.` : 'Новых нет.'}${this.note.textContent ? ` ${this.note.textContent}` : ''}`
  }
}

const SURE = { source: '', guess: 'догадка', conflict: 'источники спорят' }
/** What a town was made from, for the plan page. */
export async function originPanel(id: string, idea?: string): Promise<HTMLElement> {
  const c = await collection(id)
  return el('details', { className: 'origin', open: true }, el('summary', {}, 'Откуда что взято'), ...(idea ? [el('p', {}, `В этой версии: ${idea}`)] : []),
    el('ul', {}, ...c.findings.map(f => el('li', { className: `from-${f.sure}` }, el('b', {}, `${f.topic}. `), f.text, el('small', {}, f.from.length ? `${SURE[f.sure] || 'источник'}: ${f.from.join(', ')}` : SURE[f.sure])))),
    el('div', { className: 'source-list' }, ...c.sources.map(s => { const inside = [s.kind === 'picture' ? el('img', { src: pictureUrl(id, s.n), alt: '', loading: 'lazy' }) : el('span', { className: 'words' }, s.text ?? ''), el('span', {}, `${s.n}. ${s.title}`)], to = s.from && /^https?:/.test(s.from) ? s.from : s.kind === 'picture' ? pictureUrl(id, s.n) : null; return to ? el('a', { className: 'source', href: to, target: '_blank', rel: 'noreferrer', title: s.title }, ...inside) : el('div', { className: 'source', title: s.text ?? s.title }, ...inside) })))
}
