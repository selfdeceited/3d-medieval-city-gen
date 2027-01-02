import { tr } from '../../core/lang.ts'
import type { Edits } from '../../core/edits.ts'
import { centroid, dist, pointInRing, type Pt } from '../../core/geom.ts'
import { standing, walledIn } from '../../core/relay.ts'
import type { StyleOptions } from '../../core/options.ts'
import type { Restyle } from '../../core/restyle.ts'
import { allUnits, dropNode, fewerTowers, lengthOf, linedOf, turnLeg, turnTower, unitAt, unitNow, type Lined, type Unit, type WallEdit, type Walls } from '../../core/walling.ts'
import { lookAt, nearestTower, placed, settle, towerName, type LandHow, type Tower, type TowerLook } from '../../core/site.ts'
import type { CityInfo } from '../protocol.ts'
import type { CityScene } from '../scene.ts'
import { count, many } from '../../core/lang.ts'
import { Store } from '../ui/store.ts'
import { Nodes } from './nodes.ts'

export interface HandHost {
  scene: CityScene
  info: () => CityInfo | null
  edits: () => Edits
  walls: () => StyleOptions['walls']
  fences: () => StyleOptions['fences']
  /** Makes a change by the common rules and tells what was done; throws with a reason. */
  act: (c: Restyle) => string[]
  put: (e: Edits) => void
  /** Ends whatever else waits for a click. */
  started: () => void
  /** The glow goes back to what is selected. */
  rest: () => void
}
type Mode = { do: 'move'; id: number; /** Turned by hand, degrees. */ turn: number | undefined } | { do: 'land' } | { do: 'tower'; tower: Tower; gone: boolean } | { do: 'house'; id: number; gone: boolean } | { do: 'done' }
  /** A wall or a fence with the corner or the stretch that is in hand. */
  | { do: 'wall'; key: string; node: number | null; leg: number | null }
  | { do: 'draw'; sort: 'wall' | 'fence'; line: Pt[] }
const circle = ([x, y]: Pt, r: number): Pt[] => Array.from({ length: 28 }, (_, i): Pt => [x + Math.cos((i * Math.PI) / 14) * r, y + Math.sin((i * Math.PI) / 14) * r])
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** The battlements stand out this far from a tower. */
const CROWN = 1.4
interface Shown {
  mode: Mode | null
  text: string
  /** What is done to the land, in which radius and by how many metres. */
  how: LandHow
  size: number
  lift: number
  /** The edits that are shown. */
  edits: Edits | null
  /** The last step by hand can be taken back. */
  back: boolean
}
/** Tools of the hand for the place itself: moves a house, repairs the land, takes a tower away. */
export class Handwork {
  readonly state = new Store<Shown>({ mode: null, text: '', how: 'smooth', size: 14, lift: 3, edits: null, back: false })
  private readonly host: HandHost
  /** Edits before and after the last steps by hand. */
  private past: { before: Edits; after: Edits }[] = []
  private over: Pt | null = null
  private asked = 0

  private readonly nodes: Nodes

  constructor(view: HTMLElement, host: HandHost) {
    this.host = host
    this.nodes = new Nodes(host.scene, view, {
      change: (l, node) => { const m = this.mode; if (m?.do === 'wall' && this.reline(l)) this.become({ ...m, node, leg: null }) },
      pick: node => { const m = this.mode; if (m?.do === 'draw') this.finish(true); else if (m?.do === 'wall') this.become({ ...m, node: m.node === node ? null : node, leg: null }) },
      drop: node => { const m = this.mode; if (m?.do === 'wall') { this.become({ ...m, node, leg: null }); this.dropCorner() } },
    })
    view.addEventListener('pointermove', e => {
      if (!this.aiming || this.asked || e.buttons) return
      this.asked = requestAnimationFrame(() => { this.asked = 0; if (this.aiming) { this.over = host.scene.land(e.clientX, e.clientY); this.preview() } })
    })
    window.addEventListener('keydown', e => {
      if (this.mode?.do !== 'draw' || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]') || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement || e.target instanceof HTMLButtonElement) return
      if (e.key === 'Enter') this.finish(); else if (e.key === 'Backspace') this.back()
    })
    window.addEventListener('keydown', e => {
      if (this.mode?.do !== 'move' || e.ctrlKey || e.metaKey || e.altKey || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement) return
      if (e.code === 'KeyQ') this.turn(15); else if (e.code === 'KeyE') this.turn(-15)
    })
  }

