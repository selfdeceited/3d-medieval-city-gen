import { defaultOptions, PRESETS, type StyleOptions } from '../core/options.ts'

type Path = string
interface Slider { kind: 'slider'; path: Path; label: string; min: number; max: number; step: number; show?: (v: number) => string }
interface Check { kind: 'check'; path: Path; label: string }
interface Choice { kind: 'choice'; path: Path; label: string; items: [string, string][] }
interface Colours { kind: 'colours'; path: Path; label: string }
type Control = Slider | Check | Choice | Colours

const percent = (v: number) => `${Math.round(v * 100)}%`
const metres = (v: number) => `${v.toLocaleString('ru')} м`
const share = (path: Path, label: string): Slider => ({ kind: 'slider', path, label, min: 0, max: 1, step: 0.01, show: percent })
const factor = (path: Path, label: string, min: number, max: number): Slider => ({ kind: 'slider', path, label, min, max, step: 0.05, show: percent })

const GROUPS: { title: string; open?: boolean; controls: Control[] }[] = [
  {
    title: 'Дома', open: true, controls: [
      factor('buildings.heightScale', 'Высота этажа', 0.6, 1.8),
      { kind: 'slider', path: 'buildings.minFloors', label: 'Этажей на окраине', min: 1, max: 6, step: 1 },
      { kind: 'slider', path: 'buildings.maxFloors', label: 'Этажей у площади', min: 1, max: 8, step: 1 },
      share('buildings.centreBias', 'Рост к центру'),
      share('buildings.stone', 'Каменные дома'),
      { kind: 'colours', path: 'buildings.wallColours', label: 'Стены' },
      share('buildings.colourVariation', 'Разброс цвета'),
    ],
  },
  {
    title: 'Крыши', controls: [
      { kind: 'slider', path: 'buildings.roofPitch', label: 'Уклон', min: 15, max: 65, step: 1, show: v => `${v}°` },
      { kind: 'choice', path: 'buildings.roofCover', label: 'Покрытие', items: [['tile', 'Черепица'], ['slate', 'Сланец'], ['thatch', 'Солома'], ['shingle', 'Дранка']] },
      share('buildings.roofs.gable', 'Двускатные'), share('buildings.roofs.hip', 'Вальмовые'),
      share('buildings.roofs.pyramid', 'Шатровые'), share('buildings.roofs.flat', 'Плоские'),
      { kind: 'colours', path: 'buildings.roofColours', label: 'Цвета' },
    ],
  },
  {
    title: 'Детали фасада', controls: [
      share('buildings.timber', 'Дома с фахверком'),
      { kind: 'colours', path: 'buildings.timberColour', label: 'Балки' },
      { kind: 'slider', path: 'buildings.jetty', label: 'Нависание этажей', min: 0, max: 0.6, step: 0.02, show: metres },
      { kind: 'check', path: 'buildings.windows', label: 'Окна' },
      { kind: 'check', path: 'buildings.chimneys', label: 'Трубы' },
    ],
  },
  {
    title: 'Замок и храмы', controls: [
      factor('landmarks.heightScale', 'Высота', 0.6, 1.8),
      { kind: 'colours', path: 'landmarks.stoneColour', label: 'Камень' }, { kind: 'colours', path: 'landmarks.roofColour', label: 'Крыши' },
    ],
  },
  {
    title: 'Стены и башни', controls: [
      { kind: 'slider', path: 'walls.height', label: 'Высота стен', min: 4, max: 20, step: 0.5, show: metres },
      { kind: 'slider', path: 'walls.towerHeight', label: 'Высота башен', min: 6, max: 32, step: 0.5, show: metres },
      { kind: 'choice', path: 'walls.towerRoof', label: 'Верх башен', items: [['cone', 'Шатёр'], ['open', 'Открытая площадка']] },
      { kind: 'check', path: 'walls.battlements', label: 'Зубцы' },
      { kind: 'colours', path: 'walls.stoneColour', label: 'Камень' }, { kind: 'colours', path: 'walls.roofColour', label: 'Шатры' },
    ],
  },
  {
    title: 'Окружение', controls: [
      share('environment.relief', 'Рельеф'), share('environment.trees', 'Деревья'),
      { kind: 'colours', path: 'environment.grassColour', label: 'Трава' }, { kind: 'colours', path: 'environment.fieldColours', label: 'Поля' },
      { kind: 'colours', path: 'environment.roadColour', label: 'Дороги' }, { kind: 'colours', path: 'environment.waterColour', label: 'Вода' },
    ],
  },
]

