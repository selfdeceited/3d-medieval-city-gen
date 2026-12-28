import { mkdir, readdir, readFile, rename, unlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { TownLook } from '../core/look.ts'
import { readBrief, type Brief } from '../plan/brief.ts'

/** What a town made from sources remembers beside its plan. */
export interface Origin { /** Number of the collection. */ sources?: string; /** What this version assumes where the sources leave a choice. */ idea?: string; look?: TownLook }
/** A town made through MCP. */
export interface Town extends Origin {
  id: string
  name: string
  /** The conditions it was made from. Another town can start from them. */
  wish: Brief
  brief: Brief
  /** Earlier briefs, the last one first to come back. */
  past: { brief: Brief; note: string }[]
}
export class TownError extends Error {}
const STEPS = 40, MOST = 500

/** Towns in a folder, one file each. Every question reads the disk, so two running servers see the same towns. */
export class Towns {
  private readonly folder: string
  private line: Promise<unknown> = Promise.resolve()
  constructor(folder: string) { this.folder = folder }

  private file(id: string): string {
    if (!/^t[1-9]\d{0,5}$/.test(id)) throw new TownError(`The town id “${id.slice(0, 40)}” does not fit. It looks like t12.`)
    return join(this.folder, `${id}.json`)
  }

  async ids(): Promise<string[]> {
    const files = await readdir(this.folder).catch(() => [] as string[])
    return files.flatMap(f => /^(t[1-9]\d{0,5})\.json$/.exec(f)?.[1] ?? []).sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)))
  }

  async get(id: string): Promise<Town> {
    const text = await readFile(this.file(id), 'utf8').catch(() => { throw new TownError(`There is no town ${id}. list_towns gives the list.`) })
    try {
      const t = JSON.parse(text) as Town
      return { id, name: String(t.name).slice(0, 80), wish: readBrief(t.wish), brief: readBrief(t.brief), past: t.past.map(o => ({ brief: readBrief(o.brief), note: String(o.note) })), ...(typeof t.sources === 'string' ? { sources: t.sources } : {}), ...(typeof t.idea === 'string' ? { idea: t.idea } : {}), ...(typeof t.look === 'object' && t.look ? { look: t.look } : {}) }
    } catch { throw new TownError(`The file of the town ${id} is damaged.`) }
  }

  private async write(t: Town): Promise<Town> {
    const file = this.file(t.id), part = `${file}.${process.pid}.part`
    await writeFile(part, JSON.stringify(t))
    await rename(part, file)
    return t
  }

  /** One change after another: two of them at once must not lose each other. */
  private turn<T>(work: () => Promise<T>): Promise<T> {
    const mine = this.line.then(work, work)
    this.line = mine.catch(() => {})
    return mine
  }

  add(name: string, brief: Brief, origin: Origin = {}): Promise<Town> {
    return this.turn(async () => {
      await mkdir(this.folder, { recursive: true })
      const ids = await this.ids()
      if (ids.length >= MOST) throw new TownError(`There are ${MOST} towns already. Remove those you do not need with remove_town.`)
      for (let n = 1 + Number(ids.at(-1)?.slice(1) ?? 0); ; n++) {
        const t: Town = { id: `t${n}`, name, wish: brief, brief, past: [], ...origin }
        // Another server may have taken the number.
        try { await writeFile(this.file(t.id), JSON.stringify(t), { flag: 'wx' }); return t } catch (e) { if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e }
      }
    })
  }

  /** `make` gets the town as it is now and gives its new brief. */
  change(id: string, note: string, make: (t: Town) => Promise<Brief>): Promise<Town> {
    return this.turn(async () => { const t = await this.get(id), brief = await make(t); return JSON.stringify(brief) === JSON.stringify(t.brief) ? t : this.write({ ...t, brief, past: [...t.past, { brief: t.brief, note }].slice(-STEPS) }) })
  }

  /** Changes what stands beside the plan; it has no history. */
  tell(id: string, origin: Origin): Promise<Town> { return this.turn(async () => this.write({ ...(await this.get(id)), ...origin })) }

  rename(id: string, name: string): Promise<Town> { return this.turn(async () => this.write({ ...(await this.get(id)), name })) }

  /** Takes changes back; tells which. */
  undo(id: string, steps: number): Promise<{ town: Town; undone: string[] }> {
    return this.turn(async () => {
      const t = await this.get(id)
      if (!t.past.length) throw new TownError(`The town ${id} has no edits, there is nothing to undo.`)
      const undone = t.past.slice(-steps)
      return { town: await this.write({ ...t, brief: undone[0]!.brief, past: t.past.slice(0, -steps) }), undone: undone.map(o => o.note).reverse() }
    })
  }

  remove(id: string): Promise<Town> { return this.turn(async () => { const t = await this.get(id); await unlink(this.file(id)); return t }) }
}