  private get mode(): Mode | null { return this.state.now.mode }
  get active(): boolean { return this.mode !== null }
  /** The next click belongs to this tool. */
  private get aiming(): boolean { return this.mode?.do === 'move' || this.mode?.do === 'land' || this.mode?.do === 'draw' }

  move(id: number): void { this.start({ do: 'move', id, turn: undefined }); this.say(tr('Click where the house should go. Q and E turn it')) }
  /** Another way to repair the land, or another size. */
  tune(part: Partial<Pick<Shown, 'how' | 'size' | 'lift'>>): void { this.state.set(part); this.preview() }
  land(): void { this.start({ do: 'land' }); this.say(tr('Click the ground you want to change')) }
  /** The tower that was clicked, or one that stood there. */
  find(at: Pt): { tower: Tower; gone: boolean } | null {
    const map = this.host.info()?.land, { streets, site } = this.host.edits()
    if (!map?.towers) return null
    const now = nearestTower(at, standing(map, streets, site).towers ?? []), was = nearestTower(at, map.towers.filter(t => site?.towers.some(p => dist(p, t.at) < 0.6)))
    return now && now.away < CROWN ? { tower: now.tower, gone: false } : was && was.away < CROWN ? { tower: was.tower, gone: true } : null
  }
  towerAt(at: Pt): void {
    const hit = this.find(at)
    if (!hit) return
    this.start({ do: 'tower', ...hit })
    this.say(hit.gone ? tr('This was a {0}', towerName(hit.tower)) : capital(towerName(hit.tower)))
    this.host.scene.mark(circle(hit.tower.at, hit.tower.r + 0.4))
  }
  /** What the tower has now: its own values over those of the city. */
  get tower(): { own: Partial<TowerLook>; now: TowerLook & { of: Tower['of'] } } | null {
    const m = this.mode
    if (m?.do !== 'tower') return null
    const own = lookAt(this.host.edits().site?.looks, m.tower.at) ?? {}, { towerRoof, towerPitch } = this.host.walls()
    return { own, now: { height: 1, size: 1, roof: towerRoof, pitch: towerPitch, ...m.tower.look, ...own, at: m.tower.at, of: m.tower.of } }
  }
  /** Another height, width, top or steepness of the tower; without a value it returns to that of the city. */
  shape(field: 'height' | 'size' | 'roof' | 'pitch', value: unknown): void {
    const m = this.mode, at = m?.do === 'tower' ? m.tower.at : null
    if (!at) return
    const { at: _, [field]: _old, ...rest } = this.tower!.own as TowerLook, next = value === undefined ? rest : { ...rest, [field]: value }, had = lookAt(this.host.edits().site?.looks, at), before = this.host.edits(), last = this.past.at(-1)
    // A slider sends every step of its way; together they are one change.
    const same = this.shaping === field && last?.after === before
    this.act({ site: [...(had ? [{ do: 'usual_tower' as const, at }] : []), ...(Object.keys(next).length ? [{ do: 'tower' as const, at, ...next }] : [])] }, true)
    if (same) this.past = [...this.past.slice(0, -2), { before: last.before, after: this.host.edits() }]
    this.shaping = field
    const size = (lookAt(this.host.edits().site?.looks, at)?.size ?? 1)
    this.host.scene.mark(circle(at, m!.do === 'tower' ? (m as { tower: Tower }).tower.r * size + 0.4 : 1))
  }
  private shaping = ''
  /** Takes the house away or brings it back. */
  razeHouse(id: number): void {
    const m = this.mode, gone = m?.do === 'house' && m.id === id && m.gone
    if (!gone) this.start({ do: 'house', id, gone: false })
    if (!this.act({ streets: [{ do: gone ? 'rebuild' : 'raze', house: id }] })) return
    this.become({ do: 'house', id, gone: !gone })
    this.say(gone ? tr('The house is back') : tr('The house is removed. Click its place later to bring it back'))
    this.glow(id)
  }
  private glow(id: number): void { this.host.scene.mark(placed(this.host.info()!.land.houses[id]!.ring, this.host.edits().site?.moved[id])) }
  /** The house that the user removed from this point. */
  razedAt(at: Pt): number | null {
    const { streets, site } = this.host.edits(), houses = this.host.info()?.land.houses
    return streets?.razed.find(id => houses?.[id] && pointInRing(at, placed(houses[id]!.ring, site?.moved[id]))) ?? null
  }
  /** Its place was clicked. */
  emptyAt(id: number): void {
    this.start({ do: 'house', id, gone: true })
    this.say(tr('A house stood here'))
    this.glow(id)
  }
  /** True when the click was for this tool. */
  click(x: number, y: number): boolean {
    if (!this.aiming) return false
    const at = this.host.scene.land(x, y), m = this.mode!
    if (!at) return true
    this.over = at
    if (m.do === 'draw') { this.point(at); return true }
    if (m.do === 'move') { if (this.act({ site: [{ do: 'move', house: m.id, to: at, ...(m.turn === undefined ? {} : { turn: m.turn }) }] })) this.become({ do: 'done' }) } else if (m.do === 'land') {
      const { how, size, lift } = this.state.now
      this.act({ site: [{ do: 'land', how, at, radius: size, ...(how === 'raise' || how === 'lower' ? { by: lift } : {}) }] })
    }
    return true
  }
  /** Puts a moved house back to where the map has it. */
  home(id: number): void { this.start({ do: 'done' }); this.act({ site: [{ do: 'unmove', house: id }] }) }
  stop(): void {
    if (!this.mode) return
    this.become(null)
    this.host.rest()
  }
  /** Another city is open. */
  forget(): void { this.stop(); this.past = [] }

