import type { Edits } from '../core/edits.ts'
import { centroid, dist, type Pt } from '../core/geom.ts'
import { standing } from '../core/relay.ts'
import type { Restyle } from '../core/restyle.ts'
import { LIFT, nearestTower, settle, towerName, type LandHow, type Tower } from '../core/site.ts'
import { el } from './form.ts'
import type { CityInfo } from './protocol.ts'
import type { CityScene } from './scene.ts'

export interface HandHost {
  scene: CityScene
  info: () => CityInfo | null
  edits: () => Edits
  /** Makes a change by the common rules and tells what was done; throws with a reason. */
  act: (c: Restyle) => string[]
  put: (e: Edits) => void
  /** Ends whatever else waits for a click. */
  started: () => void
  /** The glow goes back to what is selected. */
  rest: () => void
}
type Mode = { do: 'move'; id: number; turn: number | undefined } | { do: 'land' } | { do: 'tower'; tower: Tower; gone: boolean } | { do: 'done' }
const HOWS: readonly (readonly [LandHow, string])[] = [['smooth', 'Разгладить'], ['level', 'Выровнять'], ['raise', 'Поднять'], ['lower', 'Опустить']]
const circle = ([x, y]: Pt, r: number): Pt[] => Array.from({ length: 28 }, (_, i): Pt => [x + Math.cos((i * Math.PI) / 14) * r, y + Math.sin((i * Math.PI) / 14) * r])
const button = (text: string, run: () => void, title = '') => el('button', { type: 'button', title, onclick: run }, text)
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** The battlements stand out this far from a tower. */
const CROWN = 1.4
/** Tools of the hand for the place itself: moves a house, repairs the land, takes a tower away. */
export class Handwork {
  private readonly host: HandHost
  private readonly root = el('div', { id: 'handwork', role: 'group', ariaLabel: 'Правка места', hidden: true })
  private readonly text = el('p', { role: 'status' })
  private readonly hows = HOWS.map(([k, t]) => button(t, () => { this.how = k; this.show() }))
  private readonly size = el('input', { type: 'range', min: '5', max: '60', step: '1', value: '14', ariaLabel: 'Радиус участка, м' })
  private readonly lift = el('input', { type: 'range', min: String(LIFT[0]), max: '15', step: '0.5', value: '3', ariaLabel: 'На сколько метров' })
  private readonly sizeText = el('span')
  private readonly liftText = el('span')
  private readonly liftRow = el('label', {}, 'На ', this.lift, this.liftText)
  private readonly brush = el('div', { className: 'brush' }, el('div', { className: 'tabs' }, ...this.hows), el('label', {}, 'Радиус ', this.size, this.sizeText), this.liftRow)
  private readonly turns = el('div', { className: 'turns' }, button('↺', () => this.turn(15), 'Повернуть против часовой, клавиша Q'), button('↻', () => this.turn(-15), 'Повернуть по часовой, клавиша E'))
  private readonly tower = button('', () => this.towerAct())
  private readonly back = button('Отменить', () => this.undo())
  private readonly end = button('Готово', () => this.stop())
  private mode: Mode | null = null
  private how: LandHow = 'smooth'
  /** Edits before and after the last steps by hand. */
  private past: { before: Edits; after: Edits }[] = []
  private over: Pt | null = null
  private asked = 0

  constructor(view: HTMLElement, host: HandHost) {
    this.host = host
    this.root.append(this.text, this.brush, this.turns, el('div', { className: 'ends' }, this.tower, this.back, this.end))
    document.body.append(this.root)
    for (const i of [this.size, this.lift]) i.oninput = () => { this.show(); this.preview() }
    view.addEventListener('pointermove', e => {
      if (!this.aiming || this.asked || e.buttons) return
      this.asked = requestAnimationFrame(() => { this.asked = 0; if (this.aiming) { this.over = host.scene.land(e.clientX, e.clientY); this.preview() } })
    })
    window.addEventListener('keydown', e => {
      if (this.mode?.do !== 'move' || e.ctrlKey || e.metaKey || e.altKey || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement) return
      if (e.code === 'KeyQ') this.turn(15); else if (e.code === 'KeyE') this.turn(-15)
    })
  }

  get active(): boolean { return this.mode !== null }
  /** The next click belongs to this tool. */
  private get aiming(): boolean { return this.mode?.do === 'move' || this.mode?.do === 'land' }

