import { BriefError, CORES, defaultBrief, FABRIC, landOf, MOATS, OUTSKIRTS, readBrief, RELIEFS, RIVERS, SEAS, SITES, SPANS, WALLS, type Brief, type Land, type Moats, type Outskirts, type Pinned, type Side } from '../plan/brief.ts'
import { TOWNS } from '../plan/towns.ts'
import type { DistrictKind } from '../plan/districts.ts'
import { WARD_COLOURS } from '../plan/draw.ts'
import { WARD_TITLES, type Ward } from '../core/wards.ts'
import type { Edit } from '../plan/edit.ts'
import { edit, type Editor } from './draft.ts'
import { el, plural } from './form.ts'
import { armsFields, shield } from './arms.ts'
import { armsInWords } from '../core/arms.ts'
import { rose, segments, type Segment } from './pick.ts'
import { drawing, ICONS, Rail } from './rail.ts'
import { chat } from './chat.ts'
import { link, savedTown, saveTown } from './link.ts'
import { originPanel } from './sources.ts'
import { Lens } from './lens.ts'
import { Marks } from './marks.ts'
import { mapOfPlan, type Making } from './ready.ts'
import type { EditorAnswer, EditorAsk } from '../core/remote.ts'
import type { Job, MarksAnswer, PlanAnswer, Shown } from './plans.worker.ts'
import './plans.css'

const VARIANTS = 6
const KIND: Record<DistrictKind, string> = { old: 'Старый город', new: 'Новый город', planned: 'Город по плану', harbour: 'Гавань', suburb: 'Предместье' }
const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!
const sheet = $('#sheet'), one = $('#one'), fault = $('#fault')

/** The address holds the whole brief, so a plan can be opened again. The 3D page hands a draft over after the hash: no server has to take an address that long. `seed` opens one plan, `from` a sheet of them. */
const query = new URLSearchParams(location.hash.startsWith('#draft=') ? location.hash.slice(1) : location.search)
/** Drafts changed by hand. They live in the browser, and the address of an open one holds all of it. */
interface Draft { id: number; brief: Brief; /** Given by the user. */ name?: string; /** Number of a town of the assistant; its changes go to the server and come from there. */ town?: string }
/** What the sheet shows when no plan is open. */
let sheetOf: 'new' | 'drafts' = 'new'
let drafts: Draft[] = [], open: Draft | null = null, past: Brief[] = [], editor: Editor | null = null, pick: { key: string | null; focus: boolean } = { key: null, focus: false }
const STORE = 'plan-drafts', KEEP = 12, LONGEST = 60
try { drafts = (JSON.parse(localStorage.getItem(STORE) ?? '[]') as Draft[]).filter(d => Number.isInteger(d.id)).map(d => ({ id: d.id, brief: readBrief(d.brief), ...(typeof d.name === 'string' && d.name ? { name: d.name } : {}), ...(typeof d.town === 'string' ? { town: d.town } : {}) })) } catch { drafts = [] }
const same = (a: Brief, b: Brief) => JSON.stringify(a) === JSON.stringify(b)
function store(): void { try { localStorage.setItem(STORE, JSON.stringify(drafts)) } catch { fault.textContent = 'Браузер не дал сохранить черновик. Его целиком хранит адрес страницы.' } }
/** Towns that were made from sources. */
const origins = new Map<string, { sources: string; idea?: string }>()
const titleOf = (d: Draft) => d.name ?? `Черновик ${d.id}`
function newDraft(b: Brief, town: { town?: string; name?: string } = {}): Draft { const d = { id: 1 + Math.max(0, ...drafts.map(o => o.id)), brief: b, ...town }; drafts = [...drafts, d].slice(-KEEP); store(); return d }

/** Fields of the brief that the address holds as JSON. */
const LISTS = new Set(['pins', 'nuclei', 'widths', 'hills', 'rivers', 'canals', 'seas', 'isles', 'areas', 'bridges', 'ways', 'avenues', 'outline', 'squares', 'halls', 'greens', 'ponds', 'marshes', 'wharves', 'moles', 'ferries', 'embankments', 'docks', 'mills', 'quarries', 'forts', 'chains', 'arms'])
let brief = defaultBrief(), chosen: number | null = null, from = 1 + Math.floor(Math.random() * 9000)
try {
  const raw: Record<string, unknown> = {}
  for (const [k, v] of query) if (k !== 'from' && k !== 'sheet' && k !== 'draft' && k !== 'town' && k !== 'name') raw[k] = LISTS.has(k) ? JSON.parse(v) : v === 'true' ? true : v === 'false' ? false : /^-?\d+(\.\d+)?$/.test(v) ? Number(v) : v
  // A new sheet equips its large ports; an address from before keeps its towns as they were.
  brief = readBrief(location.search.length > 1 ? raw : { ...raw, works: true })
  if (query.has('seed')) chosen = brief.seed
  if (query.get('sheet') === 'drafts') sheetOf = 'drafts'
  if (/^\d{1,8}$/.test(query.get('from') ?? '')) from = Number(query.get('from'))
  if (query.has('draft')) { const b = readBrief(JSON.parse(query.get('draft')!)); const name = query.get('name')?.trim().slice(0, LONGEST); open = drafts.find(d => same(d.brief, b)) ?? newDraft(b, name ? { name } : {}); if (name && !open.name && name !== titleOf(open)) { open.name = name; store() } chosen = null }
} catch (e) { fault.textContent = e instanceof BriefError ? `Адрес не подходит. ${e.message}` : 'Адрес не подходит: условия записаны с ошибкой.' }

