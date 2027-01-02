import type { HouseFact } from '../../build/buildings/house.ts'
import { districtLook, edited, type DistrictEdit, type Edits, type HouseEdit } from '../../core/edits.ts'
import type { HallShape } from '../../core/halls.ts'
import type { StyleOptions } from '../../core/options.ts'
import type { Model } from '../../core/models.ts'
import type { CityInfo } from '../protocol.ts'
import { squareLooks, wayLook, type SquareEdit, type SquareLook, type WayEdit, type WayPart } from '../../core/paving.ts'
import { bridgeKinds, type BridgeKind } from '../../core/bridges.ts'
import { felling } from '../../core/felling.ts'
import { lineDistance, type Pt } from '../../core/geom.ts'
import type { TreeKind } from '../../build/result.ts'
import { wayOf, type Net } from '../../core/ways.ts'
import { Store } from '../ui/store.ts'
import type { ThingList } from './things.ts'

export interface CardSource {
  info: () => CityInfo | null
  facts: () => ReadonlyMap<number, HouseFact>
  options: () => StyleOptions
  edits: () => Edits
  change: (e: Edits) => void
  closed: () => void
  /** What grows or grew at a place. */
  tree: (at: Pt) => Growth | null
  /** Half the width of a main road now. */
  halfRoad: () => number
  things: ThingList
  /** Own models that can stand on a plot. */
  models: () => readonly Model[]
}
/** A tree of the city as it is now. */
export interface Growth { kind: TreeKind; at: Pt; /** Metres. */ tall: number; gone: boolean }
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
  /** Selected road or street, by its key. */
  way: string | null
  /** Selected bridge, by its number. */
  bridge: number | null
  /** Selected tree, by its place. */
  tree: Pt | null
  /** Grows when the city has changed. */
  turn: number
}

/** What is selected in the city: a building with its district and its things, another place that has only things, or a big building of the plan. */
export class Card {
  readonly state = new Store<Shown>({ tab: 0, id: null, spot: null, hall: null, way: null, bridge: null, tree: null, turn: 0 })
  readonly source: CardSource
  constructor(source: CardSource) { this.source = source }
  get id(): number | null { return this.state.now.id }
  get spot(): string | null { return this.state.now.spot }
  get hall(): number | null { return this.state.now.hall }
  get way(): string | null { return this.state.now.way }
  get bridge(): number | null { return this.state.now.bridge }
  get tree(): Pt | null { return this.state.now.tree }

  open(id: number, things = false): void { this.state.set({ id, spot: `h${id}`, hall: null, way: null, bridge: null, tree: null, ...(things ? { tab: 2 } : {}) }); this.refresh() }
  /** Card of a place without a building. */
  openPlace(spot: string): void { this.state.set({ id: null, spot, hall: null, way: null, bridge: null, tree: null }); this.refresh() }
  openHall(hall: number): void { this.close(); this.state.set({ hall }); this.refresh() }
  openWay(way: string): void { this.close(); this.state.set({ way }); this.refresh() }
  openBridge(bridge: number): void { this.close(); this.state.set({ bridge }); this.refresh() }
  openTree(tree: Pt): void { this.close(); this.state.set({ tree }); this.refresh() }
  close(): void {
    if (this.spot === null && this.hall === null && this.way === null && this.bridge === null && this.tree === null) return
    this.state.set({ id: null, spot: null, hall: null, way: null, bridge: null, tree: null })
    this.source.things.leave()
    this.source.closed()
  }
  /** The city, its edits or its settings are other ones. */
  refresh(): void {
    const { id, spot, hall, way, bridge, tree, turn } = this.state.now, info = this.source.info()
    if ((hall !== null && !info?.halls[hall]) || (way !== null && !this.road) || (bridge !== null && !info?.bridges[bridge]) || (tree !== null && !this.source.tree(tree)) || (id !== null && info?.plots[id]?.gone)) { this.close(); return }
    if (spot !== null) this.source.things.show(spot)
    if (spot !== null || hall !== null || way !== null || bridge !== null || tree !== null) this.state.set({ turn: turn + 1 })
  }