  // ---- walls and fences ----

  private get walled(): Walls | null { return this.host.info()?.land.barriers ?? null }
  /** The wall or fence under a click; the ground answers only where one stood. */
  wallAt(at: Pt, z: number): { key: string; leg: number } | null {
    const w = this.walled, edits = this.host.edits().site?.walls, up = z - this.host.scene.ground(...at) > 0.15
    const hit = w && unitAt(w, edits, at, { thick: this.host.walls().thickness, fence: up ? 0.6 : 0.9 }), e = hit && edits?.[hit.unit.key]
    return hit && (up || e?.gone || e?.open?.includes(hit.leg)) ? { key: hit.unit.key, leg: hit.leg } : null
  }
  openWall(key: string, leg: number | null = null, node: number | null = null): void {
    this.start({ do: 'wall', key, node, leg })
    this.host.scene.mark(null)
    this.tellWall()
  }
  /** From a tower to the wall that it stands on. */
  get towerWall(): { key: string; node: number } | null {
    const m = this.mode, w = this.walled
    if (m?.do !== 'tower' || m.gone || !w) return null
    for (const u of allUnits(w, this.host.edits().site?.walls)) { const node = u.solid ? undefined : u.towers.find(i => dist(u.line[i]!, m.tower.at) < 1); if (node !== undefined) return { key: u.key, node } }
    return null
  }
  /** The wall or fence in hand with what the user made of it and what it looks like now. */
  get wall(): { unit: Unit; own: WallEdit; now: Record<string, unknown>; mine: boolean; gone: boolean } | null {
    const m = this.mode, w = this.walled, all = this.host.edits().site?.walls, unit = m?.do === 'wall' && w ? unitNow(w, all, m.key) : null
    if (!unit) return null
    const own = all?.[unit.key] ?? {}, c = this.host.walls(), f = this.host.fences(), given = unit.of === undefined ? null : w!.circuits[unit.of]
    const now = unit.sort === 'fence' ? { height: 1, round: f.round, kind: f.kind === 'map' || f.kind === 'none' ? unit.kind : f.kind, ...own } : { height: 1, thick: 1, round: 0, material: given?.wood && c.material === 'stone' ? 'palisade' : c.material, top: c.battlements ? c.merlons : 'none', ...own }
    return { unit, own, now, mine: unit.key[0] === 'n', gone: !!own.gone }
  }
  private nameOf(u: Unit): string { return u.sort === 'fence' ? tr('Fence') : u.solid ? tr('Castle block') : u.wood ? tr('Palisade') : u.castle ? tr('Castle wall') : tr('Wall') }
  private tellWall(first = ''): void {
    const s = this.wall
    if (!s) return
    const { unit, gone } = s
    this.say([first, gone ? tr('{0} stood here', this.nameOf(unit)) : `${this.nameOf(unit)}, ${tr('{0} m', count(Math.round(lengthOf(unit))))}`, ...(gone || unit.solid || first ? [] : [tr('drag its corners to move it')])].filter(Boolean).join(first ? '. ' : ': '))
  }
  private get lost(): number { const map = this.host.info()!.land, { streets, site } = this.host.edits(); return standing(map, streets, site).houses.reduce((n, h) => n + (h.gone ? 1 : 0), 0) }
  /** A change of the wall in hand; what it cost in houses is told. */
  /** Corners whose tower another one leaves no room for. */
  private crowded(walls = this.host.edits().site?.walls): readonly Pt[] { const e = this.host.edits(); return walledIn(this.host.info()!.land, e.streets, walls)?.crowded ?? [] }
  private leftOut(had: readonly Pt[]): string { const n = this.crowded().filter(p => !had.some(q => dist(p, q) < 0.6)).length; return n ? many(n, '{0} tower is not built: another one is too close|{0} towers are not built: others are too close') : '' }
  private rewall(c: NonNullable<Restyle['site']>[number], said: string): boolean {
    const before = this.lost, had = this.crowded()
    if (!this.act({ site: [c] }, true)) return false
    const more = this.lost - before
    this.tellWall([said, more > 0 ? many(more, '{0} house in the way is gone|{0} houses in the way are gone') : more < 0 ? many(-more, '{0} house is back|{0} houses are back') : '', this.leftOut(had)].filter(Boolean).join('. '))
    return true
  }
  private reline(l: Lined, said = tr('Moved')): boolean {
    const m = this.mode
    return m?.do === 'wall' && this.rewall({ do: 'wall', key: m.key, set: { line: l.line, closed: l.closed, ...(this.wall!.unit.sort === 'wall' ? { towers: l.towers } : {}), open: l.open } }, said)
  }
  private get lined(): Lined | null { const s = this.wall; return s && !s.unit.solid ? linedOf(s.unit, s.own) : null }
  /** The line with those towers only that stand: a corner keeps its wish for one while there is no room. */
  private get shown(): Lined | null { const l = this.lined, out = l?.towers.length ? this.crowded() : []; return l && out.length ? { ...l, towers: l.towers.filter(i => !out.some(p => dist(p, l.line[i]!) < 0.6)) } : l }
  get towered(): boolean { const m = this.mode; return m?.do === 'wall' && m.node !== null && !!this.shown?.towers.includes(m.node) }
  /** The corner in hand gets a tower or loses it. */
  turnTower(): void {
    const m = this.mode, l = this.lined, s = this.wall
    if (m?.do !== 'wall' || !l || !s || m.node === null) return
    const at = l.line[m.node]!, off = this.towered, next = l.towers.includes(m.node) === off ? turnTower(l, m.node) : l
    if (!off && this.crowded({ ...this.host.edits().site?.walls, [m.key]: { ...s.own, line: next.line, ...(next.closed ? { closed: true } : {}), towers: next.towers, open: next.open } }).some(p => dist(p, at) < 0.6)) { this.tellWall(tr('No room for a tower here: another one is too close')); return }
    this.reline(next, off ? tr('The tower is removed') : tr('A tower is built'))
  }
  /** Towers at all corners, or none. */
  towers(all: boolean): void { const l = this.lined; if (l) this.reline({ ...l, towers: all ? l.line.map((_, i) => i) : [] }, all ? tr('Towers stand at all corners') : tr('The towers are removed')) }
  fewer(): void { const l = this.lined; if (l) this.reline(fewerTowers(l), tr('Every other tower is removed')) }
  dropCorner(): void {
    const m = this.mode, l = this.lined, next = m?.do === 'wall' && l && m.node !== null ? dropNode(l, m.node) : null
    if (m?.do !== 'wall') return
    if (!next) { this.say(tr('Fewer corners are not possible')); return }
    if (this.reline(next, tr('The corner is removed'))) this.become({ ...m, node: null, leg: null })
  }
  /** Takes the stretch in hand away or puts it back. */
  leg(): void { const m = this.mode, l = this.lined; if (m?.do === 'wall' && l && m.leg !== null) this.reline(turnLeg(l, m.leg), l.open.includes(m.leg) ? tr('The stretch is back') : tr('The stretch is removed')) }
  /** Takes the whole wall away or brings it back. */
  razeWall(): void {
    const s = this.wall
    if (!s || !this.rewall({ do: s.gone ? 'rebuild_wall' : 'raze_wall', key: s.unit.key }, '')) return
    if (s.mine) { this.become({ do: 'done' }); this.say(tr('Removed')) } else { this.become({ do: 'wall', key: s.unit.key, node: null, leg: null }); this.say(s.gone ? tr('It is back') : tr('Removed. Click its place later to bring it back')) }
  }
  usualWall(): void { const s = this.wall; if (s && this.rewall({ do: 'usual_wall', key: s.unit.key }, tr('As on the map'))) this.become({ do: 'wall', key: s.unit.key, node: null, leg: null }) }
  /** Another look of the wall in hand; without a value it returns to that of the city. */
  dress(field: string, value: unknown): void {
    const s = this.wall, before = this.host.edits(), last = this.past.at(-1), same = this.shaping === `wall ${field}` && last?.after === before
    if (!s || !this.act({ site: [{ do: 'wall', key: s.unit.key, set: { [field]: value ?? null } }] }, true)) return
    if (same) this.past = [...this.past.slice(0, -2), { before: last.before, after: this.host.edits() }]
    this.shaping = `wall ${field}`
  }
  /** Delete was pressed: the corner in hand goes, or the stretch of a wall, or all of it. */
  remove(): boolean {
    const m = this.mode
    if (m?.do === 'tower') { if (!m.gone) this.raze(); return true }
    if (m?.do !== 'wall') return false
    const s = this.wall!
    if (m.node !== null) this.dropCorner(); else if (s.gone) return true; else if (m.leg !== null && s.unit.sort === 'wall' && !s.unit.solid && s.unit.line.length > 2) { if (!s.own.open?.includes(m.leg)) this.leg() } else this.razeWall()
    return true
  }

