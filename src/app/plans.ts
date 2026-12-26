import { BriefError, defaultBrief, landOf, readBrief, RELIEFS, RIVERS, SEAS, SIDES, SITES, WALLS, type Brief, type Land, type Pinned, type Side } from '../plan/brief.ts'
import { TOWNS } from '../plan/towns.ts'
import type { DistrictKind } from '../plan/districts.ts'
import { el, plural } from './form.ts'
import type { PlanAnswer, Shown } from './plans.worker.ts'
import './plans.css'

const VARIANTS = 6
const KIND: Record<DistrictKind, string> = { old: 'Старый город', new: 'Новый город', planned: 'Город по плану', harbour: 'Гавань', suburb: 'Предместье' }
const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!
const sheet = $('#sheet'), one = $('#one'), fault = $('#fault')

/** The address holds the whole brief, so a plan can be opened again. `seed` opens one plan, `from` a sheet of them. */
const query = new URLSearchParams(location.search)
let brief = defaultBrief(), chosen: number | null = null, from = 1 + Math.floor(Math.random() * 9000)
try {
  const raw: Record<string, unknown> = {}
  for (const [k, v] of query) if (k !== 'from') raw[k] = k === 'pins' || k === 'nuclei' ? JSON.parse(v) : v === 'true' ? true : v === 'false' ? false : /^\d+$/.test(v) ? Number(v) : v
  brief = readBrief(raw)
  if (query.has('seed')) chosen = brief.seed
  if (/^\d{1,8}$/.test(query.get('from') ?? '')) from = Number(query.get('from'))
} catch (e) { fault.textContent = e instanceof BriefError ? `Адрес не подходит. ${e.message}` : 'Адрес не подходит: условия записаны с ошибкой.' }

function remember(): void {
  const q = new URLSearchParams(), d = defaultBrief()
  for (const [k, v] of Object.entries(brief)) if (k !== 'seed' && k !== 'pins' && k !== 'nuclei' && v !== d[k as keyof Brief]) q.set(k, String(v))
  if (brief.pins.length) q.set('pins', JSON.stringify(brief.pins))
  if (brief.nuclei) q.set('nuclei', JSON.stringify(brief.nuclei))
  q.set('from', String(from))
  if (chosen !== null) q.set('seed', String(chosen))
  history.replaceState(null, '', `?${q}`)
}

// Plans are counted beside the page, a few at a time.
const done = new Map<string, PlanAnswer>(), waiting = new Map<string, ((a: PlanAnswer) => void)[]>(), queue: { key: string; brief: Brief }[] = []
const crew = Array.from({ length: Math.max(1, Math.min(3, navigator.hardwareConcurrency - 2)) }, () => ({ worker: new Worker(new URL('./plans.worker.ts', import.meta.url), { type: 'module' }), busy: false }))
function next(): void {
  for (const c of crew) { if (c.busy) continue; const job = queue.shift(); if (!job) return; c.busy = true; c.worker.postMessage(job) }
}
for (const c of crew) c.worker.onmessage = (e: MessageEvent<PlanAnswer>) => {
  c.busy = false
  if (done.size > 60) done.delete(done.keys().next().value!)
  done.set(e.data.key, e.data)
  waiting.get(e.data.key)?.forEach(f => f(e.data))
  waiting.delete(e.data.key)
  next()
}
function ask(b: Brief): Promise<PlanAnswer> {
  const key = JSON.stringify(b), ready = done.get(key)
  if (ready) return Promise.resolve(ready)
  return new Promise(ok => {
    const w = waiting.get(key)
    if (w) { w.push(ok); return }
    waiting.set(key, [ok])
    queue.push({ key, brief: b })
    next()
  })
}

