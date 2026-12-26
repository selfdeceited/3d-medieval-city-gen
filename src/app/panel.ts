import type { Edits } from '../core/edits.ts'
import { countEdits } from '../core/edits.ts'
import { CHOICES, defaultOptions, landHeight, landRange, NATURAL, PRESETS, type LandShape, type Paving, type StyleOptions } from '../core/options.ts'
import { GROUP_TITLES, KINDS, type Kind, type KindGroup } from '../core/trades.ts'
import { thingPanel, type ThingActions } from './thingPanel.ts'
import type { ThingKind } from '../core/things.ts'
import { el, factor, Form, metres, percent, plural, share, type Control } from './form.ts'

const GROUPS: { id?: string; title: string; open?: boolean; controls: Control[] }[] = [
  {
    title: 'Дома', open: true, controls: [
      factor('buildings.heightScale', 'Высота этажа'),
      { kind: 'slider', path: 'buildings.minFloors', label: 'Этажей на окраине', step: 1 },
      { kind: 'slider', path: 'buildings.maxFloors', label: 'Этажей у площади', step: 1 },
      share('buildings.centreBias', 'Рост к центру'),
      share('buildings.stone', 'Каменные дома'),
      { kind: 'colours', path: 'buildings.wallColours', label: 'Стены' },
      share('buildings.colourVariation', 'Разброс цвета'),
    ],
  },
  { id: 'trades', title: 'Заведения', controls: [share('trades.workshops', 'Мастерские'), share('trades.shops', 'Лавки'), factor('trades.civic', 'Общественные здания')] },
  {
    title: 'Крыши', controls: [
      { kind: 'slider', path: 'buildings.roofPitch', label: 'Уклон', step: 1, show: v => `${v}°` },
      { kind: 'choice', path: 'buildings.roofCover', label: 'Покрытие', items: CHOICES.cover },
      share('buildings.roofs.gable', 'Двускатные'), share('buildings.roofs.hip', 'Вальмовые'),
      share('buildings.roofs.pyramid', 'Шатровые'), share('buildings.roofs.flat', 'Плоские'),
      { kind: 'colours', path: 'buildings.roofColours', label: 'Цвета' },
    ],
  },
  {
    title: 'Детали фасада', controls: [
      share('buildings.timber', 'Дома с фахверком'),
      { kind: 'colours', path: 'buildings.timberColour', label: 'Балки' },
      { kind: 'slider', path: 'buildings.jetty', label: 'Нависание этажей', step: 0.02, show: metres },
      { kind: 'check', path: 'buildings.windows', label: 'Окна' },
      { kind: 'check', path: 'buildings.chimneys', label: 'Трубы' },
    ],
  },
  {
    title: 'Замок и храмы', controls: [
      factor('landmarks.heightScale', 'Высота'),
      { kind: 'colours', path: 'landmarks.stoneColour', label: 'Камень' }, { kind: 'colours', path: 'landmarks.roofColour', label: 'Крыши' },
    ],
  },
  {
    title: 'Стены и башни', controls: [
      { kind: 'slider', path: 'walls.height', label: 'Высота стен', step: 0.5, show: metres },
      { kind: 'slider', path: 'walls.towerHeight', label: 'Высота башен', step: 0.5, show: metres },
      { kind: 'choice', path: 'walls.towerRoof', label: 'Верх башен', items: CHOICES.towerRoof },
      { kind: 'check', path: 'walls.battlements', label: 'Зубцы' },
      { kind: 'colours', path: 'walls.stoneColour', label: 'Камень' }, { kind: 'colours', path: 'walls.roofColour', label: 'Шатры' },
    ],
  },
  {
    id: 'roads', title: 'Дороги', controls: [
      { kind: 'choice', path: 'roads.main', label: 'Главные дороги', items: CHOICES.paving }, { kind: 'colours', path: 'roads.mainColour', label: 'Цвет главных дорог' },
      { kind: 'slider', path: 'roads.width', label: 'Ширина главных дорог', step: 0.05, show: percent },
      { kind: 'choice', path: 'roads.street', label: 'Улицы', items: CHOICES.paving }, { kind: 'colours', path: 'roads.streetColour', label: 'Цвет улиц' },
      { kind: 'choice', path: 'roads.square', label: 'Площадь', items: CHOICES.paving }, { kind: 'colours', path: 'roads.squareColour', label: 'Цвет площади' },
      { kind: 'choice', path: 'roads.country', label: 'За городом', items: CHOICES.paving }, { kind: 'colours', path: 'roads.countryColour', label: 'Цвет за городом' },
      share('roads.wear', 'Износ и грязь'), { kind: 'check', path: 'roads.kerb', label: 'Бордюр' },
    ],
  },
  { id: 'land', title: 'Рельеф', controls: [] },
  { id: 'things', title: 'Предметы', controls: [] },
  { id: 'night', title: 'Ночь', controls: [factor('night.lamps', 'Свет фонарей и огня'), share('night.dark', 'Темнота')] },
  {
    title: 'Окружение', controls: [
      share('environment.trees', 'Деревья'),
      { kind: 'colours', path: 'environment.grassColour', label: 'Трава' }, { kind: 'colours', path: 'environment.fieldColours', label: 'Поля' },
      { kind: 'colours', path: 'environment.roadColour', label: 'Голая земля' }, { kind: 'colours', path: 'environment.waterColour', label: 'Вода' },
    ],
  },
]

