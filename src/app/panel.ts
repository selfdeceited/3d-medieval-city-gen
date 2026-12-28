import type { Edits } from '../core/edits.ts'
import { countEdits } from '../core/edits.ts'
import { CHOICES, defaultOptions, landRange, PRESETS, type LandShape, type StyleOptions } from '../core/options.ts'
import { chooseOption, readOption, withPreset, writeOption } from '../core/restyle.ts'
import { NO_STAIRS } from '../core/stairs.ts'
import { degreeTitle } from '../core/fantasy.ts'
import { GROUP_TITLES, KINDS, type Kind, type KindGroup } from '../core/trades.ts'
import { thingPanel, type ThingActions } from './thingPanel.ts'
import type { ThingKind } from '../core/things.ts'
import { drawn, GRADES, LEVELS, levelOf, type Graphics, type Look } from './graphics.ts'
import { planHills } from '../core/land.ts'
import { ICONS, Rail, svg } from './rail.ts'
import { el, factor, Form, metres, percent, plural, share, type Control } from './form.ts'

export const degree = (v: number): string => (v > 0 ? `${percent(v)}, ${degreeTitle(v)}` : degreeTitle(v))
/** One tab of a page: its name, what is in it, and an id. */
type Part = [title: string, nodes: (Node | string)[], id?: string]
/** A small house in the colours and with the roof of a style. */
function homeOf({ buildings: b }: StyleOptions): SVGElement {
  const wall = b.brick > 0.5 ? b.brickColours[0]! : b.wallColours[0]!, roof = b.roofColours[0]!, box = (y: number) => svg('path', { d: `M7 ${y}h22V25H7z`, fill: wall }), door = svg('path', { d: 'M16 25v-6h4v6z', fill: '#3b332c' })
  const top = b.roofs.flat > 0.5 ? [svg('path', { d: 'M6 10h24v2.500H6z', fill: wall }), ...(b.domes > 0.15 ? [svg('path', { d: 'M12 10a6 6 0 0 1 12 0z', fill: roof })] : [])] : b.corners > 0.3 ? [svg('path', { d: 'M1 13q9-1.500 13-9h8q4 7.500 13 9l-2 1.500H3z', fill: roof })] : b.gables === 'stepped' ? [svg('path', { d: 'M7 13V10h3V7h3V4h3V2h4v2h3v3h3v3h3v3z', fill: wall }), svg('path', { d: 'M27 7l6 6h-4v-3h-2z', fill: roof })] : [svg('path', { d: `M3 14L18 ${b.roofPitch > 45 ? 1 : b.roofPitch > 30 ? 4 : 7}L33 14z`, fill: roof })]
  return svg('svg', { viewBox: '0 0 36 26', 'aria-hidden': 'true' }, box(b.roofs.flat > 0.5 ? 11 : 13), ...top, door)
}
const GROUPS: { id?: string; title: string; controls: Control[] }[] = [
  { id: 'fantasy', title: 'Фэнтези', controls: [
    { kind: 'few', path: 'fantasy.kind', label: 'Характер', items: [['elven', 'Эльфы', 'leaf', 'Эльфийский'], ['dwarven', 'Дварфы', 'hammer', 'Дварфийский'], ['arcane', 'Маги', 'spark', 'Город магов']] },
    { kind: 'slider', path: 'fantasy.degree', label: 'Степень', step: 0.05, show: degree },
  ] },
  {
    title: 'Стены', controls: [
      share('buildings.wards', 'Различие районов'),
      factor('buildings.heightScale', 'Высота этажа'),
      { kind: 'slider', path: 'buildings.minFloors', label: 'Этажей на окраине', step: 1 },
      { kind: 'slider', path: 'buildings.maxFloors', label: 'Этажей у площади', step: 1 },
      share('buildings.centreBias', 'Рост к центру'),
      share('buildings.stone', 'Каменные дома'), share('buildings.brick', 'Кирпичные дома'),
      share('buildings.logs', 'Срубы'), share('buildings.planks', 'Дощатые дома'), share('buildings.base', 'Каменный первый этаж'),
      { kind: 'colours', path: 'buildings.wallColours', label: 'Стены' }, { kind: 'colours', path: 'buildings.brickColours', label: 'Кирпич' },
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
      { kind: 'choice', path: 'buildings.gables', label: 'Фронтоны', items: CHOICES.gables },
      { kind: 'slider', path: 'buildings.eaves', label: 'Вынос крыши', step: 0.05, show: metres },
      share('buildings.roofCurve', 'Изгиб скатов'), share('buildings.corners', 'Загнутые углы'), share('buildings.roofStones', 'Камни на пологих крышах'), share('buildings.domes', 'Купола на плоских крышах'), share('buildings.terraces', 'Навесы на плоских крышах'),
      { kind: 'colours', path: 'buildings.roofColours', label: 'Цвета' },
    ],
  },
  {
    title: 'Фасады', controls: [
      { kind: 'few', path: 'buildings.openings', label: 'Окна и двери', items: [['square', 'Прямые', 'square', 'Прямоугольные'], ['round', 'Арочные', 'arch'], ['pointed', 'Стрельчатые', 'lancet']] },
      share('buildings.carving', 'Резные наличники'), share('buildings.balconies', 'Балконы'),
      share('buildings.lattice', 'Резные решётки'), share('buildings.turrets', 'Угловые башенки'), share('buildings.finials', 'Кованые шпили'),
      share('buildings.timber', 'Дома с фахверком'),
      { kind: 'colours', path: 'buildings.timberColour', label: 'Балки' }, { kind: 'few', path: 'buildings.framing', label: 'Рисунок балок', items: [['braced', 'С раскосами', 'braced'], ['posts', 'Только стойки', 'posts']] },
      { kind: 'slider', path: 'buildings.jetty', label: 'Нависание этажей', step: 0.02, show: metres },
      { kind: 'check', path: 'buildings.windows', label: 'Окна' },
      { kind: 'check', path: 'buildings.chimneys', label: 'Трубы' },
    ],
  },
  {
    title: 'Замок и храмы', controls: [
      { kind: 'choice', path: 'landmarks.temple', label: 'Храмы', items: CHOICES.temple }, { kind: 'choice', path: 'landmarks.masonry', label: 'Кладка', items: CHOICES.masonry },
      { kind: 'choice', path: 'landmarks.cathedral', label: 'Собор', items: CHOICES.cathedral }, { kind: 'choice', path: 'landmarks.castle', label: 'Замок', items: CHOICES.castle },
      factor('landmarks.heightScale', 'Высота'),
      { kind: 'colours', path: 'landmarks.stoneColour', label: 'Камень' }, { kind: 'colours', path: 'landmarks.roofColour', label: 'Крыши' },
    ],
  },
  {
    id: 'walls', title: 'Стены и башни', controls: [
      { kind: 'slider', path: 'walls.height', label: 'Высота стен', step: 0.5, show: metres },
      { kind: 'slider', path: 'walls.towerHeight', label: 'Высота башен', step: 0.5, show: metres },
      { kind: 'choice', path: 'walls.towerRoof', label: 'Верх башен', items: CHOICES.towerRoof },
      { kind: 'check', path: 'walls.battlements', label: 'Зубцы' }, { kind: 'choice', path: 'walls.material', label: 'Материал стен', items: CHOICES.rampart },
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
  { id: 'weather', title: 'Погода', controls: [
    { kind: 'choice', path: 'weather.kind', label: 'Погода', items: CHOICES.weather }, share('weather.power', 'Сила непогоды и облачность'),
    share('weather.wind', 'Ветер'), { kind: 'side', path: 'weather.from', label: 'Откуда дует' },
  ] },
  { id: 'water', title: 'Вода', controls: [] },
  { id: 'night', title: 'Ночь', controls: [factor('night.lamps', 'Свет фонарей и огня'), share('night.dark', 'Темнота')] },
  {
    title: 'Зелень', controls: [
      share('environment.trees', 'Деревья'), { kind: 'choice', path: 'environment.flora', label: 'Какие деревья', items: CHOICES.flora },
      { kind: 'colours', path: 'environment.grassColour', label: 'Трава' }, { kind: 'colours', path: 'environment.fieldColours', label: 'Поля' },
      { kind: 'colours', path: 'environment.roadColour', label: 'Голая земля' }, { kind: 'colours', path: 'environment.waterColour', label: 'Вода' },
    ],
  },
]

const signed = (v: number) => `${v > 0 ? '+' : ''}${metres(v)}`

export interface PanelActions extends ThingActions {
  changed: (o: StyleOptions) => void
  graphics: Graphics
  setGraphics: (g: Graphics) => void
  /** Go to the next building of a kind. */
  find: (kind: Kind) => void
  dropEdits: () => void
  /** Starts repairing the land by hand. */
  mendLand: () => void
  /** The list of own models. */
  own: HTMLElement
  /** The panel became wider or narrower. */
  resized: () => void
}
export interface Panel {
  /** A city without a citadel has no castle hill. */
  city: (info: { citadel: boolean; planned: boolean; lanes: boolean; watch: { bridges: boolean; chains: boolean }; radius: number; sea: boolean; wet: boolean; flow: unknown }) => void
  /** Where the plan of the open town is, if it has one. */
  plan: (href: string | null) => void
  /** Shows options that came from a file. */
  show: (o: StyleOptions) => void
  /** Number of buildings of each kind in the city now. */
  count: (kinds: ReadonlyMap<Kind, number>, things: ReadonlyMap<ThingKind, number>) => void
  edits: (e: Edits) => void
  /** Another filter was chosen in the photo mode. */
  look: (l: Look) => void
  /** Sets one option from outside the panel. */
  set: (path: string, value: unknown) => void
}

/** Builds the settings panel. Every change produces a fresh copy of the options. */
export function settingsPanel(root: HTMLElement, initial: StyleOptions, { changed, find, dropEdits, graphics: firstGraphics, setGraphics, ...act }: PanelActions): Panel {
  /** What a preset decides; the rest belongs to the user. */
  const styled = (o: StyleOptions) => JSON.stringify({ ...o, seed: 0, things: 0, land: 0, night: 0, weather: 0, water: 0, fantasy: 0 }), presetOf = (o: StyleOptions) => PRESETS.find(p => styled(p.options) === styled(o))
  let options = structuredClone(initial), preset = presetOf(initial) ?? PRESETS[0]!
  const emit = () => changed(structuredClone(options))
  const form = new Form({ get: path => readOption(options, path), set: (path, value) => {
    chooseOption(options, path, value, radius)
    if (/^(roads\.(main|street|square|country)|fantasy\.kind|land\.shape|environment\.relief)$/.test(path)) { form.refresh(); showLand() }
    emit()
  } })
  let citadel = true, planned = false, radius = 300, wet = { sea: true, wet: true, flow: true }
  const has = (...s: LandShape[]) => s.includes(options.land.shape), land: [HTMLElement, () => boolean][] = ([
    // The plan has drawn the hills of its town, so here only mountains around it are left to choose. A shape from an older file stays in sight.
    [{ kind: 'choice', path: 'land.shape', label: 'Местность', items: CHOICES.land }, () => !planned || has('hill', 'mesa', 'slope')],
    [{ kind: 'few', path: 'land.shape', label: 'Горы за городом', items: [['plain', 'Нет', 'flat'], ['foothill', 'С одной стороны', 'peak'], ['valley', 'С двух сторон', 'valley']] }, () => planned && !has('hill', 'mesa', 'slope')],
    [{ kind: 'slider', path: 'land.height', label: 'Перепад высоты', step: 5, show: metres, range: () => landRange(options.land.shape) }, () => !has('plain')],
    [{ kind: 'side', path: 'land.side', label: 'С какой стороны выше', free: ['auto', 'Авто', 'Выберется сама'] }, () => has('slope', 'foothill')],
    [share('land.snow', 'Снег на вершинах'), () => has('foothill', 'valley')],
    [{ kind: 'slider', path: 'land.castle', label: 'Холм под замком', step: 1, show: metres }, () => citadel],
    [share('land.steep', 'Крутизна замкового холма'), () => citadel],
    [share('environment.relief', 'Мелкие холмы'), () => !planned],
    [{ kind: 'slider', path: 'environment.relief', label: 'Высота холмов плана', step: 0.01, show: v => percent(planHills(v)) }, () => planned],
  ] as [Control, () => boolean][]).map(([c, when]) => [form.control(c), when]), byPlan = el('div', { className: 'by-plan' }, el('p', { className: 'note' }, 'Холмы, реки и берег этого города заданы его планом.')), toPlan = el('a', { className: 'button' }, 'Изменить на плане'), noCastle = el('p', { className: 'note' }, 'В этом городе нет цитадели, поэтому холма под замком тоже нет.')
  const draws = form.control({ kind: 'check', path: 'watch.bridges', label: 'Подъёмные мосты подняты' }), chains = form.control({ kind: 'check', path: 'watch.chains', label: 'Цепь у входа в гавань поднята' })
  const stairs = form.control({ kind: 'slider', path: 'roads.stairs', label: 'Лестницы на улочках круче', step: 0.02, show: v => (v >= NO_STAIRS ? 'нет' : percent(v)) })
  const showLand = () => { for (const [row, when] of land) row.hidden = !when(); noCastle.hidden = citadel; byPlan.hidden = !planned }
  const water: [HTMLElement, () => boolean][] = ([
    [factor('water.flow', 'Скорость течения'), () => wet.flow],
    [factor('water.waves', 'Волны'), () => wet.wet],
    [{ kind: 'slider', path: 'water.level', label: 'Уровень воды', step: 0.05, show: signed }, () => wet.wet],
    [{ kind: 'slider', path: 'water.tide', label: 'Размах прилива', step: 0.05, show: v => metres(Math.round(v * 200) / 100) }, () => wet.sea],
  ] as [Control, () => boolean][]).map(([c, when]) => [form.control(c), when]), waterNote = el('p', { className: 'note' })
  const showWater = () => { for (const [row, when] of water) row.hidden = !when(); waterNote.textContent = wet.sea ? 'Прилив самый высокий в 4 и 16 часов, отлив в 10 и 22.' : wet.wet ? 'Приливы бывают только в городах у моря.' : 'В этом городе нет ни реки, ни моря.' }

  // Belongs to this computer, so it has a form of its own and is not reset with the city.
  let graphics = firstGraphics
  const look = new Form({ get: path => graphics[path as keyof Graphics], set: (path, value) => { graphics = { ...graphics, [path]: value }; showGraphics(); setGraphics(graphics) } })
  const levels = LEVELS.map(l => el('button', { type: 'button', onclick: () => { graphics = { ...graphics, ...l.graphics }; showGraphics(); setGraphics(graphics) } }, l.title)), levelHint = el('p', { className: 'note' })
  const showGraphics = () => { const now = levelOf(graphics); levels.forEach((b, i) => b.setAttribute('aria-pressed', String(LEVELS[i] === now))); levelHint.textContent = now?.hint ?? 'Свой набор эффектов'; look.refresh(); penRows.forEach(r => { r.hidden = !drawn(graphics.grade) }) }
  const graphicsRows = ([
    { kind: 'check', path: 'motion', label: 'Движение: вода, ветер, осадки' }, { kind: 'check', path: 'clouds', label: 'Облака и их тени' },
    { kind: 'check', path: 'corners', label: 'Мягкие тени в углах' }, { kind: 'check', path: 'glow', label: 'Сияние и лучи солнца' }, { kind: 'check', path: 'mirror', label: 'Город отражается в воде' },
    { kind: 'few', path: 'shadows', label: 'Чёткость теней', items: [['2048', 'Низкая', 'coarse'], ['4096', 'Средняя', 'middle'], ['8192', 'Высокая', 'fine']] }, { kind: 'check', path: 'sharp', label: 'Полная чёткость экрана' },
    { kind: 'choice', path: 'grade', label: 'Фильтр картинки', items: GRADES },
  ] as Control[]).map(c => look.control(c))
  const penRows = ([{ kind: 'slider', path: 'lines', label: 'Контур', step: 0.05, range: [0, 1.5], show: percent }, { kind: 'check', path: 'worn', label: 'Старые края листа' }] as Control[]).map(c => look.control(c))
  const extra: Record<string, () => (Node | string)[]> = {
    roads: () => [stairs],
    walls: () => [draws, chains],
    fantasy: () => [el('p', { className: 'note' }, 'Накладывается на любой стиль. До 30% меняются в основном цвета, до 60% дома и башни, дальше появляются чудеса. Сказочных предметов на улицах тоже становится больше.')], trades: () => [found], things: () => things.root, land: () => [byPlan, ...land.map(([row]) => row), noCastle, el('button', { type: 'button', id: 'mend-land', title: 'Разгладить, выровнять, поднять или опустить землю в одном месте', onclick: () => act.mendLand() }, 'Поправить участок')], water: () => [...water.map(([row]) => row), waterNote],
  }
  const buttons = PRESETS.map(p => el('button', { type: 'button', onclick: () => { preset = p; useOptions(withPreset(p.options, options)) } }, homeOf(p.options), p.title)), hint = el('p', { className: 'preset-hint' })
  const refresh = () => { hint.textContent = preset.hint; buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(PRESETS[i] === preset))); form.refresh(); showLand(); showWater() }
  const useOptions = (o: StyleOptions) => { options = structuredClone(o); refresh(); emit() }

  const editText = el('span'), editLine = el('div', { className: 'edit-line', hidden: true }, editText, el('button', { type: 'button', id: 'drop-edits', onclick: dropEdits }, 'Сбросить правки'))
  const found = el('div', { id: 'kinds' }), things = thingPanel(form, () => options.things, emit, act)
  const group = (title: string): Part => { const g = GROUPS.find(o => o.title === title)!; return [title, [...g.controls.map(c => form.control(c)), ...(extra[g.id ?? '']?.() ?? [])]] }
  const pages = ([
    ['style', 'Стиль', 'style', [
      ['Стиль', [el('div', { className: 'presets tiles', role: 'group', ariaLabel: 'Пресеты' }, ...buttons), hint, el('div', { className: 'tools' },
        el('button', { type: 'button', title: 'Те же улицы, другие дома', onclick: () => { options.seed = 1 + Math.floor(Math.random() * 1e6); emit() } }, 'Перемешать'),
        el('button', { type: 'button', title: 'Вернуть значения пресета', onclick: () => useOptions({ ...preset.options, seed: defaultOptions().seed }) }, 'Сбросить'))]],
      group('Фэнтези')]],
    ['houses', 'Дома', 'house', [group('Стены'), group('Крыши'), group('Фасады'), group('Заведения')]],
    ['keep', 'Крепость', 'keep', [group('Замок и храмы'), group('Стены и башни')]],
    ['streets', 'Улицы', 'street', [group('Дороги'), group('Предметы'), ['Свои модели', [act.own], 'own']]],
    ['nature', 'Природа', 'tree', [group('Рельеф'), group('Вода'), group('Зелень')]],
    ['sky', 'Небо', 'sky', [group('Погода'), group('Ночь')]],
    ['graphics', 'Графика', 'screen', [['Графика', [el('div', { className: 'presets', role: 'group', ariaLabel: 'Качество графики' }, ...levels), levelHint, ...graphicsRows, ...penRows, el('p', { className: 'note' }, 'Хранится на этом компьютере, а не в файле города.')], 'graphics']]],
  ] as [string, string, keyof typeof ICONS, Part[]][]).map(([id, name, icon, parts]) => {
    const shown = parts.map(([title, nodes, key]) => { const e = el('div', { className: 'part' }, ...nodes); e.dataset.part = title; if (key) e.id = key; return e })
    const chips = parts.map(([title], i) => el('button', { type: 'button', onclick: () => pick(i) }, title)), body = el('div', { className: 'page-body' }, ...shown)
    const pick = (n: number) => { shown.forEach((e, i) => { e.hidden = i !== n }); chips.forEach((b, i) => b.setAttribute('aria-pressed', String(i === n))); body.scrollTop = 0 }
    pick(0)
    return { id, name, icon, page: el('section', { className: 'page' }, el('h2', {}, name), ...(parts.length > 1 ? [el('div', { className: 'chips', role: 'group', ariaLabel: name }, ...chips)] : []), body) }
  })
  const body = el('div', { id: 'panel-body' }, ...pages.map(o => o.page), editLine), rail = new Rail('Разделы', pages, innerWidth < 760 ? null : 'style', now => { root.classList.toggle('closed', !now); act.resized() }, 'panel')
  root.append(body, rail.root)
  refresh()
  showGraphics()

  return {
    plan: href => { if (href) { toPlan.href = href; byPlan.append(toPlan) } else toPlan.remove() },
    city: info => { ({ citadel, planned, radius } = info); wet = { sea: info.sea, wet: info.wet, flow: !!info.flow }; stairs.hidden = !info.lanes; draws.hidden = !info.watch.bridges; chains.hidden = !info.watch.chains; showLand(); showWater() },
    look: l => { if ((Object.keys(l) as (keyof Look)[]).every(k => graphics[k] === l[k])) return; graphics = { ...graphics, ...l }; showGraphics(); setGraphics(graphics) },
    set: (path, value) => { writeOption(options, path, value); form.refresh(); emit() },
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
      const { houses, districts, places, streets, site, swaps, halls } = countEdits(e)
      things.edits(e)
      editText.textContent = `Изменено: ${[houses + halls ? plural(houses + halls, 'здание', 'здания', 'зданий') : '', districts ? plural(districts, 'квартал', 'квартала', 'кварталов') : '', places ? `предметы в ${plural(places, 'месте', 'местах', 'местах')}` : '', streets ? `улицы: ${plural(streets, 'правка', 'правки', 'правок')}` : '', site ? `место: ${plural(site, 'правка', 'правки', 'правок')}` : '', swaps ? `замены предметов: ${swaps}` : ''].filter(Boolean).join(', ')}`
      editLine.hidden = !houses && !districts && !places && !streets && !site && !swaps && !halls
    },
  }
}
