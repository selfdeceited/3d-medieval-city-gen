import { modelUses, noEdits, type Edits } from '../../core/edits.ts'
import type { Model } from '../../core/models.ts'
import { learnModels, type OwnKind, type UsualKind } from '../../core/things.ts'
import { Store } from '../ui/store.ts'

export interface OwnHost {
  edits: () => Edits
  change: (e: Edits) => void
  /** Put one anywhere in the city. */
  put: (kind: OwnKind) => void
  /** How many stand in the city that is on the screen. */
  count: (id: string) => number
  /** Go to the next place where the model stands. */
  find: (id: string) => void
}
interface Shown {
  /** Everything that can be placed now. */
  all: readonly Model[]
  library: readonly Model[]
  counts: ReadonlyMap<string, number>
  edits: Edits
  /** Changes with every new list, so that the browser asks for the pictures again. */
  round: number
}

/** Things and buildings made by description: those of the library on this computer and those that came with the city. */
export class OwnModels {
  readonly state = new Store<Shown>({ all: [], library: [], counts: new Map(), edits: noEdits(), round: 0 })
  readonly host: OwnHost
  constructor(host: OwnHost) { this.host = host; void this.load() }
  get all(): readonly Model[] { return this.state.now.all }

  async load(): Promise<void> {
    // Without the server the models of the city are still there.
    try { const r = await fetch('/api/models'); if (r.ok) this.state.set({ library: ((await r.json()) as { models: Model[] }).models }) } catch { /* offline */ }
    this.state.set({ round: this.state.now.round + 1 })
    this.refresh()
  }
  /** Adds the models that the edits name and do not have yet. */
  supply(e: Edits): Edits {
    const missing = [...modelUses(e).keys()].flatMap(id => (Object.hasOwn(e.models ?? {}, id) ? [] : this.state.now.library.filter(m => m.id === id)))
    return missing.length ? { ...e, models: { ...e.models, ...Object.fromEntries(missing.map(m => [m.id, m])) } } : e
  }
  /** The city or its edits are other ones. A model of the city goes before its namesake in the library. */
  refresh(): void {
    const edits = this.host.edits(), own = edits.models ?? {}, all = [...Object.values(own), ...this.state.now.library.filter(m => !Object.hasOwn(own, m.id))].sort((a, b) => a.title.localeCompare(b.title, 'ru'))
    learnModels(Object.fromEntries(all.map(m => [m.id, m])))
    this.state.set({ all, edits })
    this.recount()
  }
  /** The city is built a little later than its edits are made. */
  recount(): void { this.state.set({ counts: new Map(this.all.map(m => [m.id, this.host.count(m.id)])) }) }

  /** Every thing of a usual kind becomes this model. */
  swap(kind: UsualKind, model: string): void { const e = this.host.edits(); this.host.change({ ...e, swaps: { ...e.swaps, [kind]: model } }) }
  unswap(kind: UsualKind): void { const e = this.host.edits(), { [kind]: _, ...swaps } = e.swaps ?? {}; this.host.change({ ...e, swaps }) }
  async keep(m: Model): Promise<void> { try { await fetch('/api/models', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(m) }) } finally { await this.load() } }
}
