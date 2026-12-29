import { tr } from '../../core/lang.ts'
import type { Edits } from '../../core/edits.ts'
import { centroid, dist, pointInRing, type Pt } from '../../core/geom.ts'
import { standing } from '../../core/relay.ts'
import type { StyleOptions } from '../../core/options.ts'
import type { Restyle } from '../../core/restyle.ts'
import { lookAt, nearestTower, placed, settle, towerName, type LandHow, type Tower, type TowerLook } from '../../core/site.ts'
import type { CityInfo } from '../protocol.ts'
import type { CityScene } from '../scene.ts'
import { Store } from '../ui/store.ts'

export interface HandHost {
  scene: CityScene
  info: () => CityInfo | null
  edits: () => Edits
  walls: () => StyleOptions['walls']
  /** Makes a change by the common rules and tells what was done; throws with a reason. */
  act: (c: Restyle) => string[]
  put: (e: Edits) => void
  /** Ends whatever else waits for a click. */
  started: () => void
  /** The glow goes back to what is selected. */
  rest: () => void
}
type Mode = { do: 'move'; id: number; /** Turned by hand, degrees. */ turn: number | undefined } | { do: 'land' } | { do: 'tower'; tower: Tower; gone: boolean } | { do: 'house'; id: number; gone: boolean } | { do: 'done' }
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

  constructor(view: HTMLElement, host: HandHost) {
    this.host = host
    view.addEventListener('pointermove', e => {
      if (!this.aiming || this.asked || e.buttons) return
      this.asked = requestAnimationFrame(() => { this.asked = 0; if (this.aiming) { this.over = host.scene.land(e.clientX, e.clientY); this.preview() } })
    })
    window.addEventListener('keydown', e => {
      if (this.mode?.do !== 'move' || e.ctrlKey || e.metaKey || e.altKey || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement) return
      if (e.code === 'KeyQ') this.turn(15); else if (e.code === 'KeyE') this.turn(-15)
    })
  }

  private get mode(): Mode | null { return this.state.now.mode }
  get active(): boolean { return this.mode !== null }
  /** The next click belongs to this tool. */
  private get aiming(): boolean { return this.mode?.do === 'move' || this.mode?.do === 'land' }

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

  private start(m: Mode): void { this.host.started(); this.over = null; this.become(m) }
  private say(t: string): void { this.state.set({ text: t }) }
  private become(mode: Mode | null): void {
    this.state.set({ mode, edits: this.host.edits(), back: this.past.at(-1)?.after === this.host.edits() })
    document.body.classList.toggle('placing', this.aiming)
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
    this.become(m?.do === 'house' ? { ...m, gone: !!this.host.edits().streets?.razed.includes(m.id) } : m?.do === 'tower' ? { ...m, gone: !!this.host.edits().site?.towers.some(p => dist(p, m.tower.at) < 0.6) } : m)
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
    if (m.do === 'land') { scene.mark(circle(at, this.state.now.size), 'ground'); return }
    if (m.do !== 'move') return
    const put = this.aim(m.id, at, m.turn)
    if ('why' in put) { scene.mark(null); this.say(tr('The house does not fit here: {0}', put.why)); return }
    scene.mark(put.ring)
    this.say(tr('Click where the house should go. Q and E turn it'))
  }
}
