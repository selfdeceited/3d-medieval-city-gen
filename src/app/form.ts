import { LIMITS } from '../core/options.ts'
import { rose, segments, type Segment } from './pick.ts'

type Path = string
interface Slider { kind: 'slider'; path: Path; label: string; step: number; range?: readonly [number, number] | (() => readonly [number, number]); show?: (v: number) => string }
interface Check { kind: 'check'; path: Path; label: string }
interface Choice { kind: 'choice'; path: Path; label: string; items: readonly (readonly [string, string])[]; groups?: readonly { title: string; items: readonly (readonly [string, string])[] }[] }
/** Two or three choices side by side. */
interface Few { kind: 'few'; path: Path; label: string; items: readonly Segment[] }
/** A side of the world; `free` is the choice of no side. */
interface Sides { kind: 'side'; path: Path; label: string; free?: readonly [string, string, string] }
interface Colours { kind: 'colours'; path: Path; label: string }
export type Control = Slider | Check | Choice | Few | Sides | Colours

export const percent = (v: number) => `${Math.round(v * 100)}%`
export const metres = (v: number) => `${v.toLocaleString('ru')} м`
export const share = (path: Path, label: string): Slider => ({ kind: 'slider', path, label, step: 0.01, show: percent })
export const factor = (path: Path, label: string): Slider => ({ kind: 'slider', path, label, step: 0.05, show: percent })

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...children: (Node | string)[]): HTMLElementTagNameMap[K] {
  const e = Object.assign(document.createElement(tag), props)
  e.append(...children)
  return e
}

export interface Values {
  get: (path: Path) => unknown
  set: (path: Path, value: unknown) => void
  /** With these two a control shows whether it was changed on this level and can be returned to the level above. */
  changed?: (path: Path) => boolean
  clear?: (path: Path) => void
}

/** Labelled inputs over any set of values. `refresh` shows the current values again. */
export class Form {
  private readonly values: Values
  private readonly updates: (() => void)[] = []
  constructor(values: Values) { this.values = values }
  refresh(): void { this.updates.forEach(f => f()) }

  control(c: Control): HTMLElement {
    const input = this.input(c), { changed, clear } = this.values
    if (!changed || !clear) return input
    const undo = el('button', { type: 'button', className: 'undo', title: 'Вернуть общее значение', ariaLabel: `${c.label}: вернуть общее значение`, onclick: () => clear(c.path) }, 'Вернуть')
    const row = el('div', { className: 'own' }, input, undo)
    this.updates.push(() => { row.classList.toggle('changed', changed(c.path)); undo.hidden = !changed(c.path) })
    return row
  }

  private input(c: Control): HTMLElement {
    const { get, set } = this.values
    if (c.kind === 'slider') {
      const range = () => (typeof c.range === 'function' ? c.range() : c.range ?? LIMITS[c.path]!), [min, max] = range(), input = el('input', { type: 'range', min: String(min), max: String(max), step: String(c.step) }), out = el('output')
      const show = (v: number) => { out.textContent = c.show?.(v) ?? String(v) }
      input.oninput = () => { show(input.valueAsNumber); set(c.path, input.valueAsNumber) }
      this.updates.push(() => { [input.min, input.max] = range().map(String) as [string, string]; input.value = String(get(c.path)); show(input.valueAsNumber) })
      return el('label', { className: 'slider' }, el('span', {}, c.label), out, input)
    }
    if (c.kind === 'check') {
      const input = el('input', { type: 'checkbox' })
      input.onchange = () => set(c.path, input.checked)
      this.updates.push(() => { input.checked = get(c.path) as boolean })
      return el('label', { className: 'check' }, input, c.label)
    }
    if (c.kind === 'few' || c.kind === 'side') {
      const id = c.path.replaceAll('.', '-'), now = String(get(c.path)), pick = (v: string) => set(c.path, v), p = c.kind === 'few' ? segments(c.label, id, c.items, now, pick) : rose(c.label, id, now, pick, c.free)
      this.updates.push(() => p.set(String(get(c.path))))
      return p.root
    }
    if (c.kind === 'choice') {
      const options = (items: Choice['items']) => items.map(([value, text]) => el('option', { value }, text))
      const select = el('select', {}, ...options(c.items), ...(c.groups ?? []).map(g => el('optgroup', { label: g.title }, ...options(g.items))))
      select.onchange = () => set(c.path, select.value)
      this.updates.push(() => { select.value = (get(c.path) as string | undefined) ?? '' })
      return el('label', { className: 'choice' }, c.label, select)
    }
    const row = el('span')
    this.updates.push(() => {
      const value = get(c.path) as string | string[], list = Array.isArray(value) ? value : [value], shown = [...row.querySelectorAll('input')]
      // Keep the inputs while a colour picker is open on one of them.
      if (shown.length === list.length) { shown.forEach((e, i) => { if (e.value !== list[i]) e.value = list[i]! }); return }
      row.replaceChildren(...list.map((colour, i) => {
        const input = el('input', { type: 'color', value: colour, ariaLabel: list.length > 1 ? `${c.label}, цвет ${i + 1}` : c.label })
        input.oninput = () => { const now = [...row.querySelectorAll('input')].map(e => e.value); set(c.path, Array.isArray(get(c.path)) ? now : input.value) }
        return input
      }))
    })
    return el('div', { className: 'colours' }, el('span', {}, c.label), row)
  }
}

export const plural = (n: number, one: string, few: string, many: string): string => `${n.toLocaleString('ru')} ${{ one, few }[new Intl.PluralRules('ru').select(n) as string] ?? many}`
