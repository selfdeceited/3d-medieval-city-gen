import type { HouseFact } from '../../build/buildings/house.ts'
import { districtLook, edited, type DistrictEdit, type Edits, type HouseEdit } from '../../core/edits.ts'
import type { HallShape } from '../../core/halls.ts'
import type { StyleOptions } from '../../core/options.ts'
import type { Model } from '../../core/models.ts'
import type { CityInfo } from '../protocol.ts'
import { squareLooks, type SquareEdit, type SquareLook } from '../../core/paving.ts'
import { Store } from '../ui/store.ts'
import type { ThingList } from './things.ts'

export interface CardSource {
  info: () => CityInfo | null
  facts: () => ReadonlyMap<number, HouseFact>
  options: () => StyleOptions
  edits: () => Edits
  change: (e: Edits) => void
  closed: () => void
  things: ThingList
  /** Own models that can stand on a plot. */
  models: () => readonly Model[]
}
type Level = 'houses' | 'districts'
interface Shown {
  /** Building, district or things. */
  tab: 0 | 1 | 2
  /** Selected building. */
  id: number | null
  /** Selected place on the map; for a building the same building. */
  spot: string | null
  /** Selected big building of the plan. */
  hall: number | null
  /** Grows when the city has changed. */
  turn: number
}

/** What is selected in the city: a building with its district and its things, another place that has only things, or a big building of the plan. */
export class Card {
  readonly state = new Store<Shown>({ tab: 0, id: null, spot: null, hall: null, turn: 0 })
  readonly source: CardSource
  constructor(source: CardSource) { this.source = source }
  get id(): number | null { return this.state.now.id }
  get spot(): string | null { return this.state.now.spot }
  get hall(): number | null { return this.state.now.hall }

  open(id: number, things = false): void { this.state.set({ id, spot: `h${id}`, hall: null, ...(things ? { tab: 2 } : {}) }); this.refresh() }
  /** Card of a place without a building. */
  openPlace(spot: string): void { this.state.set({ id: null, spot, hall: null }); this.refresh() }
  openHall(hall: number): void { this.close(); this.state.set({ hall }); this.refresh() }
  close(): void {
    if (this.spot === null && this.hall === null) return
    this.state.set({ id: null, spot: null, hall: null })
    this.source.things.leave()
    this.source.closed()
  }
  /** The city, its edits or its settings are other ones. */
  refresh(): void {
    const { id, spot, hall, turn } = this.state.now, info = this.source.info()
    if ((hall !== null && !info?.halls[hall]) || (id !== null && info?.plots[id]?.gone)) { this.close(); return }
    if (spot !== null) this.source.things.show(spot)
    if (spot !== null || hall !== null) this.state.set({ turn: turn + 1 })
  }

  get district(): string { return String(this.id === null ? -1 : this.source.info()?.plots[this.id]?.district ?? -1) }
  get houseEdit(): HouseEdit { return this.source.edits().houses[String(this.id)] ?? {} }
  get districtEdit(): DistrictEdit { return this.source.edits().districts[this.district] ?? {} }
  /** The settings of the district as they are now, its own and those of the city. */
  get districtValues(): Record<string, unknown> {
    const o = this.source.options(), e = this.districtEdit, ward = e.ward ?? this.source.info()?.districts[Number(this.district)]?.ward ?? 'plain', look = districtLook(o, ward, e)
    return { ...look.buildings, ward, workshops: look.workshops, shops: look.shops, things: e.things ?? 1, fantasy: e.fantasy ?? o.fantasy.degree, roof: e.roof ?? '' }
  }

  set(level: Level, field: string, value: unknown): void {
    const e = this.source.edits()
    this.source.change(level === 'houses' ? { ...e, houses: edited(e.houses, String(this.id), field as keyof HouseEdit, value) } : { ...e, districts: edited(e.districts, this.district, field as keyof DistrictEdit, value) })
    this.refresh()
  }
  /** Takes back all that was changed on a level. */
  drop(level: Level): void {
    const e = this.source.edits(), { [level === 'houses' ? String(this.id) : this.district]: _, ...rest } = e[level]
    this.source.change({ ...e, [level]: rest })
    this.refresh()
  }
  /** Number of the selected square. */
  get square(): number | null { const m = /^s(\d+)$/.exec(this.spot ?? ''); return m ? Number(m[1]) : null }
  /** What was chosen for this square, and how it looks now. */
  get squareEdit(): SquareEdit { return this.source.edits().squares?.[this.square!] ?? {} }
  get squareLook(): SquareLook { return squareLooks(this.source.options(), this.square! + 1, this.source.info()?.grounds, this.source.edits().squares)[this.square!]! }
  /** Changes one field of the square; without a field all of it follows the city again. */
  pave(field?: keyof SquareEdit, value?: unknown): void {
    const { squares = {}, ...others } = this.source.edits(), id = String(this.square), { [id]: _, ...rest } = squares, next = field ? edited(squares, id, field, value) : rest
    this.source.change(Object.keys(next).length ? { ...others, squares: next } : others)
    this.refresh()
  }
  /** Another look of a big building; without one it returns to the plan. */
  reform(form?: HallShape['form']): void {
    const e = this.source.edits(), at = this.hall!, { [at]: _, ...rest } = e.halls ?? {}, { halls: _h, ...others } = e, halls = form && form !== this.source.info()!.halls[at]!.form ? { ...rest, [at]: form } : rest
    this.source.change(Object.keys(halls).length ? { ...others, halls } : others)
    this.refresh()
  }
}