function remember(): void {
  const q = new URLSearchParams(), d = defaultBrief()
  for (const [k, v] of Object.entries(brief)) if (k !== 'seed' && (k === 'arms' ? Object.keys(v as object).length > 0 : LISTS.has(k) ? (v as unknown[]).length > 0 || k === 'rivers' || k === 'isles' || k === 'bridges' : v !== d[k as keyof Brief])) q.set(k, LISTS.has(k) ? JSON.stringify(v) : String(v))
  q.set('from', String(from))
  if (chosen !== null) q.set('seed', String(chosen))
  if (sheetOf === 'drafts' && !open && chosen === null) q.set('sheet', 'drafts')
  if (open?.town) q.set('town', open.town)
  else if (open) { q.set('draft', JSON.stringify(open.brief)); if (open.name) q.set('name', open.name) }
  history.replaceState(null, '', `?${q}`)
}

// Plans are counted beside the page, a few at a time.
const done = new Map<string, PlanAnswer>(), waiting = new Map<string, ((a: PlanAnswer) => void)[]>(), queue: Job[] = []
const crew = Array.from({ length: Math.max(1, Math.min(3, navigator.hardwareConcurrency - 2)) }, () => ({ worker: new Worker(new URL('./plans.worker.ts', import.meta.url), { type: 'module' }), busy: false }))
function next(): void {
  // The first worker remembers the plan being edited, so edits go to it.
  crew.forEach((c, i) => { if (c.busy) return; const k = queue.findIndex(j => !(j.edit || j.marks) || !i); if (k < 0) return; c.busy = true; c.worker.postMessage(queue.splice(k, 1)[0]) })
}
let read: ((text: string) => void) | null = null
for (const c of crew) c.worker.onmessage = (e: MessageEvent<PlanAnswer | MarksAnswer>) => {
  const got = e.data
  c.busy = false
  if ('marks' in got) { read?.(got.marks); read = null; next(); return }
  if (done.size > 80) done.delete(done.keys().next().value!)
  done.set(got.key, got)
  // An edited plan is the plan of its new brief.
  if (!('error' in got)) done.set(JSON.stringify(got.settled), got)
  waiting.get(got.key)?.forEach(f => f(got))
  waiting.delete(got.key)
  next()
}
function ask(b: Brief, change?: Edit): Promise<PlanAnswer> {
  const key = JSON.stringify(b) + (change ? JSON.stringify(change) : ''), ready = done.get(key)
  if (ready) return Promise.resolve(ready)
  return new Promise(ok => {
    const w = waiting.get(key)
    if (w) { w.push(ok); return }
    waiting.set(key, [ok])
    queue.push({ key, brief: b, ...(change ? { edit: change } : {}) })
    next()
  })
}