const read = (o: StyleOptions, path: string): unknown => path.split('.').reduce<unknown>((v, k) => (v as Record<string, unknown>)[k], o)
function write(o: StyleOptions, path: string, value: unknown): void {
  const keys = path.split('.'), last = keys.pop()!
  ;(keys.reduce<unknown>((v, k) => (v as Record<string, unknown>)[k], o) as Record<string, unknown>)[last] = value
}

export interface PanelActions extends ThingActions {
  changed: (o: StyleOptions) => void
  /** Go to the next building of a kind. */
  find: (kind: Kind) => void
  dropEdits: () => void
}
export interface Panel {
  /** A city without a citadel has no castle hill. */
  city: (info: { citadel: boolean; radius: number }) => void
  /** Shows options that came from a file. */
  show: (o: StyleOptions) => void
  /** Number of buildings of each kind in the city now. */
  count: (kinds: ReadonlyMap<Kind, number>, things: ReadonlyMap<ThingKind, number>) => void
  edits: (e: Edits) => void
}

/** Builds the settings panel. Every change produces a fresh copy of the options. */
export function settingsPanel(root: HTMLElement, initial: StyleOptions, { changed, find, dropEdits, ...act }: PanelActions): Panel {
  const presetOf = (o: StyleOptions) => PRESETS.find(p => JSON.stringify({ ...p.options, seed: 0, things: 0, land: 0, night: 0 }) === JSON.stringify({ ...o, seed: 0, things: 0, land: 0, night: 0 }))
  let options = structuredClone(initial), preset = presetOf(initial) ?? PRESETS[0]!
  const emit = () => changed(structuredClone(options))
  const form = new Form({ get: path => read(options, path), set: (path, value) => {
    write(options, path, value)
    // A new surface comes in its own colour: brick is red, earth is brown. It can be changed after that.
    if (/^roads\.(main|street|square|country)$/.test(path)) { write(options, `${path}Colour`, NATURAL[value as Paving]); form.refresh() }
    // A mountain and a town hill need different heights.
    if (path === 'land.shape') { options.land.height = landHeight(value as LandShape, radius); form.refresh(); showLand() }
    emit()
  } })
  let citadel = true, radius = 300
  const has = (...s: LandShape[]) => s.includes(options.land.shape), land: [HTMLElement, () => boolean][] = ([
    [{ kind: 'choice', path: 'land.shape', label: 'Местность', items: CHOICES.land }, () => true],
    [{ kind: 'slider', path: 'land.height', label: 'Перепад высоты', step: 5, show: metres, range: () => landRange(options.land.shape) }, () => !has('plain')],
    [{ kind: 'choice', path: 'land.side', label: 'С какой стороны выше', items: CHOICES.side }, () => has('slope', 'foothill')],
    [share('land.snow', 'Снег на вершинах'), () => has('foothill', 'valley')],
    [{ kind: 'slider', path: 'land.castle', label: 'Холм под замком', step: 1, show: metres }, () => citadel],
    [share('land.steep', 'Крутизна замкового холма'), () => citadel],
    [share('environment.relief', 'Мелкие холмы'), () => true],
  ] as [Control, () => boolean][]).map(([c, when]) => [form.control(c), when]), noCastle = el('p', { className: 'note' }, 'В этом городе нет цитадели, поэтому холма под замком тоже нет.')
  const showLand = () => { for (const [row, when] of land) row.hidden = !when(); noCastle.hidden = citadel }
  const buttons = PRESETS.map(p => el('button', { type: 'button', onclick: () => { preset = p; useOptions({ ...p.options, seed: options.seed, things: options.things, land: options.land, night: options.night }) } }, p.title)), hint = el('p', { className: 'preset-hint' })
  const refresh = () => { hint.textContent = preset.hint; buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(PRESETS[i] === preset))); form.refresh(); showLand() }
  const useOptions = (o: StyleOptions) => { options = structuredClone(o); refresh(); emit() }

  const editText = el('span'), editLine = el('div', { className: 'edit-line', hidden: true }, editText, el('button', { type: 'button', id: 'drop-edits', onclick: dropEdits }, 'Сбросить правки'))
  const found = el('div', { id: 'kinds' }), things = thingPanel(form, () => options.things, emit, act)
  root.append(
    el('div', { className: 'presets', role: 'group', ariaLabel: 'Пресеты' }, ...buttons), hint,
    el('div', { className: 'tools' },
      el('button', { type: 'button', title: 'Те же улицы, другие дома', onclick: () => { options.seed = 1 + Math.floor(Math.random() * 1e6); emit() } }, 'Перемешать'),
      el('button', { type: 'button', title: 'Вернуть значения пресета', onclick: () => useOptions({ ...preset.options, seed: defaultOptions().seed }) }, 'Сбросить')),
    editLine,
    ...GROUPS.map(g => el('details', { open: g.open ?? false }, el('summary', {}, g.title), el('div', {}, ...g.controls.map(c => form.control(c)), ...(g.id === 'trades' ? [found] : g.id === 'things' ? things.root : g.id === 'land' ? [...land.map(([row]) => row), noCastle] : [])))),
  )
  refresh()

  return {
    city: info => { ({ citadel, radius } = info); showLand() },
    show: o => { options = structuredClone(o); preset = presetOf(o) ?? preset; refresh() },
    count: (kinds, placed) => {
      things.count(placed)
      const groups = (['workshop', 'shop', 'civic', 'landmark'] as KindGroup[]).map(g => ({ g, list: (Object.keys(KINDS) as Kind[]).filter(k => KINDS[k].group === g && kinds.get(k)) })).filter(x => x.list.length)
      const focused = found.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.kind : undefined
      found.replaceChildren(el('p', { className: 'note' }, groups.length ? 'Нажмите, чтобы перейти к зданию' : 'В городе только жилые дома'), ...groups.map(({ g, list }) => el('section', {}, el('h3', {}, GROUP_TITLES[g]), el('div', {},
        ...list.map(k => { const b = el('button', { type: 'button', onclick: () => find(k) }, KINDS[k].title, el('span', {}, String(kinds.get(k)))); b.dataset.kind = k; return b })))))
      if (focused) found.querySelector<HTMLElement>(`[data-kind=${focused}]`)?.focus()
    },
    edits: e => {
      const { houses, districts, places } = countEdits(e)
      things.edits(e)
      editText.textContent = `Изменено: ${[houses ? plural(houses, 'здание', 'здания', 'зданий') : '', districts ? plural(districts, 'квартал', 'квартала', 'кварталов') : '', places ? `предметы в ${plural(places, 'месте', 'местах', 'местах')}` : ''].filter(Boolean).join(', ')}`
      editLine.hidden = !houses && !districts && !places
    },
  }
}