const hectares = (v: number) => `${v < 10 ? v.toFixed(1).replace('.', ',') : Math.round(v)} га`
const facts = ({ facts: f }: Shown) => [hectares(f.hectares), f.wall ? `стена ${(f.wall / 1000).toFixed(1).replace('.', ',')} км` : 'без стен', plural(f.districts, 'район', 'района', 'районов')].join(', ')
let round = 0
async function show(): Promise<void> {
  const mine = ++round
  // Plans nobody waits for any more give way.
  for (const j of queue.splice(0)) waiting.delete(j.key)
  remember()
  sheet.hidden = chosen !== null
  one.hidden = chosen === null
  Object.assign(document.body.dataset, { ready: '' })
  if (chosen !== null) await showOne(chosen, mine); else await showSheet(mine)
  if (mine === round) document.body.dataset.ready = 'yes'
}
async function showSheet(mine: number): Promise<void> {
  const cards = Array.from({ length: VARIANTS }, (_, i) => {
    const seed = from + i, picture = el('span', { className: 'picture' }), text = el('span', { className: 'facts' }, 'Строится…')
    return { seed, picture, text, card: el('button', { type: 'button', className: 'variant', ariaLabel: `Вариант ${seed}`, onclick: () => { chosen = seed; void show() } }, picture, el('span', { className: 'name' }, `Вариант ${seed}`), text) }
  })
  sheet.replaceChildren(...cards.map(c => c.card))
  await Promise.all(cards.map(async ({ seed, picture, text, card }) => {
    const a = await ask({ ...brief, seed })
    if (mine !== round) return
    if ('error' in a) { text.textContent = a.error; card.disabled = true; return }
    picture.innerHTML = a.small
    text.textContent = facts(a)
    if (a.issues.length) text.append(el('span', { className: 'issue' }, a.issues[0]!.text))
  }))
}
async function showOne(seed: number, mine: number): Promise<void> {
  const back = el('button', { type: 'button', onclick: () => { chosen = null; void show().then(() => sheet.querySelector<HTMLElement>(`[aria-label="Вариант ${seed}"]`)?.focus()) } }, 'К вариантам')
  one.replaceChildren(back, el('p', {}, 'Строится…'))
  const a = await ask({ ...brief, seed })
  if (mine !== round) return
  if ('error' in a) { one.replaceChildren(back, el('p', {}, a.error)); return }
  const picture = el('div', { className: 'picture' }), f = a.facts, rows: [string, string][] = [['Население', f.population.toLocaleString('ru')], ['Площадь', hectares(f.hectares)], ['Жителей на гектар', String(Math.round(f.population / f.hectares))], ['Длина стен', f.wall ? `${Math.round(f.wall).toLocaleString('ru')} м` : 'нет'], ['Ворота', String(f.gates)]]
  picture.innerHTML = a.large
  const ages = ['Первая эпоха', 'Вторая эпоха', 'Третья эпоха'], centres = el('ul', { className: 'centres' }, ...a.nuclei.map(n => el('li', {}, el('span', {}, n.name), el('span', {}, ages[n.stage - 1]!))))
  const list = el('ul', { className: 'districts' }, ...a.districts.map(d => el('li', { onmouseenter: () => mark(d.id, true), onmouseleave: () => mark(d.id, false) }, el('b', {}, d.id), el('span', {}, KIND[d.kind]), el('span', {}, hectares(d.hectares)))))
  const mark = (id: string, on: boolean) => picture.querySelector(`[data-district="${id}"]`)?.classList.toggle('marked', on)
  one.replaceChildren(picture, el('div', { className: 'about' }, back, el('h2', {}, `Вариант ${seed}`),
    ...(a.issues.length ? [el('div', { className: 'issues' }, el('h3', {}, 'Не выполнено'), ...a.issues.map(i => el('p', {}, i.text)))] : []),
    el('dl', {}, ...rows.flatMap(([k, v]) => [el('dt', {}, k), el('dd', {}, v)])), el('h3', {}, 'Точки роста'), centres, el('h3', {}, 'Районы'), list))
}