const read = (o: StyleOptions, path: Path): unknown => path.split('.').reduce<unknown>((v, k) => (v as Record<string, unknown>)[k], o)
function write(o: StyleOptions, path: Path, value: unknown): void {
  const keys = path.split('.'), last = keys.pop()!
  ;(keys.reduce<unknown>((v, k) => (v as Record<string, unknown>)[k], o) as Record<string, unknown>)[last] = value
}
function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...children: (Node | string)[]): HTMLElementTagNameMap[K] {
  const e = Object.assign(document.createElement(tag), props)
  e.append(...children)
  return e
}

/** Builds the settings panel. Every change produces a fresh copy of the options. */
export function settingsPanel(root: HTMLElement, initial: StyleOptions, changed: (o: StyleOptions) => void): void {
  let options = structuredClone(initial), preset = PRESETS.find(p => JSON.stringify(p.options) === JSON.stringify(initial)) ?? PRESETS[0]!
  const refresh: (() => void)[] = []
  const emit = () => changed(structuredClone(options))
  const set = (path: Path, value: unknown) => { write(options, path, value); emit() }
  const useOptions = (o: StyleOptions) => { options = structuredClone(o); refresh.forEach(f => f()); emit() }

  const buttons = PRESETS.map(p => el('button', { type: 'button', onclick: () => { preset = p; useOptions({ ...p.options, seed: options.seed }) } }, p.title)), hint = el('p', { className: 'preset-hint' })
  refresh.push(() => { hint.textContent = preset.hint; buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(PRESETS[i] === preset))) })
  root.append(
    el('div', { className: 'presets', role: 'group', ariaLabel: 'Пресеты' }, ...buttons), hint,
    el('div', { className: 'tools' },
      el('button', { type: 'button', title: 'Те же улицы, другие дома', onclick: () => { options.seed = 1 + Math.floor(Math.random() * 1e6); emit() } }, 'Перемешать'),
      el('button', { type: 'button', title: 'Вернуть значения пресета', onclick: () => useOptions({ ...preset.options, seed: defaultOptions().seed }) }, 'Сбросить')),
    ...GROUPS.map(g => el('details', { open: g.open ?? false }, el('summary', {}, g.title), el('div', {}, ...g.controls.map(control)))),
  )
  refresh.forEach(f => f())

  function control(c: Control): HTMLElement {
    if (c.kind === 'slider') {
      const input = el('input', { type: 'range', min: String(c.min), max: String(c.max), step: String(c.step) }), out = el('output')
      const show = (v: number) => { out.textContent = c.show?.(v) ?? String(v) }
      input.oninput = () => { show(input.valueAsNumber); set(c.path, input.valueAsNumber) }
      refresh.push(() => { input.value = String(read(options, c.path)); show(input.valueAsNumber) })
      return el('label', { className: 'slider' }, el('span', {}, c.label), out, input)
    }
    if (c.kind === 'check') {
      const input = el('input', { type: 'checkbox' })
      input.onchange = () => set(c.path, input.checked)
      refresh.push(() => { input.checked = read(options, c.path) as boolean })
      return el('label', { className: 'check' }, input, c.label)
    }
    if (c.kind === 'choice') {
      const select = el('select', {}, ...c.items.map(([value, text]) => el('option', { value }, text)))
      select.onchange = () => set(c.path, select.value)
      refresh.push(() => { select.value = read(options, c.path) as string })
      return el('label', { className: 'choice' }, c.label, select)
    }
    const row = el('span')
    refresh.push(() => {
      const value = read(options, c.path) as string | string[], list = Array.isArray(value) ? value : [value]
      row.replaceChildren(...list.map((colour, i) => {
        const input = el('input', { type: 'color', value: colour, ariaLabel: list.length > 1 ? `${c.label}, цвет ${i + 1}` : c.label })
        input.oninput = () => set(c.path, Array.isArray(value) ? [...row.querySelectorAll('input')].map(e => e.value) : input.value)
        return input
      }))
    })
    return el('div', { className: 'colours' }, el('span', {}, c.label), row)
  }
}
