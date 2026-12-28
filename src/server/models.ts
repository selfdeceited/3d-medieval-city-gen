import { randomInt } from 'node:crypto'
import { mkdir, readdir, readFile, rename, unlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { isModelId, ModelError, readModel, type Model } from '../core/models.ts'

interface Kept { model: Model; /** Earlier versions, the last one first to come back. */ past: Model[] }
const STEPS = 20, MOST = 500

/** The library of own models: a folder with one file each, shared by all towns. */
export class Models {
  private readonly folder: string
  private line: Promise<unknown> = Promise.resolve()
  constructor(folder: string) { this.folder = folder }

  private file(id: string): string {
    if (!isModelId(id)) throw new ModelError(`The model id “${String(id).slice(0, 40)}” does not fit. It looks like windmill-k3f9.`)
    return join(this.folder, `${id}.json`)
  }
  async ids(): Promise<string[]> { return (await readdir(this.folder).catch(() => [] as string[])).flatMap(f => (f.endsWith('.json') && isModelId(f.slice(0, -5)) ? [f.slice(0, -5)] : [])).sort() }

  private async read(id: string): Promise<Kept> {
    const text = await readFile(this.file(id), 'utf8').catch(() => { throw new ModelError(`There is no model ${id} in the library. list_models gives the list.`) })
    try { const k = JSON.parse(text) as Kept; return { model: readModel(k.model), past: Array.isArray(k.past) ? k.past.map(readModel) : [] } } catch { throw new ModelError(`The file of the model ${id} is damaged.`) }
  }
  async get(id: string): Promise<Model> { return (await this.read(id)).model }
  async all(): Promise<Model[]> { return (await Promise.all((await this.ids()).map(id => this.get(id).catch(() => null)))).filter(m => m !== null) }

  private async write(k: Kept): Promise<Model> {
    const file = this.file(k.model.id), part = `${file}.${process.pid}.part`
    await mkdir(this.folder, { recursive: true })
    await writeFile(part, JSON.stringify(k))
    await rename(part, file)
    return k.model
  }
  private turn<T>(work: () => Promise<T>): Promise<T> { const mine = this.line.then(work, work); this.line = mine.catch(() => {}); return mine }

  /** `name` is a latin word for the number; the rest of it is random, so that models from two computers never share one. */
  add(name: string, raw: object): Promise<Model> {
    return this.turn(async () => {
      if ((await this.ids()).length >= MOST) throw new ModelError(`There are ${MOST} models already. Remove those you do not need.`)
      const word = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30).replace(/-+$/, '') || 'model', tail = Array.from({ length: 4 }, () => 'abcdefghjkmnpqrstuvwxyz23456789'[randomInt(31)]).join('')
      return this.write({ model: readModel({ ...raw, id: `${word}-${tail}` }), past: [] })
    })
  }
  /** Keeps a model that came with a city under its own number. One that is here already stays as it is. */
  keep(raw: unknown): Promise<Model> { return this.turn(async () => { const m = readModel(raw); return (await this.ids()).includes(m.id) ? this.get(m.id) : this.write({ model: m, past: [] }) }) }
  change(id: string, make: (m: Model) => unknown): Promise<Model> {
    return this.turn(async () => { const { model, past } = await this.read(id), next = readModel({ ...(make(model) as object), id }); return this.write({ model: next, past: [...past, model].slice(-STEPS) }) })
  }
  undo(id: string): Promise<Model> {
    return this.turn(async () => { const { past } = await this.read(id), model = past.at(-1); if (!model) throw new ModelError(`The model ${id} has no former versions.`); return this.write({ model, past: past.slice(0, -1) }) })
  }
  remove(id: string): Promise<Model> { return this.turn(async () => { const m = await this.get(id); await unlink(this.file(id)); return m }) }
}
