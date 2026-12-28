import { tr } from '../core/lang.ts'
import { mkdir, readdir, readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fetchPublic, readPage } from './fetching.ts'

export class SourceError extends Error {}
/** How a picture lies on the map: the point of it, in shares of its width and height, that is the middle of the town, its width in metres, and where its north points, in degrees clockwise from up. */
export interface Fit { middle: [number, number]; across: number; north: number }
export interface Source { n: number; kind: 'text' | 'picture'; title: string; /** Where it was read. */ from?: string; text?: string; file?: string; size?: [number, number]; fit?: Fit }
export const SURE = ['source', 'guess', 'conflict'] as const
export interface Finding { topic: string; text: string; from: number[]; sure: (typeof SURE)[number] }
/** Everything that was given for one town. Numbers of sources never change. */
export interface Collection { id: string; title: string; next: number; sources: Source[]; findings: Finding[] }
export type Given = { kind: 'text'; title?: string; text: string; from?: string } | { kind: 'picture'; title?: string; data: Buffer; from?: string } | { kind: 'link'; url: string }

const MOST = 24, LETTERS = 60_000
/** What a picture is by its own bytes, whatever its name says. */
export function pictureOf(b: Buffer): { type: string; ext: string; size: [number, number] } | null {
  if (b.length < 30) return null
  if (b.readUInt32BE(0) === 0x89504e47) return { type: 'image/png', ext: 'png', size: [b.readUInt32BE(16), b.readUInt32BE(20)] }
  if (b.toString('latin1', 0, 4) === 'GIF8') return { type: 'image/gif', ext: 'gif', size: [b.readUInt16LE(6), b.readUInt16LE(8)] }
  if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') {
    const k = b.toString('latin1', 12, 16), webp = (w: number, h: number) => ({ type: 'image/webp', ext: 'webp', size: [w, h] as [number, number] })
    if (k === 'VP8X') return webp(b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1)
    if (k === 'VP8 ') return webp(b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff)
    if (k === 'VP8L') { const v = b.readUInt32LE(21); return webp((v & 0x3fff) + 1, ((v >>> 14) & 0x3fff) + 1) }
    return null
  }
  if (b.readUInt16BE(0) !== 0xffd8) return null
  for (let i = 2; i + 9 < b.length;) {
    if (b[i] !== 0xff) return null
    const m = b[i + 1]!
    if (m === 0xff) { i++; continue }
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { type: 'image/jpeg', ext: 'jpg', size: [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)] }
    i += 2 + b.readUInt16BE(i + 2)
  }
  return null
}
const TYPES: Record<string, string> = { png: 'image/png', gif: 'image/gif', webp: 'image/webp', jpg: 'image/jpeg' }
const nameOf = (url: string): string => { const u = new URL(url), last = u.pathname.split('/').at(-1)!; try { return decodeURIComponent(last).replaceAll('_', ' ') || u.hostname } catch { return last } }
const short = (t: string, most: number) => t.replace(/\s+/g, ' ').trim().slice(0, most)

/** Collections of sources, a folder for each with `case.json` and the pictures. */
export class Sources {
  private readonly folder: string
  private readonly get: typeof fetchPublic
  private line: Promise<unknown> = Promise.resolve()
  constructor(folder: string, get = fetchPublic) { this.folder = folder; this.get = get }

  private home(id: string): string {
    if (!/^s[1-9]\d{0,5}$/.test(id)) throw new SourceError(`The collection id “${id.slice(0, 40)}” does not fit. It looks like s3.`)
    return join(this.folder, id)
  }
  async ids(): Promise<string[]> { return (await readdir(this.folder).catch(() => [] as string[])).filter(f => /^s[1-9]\d{0,5}$/.test(f)).sort((a, b) => Number(a.slice(1)) - Number(b.slice(1))) }
  async read(id: string): Promise<Collection> {
    const text = await readFile(join(this.home(id), 'case.json'), 'utf8').catch(() => { throw new SourceError(tr('The collection {0} was not found.', id)) })
    try { return { ...(JSON.parse(text) as Collection), id } } catch { throw new SourceError(`The file of the collection ${id} is damaged.`) }
  }
  private async write(c: Collection): Promise<Collection> {
    const file = join(this.home(c.id), 'case.json'), part = `${file}.${process.pid}.part`
    await writeFile(part, JSON.stringify(c))
    await rename(part, file)
    return c
  }
  private turn<T>(work: () => Promise<T>): Promise<T> { const mine = this.line.then(work, work); this.line = mine.catch(() => {}); return mine }
  change(id: string, make: (c: Collection) => Collection): Promise<Collection> { return this.turn(async () => this.write(make(await this.read(id)))) }