  draw(sort: 'wall' | 'fence'): void { this.start({ do: 'draw', sort, line: [] }); this.host.scene.mark(null); this.say(sort === 'wall' ? tr('Click where the wall begins') : tr('Click where the fence begins')) }
  /** A line that starts or ends at another one joins it. */
  private joined(p: Pt): Pt {
    const m = this.mode, w = this.walled
    if (m?.do !== 'draw' || !w) return p
    let best = p, near = m.sort === 'wall' ? 4 : 1.2
    for (const u of allUnits(w, this.host.edits().site?.walls)) {
      if (u.sort !== m.sort || u.solid) continue
      for (const q of u.line) if (dist(p, q) < near) { best = q; near = dist(p, q) }
    }
    return best
  }
  private point(at: Pt): void {
    const m = this.mode
    if (m?.do !== 'draw') return
    // A second click at the same place ends the line.
    if (m.line.length && dist(m.line.at(-1)!, at) < 1) { this.finish(); return }
    const line = [...m.line, this.joined(at)]
    this.become({ ...m, line })
    this.say(line.length < 2 ? tr('Click the next corner') : line.length < 3 ? tr('Click the next corner. Enter or a second click on the last one ends the line') : tr('Click the next corner. The first corner closes the ring, Enter ends the line'))
  }
  /** Takes the last drawn corner back. */
  back(): void { const m = this.mode; if (m?.do === 'draw' && m.line.length) this.become({ ...m, line: m.line.slice(0, -1) }) }
  finish(closed = false): void {
    const m = this.mode
    if (m?.do !== 'draw') return
    if (m.line.length < (closed ? 3 : 2)) { this.say(tr('The line needs at least two corners')); return }
    const had = new Set(Object.keys(this.host.edits().site?.walls ?? {})), before = this.lost, tight = this.crowded()
    if (!this.act({ site: [{ do: 'build', sort: m.sort, line: m.line, ...(closed ? { closed } : {}) }] }, true)) return
    const key = Object.keys(this.host.edits().site!.walls!).find(k => !had.has(k))!, out = this.leftOut(tight), more = this.lost - before
    this.become({ do: 'wall', key, node: null, leg: null })
    this.tellWall([more ? many(more, '{0} house in the way is gone|{0} houses in the way are gone') : tr('Built'), out].filter(Boolean).join('. '))
  }
  /** The line over the city follows what is in hand. */
  private course(): void {
    const m = this.mode, s = this.wall, l = this.shown
    if (m?.do === 'draw') this.nodes.show({ line: { line: m.line, closed: false, towers: [], open: [] }, round: 0, fence: m.sort === 'fence', node: null, leg: null, growing: { to: this.over && m.line.length ? this.joined(this.over) : null } })
    else if (m?.do === 'wall' && s) this.nodes.show(l && !s.gone ? { line: l, round: s.own.round ?? 0, fence: s.unit.sort === 'fence', node: m.node, leg: m.leg } : { line: { line: s.unit.line, closed: s.unit.closed, towers: [], open: s.gone ? s.unit.line.map((_, i) => i) : [] }, round: 0, fence: true, node: null, leg: null, growing: { to: null } })
    else this.nodes.show(null)
  }
  /** The camera may have moved. */
  frame(): void { this.nodes.frame() }

