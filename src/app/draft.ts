import { GREENS, type GreenKind } from '../core/city.ts'
import type { Pt } from '../core/geom.ts'
import { formOf, HALL_FORMS, type HallForm } from '../core/halls.ts'
import { footOf, type Model } from '../core/models.ts'
import { AVENUE, BRIDGE, CANAL, FABRIC, HALL, HILL, ISLE, MOLE, STREAM, STREET } from '../plan/brief.ts'
import type { Change, Edit, HallSet, PlaceKind } from '../plan/edit.ts'
import { el } from './form.ts'
import { segments, type Segment } from './pick.ts'
import { drawing, ICONS, Rail, svg } from './rail.ts'
import type { Shown } from './plans.worker.ts'
import { WARDS, WARD_TITLES, type Ward } from '../core/wards.ts'

/** Icons in a box of 16, drawn with lines. */
const ICON: Record<PlaceKind, string> = {
  market: 'M2 6.5L3.5 3h9L14 6.5zM3.5 6.5V13h9V6.5M6.5 13V9.5h3V13', castle: 'M3 13V6l5-3.5L13 6v7zM6.5 13V9.5h3V13', harbour: 'M2 9h12l-2 4H4zM8 9V2.5l4 4H8', springs: 'M4 13c-2-2.5 2-3.5 0-6s1-3 1-4M8.5 13c-2-2.5 2-3.5 0-6s1-3 1-4M13 13c-2-2.5 2-3.5 0-6s1-3 1-4', colony: 'M1.5 12h13M3 12c0-6 10-6 10 0M8 7.500V12', abbey: 'M8 2v12M4.5 5.500h7', planned: 'M2.5 2.500h11v11h-11zM8 2.500v11M2.5 8h11',
  quay: 'M8 5.500V14M5 7.500h6M2.5 9.500c.5 3 2.5 4.5 5.5 4.500s5-1.5 5.5-4.500M8 5.500a1.75 1.75 0 1 0 0-3.500a1.75 1.75 0 0 0 0 3.5', keep: 'M3 14V3h2.500v2h1.500V3h2v2h1.500V3H13v11z', entry: 'M2.5 14V7a5.5 5.5 0 0 1 11 0v7M8 13V7M5.5 9.500L8 7l2.5 2.5', hill: 'M1.5 13L6.5 4l3 5 1.5-2 3.5 6z', river: 'M2 5c2-2 4 2 6 0s4 2 6 0M2 10.500c2-2 4 2 6 0s4 2 6 0', canal: 'M4 2v12M12 2v12M6 5c1.300-1.300 2.700 1.300 4 0M6 9c1.300-1.300 2.700 1.300 4 0M6 13c1.300-1.300 2.700 1.300 4 0', isle: 'M3.5 9.500c.5-3 2.5-5 4.500-5s4 2 4.500 5zM1.500 12.500c1.5-1.300 2.700 1.300 4.300 0s2.700 1.300 4.300 0 2.700 1.300 4.400 0', bridge: 'M1.5 7h13M3 7v5M13 7v5M5 12a3 3 0 0 1 6 0M1.5 4.500h13',
  street: 'M4 14L6.500 2M12 14L9.500 2M8 13v-2M8 9V7M8 5V3.500', avenue: 'M2.500 14L5.500 2M13.500 14L10.500 2M8 14V2', outline: 'M3 5l5-3 5.500 3.500L12 12l-6.500 2L2 9.500z',
  square: 'M2.500 5.500L11 2.500l2.500 8L5 13.500zM8 6v4M6 8h4', hall: 'M2 13.500h12M3 13.500V8h10v5.500M4.500 8a3.500 3.500 0 0 1 7 0M8 4.500V2M8 13.500V10.500',
  green: 'M8 14V9M8 10.500a4.250 4.250 0 1 1 0-8.500a4.250 4.250 0 0 1 0 8.500M3.500 14h9', pond: 'M1.500 8.500c0-3 3-5 6.500-5s6.500 2 6.500 4.500-3 4.500-6.500 4.500-6.500-1-6.500-4M5 8c1-1 2 1 3 0s2 1 3 0',
  wharf: 'M1.500 4h13M4 4v8M8 4v8M12 4v8M2.750 12h2.500M6.750 12h2.500M10.750 12h2.500', mole: 'M1.500 13.500h9l3-2.500M11 10.500V5h3v5.500M10.500 5h4L12.500 2.500zM1.500 11c1.300-1.300 2.700 1.300 4 0s2 .5 3 0', ferry: 'M1.500 8.500h13l-2 3.500h-9zM4.500 8.500V5h7v3.500M2 14.500h12M8 5V2.500',
  embankment: 'M1.500 5h13M1.500 8h13M5 5v3M9.500 5v3M3 8v3h2v2h2M1.500 13.500c1.300-1.300 2.700 1.300 4 0s2.700 1.300 4 0 2.700 1.300 4 0', dock: 'M2 9.500h12l-2 3.500H4.500zM4.500 9.500V5M7 9.500V4M9.500 9.500V4M12 9.500V5M1.500 14.500h13', mill: 'M2 13.500V7l3.500-3L9 7v6.500zM12 13.500a2.500 2.500 0 1 0 0-5a2.500 2.500 0 0 0 0 5M12 7.500v7M8.750 11h6.500M4.500 13.500V10.500h2v3', quarry: 'M1.500 13.500h4v-3h3v-3h3v-3h3M2.500 7.500l4-4M4 2.500c2 0 3.500 1 4.500 2.500M9 13.500h5.500v-3', fort: 'M2 13.500h12M3 13.500V8.500h1.500V10H6V8.500h4V10h1.500V8.500H13v5M6 8.500V4h1.300v1h1.400V4H10v4.500', chain: 'M1.500 13V5h3v8M11.500 13V5h3v8M4.500 7c1.500 4 5.500 4 7 0M1.500 5V3.500h3V5M11.500 5V3.500h3V5',
  marsh: 'M1.500 12.500h13M4.500 12.500V7M3 12.500L2 8.500M6 12.500l1-3.500M11 12.500V4M9.500 12.500L8.500 7M12.500 12.500l1-4.500M11 4V2.500',
}
/** One button of the list. */
interface Tool { key: string; kind: PlaceKind; name: string; title: string; icon?: string; /** What a building starts with. */ hall?: HallSet }
const tool = (kind: PlaceKind, name: string, title: string): Tool => ({ key: kind, kind, name, title })
/** What can be added, by what one thinks of when looking for it. */
const ADD: readonly (readonly [id: string, name: string, title: string, icon: keyof typeof ICONS, tools: readonly Tool[]])[] = [
  ['parts', 'Части', 'Части города', 'market', [
    tool('market', 'Рынок', 'Площадь, вокруг которой растёт своя часть города'),
    tool('castle', 'У замка', 'Часть города у замка'),
    tool('harbour', 'У гавани', 'Часть города у гавани'),
    tool('abbey', 'У монастыря', 'Малая слобода, часто на отшибе. Сам монастырь ставится в группе «Здания»'),
    tool('springs', 'У источников', 'Квартал у бань'),
    tool('planned', 'Новый город', 'Прямые улицы по плану'),
  ]],
  ['ways', 'Улицы', 'Улицы и границы', 'street', [
    tool('street', 'Улица', 'Ещё одна улочка по нескольким точкам, концы сами примкнут к соседним улицам'),
    tool('avenue', 'Главная улица', 'По нескольким точкам. Кварталы лягут по ней, через стену встанут ворота, через воду мост'),
    tool('square', 'Площадь', 'Любой формы, по нескольким точкам. Если рынок внутри, это рыночная площадь'),
    tool('entry', 'Въезд', 'Дорога с этой стороны'),
    tool('outline', 'Граница', 'Закрепляет нынешнюю границу города, дальше её точки можно тянуть'),
  ]],
  ['halls', 'Здания', 'Здания', 'house', [
    tool('hall', 'Здание', 'Дворец, ратуша, постоялый двор или своя модель. Дома и дороги его обходят'),
    { key: 'monastery', kind: 'hall', name: 'Монастырь', title: 'Церковь, двор с галереей, сад и ограда. Можно и за городом, дорога к воротам придёт сама', icon: 'M1.500 13.500V7.500l3-2.500 3 2.500v1.500h7v4.500zM4.500 5V1.500M3 3h3M10 13.500v-2.250h2v2.250', hall: { form: 'abbey', name: 'Монастырь' } },
    { key: 'barracks', kind: 'hall', name: 'Казармы', title: 'Три длинных корпуса вокруг плаца, ворота с надвратной башней. Место от 34 на 34 м, дорога к воротам придёт сама', icon: 'M1.500 13.500V4.500h3v6h7v-6h3v9zM8 8.500V1.500l3 1.250-3 1.250', hall: { form: 'barracks', name: 'Казармы' } },
    { key: 'arsenal', kind: 'hall', name: 'Арсенал', title: 'Длинный склад оружия с большими воротами и пушками перед фасадом', icon: 'M2 9.500l9.500-4 1 2.250-9.500 4zM6 13.500a2 2 0 1 0 0-4a2 2 0 0 0 0 4M12 13h.01M13.500 13h.01M12.750 11.700h.01', hall: { form: 'arsenal', name: 'Арсенал' } },
    tool('keep', 'Замок', 'Один на город'),
    { key: 'leper', kind: 'hall', name: 'Лепрозорий', title: 'Часовня и хижины за забором с колоколом у ворот. Место ему за городом у дороги', icon: 'M2 13.500V8.500l2.500-2 2.500 2v5zM9 13.500v-3.500l2.500-1.750 2.500 1.750v3.500zM4.500 6.500v-4M3.250 3.750h2.500', hall: { form: 'leper', name: 'Лепрозорий' } },
  ]],
  ['trade', 'Торговля', 'Торговля и ремесло', 'scales', [
    { key: 'market-hall', kind: 'hall', name: 'Крытый рынок', title: 'Навес на столбах или зал на арках с прилавками, внутрь можно войти. Лучше всего рядом с площадью', icon: 'M1.500 7L8 2.500 14.500 7zM3 7v6.500M6.350 7v6.500M9.650 7v6.500M13 7v6.500M1.500 13.500h13', hall: { form: 'market', name: 'Крытый рынок' } },
    { key: 'guild', kind: 'hall', name: 'Дом гильдии', title: 'Высокий дом со ступенчатым фронтоном и гербом ремесла над дверью', icon: 'M3 13.500V7h1.500V5H6V3.250h1.250V2h1.500v1.250H10V5h1.500v2H13v6.500zM6.500 13.500V10.500h3v3M8 6.500v1.500', hall: { form: 'guild', name: 'Дом гильдии' } },
    { key: 'customs', kind: 'hall', name: 'Таможня', title: 'Дом с башней и большими весами перед входом. Место ей у гавани или у ворот', icon: 'M2 13.500V3h1.250v1h1.250V3h1.250v10.500M5.750 7H14v6.500H2M8 13.500v-3.250h3v3.250', hall: { form: 'customs', name: 'Таможня' } },
    { key: 'granary', kind: 'hall', name: 'Зернохранилище', title: 'Высокий склад с люками и подъёмной балкой', icon: 'M3 13.500V6l5-4 5 4v7.500zM6.500 13.500v-3h3v3M7 7.500h2M8 2v3', hall: { form: 'granary', name: 'Зернохранилище' } },
    tool('mill', 'Мельница', 'Водяная мельница с колесом. Найдёт ближайший берег реки или канала, дорога придёт сама'),
    tool('quarry', 'Каменоломня', 'Карьер уступами, кран и двор каменотёсов. Нужны 78 на 62 м за городом, лучше на склоне; дорога придёт сама'),
  ]],
  ['port', 'Порт', 'Порт и берег', 'anchor', [
    tool('quay', 'Гавань', 'Причалы и дорога к ним, на берегу'),
    tool('wharf', 'Причалы', 'Проведите линию вдоль берега: малые причалы с лодками встанут по ней сами'),
    tool('embankment', 'Набережная', 'Проведите линию вдоль берега: встанет каменная стенка с мощёным ходом и лестницами к воде'),
    tool('dock', 'Верфь', 'Стапель с судном в лесах. Найдёт ближайший ровный берег, дорога придёт сама'),
    tool('mole', 'Волнолом', 'Каменная насыпь в воде с маяком на конце. От берега по ней можно пройти'),
    tool('ferry', 'Паром', 'Две точки на разных берегах. К обеим пристаням придут дороги'),
    tool('fort', 'Форт', 'Круглый форт с пушками, на берегу или в воде'),
    tool('chain', 'Цепь', 'Две точки по сторонам входа в гавань. На концах встанут башни'),
  ]],
  ['water', 'Вода', 'Вода и мосты', 'water', [
    tool('river', 'Река', 'Русло по нескольким точкам'),
    tool('canal', 'Канал', 'Идёт сквозь город: набережные и мосты встанут сами'),
    tool('pond', 'Пруд', 'Вода внутри города, по нескольким точкам. Дороги её огибают'),
    tool('isle', 'Остров', 'В море или посреди реки'),
    tool('bridge', 'Мост', 'Поперёк реки или пролива у острова, дороги придут к нему сами'),
  ]],
  ['land', 'Природа', 'Рельеф и зелень', 'hill', [
    tool('hill', 'Холм', 'Высота, которую обходят стены и дороги'),
    tool('green', 'Парк', 'Парк, луг или кладбище любой формы, по нескольким точкам. Дома его обходят'),
    tool('marsh', 'Болото', 'Топкая земля вокруг города, по нескольким точкам. Обводить можно грубо: город останется сухим, а дорога пройдёт по дамбе'),
  ]],
]
const STAGES: readonly Segment[] = [['1', 'Первая эпоха', 'one'], ['2', 'Вторая эпоха', 'two'], ['3', 'Третья эпоха', 'three']]
const icon = (kind: PlaceKind, own?: string) => drawing(own ?? ICON[kind])