  /** What the given things turn into. A page of the web may bring a picture along. */
  private async unpack(g: Given): Promise<Exclude<Given, { kind: 'link' }>[]> {
    if (g.kind !== 'link') return [g]
    const r = await this.get(g.url), name = nameOf(r.url)
    if (pictureOf(r.body)) return [{ kind: 'picture', title: name, data: r.body, from: r.url }]
    if (!/^text\/(html|plain|markdown)$|xhtml/.test(r.type)) throw new SourceError(tr('The link leads to {0}. Attach the page you need as a picture.', r.type === 'application/pdf' ? 'PDF' : tr('neither text nor a picture')))
    let words: string
    try { words = new TextDecoder(r.charset).decode(r.body) } catch { words = r.body.toString('utf8') }
    if (r.type.startsWith('text/') && r.type !== 'text/html') return [{ kind: 'text', title: name, text: words, from: r.url }]
    const page = readPage(words, r.url), all: Exclude<Given, { kind: 'link' }>[] = []
    if (page.text.length > 80) all.push({ kind: 'text', title: page.title || name, text: page.text, from: r.url })
    if (page.picture) try { const p = await this.get(page.picture); if (pictureOf(p.body)) all.push({ kind: 'picture', title: tr('Picture: {0}', page.title || name), data: p.body, from: p.url }) } catch { /* the words are enough */ }
    if (!all.length) throw new SourceError(tr('The page has neither text nor a picture: it seems to be built by a script. Attach a screenshot.'))
    return all
  }

  /** Adds what can be read and says what cannot. Without a number a new collection begins. */
  async add(id: string | null, title: string, given: readonly Given[]): Promise<{ collection: Collection | null; added: number[]; faults: string[] }> {
    const faults: string[] = [], fine: Exclude<Given, { kind: 'link' }>[] = []
    for (const r of await Promise.all(given.map(g => this.unpack(g).catch((e: unknown) => { faults.push(`${g.kind === 'link' ? g.url.slice(0, 120) : g.title ?? tr('File')}: ${(e as Error).message}`); return [] })))) fine.push(...r)
    const ready = fine.flatMap((g): { source: Omit<Source, 'n' | 'file'>; data?: Buffer; ext?: string }[] => {
      const from = g.from ? { from: g.from } : {}, title = short(g.title ?? '', 120)
      if (g.kind === 'text') {
        const text = g.text.replaceAll('\0', '').trim().slice(0, LETTERS)
        if (!text) { faults.push(tr('{0}: empty.', title || tr('Text'))); return [] }
        return [{ source: { kind: 'text', title: title || short(text, 50), ...from, text } }]
      }
      const p = pictureOf(g.data)
      if (!p || p.size[0] < 16 || p.size[1] < 16 || p.size[0] * p.size[1] > 80e6) { faults.push(`${title || tr('File')}: ${p ? tr('the size of the picture does not fit') : tr('this is not PNG, JPEG, WebP or GIF')}.`); return [] }
      return [{ source: { kind: 'picture', title: title || tr('Picture'), ...from, size: p.size }, data: g.data, ext: p.ext }]
    })
    return this.turn(async () => {
      if (!ready.length) return { collection: id ? await this.read(id) : null, added: [], faults }
      let c: Collection
      if (id) c = await this.read(id); else {
        await mkdir(this.folder, { recursive: true })
        for (let k = 1 + Number((await this.ids()).at(-1)?.slice(1) ?? 0); ; k++) try { await mkdir(this.home(`s${k}`)); c = { id: `s${k}`, title: short(title, 80) || tr('Collection {0}', k), next: 1, sources: [], findings: [] }; break } catch (e) { if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e }
      }
      const added: number[] = []
      for (const r of ready) {
        if (c.sources.length >= MOST) { faults.push(tr('The collection already has {0} sources, the others were not added.', MOST)); break }
        const n = c.next, file = r.data ? `${n}.${r.ext}` : null
        if (file) await writeFile(join(this.home(c.id), file), r.data!)
        c = { ...c, next: n + 1, sources: [...c.sources, { n, ...r.source, ...(file ? { file } : {}) }] }
        added.push(n)
      }
      return { collection: await this.write(c), added, faults }
    })
  }
  /** Takes a source out; its picture stays in the folder. */
  remove(id: string, n: number): Promise<Collection> { return this.change(id, c => ({ ...c, sources: c.sources.filter(s => s.n !== n) })) }

  source(c: Collection, n: number): Source { const s = c.sources.find(o => o.n === n); if (!s) throw new SourceError(`There is no source ${n} in the collection ${c.id}. There are: ${c.sources.map(o => o.n).join(', ')}.`); return s }
  async picture(c: Collection, n: number): Promise<{ source: Source; type: string; data: Buffer }> {
    const s = this.source(c, n), ext = /^\d+\.(png|gif|webp|jpg)$/.exec(s.file ?? '')?.[1]
    if (!ext) throw new SourceError(`Source ${n} is not a picture.`)
    return { source: s, type: TYPES[ext]!, data: await readFile(join(this.home(c.id), s.file!)).catch(() => { throw new SourceError(`The file of source ${n} is missing.`) }) }
  }
}