const hectares = (v: number) => `${v < 10 ? v.toFixed(1).replace('.', ',') : Math.round(v)} га`
const swatch = (w: Ward) => { const i = el('i', { className: 'swatch' }); i.style.background = WARD_COLOURS[w]; return i }
const facts = ({ facts: f }: Shown) => [hectares(f.hectares), f.wall ? `стена ${(f.wall / 1000).toFixed(1).replace('.', ',')} км` : 'без стен', plural(f.districts, 'район', 'района', 'районов')].join(', ')
let round = 0, shown: Shown | null = null
const paper = () => one.querySelector<SVGElement>('.picture > svg')?.getBoundingClientRect()
/** Pencil over the plan. */
const marks = new Marks({
  surface: one, over: e => !!(e.target as Element).closest('.picture'), hint: 'Рисуйте по плану левой кнопкой. Esc заканчивает',
  pick: (x, y) => { const b = paper(); if (!b || !shown) return null; const u = (x - b.left) / b.width, v = (y - b.top) / b.height; return u < 0 || v < 0 || u > 1 || v > 1 ? null : [(2 * u - 1) * shown.view, (1 - 2 * v) * shown.view, 0] },
  place: ([x, y]) => { const b = paper(); return b && shown ? [b.left + ((x + shown.view) / (2 * shown.view)) * b.width, b.top + ((shown.view - y) / (2 * shown.view)) * b.height] : null },
  changed: on => document.body.classList.toggle('marking', on),
})
const lens = new Lens(() => marks.draw())
addEventListener('scroll', () => marks.draw(), { passive: true })
addEventListener('resize', () => marks.draw())
new ResizeObserver(() => marks.draw()).observe(one)
/** The map for 3D is made ahead once the plan has been left alone for a while. */
let ahead: Making | null = null, pause = 0
function foresee(text: string, name: string): void { pause = window.setTimeout(() => { ahead = mapOfPlan(text, name); ahead.map.catch(() => {}) }, 2500) }
async function show(): Promise<void> {
  const mine = ++round
  clearTimeout(pause)
  ahead?.stop()
  ahead = null
  // Plans nobody waits for any more give way.
  for (const j of queue.filter(o => !o.marks)) { waiting.delete(j.key); queue.splice(queue.indexOf(j), 1) }
  remember()
  const alone = open !== null || chosen !== null
  sheet.hidden = alone
  one.hidden = !alone
  sheets(alone)
  Object.assign(document.body.dataset, { ready: '' })
  if (alone) await showOne(mine); else await showSheet(mine)
  if (mine === round) { crest(); document.body.dataset.ready = 'yes' }
}
/** New towns and drafts lie on sheets of their own. */
function sheets(alone: boolean): void {
  const go = (to: typeof sheetOf) => { sheetOf = to; enter(null, null) }
  const chip = (to: typeof sheetOf, text: string) => { const b = el('button', { type: 'button', onclick: () => go(to) }, text); b.dataset.sheet = to; b.setAttribute('aria-pressed', String(sheetOf === to)); return b }
  $('#sheets').hidden = alone
  $('#sheets').replaceChildren(chip('new', 'Новые города'), chip('drafts', drafts.length ? `Черновики, ${drafts.length}` : 'Черновики'))
  $('#more').hidden = alone || sheetOf === 'drafts'
}
/** The arms on their page: those of the open town, or of the first one on the sheet. */
function crest(): void {
  const slot = document.querySelector('#arms-preview')
  if (!slot) return
  const name = open ? titleOf(open) : `Вариант ${chosen ?? from}`, now = open?.brief ?? { ...brief, seed: chosen ?? from }, none = !open && chosen === null, mine = round
  $<HTMLButtonElement>('#arms-ai').disabled = none
  $('#arms-when').hidden = !none
  void ask(now).then(a => { if (mine === round && !('error' in a)) slot.replaceChildren(shield(a.arms, 132), el('div', {}, el('b', {}, name), el('p', { className: 'note' }, armsInWords(a.arms)))) })
}
/** Asks Claude for arms. The answer comes with the plan, as every change of its. */
const invent = (wish: string) => talk.ask(`Придумай герб для этого города: выбери поле, деление, фигуру и цвета по его месту, истории и названию${wish ? `. Пожелание: ${wish}` : ''}. Поставь его городу и одной фразой скажи, почему он такой. Больше ничего не меняй.`)
async function showSheet(mine: number): Promise<void> {
  shown = null
  marks.toggle(false)
  marks.button.hidden = true
  editor?.stop()
  editor = null
  one.replaceChildren()
  $('#tools').replaceChildren()
  const make = (name: string, b: Brief, go: () => void) => {
    const picture = el('span', { className: 'picture' }), text = el('span', { className: 'facts' }, 'Строится…')
    return { b, picture, text, card: el('button', { type: 'button', className: 'variant', ariaLabel: name, onclick: go }, picture, el('span', { className: 'name' }, name), text) }
  }
  const cards = sheetOf === 'drafts' ? [...drafts].reverse().map(d => make(titleOf(d), d.brief, () => enter(d, null))) : Array.from({ length: VARIANTS }, (_, i) => make(`Вариант ${from + i}`, { ...brief, seed: from + i }, () => enter(null, from + i)))
  sheet.replaceChildren(...(cards.length ? cards.map(c => c.card) : [el('p', { className: 'note' }, 'Черновиков пока нет. Откройте любой новый город и поправьте его или дайте ему название: он попадёт сюда.')]))
  await Promise.all(cards.map(async ({ b, picture, text, card }) => {
    const a = await ask(b)
    if (mine !== round) return
    if ('error' in a) { text.textContent = a.error; card.disabled = true; return }
    picture.innerHTML = a.small
    text.textContent = facts(a)
    card.append(shield(a.arms, 40))
    if (a.issues.length) text.append(el('span', { className: 'issue' }, a.issues[0]!.text))
  }))
}
/** Opens a draft or a variant. */
function enter(draft: Draft | null, seed: number | null): void {
  marks.toggle(false)
  marks.clear()
  lens.reset()
  open = draft; chosen = seed; past = []; pick = { key: null, focus: false }
  form()
  void show()
}
async function showOne(mine: number): Promise<void> {
  const name = open ? titleOf(open) : `Вариант ${chosen}`, now = open?.brief ?? { ...brief, seed: chosen! }
  const back = el('button', { type: 'button', id: 'back', onclick: () => { sheetOf = open ? 'drafts' : 'new'; enter(null, null); sheet.querySelector<HTMLElement>(`[aria-label="${CSS.escape(name)}"]`)?.focus() } }, open ? 'К черновикам' : 'К вариантам')
  // The old picture stays while the new plan is being built.
  if (!one.childElementCount) one.replaceChildren(back, el('p', {}, 'Строится…'))
  const a = await ask(now)
  if (mine !== round) return
  editor?.stop()
  editor = null
  if ('error' in a) { $('#tools').replaceChildren(); one.replaceChildren(back, el('p', {}, a.error)); return }
  const picture = el('div', { className: 'picture' }), f = a.facts, rows: [string, string][] = [['Население', f.population.toLocaleString('ru')], ['Площадь', hectares(f.hectares)], ['Жителей на гектар', String(Math.round(f.population / f.hectares))], ['Длина стен', f.wall ? `${Math.round(f.wall).toLocaleString('ru')} м` : 'нет'], ...(f.moat ? [['Рвы', `${Math.round(f.moat).toLocaleString('ru')} м`] as [string, string]] : []), ...(f.causeway ? [['Дамбы через болото', `${Math.round(f.causeway).toLocaleString('ru')} м`] as [string, string]] : []), ...(f.jetties !== undefined ? [['Причалы', String(f.jetties)] as [string, string]] : []), ['Ворота', String(f.gates)], ['Дома', f.houses.toLocaleString('ru')], ...(f.backs ? [['Вторые дома во дворах', f.backs.toLocaleString('ru')] as [string, string]] : []), ['Жителей на дом', f.people.toFixed(1).replace('.', ',')], ['Обычный дом', `${Math.round(f.size)} м²`], ['Под домами', `${Math.round(f.built * 100)}% земли кварталов`]]
  picture.innerHTML = a.large
  shown = a
  marks.button.hidden = false
  const ages = ['Первая эпоха', 'Вторая эпоха', 'Третья эпоха'], centres = el('ul', { className: 'centres' }, ...a.nuclei.map(n => el('li', {}, el('span', {}, n.name), el('span', {}, ages[n.stage - 1]!))))
  const list = el('ul', { className: 'districts' }, ...a.districts.map(d => {
    const b: HTMLButtonElement = el('button', { type: 'button', onclick: () => editor?.choose(b.getAttribute('aria-pressed') === 'true' ? null : `district:${d.id}`) }, el('b', {}, d.id), el('span', {}, swatch(d.ward), d.name, el('small', {}, WARD_TITLES[d.ward].toLowerCase() + ', ' + KIND[d.kind].toLowerCase() + (d.density === null ? '' : `, плотность ${Math.round(d.density * 100)}%`))), el('span', {}, hectares(d.hectares)))
    b.dataset.id = d.id
    b.setAttribute('aria-pressed', String(pick.key === `district:${d.id}`))
    return el('li', { onmouseenter: () => mark(d.id, true), onmouseleave: () => mark(d.id, false) }, b)
  }))
  const mark = (id: string, on: boolean) => picture.querySelector(`[data-district="${id}"]`)?.classList.toggle('marked', on)
  const steps = el('div', { className: 'steps' }, back)
  if (open) {
    const draft = open
    steps.append(el('button', { type: 'button', id: 'undo', title: 'Ctrl+Z', disabled: !past.length, onclick: undo }, 'Отменить правку'), el('button', { type: 'button', id: 'drop-draft', onclick: () => { if (!confirm(`Удалить «${name}»? Вернуть его можно будет только по сохранённому адресу.`)) return; drafts = drafts.filter(d => d.id !== draft.id); store(); sheetOf = 'drafts'; enter(null, null) } }, 'Удалить черновик'))
  }
  // The brief goes after the hash: the address may be long, and no server has to see it.
  const known = townOf(), called = open ? name : known ? known.name : name, go = el('a', { className: 'button primary', id: 'to-3d', href: `/#${new URLSearchParams(open?.town ? { town: open.town } : { plan: JSON.stringify(a.settled), name: called })}` }, 'Открыть в 3D')
  foresee(JSON.stringify(a.settled), called)
  const about = el('div', { className: 'about' }, steps, el('div', { className: 'crest' }, titled(a, name), shield(a.arms, 64)), go)
  const map = el('div', { className: 'map' }, picture)
  one.replaceChildren(map, about)
  // What is told of the town, and its districts, a page for each. A chosen district opens its page.
  const story = el('section', { className: 'story' }), parts = el('section', { className: 'story' }), chips = ([['story', 'Описание'], ['parts', `Районы, ${a.districts.length}`]] as const).map(([id, text]) => { const b = el('button', { type: 'button', onclick: () => turn(id) }, text); b.dataset.tab = id; return b })
  const turn = (id: 'story' | 'parts') => { told = id; story.hidden = id !== 'story'; parts.hidden = id !== 'parts'; for (const b of chips) b.setAttribute('aria-pressed', String(b.dataset.tab === id)) }
  const spot = el('div', { className: 'spot' })
  about.append(spot, el('div', { className: 'chips', role: 'group', ariaLabel: 'О городе' }, ...chips), story, parts)
  const origin = open?.town ? origins.get(open.town) : undefined
  if (origin) { const slot = el('div'); story.append(slot); void originPanel(origin.sources, origin.idea).then(p => slot.replaceWith(p), () => slot.remove()) }
  // Close enough to see single houses and yards.
  lens.hold(picture, Math.max(4, a.view / 45))
  marks.draw()
  const hand = editor = edit({ picked: key => { if (key?.startsWith('district:')) { turn('parts'); parts.prepend(hand.place) } else spot.append(hand.place) }, shown: a, picture, selected: pick.key, focus: pick.focus, send: (e, keep) => alter(a, e, keep) })
  $('#tools').replaceChildren(hand.tools)
  map.append(hand.status)
  turn(told)
  if (pick.key?.startsWith('district:')) { turn('parts'); parts.prepend(hand.place) } else spot.append(hand.place)
  parts.append(list)
  story.append(
    ...(a.issues.length ? [el('div', { className: 'issues' }, el('h3', {}, 'Не выполнено'), ...a.issues.map(i => el('p', {}, i.text)))] : []),
    el('dl', {}, ...rows.flatMap(([k, v]) => [el('dt', {}, k), el('dd', {}, v)])), el('h3', {}, 'Точки роста'), centres)
}
let told: 'story' | 'parts' = 'story'
/** The name of the town, to be written over. A variant that gets a name becomes a draft. */
function titled(a: Shown, name: string): HTMLElement {
  const box = el('input', { type: 'text', id: 'town-name', value: name, maxLength: LONGEST, autocomplete: 'off', spellcheck: false, title: 'Впишите своё название и нажмите Enter' })
  box.onkeydown = e => { if (e.key === 'Enter') box.blur(); else if (e.key === 'Escape') { box.value = name; box.blur() } }
  box.onchange = () => {
    const to = box.value.trim()
    if (to === name) return
    if (!open) { if (!to) { box.value = name; return } open = newDraft(a.settled, { name: to }); chosen = null; past = []; form() } else {
      // The assistant's town cannot be without a name.
      if (to) open.name = to; else if (open.town) { box.value = name; return } else delete open.name
      store()
      share(open, true)
    }
    void show()
  }
  return el('label', { className: 'town-name' }, el('span', {}, 'Название города'), box)
}
/** Changes the open plan. A variant becomes a draft with the first edit and itself stays on the sheet. */
async function alter(a: Shown, e: Edit, keep: { key: string | null; known: string[] }): Promise<string | null> {
  const mine = round, next = await ask(a.settled, e)
  if (mine !== round) return ''
  if ('error' in next) return next.error
  past.push(a.settled)
  const was = open
  if (!open) open = newDraft(next.settled)
  else { open.brief = next.settled; store(); share(open) }
  chosen = null
  // What was added is selected at once.
  pick = { key: keep.key === 'new' ? next.places.find(p => !keep.known.includes(p.key))?.key ?? null : keep.key, focus: true }
  if (!was || e.do === 'town') form()
  await show()
  return null
}
function undo(): void {
  const b = past.pop()
  if (!open || !b) return
  open.brief = b
  store()
  share(open)
  pick = { key: null, focus: false }
  form()
  void show()
}
document.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.code === 'KeyZ' && open && !(e.target instanceof HTMLInputElement && e.target.type === 'text')) { e.preventDefault(); undo() } })

