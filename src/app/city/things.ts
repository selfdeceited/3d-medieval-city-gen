import type { Edits } from '../../core/edits.ts'
import { thing, type Thing, type ThingKind } from '../../core/things.ts'
import { Store } from '../ui/store.ts'

export interface ListSource {
  /** What stands at a place now. */
  of: (place: string) => Thing[]
  edits: () => Edits
  change: (e: Edits) => void
  /** Shows the selected thing in the city. */
  mark: (t: Thing | null, fly: boolean) => void
  /** Asks for a point on the map; `done` gets a thing standing there. */
  point: (kind: ThingKind, done: (t: Thing) => void) => void
}
const same = (a: Thing, b: Thing) => a.kind === b.kind && Math.abs(a.x - b.x) < 0.01 && Math.abs(a.y - b.y) < 0.01
const plain = ({ kind, x, y, turn, v, up }: Thing): Thing => ({ kind, x, y, turn, v, ...(up === undefined ? {} : { up }) })
/** Adds a thing to a place; `now` is what stands there while nothing was changed by hand. */
export const withThing = (edits: Edits, place: string, now: readonly Thing[], t: Thing): Edits => ({ ...edits, places: { ...edits.places, [place]: [...(edits.places[place] ?? now.map(plain)), t] } })

/** The things of one place. The first change keeps the whole list, so that settings no longer touch the place. */
export class ThingList {
  readonly state = new Store<{ place: string | null; items: readonly Thing[]; selected: Thing | null; /** The place was changed by hand. */ edited: boolean }>({ place: null, items: [], selected: null, edited: false })
  private readonly source: ListSource
  constructor(source: ListSource) { this.source = source }
  get selected(): Thing | null { return this.state.now.selected }

  show(place: string, selected = place === this.state.now.place ? this.selected : null): void {
    const { places } = this.source.edits(), items = places[place] ?? this.source.of(place).map(plain)
    this.state.set({ place, items, selected: selected && (items.find(t => same(t, selected)) ?? null), edited: place in places })
    this.source.mark(this.selected, false)
  }
  leave(): void { this.state.set({ place: null, items: [], selected: null, edited: false }) }

  /** Selects a thing of the shown place. */
  select(t: Thing | null, fly = false): void {
    const { place } = this.state.now
    if (place === null) return
    this.show(place, t)
    if (fly && this.selected) this.source.mark(this.selected, true)
  }
  put(kind: ThingKind): void {
    const { place } = this.state.now
    if (place !== null) this.source.point(kind, t => { if (this.state.now.place === place) this.save([...this.state.now.items, t], t) })
  }
  /** Changes the selected thing. */
  alter(change: (t: Thing) => Thing): void {
    const { selected, items } = this.state.now
    if (!selected) return
    const next = change(selected)
    this.save(items.map(t => (t === selected ? next : t)), next)
  }
  turn(by: number): void { this.alter(t => ({ ...t, turn: t.turn + by })) }
  move(): void {
    const { selected: t } = this.state.now
    if (t) this.source.point(t.kind, to => { this.select(t); this.alter(({ up: _, ...rest }) => ({ ...rest, x: to.x, y: to.y, ...(thing(t.kind).model?.sort === 'building' ? { turn: to.turn } : {}), ...(to.up === undefined ? {} : { up: to.up }) })) })
  }
  remove(): void { const { selected, items } = this.state.now; if (selected) this.save(items.filter(t => t !== selected), null) }
  clear(): void { this.save([], null) }
  /** Gives the place back to the settings. */
  restore(): void {
    const { place } = this.state.now
    if (place === null) return
    const e = this.source.edits(), { [place]: _, ...places } = e.places
    this.source.change({ ...e, places })
    this.show(place, null)
  }

  private save(items: Thing[], selected: Thing | null): void {
    const { place } = this.state.now
    if (place === null) return
    const e = this.source.edits()
    // Whoever is told about the change may ask for the selected thing.
    this.state.set({ selected })
    this.source.change({ ...e, places: { ...e.places, [place]: items } })
    this.show(place, selected)
  }
}