  get district(): string { return String(this.id === null ? -1 : this.source.info()?.plots[this.id]?.district ?? -1) }
  get houseEdit(): HouseEdit { return this.source.edits().houses[String(this.id)] ?? {} }
  get districtEdit(): DistrictEdit { return this.source.edits().districts[this.district] ?? {} }
  /** The settings of the district as they are now, its own and those of the city. */
  get districtValues(): Record<string, unknown> {
    const o = this.source.options(), e = this.districtEdit, ward = e.ward ?? this.source.info()?.districts[Number(this.district)]?.ward ?? 'plain', look = districtLook(o, ward, e)
    return { ...look.buildings, ward, workshops: look.workshops, shops: look.shops, things: e.things ?? 1, fantasy: e.fantasy ?? o.fantasy.degree, ruins: e.ruins ?? o.ruins.houses, ruin: e.ruin ?? o.ruins.kind, roof: e.roof ?? '' }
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
  /** The selected road or street with its place in the city. */
  get road(): (NonNullable<ReturnType<typeof wayOf>> & { part: WayPart; /** Its name, where it has one. */ name?: string }) | null {
    const info = this.source.info(), w = info && this.way !== null ? wayOf(this.way, this.net!) : null
    if (!w) return null
    const middle = w.pts[w.pts.length >> 1]!, name = info!.streets.find(s => lineDistance(middle, s.pts) < 1)?.name
    return { ...w, part: w.n >= info!.land.main ? 'street' : info!.country[w.n] ? 'country' : 'main', ...(name ? { name } : {}) }
  }
  /** All roads and streets as they are now. */
  get net(): Net | null { const land = this.source.info()?.land; return land ? { ...land, own: this.source.edits().streets?.ways ?? [], half: this.source.halfRoad() } : null }
  get wayEdit(): WayEdit { return this.source.edits().ways?.[this.way!] ?? {} }
  get wayLook(): Required<WayEdit> { const { n, part } = this.road!; return wayLook(this.source.options().roads, part, this.source.info()!.surfaces?.[n], this.wayEdit) }
  /** Changes one field of the road; without a field all of it follows the city again. */
  surface(field?: keyof WayEdit, value?: unknown): void {
    const { ways = {}, ...others } = this.source.edits(), id = this.way!, { [id]: _, ...rest } = ways, next = field ? edited(ways, id, field, value) : rest
    this.source.change(Object.keys(next).length ? { ...others, ways: next } : others)
    this.refresh()
  }
  /** What the selected bridge is now. */
  get span(): BridgeKind { const info = this.source.info()!; return bridgeKinds({ bridges: info.bridges.map(b => ({ ...b, path: b.pts })), centre: info.centre }, this.source.options(), this.source.edits().bridges)[this.bridge!]! }
  get ownSpan(): boolean { return this.source.edits().bridges?.[this.bridge!] !== undefined }
  /** Another kind of this bridge; without one it follows the city again. */
  rebridge(kind?: BridgeKind): void {
    const { bridges = {}, ...others } = this.source.edits(), { [this.bridge!]: _, ...rest } = bridges, next = kind ? { ...rest, [this.bridge!]: kind } : rest
    this.source.change(Object.keys(next).length ? { ...others, bridges: next } : others)
    this.refresh()
  }
  /** Removes the selected tree or brings it back. */
  fell(gone: boolean): void { if (this.tree) this.regrow(felling(this.source.edits().felled, [this.tree], gone)) }
  /** All removed trees come back. */
  replant(): void { this.regrow([]) }
  private regrow(felled: Pt[]): void {
    const { felled: _, ...others } = this.source.edits()
    this.source.change(felled.length ? { ...others, felled } : others)
    this.refresh()
  }
  /** Another look of a big building; without one it returns to the plan. */
  reform(form?: HallShape['form']): void {
    const e = this.source.edits(), at = this.hall!, { [at]: _, ...rest } = e.halls ?? {}, { halls: _h, ...others } = e, halls = form && form !== this.source.info()!.halls[at]!.form ? { ...rest, [at]: form } : rest
    this.source.change(Object.keys(halls).length ? { ...others, halls } : others)
    this.refresh()
  }
}
