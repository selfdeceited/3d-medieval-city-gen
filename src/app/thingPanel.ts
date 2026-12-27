import type { Edits } from '../core/edits.ts'
import { CHOICES, defaultOptions, type StyleOptions } from '../core/options.ts'
import { thing, THING_GROUPS, THING_KINDS, THINGS, type ThingGroup, type ThingKind, type UsualKind } from '../core/things.ts'
import { el, factor, plural, type Form } from './form.ts'
import { thingChoice } from './thingList.ts'

export interface ThingActions {
  /** Go to the next thing of a kind. */
  findThing: (kind: ThingKind) => void
  /** Put one anywhere in the city. */
  putThing: (kind: ThingKind) => void
  openPlace: (place: string) => void
  placeName: (place: string) => string
  /** Return every place changed by hand to the settings; false when the user refused. */
  dropPlaces: () => boolean
}
export interface ThingPanel { root: HTMLElement[]; count: (n: ReadonlyMap<ThingKind, number>) => void; edits: (e: Edits) => void }

const MOST_PLACES = 40

/** Settings of all things: how many in the whole city, by group and by kind. */
export function thingPanel(form: Form, things: () => StyleOptions['things'], changed: () => void, act: ThingActions): ThingPanel {
  const counters = new Map<ThingKind, HTMLButtonElement>(), totals = new Map<ThingGroup, HTMLElement>(), whole = el('p', { className: 'note' })
  const set = (kinds: readonly UsualKind[], v: number) => { for (const k of kinds) things().kinds[k] = v; form.refresh(); changed() }
  const button = (text: string, onclick: () => void) => el('button', { type: 'button', onclick }, text)
  const groups = (Object.keys(THING_GROUPS) as ThingGroup[]).map(g => {
    const kinds = THING_KINDS.filter(k => THINGS[k].group === g), total = el('span')
    totals.set(g, total)
    return el('details', { className: 'thing-group' }, el('summary', {}, THING_GROUPS[g], total), el('div', {},
      el('div', { className: 'thing-all' }, button('Убрать группу', () => set(kinds, 0)), button('Обычное число', () => set(kinds, 1))),
      ...kinds.map(k => {
        const b = el('button', { type: 'button', onclick: () => act.findThing(k) })
        counters.set(k, b)
        return el('div', { className: 'thing-kind' }, form.control(factor(`things.kinds.${k}`, THINGS[k].title)), b)
      })))
  })
  const kind = thingChoice('Что поставить'), places = el('div', { className: 'thing-places' })
  kind.dataset.tool = ''
  kind.value = 'barrel'
  return {
    root: [
      whole, form.control(factor('things.amount', 'Сколько предметов')),
      el('div', { className: 'thing-all' },
        button('Убрать все', () => { if (act.dropPlaces()) { things().amount = 0; form.refresh(); changed() } }),
        button('Обычное число', () => { Object.assign(things(), defaultOptions().things); form.refresh(); changed() })),
      el('div', { className: 'thing-add' }, el('label', { className: 'choice' }, 'Поставить один предмет', kind), button('Поставить', () => act.putThing(kind.value as ThingKind))),
      form.control({ kind: 'choice', path: 'environment.goods', label: 'Местные предметы', items: CHOICES.goods }), ...groups, places,
    ],
    count: n => {
      whole.textContent = `Сейчас в городе: ${plural([...n.values()].reduce((a, b) => a + b, 0), 'предмет', 'предмета', 'предметов')}`
      for (const [k, b] of counters) { const c = n.get(k) ?? 0; b.textContent = String(c); b.disabled = !c; b.title = c ? 'Перейти к следующему' : 'Сейчас таких нет'; b.ariaLabel = `${thing(k).title}: ${c}, перейти к следующему` }
      for (const [g, s] of totals) s.textContent = String(THING_KINDS.reduce((sum, k) => sum + (THINGS[k].group === g ? n.get(k) ?? 0 : 0), 0))
    },
    edits: e => {
      const keys = Object.keys(e.places)
      places.replaceChildren(...(keys.length ? [el('p', { className: 'note' }, 'Места, изменённые вручную'), ...keys.slice(0, MOST_PLACES).map(k => el('button', { type: 'button', onclick: () => act.openPlace(k) }, act.placeName(k), el('span', {}, String(e.places[k]!.length))))] : []))
    },
  }
}
