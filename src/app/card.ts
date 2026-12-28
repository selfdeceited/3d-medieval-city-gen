import type { HouseFact } from '../build/buildings/house.ts'
import { districtLook, edited, type DistrictEdit, type Edits, type HouseEdit } from '../core/edits.ts'
import { CHOICES, type RoofType, type StyleOptions } from '../core/options.ts'
import type { Model } from '../core/models.ts'
import { GROUP_TITLES, isLandmark, KINDS, type Kind, type KindGroup } from '../core/trades.ts'
import { el, factor, Form, plural, share, type Control } from './form.ts'
import type { CityInfo } from './protocol.ts'
import { degree } from './panel.ts'
import { formsFor, titleOf, type HallShape } from '../core/halls.ts'
import { placeTitle } from '../core/things.ts'
import type { ThingList } from './thingList.ts'
import { WARDS } from '../core/wards.ts'

const kindsIn = (g: KindGroup) => (Object.keys(KINDS) as Kind[]).filter(k => KINDS[k].group === g).map(k => [k, KINDS[k].title] as const)
const HOUSE: Control[] = [
  { kind: 'choice', path: 'kind', label: 'Назначение', items: kindsIn('home'), groups: (['workshop', 'shop', 'civic', 'landmark'] as const).map(g => ({ title: GROUP_TITLES[g], items: kindsIn(g) })) },
  { kind: 'slider', path: 'floors', label: 'Этажи', range: [1, 8], step: 1 },
  { kind: 'choice', path: 'walls', label: 'Материал стен', items: CHOICES.walls },
  { kind: 'choice', path: 'roof', label: 'Форма крыши', items: CHOICES.roof },
  { kind: 'choice', path: 'cover', label: 'Покрытие крыши', items: CHOICES.cover },
  { kind: 'choice', path: 'openings', label: 'Окна и двери', items: CHOICES.openings }, { kind: 'choice', path: 'gables', label: 'Фронтоны', items: CHOICES.gables },
  { kind: 'choice', path: 'temple', label: 'Форма храма', items: CHOICES.cathedral.slice(1) }, { kind: 'choice', path: 'castle', label: 'Форма замка', items: CHOICES.castle.slice(1) },
  { kind: 'slider', path: 'fantasy', label: 'Степень фэнтези', range: [0, 1], step: 0.05, show: degree },
  { kind: 'colours', path: 'wallColour', label: 'Цвет стен' }, { kind: 'colours', path: 'roofColour', label: 'Цвет крыши' },
]
/** The only fields that a church, a cathedral or a castle obeys. */
const GRAND = new Set(['kind', 'fantasy', 'wallColour', 'roofColour'])
const DISTRICT: Control[] = [
  { kind: 'choice', path: 'ward', label: 'Характер', items: WARDS },
  { kind: 'slider', path: 'minFloors', label: 'Этажей на окраине', range: [1, 6], step: 1 }, { kind: 'slider', path: 'maxFloors', label: 'Этажей у площади', range: [1, 8], step: 1 },
  { ...share('stone', 'Каменные дома'), range: [0, 1] } as Control, { ...share('timber', 'Дома с фахверком'), range: [0, 1] } as Control,
  { ...share('brick', 'Кирпичные дома'), range: [0, 1] } as Control, { ...share('logs', 'Срубы'), range: [0, 1] } as Control, { ...share('planks', 'Дощатые дома'), range: [0, 1] } as Control, { kind: 'choice', path: 'openings', label: 'Окна и двери', items: CHOICES.openings },
  { kind: 'slider', path: 'fantasy', label: 'Степень фэнтези', range: [0, 1], step: 0.05, show: degree },
  { ...share('workshops', 'Мастерские'), range: [0, 0.6] } as Control, { ...share('shops', 'Лавки'), range: [0, 0.6] } as Control,
  { ...factor('things', 'Предметы у зданий'), range: [0, 2] } as Control,
  { kind: 'choice', path: 'roof', label: 'Форма крыш', items: [['', 'Как в городе'], ...CHOICES.roof] },
  { kind: 'choice', path: 'roofCover', label: 'Покрытие крыш', items: CHOICES.cover },
  { kind: 'colours', path: 'wallColours', label: 'Стены' }, { kind: 'colours', path: 'roofColours', label: 'Крыши' },
]
const ROOFS = Object.fromEntries(CHOICES.roof) as Record<RoofType, string>

export interface CardSource { info: () => CityInfo | null; facts: () => ReadonlyMap<number, HouseFact>; options: () => StyleOptions; edits: () => Edits; change: (e: Edits) => void; closed: () => void; things: ThingList; /** Starts moving a house by hand, or puts it back. */ move: (id: number) => void; home: (id: number) => void; /** Own models that can stand on a plot. */ models: () => readonly Model[] }