export interface Host {
  shown: Shown
  picture: HTMLElement
  /** Sends the edit away. Resolves with the reason when it was refused, and with nothing when the page shows the new plan. */
  send: (e: Edit, keep: { key: string | null; known: string[] }) => Promise<string | null>
  /** The place selected after an edit, and whether to put the focus on it. */
  selected: string | null
  focus: boolean
  /** Another place was selected: its controls may belong elsewhere on the page. */
  picked: (key: string | null) => void
}
export interface Editor { tools: HTMLElement; place: HTMLElement; /** What is going on, over the map. */ status: HTMLElement; /** Selects a place or, as `district:1-3`, a part of the town. */ choose: (key: string | null) => void; chosen: () => string | null; stop: () => void }

/** What is drawn point by point, in the forms its messages need. */
const DRAWN: Partial<Record<PlaceKind, { of: string; what: string; to: string; course: string }>> = {
  river: { of: 'реки', what: 'реку', to: 'Реке', course: 'русло' }, canal: { of: 'канала', what: 'канал', to: 'Каналу', course: 'канал' }, street: { of: 'улицы', what: 'улицу', to: 'Улице', course: 'улицу' },
  avenue: { of: 'улицы', what: 'главную улицу', to: 'Улице', course: 'улицу' }, outline: { of: 'границы', what: 'границу', to: 'Границе', course: 'границу' },
  square: { of: 'площади', what: 'площадь', to: 'Площади', course: 'площадь' },
  green: { of: 'парка', what: 'парк', to: 'Парку', course: 'парк' }, pond: { of: 'пруда', what: 'пруд', to: 'Пруду', course: 'пруд' }, marsh: { of: 'болота', what: 'болото', to: 'Болоту', course: 'болото' },
  wharf: { of: 'берега', what: 'причалы', to: 'Причалам', course: 'берег' }, mole: { of: 'волнолома', what: 'волнолом', to: 'Волнолому', course: 'волнолом' }, ferry: { of: 'парома', what: 'паром', to: 'Парому', course: 'путь парома' },
  embankment: { of: 'берега', what: 'набережную', to: 'Набережной', course: 'берег' }, chain: { of: 'цепи', what: 'цепь', to: 'Цепи', course: 'путь цепи' },
}
/** Own models that are buildings, from the library of this computer. */
let buildings: Promise<Model[]> | null = null
const ownBuildings = () => (buildings ??= fetch('/api/models').then(async r => ((await r.json()) as { models: Model[] }).models.filter(m => m.sort === 'building' && !m.floats)).catch(() => { buildings = null; return [] }))

