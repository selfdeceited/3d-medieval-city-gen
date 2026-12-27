import type { Edits } from '../core/edits.ts'
import type { Model } from '../core/models.ts'
import { MOST_THINGS, ownKind, thing, THING_GROUPS, THING_KINDS, THINGS, type Thing, type ThingGroup, type ThingKind } from '../core/things.ts'
import { el } from './form.ts'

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

/** All kinds sorted into groups, for a choice. */
export function thingChoice(label: string, own = true): HTMLSelectElement {
  const s = el('select', { ariaLabel: label }, ...(Object.keys(THING_GROUPS) as ThingGroup[]).map(g => el('optgroup', { label: THING_GROUPS[g] }, ...THING_KINDS.filter(k => THINGS[k].group === g).map(k => el('option', { value: k }, THINGS[k].title)))))
  if (own) { const mine = el('optgroup', { label: 'Свои модели', hidden: true }); s.prepend(mine); choices.push([s, mine]) }
  return s
}
const choices: [HTMLSelectElement, HTMLOptGroupElement][] = []
/** Shows the own models in all choices of things. */
export function ownChoices(models: readonly Model[]): void {
  for (const [s, mine] of choices) {
    const now = s.value
    mine.replaceChildren(...models.map(m => el('option', { value: ownKind(m.id) }, m.title)))
    mine.hidden = !models.length
    s.value = now
  }
}
const same = (a: Thing, b: Thing) => a.kind === b.kind && Math.abs(a.x - b.x) < 0.01 && Math.abs(a.y - b.y) < 0.01
const plain = ({ kind, x, y, turn, v, up }: Thing): Thing => ({ kind, x, y, turn, v, ...(up === undefined ? {} : { up }) })

/** Page with the things of one place. The first change keeps the whole list, so that settings no longer touch the place. */
export class ThingList {
  readonly root = el('div', { className: 'page things', hidden: true })
  private readonly source: ListSource
  private readonly note = el('p', { className: 'note' })
  private readonly rows = el('div', { className: 'thing-list', role: 'group', ariaLabel: 'Предметы на этом месте' })
  private readonly tools: HTMLElement
  private readonly swap = thingChoice('Заменить на')
  private readonly kind = thingChoice('Что поставить')
  private readonly clear = el('button', { type: 'button', onclick: () => this.save([]) }, 'Убрать все')
  private readonly back = el('button', { type: 'button', title: 'Вернуть исходную расстановку', onclick: () => this.restore() }, 'Вернуть')
  private readonly add = el('button', { type: 'button', className: 'primary', onclick: () => this.put() }, 'Поставить')
  private place: string | null = null
  private items: Thing[] = []
  selected: Thing | null = null

  constructor(source: ListSource) {
    this.source = source
    const act = (label: string, run: (t: Thing) => void) => el('button', { type: 'button', onclick: () => { if (this.selected) run(this.selected) } }, label)
    this.swap.onchange = () => this.alter(t => ({ ...t, kind: this.swap.value as ThingKind }))
    this.tools = el('div', { className: 'thing-tools' },
      act('Влево', () => this.alter(t => ({ ...t, turn: t.turn + Math.PI / 8 }))), act('Вправо', () => this.alter(t => ({ ...t, turn: t.turn - Math.PI / 8 }))),
      act('Передвинуть', t => source.point(t.kind, to => { this.select(t); this.alter(o => { const { up: _, ...rest } = o; return { ...rest, x: to.x, y: to.y, ...(thing(t.kind).model?.sort === 'building' ? { turn: to.turn } : {}), ...(to.up === undefined ? {} : { up: to.up }) } }) })),
      act('Убрать', () => this.remove()), el('label', { className: 'choice' }, 'Заменить на', this.swap))
    this.kind.value = 'barrel'
    this.root.append(this.note, this.rows, el('div', { className: 'thing-add' }, el('label', { className: 'choice' }, 'Что поставить', this.kind), this.add), el('div', { className: 'thing-all' }, this.clear, this.back))
  }

  show(place: string): void {
    if (place !== this.place) this.selected = null
    this.place = place
    this.items = this.source.edits().places[place] ?? this.source.of(place).map(plain)
    if (this.selected) this.selected = this.items.find(t => same(t, this.selected!)) ?? null
    const edited = place in this.source.edits().places, focused = this.rows.contains(document.activeElement) ? [...this.rows.querySelectorAll('button')].indexOf(document.activeElement as HTMLButtonElement) : -1
    this.note.textContent = edited ? 'Место изменено вручную: общие настройки предметов его не трогают.' : this.items.length ? 'Щёлкните предмет в списке или в городе.' : 'Здесь ничего не стоит.'
    // The tools stay open below the selected row; an open choice must not be torn out of the page.
    const rows = this.items.map(t => { const b = el('button', { type: 'button', onclick: () => { this.select(t === this.selected ? null : t, true) } }, thing(t.kind).title); b.setAttribute('aria-pressed', String(t === this.selected)); return b })
    const at = this.selected ? this.items.indexOf(this.selected) : -1, tool = this.tools.contains(document.activeElement) ? document.activeElement as HTMLElement : null
    if (at >= 0) this.swap.value = this.selected!.kind
    this.rows.replaceChildren(...rows.slice(0, at + 1), ...(at >= 0 ? [this.tools] : []), ...rows.slice(at + 1))
    if (focused >= 0) rows[Math.min(focused, rows.length - 1)]?.focus(); else if (at >= 0) tool?.focus()
    this.clear.disabled = !this.items.length
    this.back.disabled = !edited
    this.add.disabled = this.items.length >= MOST_THINGS
    this.source.mark(this.selected, false)
  }

  leave(): void { this.place = this.selected = null; this.items = [] }

  /** Selects a thing of the shown place. */
  select(t: Thing | null, fly = false): void {
    this.selected = t && (this.items.find(o => same(o, t)) ?? null)
    if (this.place !== null) this.show(this.place)
    if (this.selected) { this.tools.scrollIntoView({ block: 'nearest' }); if (fly) this.source.mark(this.selected, true) }
  }

  remove(): void { const s = this.selected; if (s) { this.selected = null; this.save(this.items.filter(t => t !== s)) } }

  /** Adds a thing to a place that need not be shown. */
  static with(edits: Edits, place: string, now: readonly Thing[], t: Thing): Edits { return { ...edits, places: { ...edits.places, [place]: [...(edits.places[place] ?? now.map(plain)), t] } } }

  private put(): void {
    const place = this.place
    if (place === null) return
    this.source.point(this.kind.value as ThingKind, t => { if (this.place !== place) return; this.selected = t; this.save([...this.items, t]) })
  }
  private alter(change: (t: Thing) => Thing): void {
    const s = this.selected
    if (!s) return
    this.selected = change(s)
    this.save(this.items.map(t => (t === s ? this.selected! : t)))
  }
  private save(items: Thing[]): void {
    if (this.place === null) return
    const e = this.source.edits()
    this.source.change({ ...e, places: { ...e.places, [this.place]: items } })
    this.show(this.place)
  }
  private restore(): void {
    if (this.place === null) return
    const e = this.source.edits(), { [this.place]: _, ...places } = e.places
    this.selected = null
    this.source.change({ ...e, places })
    this.show(this.place)
  }
}