/** Card of the selected building with tabs for its district and its things, or of another place that has only things. */
export class Card {
  private readonly source: CardSource
  private readonly root: HTMLElement
  private readonly title = el('h2')
  private readonly place = el('p', { className: 'note' })
  private readonly note = el('p', { className: 'note' })
  private readonly tabs: HTMLButtonElement[]
  private readonly pages: HTMLElement[]
  private readonly rows = new Map<string, HTMLElement>()
  private readonly forms: Form[]
  private readonly own = el('select', { id: 'house-model' })
  private readonly ownRow = el('label', { className: 'choice' }, 'Своя модель вместо дома', this.own)
  private readonly resets: HTMLButtonElement[]
  private readonly tabRow: HTMLElement
  private readonly goHome: HTMLButtonElement
  private readonly goRow: HTMLElement
  private readonly look = el('select', { id: 'hall-form' })
  private readonly plain = el('button', { type: 'button', className: 'reset', onclick: () => this.reform(undefined) }, 'Вернуть вид с плана')
  private tab = 0
  /** Selected big building of the plan. */
  hall: number | null = null
  /** Selected building. */
  id: number | null = null
  /** Selected place on the map; for a building the same building. */
  spot: string | null = null

  constructor(root: HTMLElement, source: CardSource) {
    this.root = root
    this.source = source
    const house = new Form({
      get: k => { const e = this.houseEdit() as Record<string, unknown>, f = this.fact() as unknown as Record<string, unknown> | undefined; return e[k] ?? f?.[k] },
      set: (k, v) => this.change('houses', String(this.id), k, v), changed: k => k in this.houseEdit(), clear: k => this.change('houses', String(this.id), k, undefined),
    })
    const district = new Form({
      get: k => { const o = source.options(), e = this.districtEdit(), ward = e.ward ?? source.info()?.districts[Number(this.district())]?.ward ?? 'plain', look = districtLook(o, ward, e); return k === 'roof' ? e.roof ?? '' : ({ ...look.buildings, ward, workshops: look.workshops, shops: look.shops, things: e.things ?? 1, fantasy: e.fantasy ?? o.fantasy.degree } as Record<string, unknown>)[k] },
      set: (k, v) => this.change('districts', this.district(), k, v === '' ? undefined : v), changed: k => k in this.districtEdit(), clear: k => this.change('districts', this.district(), k, undefined),
    })
    this.forms = [house, district]
    this.resets = [
      el('button', { type: 'button', className: 'reset', onclick: () => this.drop('houses', String(this.id)) }, 'Сбросить правки здания'),
      el('button', { type: 'button', className: 'reset', onclick: () => this.drop('districts', this.district()) }, 'Сбросить правки квартала'),
    ]
    this.goHome = el('button', { type: 'button', id: 'house-home', onclick: () => source.home(this.id!) }, 'Вернуть на место')
    this.goRow = el('div', { className: 'tools' }, el('button', { type: 'button', id: 'house-move', onclick: () => source.move(this.id!) }, 'Передвинуть'), this.goHome)
    this.pages = [
      el('div', { className: 'page' }, this.goRow, ...HOUSE.flatMap(c => { const row = house.control(c); this.rows.set(c.path, row); return c.path === 'kind' ? [row, this.ownRow] : [row] }), this.note, this.resets[0]!),
      el('div', { className: 'page' }, el('p', { className: 'note' }, 'Действует на все здания квартала, кроме изменённых отдельно.'), ...DISTRICT.map(c => district.control(c)), this.resets[1]!),
      source.things.root,
      el('div', { className: 'page' }, el('label', { className: 'choice' }, 'Вид здания', this.look), el('p', { className: 'note' }, 'Участок, название и место задаются на странице плана. В списке виды, которым хватает участка.'), this.plain),
    ]
    this.look.onchange = () => this.reform(this.look.value as HallShape['form'])
    this.own.onchange = () => this.change('houses', String(this.id), 'model', this.own.value || undefined)
    this.tabs = ['Здание', 'Квартал', 'Предметы'].map((t, i) => el('button', { type: 'button', onclick: () => { this.tab = i; this.refresh() } }, t))
    this.tabRow = el('div', { className: 'tabs', role: 'group', ariaLabel: 'Что менять' }, ...this.tabs)
    root.append(
      el('div', { className: 'panel-head' }, this.title, el('button', { type: 'button', id: 'close-card', onclick: () => this.close() }, 'Закрыть')),
      this.place, this.tabRow, ...this.pages,
    )
  }

  open(id: number, things = false): void { if (things) this.tab = 2; this.id = id; this.show(`h${id}`) }
  /** Card of a place without a building. */
  openPlace(key: string): void { this.id = null; this.show(key) }
  /** Card of a big building of the plan. */
  openHall(i: number): void { this.close(); this.hall = i; this.refresh(); this.root.hidden = false }
  private show(key: string): void { this.hall = null; this.spot = key; this.refresh(); this.root.hidden = false }
  close(): void {
    if (this.spot === null && this.hall === null) return
    this.id = this.spot = this.hall = null
    this.source.things.leave()
    this.root.hidden = true
    this.source.closed()
  }

