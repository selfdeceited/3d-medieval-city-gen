import { modelUses, type Edits } from '../core/edits.ts'
import type { Model } from '../core/models.ts'
import { learnModels, ownKind, thing, THING_KINDS, THINGS, type OwnKind, type UsualKind } from '../core/things.ts'
import { el } from './form.ts'
import { ownChoices, thingChoice } from './thingList.ts'

export interface OwnActions {
  edits: () => Edits
  change: (e: Edits) => void
  /** Put one anywhere in the city. */
  put: (kind: OwnKind) => void
  /** How many stand in the city that is on the screen. */
  count: (id: string) => number
  /** Go to the next place where the model stands. */
  find: (id: string) => void
}

/** Things and buildings made by description: those of the library on this computer and those that came with the city. */
export class OwnModels {
  readonly root = el('div', { className: 'own-models' })
  private readonly act: OwnActions
  private library: Model[] = []
  /** Changes with every new list, so that the browser asks for the pictures again. */
  private round = 0
  private readonly counts = new Map<Model, HTMLButtonElement>()
  private readonly rows = el('div', { className: 'own-list' })
  private readonly swapped = el('div', { className: 'thing-places' })
  private readonly from = thingChoice('Вместо чего', false)
  private readonly to = el('select', { ariaLabel: 'Своя модель' })
  private readonly trade: HTMLElement
  private readonly note = el('p', { className: 'note' }, 'Опишите новый предмет или здание в поле внизу страницы, например «сделай ветряную мельницу и поставь у реки». Модель останется здесь для всех городов.')
  onChange: (() => void) | null = null

  constructor(act: OwnActions) {
    this.act = act
    this.from.value = 'lamp'
    // They choose what a button does and are no options of the city.
    this.from.dataset.tool = this.to.dataset.tool = ''
    this.trade = el('div', { className: 'own-trade' }, el('label', { className: 'choice' }, 'Вместо предмета', this.from), el('label', { className: 'choice' }, 'ставить везде', this.to), el('button', { type: 'button', onclick: () => { const e = act.edits(); act.change({ ...e, swaps: { ...e.swaps, [this.from.value as UsualKind]: this.to.value } }) } }, 'Заменить'))
    this.root.append(this.note, this.rows, this.trade, this.swapped)
    void this.load()
  }

  /** Everything that can be placed now. A model of the city goes before its namesake in the library. */
  get all(): Model[] { const own = this.act.edits().models ?? {}; return [...Object.values(own), ...this.library.filter(m => !Object.hasOwn(own, m.id))].sort((a, b) => a.title.localeCompare(b.title, 'ru')) }

  async load(): Promise<void> {
    // Without the server the models of the city are still there.
    try { const r = await fetch('/api/models'); if (r.ok) this.library = ((await r.json()) as { models: Model[] }).models } catch { /* offline */ }
    this.round++
    this.refresh()
  }

  /** Adds the models that the edits name and do not have yet. */
  supply(e: Edits): Edits {
    const missing = [...modelUses(e).keys()].flatMap(id => (Object.hasOwn(e.models ?? {}, id) ? [] : this.library.filter(m => m.id === id)))
    return missing.length ? { ...e, models: { ...e.models, ...Object.fromEntries(missing.map(m => [m.id, m])) } } : e
  }

  refresh(): void {
    const { all } = this, e = this.act.edits(), kept = new Set(this.library.map(m => m.id))
    learnModels(Object.fromEntries(all.map(m => [m.id, m])))
    ownChoices(all)
    this.counts.clear()
    this.rows.replaceChildren(...all.map(m => {
      const count = el('button', { type: 'button', onclick: () => this.act.find(m.id) })
      this.counts.set(m, count)
      return el('div', { className: 'own-model' }, kept.has(m.id) ? el('img', { src: `/api/models/picture?id=${m.id}&v=${this.round}`, alt: '', width: 56, height: 56, loading: 'lazy' }) : el('span', { className: 'own-blank' }),
        el('div', {}, el('span', {}, m.title), el('small', {}, m.sort === 'building' ? 'здание' : 'предмет'), ...(kept.has(m.id) ? [] : [el('button', { type: 'button', onclick: () => void this.keep(m) }, 'В библиотеку')])),
        el('button', { type: 'button', onclick: () => this.act.put(ownKind(m.id)) }, 'Поставить'), count)
    }))
    this.recount()
    const small = all.filter(m => m.sort === 'thing' && !m.floats && Math.max(...thing(ownKind(m.id)).half) <= 4), now = this.to.value
    this.to.replaceChildren(...small.map(m => el('option', { value: m.id }, m.title)))
    if (small.some(m => m.id === now)) this.to.value = now
    this.trade.hidden = !small.length
    const swaps = THING_KINDS.filter(k => e.swaps?.[k])
    this.swapped.replaceChildren(...swaps.map(k => el('button', { type: 'button', title: 'Вернуть обычный предмет', onclick: () => { const { [k]: _, ...rest } = this.act.edits().swaps ?? {}; this.act.change({ ...this.act.edits(), swaps: rest }) } }, `${THINGS[k].title} → ${e.models?.[e.swaps![k]!]?.title ?? ''}`, el('span', {}, 'Вернуть'))))
    this.onChange?.()
  }

  /** The city is built a little later than its edits are made. */
  recount(): void {
    for (const [m, button] of this.counts) {
      const n = this.act.count(m.id)
      Object.assign(button, { disabled: !n, title: n ? 'Перейти к следующей' : 'В городе её нет', ariaLabel: `${m.title}: ${n}, перейти к следующей`, textContent: n.toLocaleString('ru') })
    }
  }

  private async keep(m: Model): Promise<void> { try { await fetch('/api/models', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(m) }) } finally { await this.load() } }
}