let timer = 0
/** A new brief shows on the sheet; a plan already open is built again with the same seed. */
function change(part: Partial<Brief>): void {
  brief = { ...brief, ...part }
  sheetOf = 'new'
  fault.textContent = ''
  clearTimeout(timer)
  timer = window.setTimeout(() => void show(), 180)
}
const side = $('body > aside')
/** The fields by what they are about, one page at a time. The strip of icons stands beside the form. */
function sections(all: readonly (readonly [id: string, name: string, icon: keyof typeof ICONS, fields: HTMLElement[]])[]): HTMLElement[] {
  const pages = all.map(([id, name, icon, fields]) => ({ id, name, icon, page: el('section', { className: 'fields' }, el('h2', {}, name), ...fields) }))
  const rail = new Rail('Условия', pages, 'town', now => side.classList.toggle('closed', !now), 'plan-form')
  $('#plan-rail').replaceChildren(rail.root)
  return pages.map(o => o.page)
}
/** A draft keeps its land, so only the town on it can be changed here. */
function draftForm(draft: Draft): void {
  const f = $<HTMLFormElement>('#brief'), { brief: b } = draft, HIGH = Math.min(200000, Math.floor((((Math.PI * (1.4 * (b.ground ?? 300)) ** 2) / 1e4 / 0.119) ** (1 / 0.714)) / 100) * 100), LOW = Math.min(300, b.population)
  const town = async (to: Extract<Edit, { do: 'town' }>['to']) => {
    const a = await ask(open!.brief)
    if ('error' in a || open !== draft) return
    const reason = await alter(a, { do: 'town', to }, { key: null, known: [] })
    if (reason) { fault.textContent = reason; form() } else fault.textContent = ''
  }
  const nice = (v: number) => { const p = 10 ** Math.max(1, Math.floor(Math.log10(v)) - 1); return Math.max(200, Math.min(HIGH, Math.round(v / p) * p)) }, people = el('input', { type: 'range', min: '0', max: '100', id: 'population' }), count = el('output', {}, b.population.toLocaleString('ru')), read = () => nice(LOW * (HIGH / LOW) ** (people.valueAsNumber / 100))
  people.value = String(Math.round((100 * Math.log(b.population / LOW)) / Math.log(HIGH / LOW)))
  people.oninput = () => { count.textContent = read().toLocaleString('ru') }
  people.onchange = () => void town({ population: read() })
  const choice = (label: string, id: string, items: readonly (readonly [string, string])[], value: string, go: (v: string) => void) => { const s = el('select', { id }, ...items.map(([k, t]) => el('option', { value: k }, t))); s.value = value; s.onchange = () => go(s.value); return el('label', { className: 'field' }, el('span', {}, label), s) }
  f.onsubmit = e => e.preventDefault()
  f.replaceChildren(...sections([
    ['town', 'Город', 'town', [
      el('label', { className: 'field' }, el('span', {}, 'Население'), people, count),
      segments('Возраст', 'epochs', AGES, String(b.epochs), v => void town({ epochs: Number(v) })).root,
      el('p', { className: 'note' }, 'Земля черновика закреплена. Рынки, гавани, холмы и реки меняются прямо на плане.')]],
    ['streets', 'Улицы', 'street', [weaveFields(b, to => void town(to))]],
    ['keep', 'Крепость', 'keep', [segments('Стены', 'walls', RINGS, b.walls, v => void town({ walls: v as Brief['walls'] })).root, choice('Рвы', 'moats', MOATS, b.moats ?? 'none', v => void town({ moats: v as Moats })), choice('За воротами', 'outskirts', OUTSKIRTS, b.outskirts ?? 'none', v => void town({ outskirts: v as Outskirts }))]],
    ['arms', 'Герб', 'arms', armsFields(b.arms ?? {}, to => void town({ arms: to }).then(form), invent)],
  ]))
  crest()
}
/** Checked briefs keep their fields in one order, so they can be compared as text. */
const centresOf = (b: object) => JSON.stringify(readBrief(b).nuclei)
const townOf = () => brief.nuclei && TOWNS.find(t => centresOf(t.brief) === centresOf(brief))
type Weave = Partial<Pick<Brief, 'core' | 'density' | 'houses' | 'lanes' | 'spans'>>
/** What fills the blocks. The skeleton stays the same, except for the streets of the old centre. */
function weaveFields(b: Brief, go: (to: Weave) => void): HTMLElement {
  const slider = (label: string, id: keyof typeof FABRIC) => {
    const [min, max] = FABRIC[id], s = el('input', { type: 'range', id, min: String(min * 100), max: String(max * 100), step: '5' }), out = el('output')
    s.value = String(Math.round((b[id] ?? 1) * 100))
    const tell = () => { out.textContent = s.value === '100' ? 'обычная' : `${s.value}%` }
    tell()
    s.oninput = tell
    s.onchange = () => go({ [id]: s.valueAsNumber / 100 })
    return el('label', { className: 'field' }, el('span', {}, label), s, out)
  }
  /** Only canals that still get their bridges by themselves have a step to change. */
  const steps = () => {
    const usual = b.avenues?.length ? 'по главным улицам' : 'обычно', s = el('input', { type: 'range', id: 'spans', min: String(SPANS[0]), max: String(SPANS[1]), step: '20' }), out = el('output', {}, b.spans === undefined ? usual : `через ${b.spans} м`)
    s.value = String(b.spans ?? (b.avenues?.length ? 400 : 160))
    s.oninput = () => { out.textContent = `через ${s.value} м` }
    s.onchange = () => go({ spans: s.valueAsNumber })
    return el('label', { className: 'field' }, el('span', {}, 'Мосты через каналы'), s, out)
  }
  return el('div', { className: 'fields' }, segments('Старый центр', 'core', CENTRE, b.core ?? 'lanes', v => go({ core: v as Brief['core'] & string })).root, slider('Плотность застройки', 'density'), slider('Величина домов', 'houses'), slider('Ширина улочек', 'lanes'), ...(b.canals?.some(o => !o.given) ? [steps()] : []))
}
const AGES: readonly Segment[] = [['1', 'Молодой', 'one', 'Молодой город'], ['2', 'С новой частью', 'two', 'Старое ядро и новая часть'], ['3', 'Три эпохи', 'three', 'Три эпохи роста']]
const RINGS: readonly Segment[] = WALLS.map(([k, t]) => [k, k === 'full' ? 'Вокруг' : t, ({ none: 'bare', land: 'shore', full: 'ring' } as const)[k], t])
const CENTRE: readonly Segment[] = CORES.map(([k, t]) => [k, k === 'grid' ? 'Прямая сетка' : t, k === 'grid' ? 'grid' : 'crooked', t])
function form(): void {
  if (open) { draftForm(open); return }
  const field = (label: string, input: HTMLElement, note?: HTMLElement) => el('label', { className: 'field' }, el('span', {}, label), input, ...(note ? [note] : []))
  const select = (items: readonly (readonly [string, string])[], value: string, onpick: (v: string) => void) => { const s = el('select', {}, ...items.map(([k, t]) => el('option', { value: k }, t))); s.value = value; s.onchange = () => onpick(s.value); return s }
  const tick = (label: string, value: boolean, onpick: (v: boolean) => void) => { const c = el('input', { type: 'checkbox', checked: value }); c.onchange = () => onpick(c.checked); return el('label', { className: 'tick' }, c, label) }
  const anySide = ['', 'Любая', 'Любая сторона'] as const
  const pinned = (what: Pinned) => brief.pins.find(p => p.what === what && p.side)?.side ?? ''
  const pin = (what: Pinned, side: string) => change({ pins: [...brief.pins.filter(p => p.what !== what), ...(side ? [{ what, side: side as Side, strength: 'must' as const }] : [])] })
  // People differ by times, not by thousands, so the slider is logarithmic.
  const people = el('input', { type: 'range', min: '0', max: '100', id: 'population' }), count = el('output', {}), nice = (v: number) => { const p = 10 ** Math.max(1, Math.floor(Math.log10(v)) - 1); return Math.round(v / p) * p }
  const LOW = 300, HIGH = 200000, read = () => nice(LOW * (HIGH / LOW) ** (people.valueAsNumber / 100)), tell = (n: number) => { count.textContent = n.toLocaleString('ru') }
  people.value = String(Math.round((100 * Math.log(brief.population / LOW)) / Math.log(HIGH / LOW)))
  tell(brief.population)
  people.oninput = () => { tell(read()); change({ population: read() }) }
  const land = landOf(brief), without = (k: 'facing' | 'entries' | 'centres') => { const b = { ...brief }; delete b[k]; brief = b; change({}) }
  /** A choice that changes other fields as well shows the whole form anew. */
  const renew = (b: Brief, id: string) => { brief = b; change({}); form(); $(`#${id}`).focus() }
  /** The number of centres and the list of them answer the same question; new land needs new centres. */
  const freed = (): Brief => { const b = { ...brief }; for (const k of ['nuclei', 'sea', 'river', 'relief', 'springs'] as const) delete b[k]; return b }
  const dominant = <K extends 'sea' | 'river' | 'relief'>(k: K, label: string, items: readonly (readonly [Land[K], string])[]) => field(label, Object.assign(select(items, land[k], v => { const b = { ...brief, [k]: v }; delete b.nuclei; renew(b, k) }), { id: k }))
  const town = townOf()
  const f = $<HTMLFormElement>('#brief')
  f.onsubmit = e => e.preventDefault()
  f.replaceChildren(...sections([
    ['town', 'Город', 'town', [
      field('По образцу', Object.assign(select([['', 'Свой город'], ...TOWNS.map(t => [t.id, `${t.name}, ${t.when}`] as const)], town?.id ?? '', v => { const t = TOWNS.find(o => o.id === v); renew(t ? { ...t.brief, seed: brief.seed, ...(brief.works ? { works: true } : {}) } : { ...freed(), pins: [] }, 'town') }), { id: 'town' }), ...(town ? [el('small', {}, town.why)] : [])),
      field('Население', people, count),
      segments('Возраст', 'epochs', AGES, String(brief.epochs), v => change({ epochs: Number(v) })).root,
      field('Точки роста', Object.assign(select([['', 'По месту'], ['1', 'Одна'], ...[2, 3, 4, 5].map(n => [String(n), String(n)] as const), ...(brief.nuclei ? [['own', 'Заданы поимённо'] as const] : [])], brief.nuclei ? 'own' : String(brief.centres ?? ''), v => { if (v === 'own') return; const b = { ...brief }; delete b.nuclei; delete b.centres; renew(v ? { ...b, centres: Number(v) } : b, 'centres') }), { id: 'centres' })),
    ]],
    ['land', 'Земля', 'hill', [
      field('Место', Object.assign(select(SITES, brief.site, v => renew({ ...freed(), site: v as Brief['site'] }, 'site')), { id: 'site' })),
      dominant('sea', 'Море', SEAS), dominant('river', 'Река', RIVERS), dominant('relief', 'Рельеф', RELIEFS), tick('Горячие источники', land.springs, v => { const b = { ...brief, springs: v }; delete b.nuclei; brief = b; change({}) }),
      rose('Где море, куда течёт река', 'facing', brief.facing ?? '', v => (v ? change({ facing: v as Side }) : without('facing')), anySide).root,
      el('p', { className: 'note' }, 'Высоту холмов и горы за городом можно изменить потом, в 3D: «Природа», «Рельеф».'),
    ]],
    ['streets', 'Улицы', 'street', [
      weaveFields(brief, change),
      field('Въезды', select([['', 'По размеру города'], ...[1, 2, 3, 4, 5, 6].map(n => [String(n), String(n)] as const)], String(brief.entries ?? ''), v => (v ? change({ entries: Number(v) }) : without('entries')))),
    ]],
    ['keep', 'Крепость', 'keep', [
      segments('Стены', 'walls', RINGS, brief.walls, v => change({ walls: v as Brief['walls'] })).root,
      field('Рвы', Object.assign(select([...(brief.works ? [['', 'По размеру города'] as const] : []), ...MOATS], brief.moats ?? (brief.works ? '' : 'none'), v => { const { moats: _, ...b } = brief; brief = v ? { ...b, moats: v as Moats } : b; change({}) }), { id: 'moats' })),
      field('За воротами', Object.assign(select([...(brief.works ? [['', 'По размеру города'] as const] : []), ...OUTSKIRTS], brief.outskirts ?? (brief.works ? '' : 'none'), v => { const { outskirts: _, ...b } = brief; brief = v ? { ...b, outskirts: v as Outskirts } : b; change({}) }), { id: 'outskirts' })),
      tick('Замок', brief.castle, v => change({ castle: v })),
      rose('Замок с какой стороны', 'castle-side', pinned('castle'), v => pin('castle', v), anySide).root,
    ]],
    ['arms', 'Герб', 'arms', armsFields(brief.arms ?? {}, to => { const { arms: _, ...b } = brief; brief = Object.keys(to).length ? { ...b, arms: to } : b; change({}); if (Object.keys(to).length !== 1) form() }, invent)],
    ['works', 'Постройки', 'anchor', [
      tick('Гавань', brief.harbour, v => change({ harbour: v })),
      rose('Гавань с какой стороны', 'harbour-side', pinned('harbour'), v => pin('harbour', v), anySide).root,
      tick('Большие постройки', !!brief.works, v => { const { works: _, ...b } = brief; brief = v ? { ...b, works: true } : b; change({}) }),
      el('small', {}, 'Монастырь появляется в городах от 5 000 жителей, а где есть монастырская слобода, от 3 000. В городах со стеной или замком от 4 000 жителей появляются казармы, от 9 000 арсенал, часто и рвы с мостами. У рыночной площади от 5 000 жителей стоит дом гильдии, от 6 000 крытый рынок, от 7 000 есть таможня, от 8 000 зернохранилище. На реке от 2 500 жителей работают мельницы. В приморских городах с гаванью от 6 000 жителей появляется набережная, от 10 000 верфь. За воротами от 3 000 жителей стоят постоялые дворы, от 4 500 лачуги бедняков, от 6 000 в стороне от города лепрозорий, от 7 000 каменоломня.'),
    ]],
  ]))
  crest()
}
$('#more').prepend(drawing(ICONS.dice))
$('#more').onclick = () => { from += VARIANTS; enter(null, null) }
/** An edit by hand goes to the town of the assistant, so that both see the same one. */
let sharing: Promise<void> = Promise.resolve()
function share({ town, brief: b, name }: Draft, renamed = false): void {
  if (!town) return
  sharing = sharing.then(async () => {
    try { const r = await fetch('/api/towns', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: town, brief: b, ...(renamed ? { name } : {}) }) }); if (!r.ok) throw new Error((await r.json() as { error: string }).error) } catch (e) { fault.textContent = `Правка осталась только в браузере. ${(e as Error).message}` }
  })
}
/** Opens a town of the assistant, or shows what became of the open one. */
async function follow(id: string): Promise<void> {
  try {
    await sharing
    const t = await savedTown(id), b = readBrief(t.brief), d = drafts.find(o => o.town === id)
    if (t.sources) origins.set(id, { sources: t.sources, ...(t.idea ? { idea: t.idea } : {}) })
    if (open?.town === id) { if (same(open.brief, b) && open.name === t.name) return; if (!same(open.brief, b)) past.push(open.brief) } else past = []
    if (d) { d.brief = b; d.name = t.name; store() }
    open = d ?? newDraft(b, { town: id, name: t.name })
    chosen = null
    pick = { key: null, focus: false }
  } catch (e) { fault.textContent = (e as Error).message }
}
/** What Claude has to know about the page. A plan that is open gets a number on the server, so that it can be changed. */
async function about(): Promise<string> {
  if (!open && chosen !== null) {
    const a = await ask({ ...brief, seed: chosen })
    if (!('error' in a)) { const d = newDraft(a.settled, { name: `Вариант ${chosen}` }); past = []; open = d; chosen = null; form(); await show() }
  }
  const d = open
  if (!d) return `Страница планов. Показаны варианты с seed от ${from} до ${from + VARIANTS - 1} по условиям ${JSON.stringify(brief)}. Ни один не выбран.`
  if (!d.town) { d.town = await saveTown(titleOf(d), d.brief); d.name = titleOf(d); store(); if (open === d) await show() }
  await sharing
  const key = editor?.chosen()
  return [`Страница планов. Открыт город ${d.town} «${titleOf(d)}». ${key ? `Выбрано: ${key}.` : 'Ничего не выбрано.'}`, ...(marks.list.length ? [await marked()] : [])].join('\n')
}
async function marked(): Promise<string> {
  if (!marks.list.length || !shown) return 'Пометок на экране нет.'
  const { settled: b } = shown, said = await new Promise<string>(ok => { read?.('Пометки изменились.'); read = ok; for (const j of queue.filter(o => o.marks)) queue.splice(queue.indexOf(j), 1); queue.push({ key: 'marks', brief: b, marks: marks.list }); next() })
  return `${marks.sent ? 'Пометки из прошлого сообщения, ещё на экране' : 'Пользователь нарисовал поверх плана пометки'}:\n${said}`
}
/** The plan as it is on the screen, with the marks, for Claude. */
async function look(): Promise<EditorAnswer> {
  if (!shown) return { text: `${await about()}\nНа экране лист вариантов, пометок нет. Чтобы рисовать, нужно открыть один план.` }
  const { large, view } = shown, side = 1280, svg = new DOMParser().parseFromString(large, 'image/svg+xml').documentElement, canvas = el('canvas', { width: side, height: side }), ctx = canvas.getContext('2d')!, img = new Image()
  const box = svg.getAttribute('viewBox')!.split(/[ ,]+/).map(Number) as [number, number, number, number], seen = lens.part
  svg.setAttribute('viewBox', [box[0] + box[2] * seen.x, box[1] + box[3] * seen.y, box[2] * seen.size, box[3] * seen.size].join(' '))
  svg.setAttribute('width', String(side)); svg.setAttribute('height', String(side))
  img.src = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml' }))
  try { await img.decode() } finally { URL.revokeObjectURL(img.src) }
  const x0 = view * (2 * seen.x - 1), y1 = view * (1 - 2 * seen.y), wide = 2 * view * seen.size
  ctx.fillStyle = '#e4e0c4'
  ctx.fillRect(0, 0, side, side)
  ctx.drawImage(img, 0, 0, side, side)
  marks.paint(ctx, ([x, y]) => [((x - x0) / wide) * side, ((y1 - y) / wide) * side], 1.2)
  const text = await about()
  return { text: `${text}\nКартинка: ${lens.zoom > 1 ? 'часть плана, которую приблизил пользователь, ' : ''}квадрат от [${Math.round(x0)}, ${Math.round(y1 - wide)}] до [${Math.round(x0 + wide)}, ${Math.round(y1)}] м.${marks.list.length ? '' : ' Пометок на экране нет.'}`, image: canvas.toDataURL('image/jpeg', 0.86).split(',')[1]! }
}
// The plan gives way to the answers, so that they never hide what has just changed.
new ResizeObserver(([e]) => document.body.style.setProperty('--chat', `${Math.ceil(e!.contentRect.height)}px`)).observe($('.bottom'))
const talk = chat($('#chat'), { about, placeholder: 'Что изменить?', examples: ['Добавь второй рынок за рекой', 'Сделай центр плотнее, а окраину просторнее', 'Перенеси замок на холм'], pencil: { button: marks.button, bar: marks.bar, fresh: () => (marks.sent ? 0 : marks.list.length), sent: () => { marks.toggle(false); marks.sent = true; marks.draw() } } })
window.addEventListener('dragover', e => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault() })
window.addEventListener('drop', e => { if (!e.dataTransfer?.files.length) return; e.preventDefault(); talk.attach([...e.dataTransfer.files]) })
const say = link('plan', { sources: ({ id }: { id: string }) => { if (open?.town && origins.get(open.town)?.sources === id) void show() }, ask: ({ id, ask: a }: { id: number; ask: EditorAsk }) => { void (a.do === 'look' ? look() : Promise.resolve({ error: 'Это делает страница 3D, а открыт план.' })).catch((e: Error): EditorAnswer => ({ error: e.message })).then(answer => say({ id, answer })) }, town: ({ id }: { id: string }) => { if (open?.town === id) void follow(id).then(() => { form(); return show() }) } })
if (query.has('town')) await follow(query.get('town')!)
form()
void show()