  refresh(): void {
    if (this.hall !== null) {
      const h = this.source.info()?.halls[this.hall], form = this.source.edits().halls?.[this.hall]
      if (!h) { this.close(); return }
      this.title.textContent = h.name ?? titleOf(form ?? h.form)
      this.place.textContent = titleOf(form ?? h.form)
      this.tabRow.hidden = true
      this.pages.forEach((p, i) => { p.hidden = i !== 3 })
      if (document.activeElement !== this.look || !this.look.options.length) this.look.replaceChildren(...formsFor(h.ring).map(([k, t]) => el('option', { value: k }, t)))
      this.look.value = form ?? h.form
      this.plain.disabled = !form
      return
    }
    if (this.spot === null) return
    if (this.id !== null && this.source.info()?.plots[this.id]?.gone) { this.close(); return }
    this.source.things.show(this.spot)
    this.tabRow.hidden = this.id === null
    if (this.id === null) {
      this.title.textContent = placeTitle(this.spot)
      this.place.textContent = ''
      this.pages.forEach((p, i) => { p.hidden = i !== 2 })
      return
    }
    const plot = this.id === null ? undefined : this.source.info()?.plots[this.id], fact = this.fact()
    if (!plot || !fact) return
    const kind = this.houseEdit().kind ?? fact.kind, grand = isLandmark(kind), asked = this.houseEdit().roof
    const built = fact.model, models = this.source.models(), chosen = this.houseEdit().model ?? ''
    this.title.textContent = built?.title ?? KINDS[kind].title
    if (document.activeElement !== this.own) this.own.replaceChildren(el('option', { value: '' }, 'Нет'), ...models.map(m => el('option', { value: m.id }, m.title)))
    this.own.value = chosen
    this.ownRow.hidden = plot.role === 'castle' || (!models.length && !chosen)
    this.place.textContent = [this.source.info()!.districts[plot.district]?.name ?? 'Предместья', fact.floors ? plural(fact.floors, 'этаж', 'этажа', 'этажей') : ''].filter(Boolean).join(', ')
    this.tabs.forEach((t, i) => t.setAttribute('aria-pressed', String(i === this.tab)))
    this.pages.forEach((p, i) => { p.hidden = i !== this.tab })
    this.forms.forEach(f => f.refresh())
    this.goRow.hidden = plot.role === 'castle'
    this.goHome.disabled = !this.source.edits().site?.moved[this.id]
    for (const [k, row] of this.rows) row.hidden = (k === 'temple' ? !fact?.temple : k === 'castle' ? !fact?.castle : grand && !GRAND.has(k)) || (!!built && k !== 'kind')
    this.note.textContent = built ? (built.tight ? 'Участок мал для этой модели, она выходит за его края.' : `Размер подогнан под участок: ${Math.round(built.scale * 100)}%.`) : !grand && asked && asked !== fact.roof && fact.kind === kind ? `${ROOFS[asked]} крыша не ложится на такой контур, построена ${ROOFS[fact.roof].toLowerCase()}.` : ''
    this.resets[0]!.disabled = !Object.keys(this.houseEdit()).length
    this.resets[1]!.disabled = !Object.keys(this.districtEdit()).length
  }

  private fact(): HouseFact | undefined { return this.id === null ? undefined : this.source.facts().get(this.id) }
  private district(): string { return String(this.id === null ? -1 : this.source.info()?.plots[this.id]?.district ?? -1) }
  private houseEdit(): HouseEdit { return this.source.edits().houses[String(this.id)] ?? {} }
  private districtEdit(): DistrictEdit { return this.source.edits().districts[this.district()] ?? {} }

  private change(level: 'houses' | 'districts', id: string, field: string, value: unknown): void {
    const e = this.source.edits()
    this.source.change(level === 'houses' ? { ...e, houses: edited(e.houses, id, field as keyof HouseEdit, value) } : { ...e, districts: edited(e.districts, id, field as keyof DistrictEdit, value) })
    this.refresh()
  }
  private reform(form: HallShape['form'] | undefined): void {
    const e = this.source.edits(), { [this.hall!]: _, ...rest } = e.halls ?? {}, { halls: _h, ...others } = e, halls = form && form !== this.source.info()!.halls[this.hall!]!.form ? { ...rest, [this.hall!]: form } : rest
    this.source.change(Object.keys(halls).length ? { ...others, halls } : others)
    this.refresh()
  }
  private drop(level: 'houses' | 'districts', id: string): void {
    const e = this.source.edits(), { [id]: _, ...rest } = e[level]
    this.source.change({ ...e, [level]: rest })
    this.refresh()
  }
}