  private start(m: Mode): void { this.host.started(); this.over = null; this.become(m) }
  private say(t: string): void { this.state.set({ text: t }) }
  private become(mode: Mode | null): void {
    this.state.set({ mode, edits: this.host.edits(), back: this.past.at(-1)?.after === this.host.edits() })
    document.body.classList.toggle('placing', this.aiming)
    this.course()
  }
  private act(c: Restyle, quiet = false): boolean {
    const before = this.host.edits()
    this.shaping = ''
    try { const said = capital(this.host.act(c).join('; ')); if (!quiet) this.say(said) } catch (e) { this.say((e as Error).message); return false }
    this.past = [...this.past, { before, after: this.host.edits() }].slice(-40)
    this.become(this.mode)
    return true
  }
  undo(): void {
    const last = this.past.pop()
    if (!last) return
    this.host.put(last.before)
    this.say(tr('Undone'))
    const m = this.mode
    this.become(m?.do === 'house' ? { ...m, gone: !!this.host.edits().streets?.razed.includes(m.id) } : m?.do === 'tower' ? { ...m, gone: !!this.host.edits().site?.towers.some(p => dist(p, m.tower.at) < 0.6) } : m?.do === 'wall' ? (this.wall ? { ...m, node: null, leg: null } : { do: 'done' }) : m)
  }
  /** Takes the tower away or puts it back. */
  raze(): void {
    const m = this.mode
    if (m?.do === 'tower' && this.act({ site: [{ do: m.gone ? 'rebuild_tower' : 'raze_tower', at: m.tower.at }] })) this.become({ ...m, gone: !m.gone })
  }