  move(id: number): void { this.start({ do: 'move', id, turn: undefined }); this.say('Щёлкните, куда поставить дом. Q и E поворачивают') }
  land(): void { this.start({ do: 'land' }); this.say('Щёлкните место, где поправить землю') }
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
    this.say(hit.gone ? `Здесь стояла ${towerName(hit.tower)}` : capital(towerName(hit.tower)))
    this.host.scene.mark(circle(hit.tower.at, hit.tower.r + 0.4))
  }
  /** True when the click was for this tool. */
  click(x: number, y: number): boolean {
    if (!this.aiming) return false
    const at = this.host.scene.land(x, y), m = this.mode!
    if (!at) return true
    this.over = at
    if (m.do === 'move') { if (this.act({ site: [{ do: 'move', house: m.id, to: at, ...(m.turn === undefined ? {} : { turn: m.turn }) }] })) { this.mode = { do: 'done' }; this.show() } } else if (m.do === 'land') {
      const by = this.how === 'raise' || this.how === 'lower' ? { by: this.lift.valueAsNumber } : {}
      this.act({ site: [{ do: 'land', how: this.how, at, radius: this.size.valueAsNumber, ...by }] })
    }
    return true
  }
  /** Puts a moved house back to where the map has it. */
  home(id: number): void { this.start({ do: 'done' }); this.act({ site: [{ do: 'unmove', house: id }] }) }
  stop(): void {
    if (!this.mode) return
    this.mode = null
    this.root.hidden = true
    document.body.classList.remove('placing')
    this.host.rest()
  }
  /** Another city is open. */
  forget(): void { this.stop(); this.past = [] }

  private start(m: Mode): void { this.host.started(); this.mode = m; this.over = null; this.show(); this.root.hidden = false }
  private say(t: string): void { this.text.textContent = t }
  private show(): void {
    const m = this.mode, high = this.how === 'raise' || this.how === 'lower'
    document.body.classList.toggle('placing', this.aiming)
    this.brush.hidden = m?.do !== 'land'
    this.turns.hidden = m?.do !== 'move'
    this.tower.hidden = m?.do !== 'tower'
    if (m?.do === 'tower') this.tower.textContent = m.gone ? 'Вернуть башню' : 'Убрать башню'
    this.hows.forEach((b, i) => b.setAttribute('aria-pressed', String(HOWS[i]![0] === this.how)))
    this.liftRow.hidden = !high
    this.sizeText.textContent = `${this.size.value} м`
    this.liftText.textContent = `${this.lift.value} м`
    this.back.disabled = this.past.at(-1)?.after !== this.host.edits()
  }
  private act(c: Restyle): boolean {
    const before = this.host.edits()
    try { this.say(capital(this.host.act(c).join('; '))) } catch (e) { this.say((e as Error).message); return false }
    this.past = [...this.past, { before, after: this.host.edits() }].slice(-40)
    this.show()
    return true
  }
  private undo(): void {
    const last = this.past.pop()
    if (!last) return
    this.host.put(last.before)
    this.say('Отменено')
    if (this.mode?.do === 'tower') this.mode.gone = !this.mode.gone
    this.show()
  }
  private towerAct(): void {
    const m = this.mode
    if (m?.do === 'tower' && this.act({ site: [{ do: m.gone ? 'rebuild_tower' : 'raze_tower', at: m.tower.at }] })) { m.gone = !m.gone; this.show() }
  }

  /** Where the house would stand. */
  private aim(id: number, to: Pt, turn: number | undefined): ReturnType<typeof settle> {
    const { streets, site } = this.host.edits(), map = this.host.info()!.land
    return settle(standing(map, streets, site), id, site?.moved[id] ?? { at: centroid(map.houses[id]!.ring), turn: 0 }, to, turn)
  }
  private turn(by: number): void {
    const m = this.mode
    if (m?.do !== 'move') return
    const now = this.host.edits().site?.moved[m.id]?.turn ?? 0, put = m.turn === undefined && this.over ? this.aim(m.id, this.over, undefined) : null
    m.turn = (m.turn ?? (put && 'move' in put ? put.move.turn - now : 0)) + by
    if (Math.abs(m.turn) > 180) m.turn -= Math.sign(m.turn) * 360
    this.preview()
  }
  private preview(): void {
    const { scene } = this.host, m = this.mode, at = this.over
    if (!at || !m) return
    if (m.do === 'land') { scene.mark(circle(at, this.size.valueAsNumber), 'ground'); return }
    if (m.do !== 'move') return
    const put = this.aim(m.id, at, m.turn)
    if ('why' in put) { scene.mark(null); this.say(`Здесь дом не встаёт: ${put.why}`); return }
    scene.mark(put.ring)
    this.say('Щёлкните, куда поставить дом. Q и E поворачивают')
  }
}