let timer = 0
/** A new brief shows on the sheet; a plan already open is built again with the same seed. */
function change(part: Partial<Brief>): void {
  brief = { ...brief, ...part }
  fault.textContent = ''
  clearTimeout(timer)
  timer = window.setTimeout(() => void show(), 180)
}
function form(): void {
  const field = (label: string, input: HTMLElement, note?: HTMLElement) => el('label', { className: 'field' }, el('span', {}, label), input, ...(note ? [note] : []))
  const select = (items: readonly (readonly [string, string])[], value: string, onpick: (v: string) => void) => { const s = el('select', {}, ...items.map(([k, t]) => el('option', { value: k }, t))); s.value = value; s.onchange = () => onpick(s.value); return s }
  const tick = (label: string, value: boolean, onpick: (v: boolean) => void) => { const c = el('input', { type: 'checkbox', checked: value }); c.onchange = () => onpick(c.checked); return el('label', { className: 'tick' }, c, label) }
  const sides: readonly (readonly [string, string])[] = [['', 'Любая'], ...SIDES.map(([k, t]) => [k, t[0]!.toUpperCase() + t.slice(1)] as const)]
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
  // Checked briefs keep their fields in one order, so they can be compared as text.
  const same = (b: object) => JSON.stringify(readBrief(b).nuclei), town = brief.nuclei && TOWNS.find(t => same(t.brief) === same(brief))
  const f = $<HTMLFormElement>('#brief')
  f.onsubmit = e => e.preventDefault()
  f.replaceChildren(
    field('По образцу', Object.assign(select([['', 'Свой город'], ...TOWNS.map(t => [t.id, `${t.name}, ${t.when}`] as const)], town?.id ?? '', v => { const t = TOWNS.find(o => o.id === v); renew(t ? { ...t.brief, seed: brief.seed } : { ...freed(), pins: [] }, 'town') }), { id: 'town' }), ...(town ? [el('small', {}, town.why)] : [])),
    field('Место', Object.assign(select(SITES, brief.site, v => renew({ ...freed(), site: v as Brief['site'] }, 'site')), { id: 'site' })),
    el('fieldset', {}, el('legend', {}, 'Доминанты'), dominant('sea', 'Море', SEAS), dominant('river', 'Река', RIVERS), dominant('relief', 'Рельеф', RELIEFS), tick('Горячие источники', land.springs, v => { const b = { ...brief, springs: v }; delete b.nuclei; brief = b; change({}) })),
    field('Точки роста', Object.assign(select([['', 'По месту'], ['1', 'Одна'], ...[2, 3, 4, 5].map(n => [String(n), String(n)] as const), ...(brief.nuclei ? [['own', 'Заданы поимённо'] as const] : [])], brief.nuclei ? 'own' : String(brief.centres ?? ''), v => { if (v === 'own') return; const b = { ...brief }; delete b.nuclei; delete b.centres; renew(v ? { ...b, centres: Number(v) } : b, 'centres') }), { id: 'centres' })),
    field('Где море, куда течёт река', select(sides, brief.facing ?? '', v => (v ? change({ facing: v as Side }) : without('facing')))),
    field('Население', people, count),
    field('Возраст', select([['1', 'Молодой город'], ['2', 'Старое ядро и новая часть'], ['3', 'Три эпохи роста']], String(brief.epochs), v => change({ epochs: Number(v) }))),
    field('Стены', select(WALLS, brief.walls, v => change({ walls: v as Brief['walls'] }))),
    field('Въезды', select([['', 'По размеру города'], ...[1, 2, 3, 4, 5, 6].map(n => [String(n), String(n)] as const)], String(brief.entries ?? ''), v => (v ? change({ entries: Number(v) }) : without('entries')))),
    el('div', { className: 'ticks' }, tick('Замок', brief.castle, v => change({ castle: v })), tick('Гавань', brief.harbour, v => change({ harbour: v }))),
    field('Замок с какой стороны', Object.assign(select(sides, pinned('castle'), v => pin('castle', v)), { id: 'castle-side' })),
    field('Гавань с какой стороны', Object.assign(select(sides, pinned('harbour'), v => pin('harbour', v)), { id: 'harbour-side' })),
    el('button', { type: 'button', className: 'primary', id: 'more', onclick: () => { from += VARIANTS; chosen = null; void show() } }, 'Другие варианты'),
  )
}
form()
void show()