  /** Where the house would stand. */
  private aim(id: number, to: Pt, turn: number | undefined): ReturnType<typeof settle> {
    const { streets, site } = this.host.edits(), map = this.host.info()!.land
    return settle(standing(map, streets, site), id, site?.moved[id] ?? { at: centroid(map.houses[id]!.ring), turn: 0 }, to, turn)
  }
  turn(by: number): void {
    const m = this.mode
    if (m?.do !== 'move') return
    const now = this.host.edits().site?.moved[m.id]?.turn ?? 0, put = m.turn === undefined && this.over ? this.aim(m.id, this.over, undefined) : null
    const turn = (m.turn ?? (put && 'move' in put ? put.move.turn - now : 0)) + by
    this.become({ ...m, turn: Math.abs(turn) > 180 ? turn - Math.sign(turn) * 360 : turn })
    this.preview()
  }
  private preview(): void {
    const { scene } = this.host, m = this.mode, at = this.over
    if (!at || !m) return
    if (m.do === 'draw') { this.course(); return }
    if (m.do === 'land') { scene.mark(circle(at, this.state.now.size), 'ground'); return }
    if (m.do !== 'move') return
    const put = this.aim(m.id, at, m.turn)
    if ('why' in put) { scene.mark(null); this.say(tr('The house does not fit here: {0}', put.why)); return }
    scene.mark(put.ring)
    this.say(tr('Click where the house should go. Q and E turn it'))
  }
}