/** Handles over the picture of a plan and the controls beside it. */
export function edit({ shown, picture, send, selected, focus, picked: tell }: Host): Editor {
  const { places, view, settled } = shown, canvas = picture.querySelector('svg')!, layer = svg('g', { class: 'handles' }), off = new AbortController(), on = { signal: off.signal }
  const note = el('p', { className: 'edit-note' }), place = el('section', { className: 'place' }), tools = el('div', { className: 'add' }), status = el('div', { className: 'status' })
  note.setAttribute('role', 'status')
  /** Kinds that are drawn point by point. */
  const drawn = (k: PlaceKind) => k in DRAWN && (k !== 'outline' || !!settled.outline)
  /** Rings that their mark moves as one. */
  const whole = (k: PlaceKind | null) => k === 'square' || k === 'green' || k === 'pond' || k === 'marsh'
  /** Drawn as a ring. */
  const ringed = (k: PlaceKind | null) => k === 'outline' || k === 'square' || whole(k)
  let busy = false, adding: PlaceKind | null = null, picked: Tool | null = null, course: Pt[] = [], ghost: Pt = [0, 0], timer = 0
  canvas.append(layer)
  picture.classList.add('editing')

  const say = (text: string, bad = false) => { note.textContent = text; note.classList.toggle('bad', bad) }
  /** Metres in a pixel of the screen. */
  const unit = () => (2 * view) / (canvas.getBoundingClientRect().width || 700)
  const inside = (v: number) => Math.max(-view, Math.min(view, v))
  const point = (e: PointerEvent | MouseEvent): Pt => { const b = canvas.getBoundingClientRect(); return [Math.round(inside(((e.clientX - b.left) / b.width) * 2 * view - view)), Math.round(inside(view - ((e.clientY - b.top) / b.height) * 2 * view))] }
  const visible = (p: Pt) => Math.max(Math.abs(p[0]), Math.abs(p[1])) < view * 0.985
  const put = (e: Element, p: Pt) => e.setAttribute('transform', `translate(${p[0]} ${-p[1]}) scale(${unit()})`)
  const run = async (e: Edit, key: string | null): Promise<boolean> => {
    if (busy) return false
    busy = true
    picture.setAttribute('aria-busy', 'true')
    say('Строится…')
    const reason = await send(e, { key, known: places.map(p => p.key) })
    busy = false
    picture.removeAttribute('aria-busy')
    if (reason === null) return true
    draw()
    say(reason, true)
    return false
  }

  function handle(key: string, at: Pt, name: string, look: string, inner: Node[], pick: () => void, move: string | null): SVGElement {
    const g = svg('g', { class: `handle ${look}`, tabindex: 0, role: 'button', 'aria-label': name, 'data-key': key }, svg('circle', { r: 17, class: 'reach' }), ...inner)
    g.prepend(svg('title', {}, document.createTextNode(name)))
    put(g, at)
    let now = at, from: { x: number; y: number; at: Pt } | null = null, moved = false
    const settle = () => { if (move && moved) { moved = false; void run({ do: 'move', key: move, at: now }, selected) } }
    g.addEventListener('pointerdown', e => { if (busy || adding || (e as PointerEvent).button) return; e.preventDefault(); (g as unknown as HTMLElement).focus({ preventScroll: true }); from = { x: (e as PointerEvent).clientX, y: (e as PointerEvent).clientY, at }; g.setPointerCapture((e as PointerEvent).pointerId) }, on)
    g.addEventListener('pointermove', e => {
      const p = e as PointerEvent
      if (!from || !move || (!moved && Math.hypot(p.clientX - from.x, p.clientY - from.y) < 4)) return
      moved = true
      now = point(p)
      put(g, now)
    }, on)
    g.addEventListener('pointerup', () => { if (!from) return; from = null; if (moved) settle(); else pick() }, on)
    g.addEventListener('pointercancel', () => { from = null; moved = false; now = at; put(g, at) }, on)
    g.addEventListener('keydown', e => {
      const k = (e as KeyboardEvent).key, step = (e as KeyboardEvent).shiftKey ? 50 : 10, d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[k]
      if (busy || adding) return
      if (k === 'Enter' || k === ' ') { e.preventDefault(); pick() }
      else if (k === 'Delete' && places.find(p => p.key === key)?.removable) { e.preventDefault(); void run({ do: 'remove', key }, null) }
      else if (d && move) { e.preventDefault(); moved = true; now = [inside(now[0] + d[0]! * step), inside(now[1] + d[1]! * step)]; put(g, now); clearTimeout(timer); timer = window.setTimeout(settle, 700) }
    }, on)
    return g
  }

  function draw(): void {
    const held = layer.contains(document.activeElement) ? document.activeElement!.getAttribute('data-key') : null
    layer.replaceChildren()
    const one = places.find(p => p.key === selected)
    if (one?.line) {
      const { of, what } = DRAWN[one.kind]!
      const mid = [...one.line.slice(1), ...(one.closed ? [one.line[0]!] : [])].map((q, i): Pt => [(q[0] + one.line![i]![0]) / 2, (q[1] + one.line![i]![1]) / 2])
      // A ferry or a chain has two ends and nothing between them.
      if (one.kind !== 'ferry' && one.kind !== 'chain') mid.forEach((q, i) => { if (visible(q)) layer.append(handle(`${one.key}:${i}.5`, q, `Новая точка ${of}`, 'half', [svg('circle', { r: 4 })], () => say(`Потяните точку, чтобы изогнуть ${what}.`), `${one.key}:${i}.5`)) })
      one.line.forEach((q, i) => { if (visible(q)) layer.append(handle(`${one.key}:${i}`, q, `Точка ${of} ${i + 1}`, 'bend', [svg('circle', { r: 6.5 })], () => say(`Потяните точку, чтобы передвинуть ${what}.`), `${one.key}:${i}`)) })
    }
    for (const p of places) {
      if (!visible(p.mark)) continue
      const own = [svg('circle', { r: 12 }), svg('path', { d: ICON[p.kind], transform: 'translate(-8 -8)' })]
      layer.append(handle(p.key, p.mark, p.name, p.key === selected ? 'on' : '', own, () => choose(p.key), p.line && !whole(p.kind) ? null : p.key))
    }
    if (adding) {
      if (course.length) layer.append(svg('path', { d: `M${[...course, ghost].map(q => `${q[0]} ${-q[1]}`).join('L')}`, class: 'course', 'stroke-width': 5 * unit() }))
      const g = svg('g', { class: 'handle ghost' }, svg('circle', { r: 12 }), svg('path', { d: ICON[adding], transform: 'translate(-8 -8)' }))
      put(g, ghost)
      layer.append(g)
    }
    // New handles take over the focus of the old ones.
    if (held) (layer.querySelector(`[data-key="${held}"]`) as SVGElement | null)?.focus({ preventScroll: true })
  }

  function choose(key: string | null): void {
    selected = key
    lit()
    draw()
    panel()
    tell(key)
    if (key) (layer.querySelector(`[data-key="${key}"]`) as SVGElement | null)?.focus({ preventScroll: true })
  }

  /** Marks the chosen district on the plan and in the list. */
  function lit(): void {
    const id = selected?.startsWith('district:') ? selected.slice(9) : null
    canvas.querySelectorAll<SVGElement>('[data-district]').forEach(e => e.classList.toggle('chosen', e.dataset.district === id))
    document.querySelectorAll<HTMLElement>('.districts button').forEach(e => e.setAttribute('aria-pressed', String(e.dataset.id === id)))
  }
  /** A district has its inhabitants and its density to change. */
  function quarter(id: string): void {
    const d = shown.districts.find(o => o.id === id)
    if (!d) { choose(null); return }
    const key = `district:${id}`, common = settled.density ?? 1, out = el('output'), i = el('input', { type: 'range', id: 'district-density', min: String(FABRIC.density[0] * 100), max: String(FABRIC.density[1] * 100), step: '5' }), tell = (own: boolean) => { out.textContent = own ? `${i.value}%` : `${i.value}%, как в городе` }
    i.value = String(Math.round((d.density ?? common) * 100))
    tell(d.density !== null)
    i.oninput = () => tell(true)
    i.onchange = () => void run({ do: 'set', key, to: { density: i.valueAsNumber / 100 } }, key)
    const who = el('select', { id: 'district-ward' }, el('option', { value: '' }, d.chosen ? 'По месту' : `По месту: ${WARD_TITLES[d.ward].toLowerCase()}`), ...WARDS.map(([k, t]) => el('option', { value: k }, t)))
    who.value = d.chosen ? d.ward : ''
    who.onchange = () => void run({ do: 'set', key, to: { ward: who.value ? (who.value as Ward) : null } }, key)
    const called = el('input', { type: 'text', id: 'district-name', value: d.name, maxLength: 40, title: 'Пустое поле вернёт имя, которое дал город' })
    called.onchange = () => void run({ do: 'set', key, to: { name: called.value.trim() } }, key)
    place.replaceChildren(el('h3', {}, `Район ${id}`), el('label', { className: 'field' }, el('span', {}, 'Название'), called), el('label', { className: 'field' }, el('span', {}, 'Характер'), who), el('label', { className: 'slider' }, el('span', {}, 'Плотность района'), out, i), el('p', { className: 'note' }, 'Своя плотность не меняется вместе с общей.'),
      ...(d.density === null ? [] : [el('button', { type: 'button', id: 'as-town', onclick: () => void run({ do: 'set', key, to: { density: null } }, key) }, 'Как в городе')]))
  }

  /** A building: its model, or a size of its own, and the way it looks. */
  function hall(p: (typeof places)[number], rows: HTMLElement[], set: (to: Change) => void): void {
    const name = el('input', { type: 'text', value: p.name, maxLength: 60 }), ready = () => [el('option', { value: 'form:' }, `Само по названию: ${HALL_FORMS.find(([k]) => k === formOf({ name: p.name, size: p.size! }, Number(p.key.split(':')[1])))![1].toLowerCase()}`), ...HALL_FORMS.map(([k, t]) => el('option', { value: `form:${k}` }, t))], chosen = p.model ?? `form:${p.form ?? ''}`, model = el('select', { id: 'hall-model' }, ...ready(), ...(p.model ? [el('option', { value: p.model }, p.model)] : []))
    model.value = chosen
    name.onchange = () => { if (name.value.trim()) set({ name: name.value.trim() }) }
    void ownBuildings().then(all => {
      model.replaceChildren(el('optgroup', { label: 'Готовый вид' }, ...ready()), ...(p.model && !all.some(m => m.id === p.model) ? [el('option', { value: p.model }, `${p.model}, нет в библиотеке`)] : []), ...(all.length ? [el('optgroup', { label: 'Свои модели' }, ...all.map(m => el('option', { value: m.id }, m.title)))] : []))
      model.value = chosen
      model.onchange = () => { const m = all.find(o => o.id === model.value); set(m ? { model: m.id, size: footOf(m), name: m.title } : { model: null, form: (model.value.slice(5) || null) as HallForm | null }) }
    })
    const field = (label: string, value: number, [min, max]: readonly [number, number], step: number, unit: string, to: (v: number) => Change) => {
      const out = el('output', {}, `${Math.round(value)}${unit}`), i = el('input', { type: 'range', min: String(min), max: String(max), step: String(step), value: String(value) })
      i.oninput = () => { out.textContent = `${i.value}${unit}` }
      i.onchange = () => set(to(i.valueAsNumber))
      rows.push(el('label', { className: 'slider' }, el('span', {}, label), out, i))
    }
    rows.push(el('label', { className: 'field' }, el('span', {}, 'Название'), name), el('label', { className: 'field' }, el('span', {}, 'Вид'), model))
    if (!p.model) { const [deep, wide] = p.size!; field('Глубина', deep, HALL, 1, ' м', v => ({ size: [v, wide] })); field('Ширина', wide, HALL, 1, ' м', v => ({ size: [deep, v] })) }
    field('Поворот', p.turn!, [0, 359], 1, '°', turn => ({ turn }))
    const own = settled.halls?.[Number(p.key.split(':')[1])]?.turn !== undefined
    rows.push(own ? el('button', { type: 'button', id: 'hall-front', onclick: () => set({ turn: null }) }, 'Повернуть само') : el('p', { className: 'note' }, 'Здание само смотрит на площадь или на ближайшую главную улицу.'))
  }

  function panel(): void {
    if (selected?.startsWith('district:')) { quarter(selected.slice(9)); return }
    const p = places.find(o => o.key === selected)
    if (!p) { place.replaceChildren(el('p', { className: 'note' }, 'Метки на плане можно перетаскивать. Нажмите на метку, чтобы изменить её или удалить. Щелчок по району открывает его характер и плотность.')); return }
    const set = (to: Change) => void run({ do: 'set', key: p.key, to }, p.key), rows: HTMLElement[] = []
    const slider = (label: string, value: number, [min, max]: readonly [number, number], show: (v: number) => string, to: (v: number) => Change, log = false) => {
      const f = (v: number) => (log ? Math.log(v) : v), out = el('output', {}, show(value)), i = el('input', { type: 'range', min: String(f(min)), max: String(f(max)), step: log ? '0.01' : '1' }), read = () => { const v = log ? Math.exp(i.valueAsNumber) : i.valueAsNumber; return v < 1 ? Math.round(v * 100) / 100 : v < 5 ? Math.round(v * 10) / 10 : Math.round(v) }
      i.value = String(f(value))
      i.oninput = () => { out.textContent = show(read()) }
      i.onchange = () => set(to(Math.max(min, Math.min(max, read()))))
      rows.push(el('label', { className: 'slider' }, el('span', {}, label), out, i))
    }
    if (p.kind === 'market' || p.key.startsWith('nucleus')) { const i = el('input', { type: 'text', value: p.name, maxLength: 40 }); i.onchange = () => { if (i.value.trim()) set({ name: i.value.trim() }) }; rows.push(el('label', { className: 'field' }, el('span', {}, 'Название'), i)) }
    if (p.stage !== undefined && settled.epochs > 1) rows.push(segments('Когда появилось', 'stage', STAGES.slice(0, settled.epochs), String(p.stage), v => set({ stage: Number(v) })).root)
    if (p.share !== undefined) slider('Вес рядом с главным рынком', p.share, [0.05, 3], v => `${Math.round(v * 100)}%`, share => ({ share }), true)
    if (p.open !== undefined && settled.walls !== 'none') { const c = el('input', { type: 'checkbox', checked: p.open }); c.onchange = () => set({ open: c.checked }); rows.push(el('label', { className: 'tick' }, c, 'Без своей стены, если стоит отдельно')) }
    if (p.height !== undefined) slider('Высота', p.height, HILL.height, v => `${v} м`, height => ({ height }), true)
    if (p.radius !== undefined) slider('Радиус', p.radius, [p.kind === 'isle' ? ISLE[0] : HILL.radius[0], Math.max(p.radius, Math.min(HILL.radius[1], Math.round(view)))], v => `${v} м`, radius => ({ radius }), true)
    if (p.width !== undefined) slider('Ширина', p.width, p.kind === 'street' ? STREET : p.kind === 'avenue' ? AVENUE : p.kind === 'bridge' ? BRIDGE : p.kind === 'canal' ? CANAL : p.kind === 'mole' ? MOLE : [STREAM[0], Math.max(p.width, Math.min(STREAM[1], Math.round(view * 0.5)))], v => `${v} м`, width => ({ width }), true)
    if (p.kind === 'ferry') rows.push(el('p', { className: 'note' }, `Тяните концы парома вдоль берегов. К обеим пристаням придут дороги.${p.removable ? '' : ' Другого пути за воду нет, поэтому его можно только передвинуть.'}`))
    else if (p.line) rows.push(el('p', { className: 'note' }, `Тяните точки ${p.kind === 'river' ? 'русла' : DRAWN[p.kind]!.of}. Малые точки между ними добавляют новый изгиб.`))
    if (p.kind === 'outline') rows.push(el('p', { className: 'note' }, 'Пока граница есть, город занимает землю внутри неё, а население на площадь не влияет.'))
    if (p.kind === 'square') rows.push(el('p', { className: 'note' }, 'За метку площадь двигается целиком, вместе со зданиями на ней и рынком.'))
    if (p.green) {
      const own = settled.greens?.[Number(p.key.split(':')[1])]?.name ?? '', name = el('input', { type: 'text', value: own, maxLength: 40, placeholder: p.name }), kind = segments('Что здесь', 'green-kind', GREENS.map(([k, t]) => [k, t, ({ park: 'park', meadow: 'meadow', cemetery: 'grave' } as const)[k]]), p.green, v => set({ green: v as GreenKind }))
      name.onchange = () => set({ name: name.value.trim() })
      rows.unshift(el('label', { className: 'field' }, el('span', {}, 'Название'), name), kind.root)
      rows.push(el('p', { className: 'note' }, 'За метку двигается целиком, вместе с прудами и зданиями внутри.'))
    }
    if (p.kind === 'pond') rows.push(el('p', { className: 'note' }, 'За метку пруд двигается целиком.'))
    if (p.kind === 'marsh') rows.push(el('p', { className: 'note' }, 'За метку болото двигается целиком. Город, площади и парки остаются сухими, главные дороги идут через болото по дамбе.'))
    if (p.kind === 'wharf') rows.push(el('p', { className: 'note' }, 'Причалы стоят вдоль берега, где есть место. Гавань, мосты и пристани парома они обходят.'))
    if (p.kind === 'embankment') rows.push(el('p', { className: 'note' }, 'Стенка идёт по самому берегу. Она прерывается у городской стены, верфи и волнолома.'))
    if (p.kind === 'dock') rows.push(el('p', { className: 'note' }, 'Нужен ровный берег 46 на 40 м и открытая вода перед ним.'))
    if (p.kind === 'mill') rows.push(el('p', { className: 'note' }, 'Нужен пологий берег 16 м у реки или канала шире 7 м.'))
    if (p.kind === 'quarry') rows.push(el('p', { className: 'note' }, 'Нужна сухая свободная земля 78 на 62 м. Выезд смотрит вниз по склону или к городу.'))
    if (p.kind === 'chain') rows.push(el('p', { className: 'note' }, 'Конец у форта или у головы волнолома держится за них, в других местах встаёт башня.'))
    if (p.kind === 'mole') rows.push(el('p', { className: 'note' }, 'Маяк стоит на конце, который дальше от берега.'))
    if (p.kind === 'hall') hall(p, rows, set)
    if (p.kind === 'isle') rows.push(el('p', { className: 'note' }, 'Всё, что стоит на острове, двигается вместе с ним.'))
    if (p.kind === 'bridge') {
      const own = settled.bridges?.[Number(p.key.split(':')[1])]?.name ?? '', i = el('input', { type: 'text', id: 'bridge-name', value: own, maxLength: 60, placeholder: p.name })
      i.onchange = () => set({ name: i.value.trim() })
      rows.unshift(el('label', { className: 'field' }, el('span', {}, 'Название'), i))
    }
    if (p.kind === 'bridge') rows.push(el('p', { className: 'note' }, 'Мост встаёт на ближайшую реку или пролив у острова. После первой правки мостов дороги переходят воду только по ним.'))
    if (p.key === 'market') rows.push(el('p', { className: 'note' }, 'Главный рынок можно передвинуть, но не удалить.'))
    place.replaceChildren(el('h3', {}, p.name), ...rows, ...(p.removable ? [el('button', { type: 'button', id: 'remove', onclick: () => void run({ do: 'remove', key: p.key }, null) }, 'Удалить')] : []))
  }

  const pages = ADD.map(([id, name, title, look, list]) => {
    const own = list.filter(t => t.kind !== 'keep' || !settled.castle).map(t => { const b = el('button', { type: 'button', title: t.title, onclick: () => start(t) }, icon(t.kind, t.icon), t.name); b.dataset.add = t.key; return b })
    const hint = id === 'parts' ? 'Площадь города зависит от населения, поэтому новая часть забирает место у остальных.' : id === 'ways' && settled.outline ? 'Город занимает землю внутри своей границы. Кнопка «Граница» добавит ещё один контур.' : ''
    return { id, name, title, icon: look, page: el('section', { className: 'flyout', ariaLabel: title }, el('h3', {}, title), el('div', { className: 'kinds' }, ...own), ...(hint ? [el('p', { className: 'note' }, hint)] : [])) }
  })
  // The page opens beside its icon and goes away when a tool is taken, so that the map is free.
  const rail: Rail = new Rail('Добавить', pages, null, now => { if (now) { if (adding) cancel(); now.page.style.left = `${Math.max(0, Math.min(tools.querySelector<HTMLElement>(`[data-stop=${now.id}]`)?.offsetLeft ?? 0, (tools.closest<HTMLElement>('main')?.clientWidth ?? 800) - 350))}px` } })
  tools.append(rail.root, ...pages.map(o => o.page))
  rail.root.prepend(el('b', {}, 'Добавить'))
  picture.addEventListener('pointerdown', () => { if (rail.open) rail.show(null) }, on)
  const finish = el('button', { type: 'button', id: 'finish', className: 'primary', hidden: true, onclick: () => pour() }, 'Проложить реку'), drop = el('button', { type: 'button', id: 'stop-adding', hidden: true, onclick: () => cancel() }, 'Отмена')
  status.append(note, finish, drop)
  function start(t: Tool): void {
    if (busy) return
    const { kind } = t
    // The first border is the one the town already has.
    if (kind === 'outline' && !settled.outline) { cancel(); void run({ do: 'add', kind }, 'outline:0'); return }
    adding = kind; picked = t; course = []; ghost = [0, 0]
    finish.hidden = !drawn(kind)
    finish.textContent = `Проложить ${DRAWN[kind]?.what ?? ''}`
    drop.hidden = false
    rail.show(null)
    picture.classList.add('adding')
    const ask = kind === 'chain' ? 'Отметьте две точки по сторонам входа в гавань.' : kind === 'ferry' ? 'Отметьте две точки на разных берегах.' : drawn(kind) ? `Отметьте ${DRAWN[kind]!.course} несколькими точками и нажмите «Проложить ${DRAWN[kind]!.what}».` : kind === 'isle' ? 'Укажите место в море или на реке: мышью или стрелками и Enter.' : 'Укажите место на плане: мышью или стрелками и Enter.'
    say(`${t.name}: ${ask[0]!.toLowerCase()}${ask.slice(1)}`)
    draw()
    canvas.setAttribute('tabindex', '0')
    ;(canvas as unknown as HTMLElement).focus({ preventScroll: true })
  }
  function cancel(): void { adding = null; picked = null; course = []; finish.hidden = drop.hidden = true; picture.classList.remove('adding'); canvas.removeAttribute('tabindex'); say(''); draw() }
  const pour = () => { const line = course; if (line.length < (ringed(adding) ? 3 : 2)) { say(`${DRAWN[adding!]!.to} нужны хотя бы ${ringed(adding) ? 'три' : 'две'} точки.`, true); return } const kind = adding!; cancel(); void run({ do: 'add', kind, line }, 'new') }
  const here = (at: Pt) => { const kind = adding!; if (drawn(kind)) { course.push(at); draw(); if ((kind === 'ferry' || kind === 'chain') && course.length === 2) pour(); return } const hall = picked?.hall; cancel(); void run({ do: 'add', kind, at, ...(hall ? { hall } : {}) }, 'new') }
  canvas.addEventListener('pointermove', e => { if (adding) { ghost = point(e); draw() } }, on)
  canvas.addEventListener('click', e => { if (adding) here(point(e)); else if (!(e.target as Element).closest('.handle')) { const d = quarterAt(e); if (d || selected) choose(d && `district:${d}` !== selected ? `district:${d}` : null) } }, on)
  document.addEventListener('keydown', e => {
    if (!adding) { if (e.key === 'Escape' && rail.open) rail.show(null); return }
    const step = e.shiftKey ? 50 : 10, d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]
    if (e.key === 'Escape') { e.preventDefault(); cancel() }
    else if (e.target !== canvas) return
    else if (e.key === 'Enter') { e.preventDefault(); here(ghost) }
    else if (d) { e.preventDefault(); ghost = [inside(ghost[0] + d[0]! * step), inside(ghost[1] + d[1]! * step)]; draw() }
  }, on)
  /** Houses and lanes lie over the districts, so everything under the pointer counts. */
  function quarterAt(e: MouseEvent): string | null { for (const o of document.elementsFromPoint(e.clientX, e.clientY)) { const id = (o as SVGElement).dataset?.district; if (id) return id } return null }
  const size = new ResizeObserver(() => { if (!busy) draw() })
  // It grows when the user looks closer, and the handles keep their size.
  size.observe(canvas)
  draw()
  lit()
  panel()
  if (focus && selected) queueMicrotask(() => (selected?.startsWith('district:') ? place.querySelector<HTMLElement>('input') : (layer.querySelector(`[data-key="${selected}"]`) as SVGElement | null))?.focus({ preventScroll: true }))
  return { tools, place, status, choose, chosen: () => selected, stop: () => { off.abort(); size.disconnect(); clearTimeout(timer) } }
}
