import { fromServer, tr } from '../../core/lang.ts'
import type { Arms } from '../../core/arms.ts'
import type { EditorAnswer } from '../../core/remote.ts'
import { BriefError, defaultBrief, readBrief, type Brief } from '../../plan/brief.ts'
import type { Edit } from '../../plan/edit.ts'
import { TOWNS, type Town } from '../../plan/towns.ts'
import { Lens } from '../lens.ts'
import { savedTown, saveTown } from '../link.ts'
import { Marks } from '../marks.ts'
import type { PlanAnswer, Shown } from '../plans.worker.ts'
import { mapOfPlan, type Making } from '../ready.ts'
import { Store } from '../ui/store.ts'
import { address, warm } from '../views.ts'
import { ask, forget, ready, readMarks } from './crew.ts'
import { Editor } from './editor.ts'

export const VARIANTS = 6, LONGEST = 60
const STORE = 'plan-drafts', KEEP = 12
/** Drafts changed by hand. They live in the browser, and the address of an open one holds all of it. */
export interface Draft { id: number; brief: Brief; /** Given by the user. */ name?: string; /** Number of a town of the assistant; its changes go to the server and come from there. */ town?: string }
export const titleOf = (d: Draft): string => d.name ?? tr('Draft {0}', d.id)
export type Sheet = 'new' | 'drafts'
/** One picture of the sheet. */
export interface Card { name: string; brief: Brief; answer?: PlanAnswer; open: () => void }

interface Desk {
  brief: Brief
  /** What the sheet shows when no plan is open. */
  sheet: Sheet
  /** Number of the first variant of the sheet, and of the open one. */
  from: number
  chosen: number | null
  drafts: readonly Draft[]
  open: Draft | null
  past: readonly Brief[]
  cards: readonly Card[]
  /** The plan on the page. It stays while a new one is being built. */
  shown: { plan: Shown; editor: Editor } | null
  failed: string
  fault: string
  /** Of the open town, or of the first one on the sheet. */
  arms: { name: string; arms: Arms } | null
  page: 'story' | 'parts' | 'ways'
  /** The card the user comes back to. */
  returned: string | null
  /** The last of the asked pictures that is complete. */
  ready: number
}
/** Towns that were made from sources. */
export const origins = new Map<string, { sources: string; idea?: string }>()

function savedDrafts(): Draft[] {
  try { return (JSON.parse(localStorage.getItem(STORE) ?? '[]') as Draft[]).filter(d => Number.isInteger(d.id)).map(d => ({ id: d.id, brief: readBrief(d.brief), ...(typeof d.name === 'string' && d.name ? { name: d.name } : {}), ...(typeof d.town === 'string' ? { town: d.town } : {}) })) } catch { return [] }
}
export const desk: Store<Desk> = new Store<Desk>({ brief: defaultBrief(), sheet: 'new', from: 1 + Math.floor(Math.random() * 9000), chosen: null, drafts: savedDrafts(), open: null, past: [], cards: [], shown: null, failed: '', fault: '', arms: null, page: 'story', returned: null, ready: 0 })
const now = () => desk.now, same = (a: Brief, b: Brief) => JSON.stringify(a) === JSON.stringify(b)
export const alone = ({ open, chosen }: Desk): boolean => open !== null || chosen !== null
export const setBrief = (brief: Brief): void => desk.set({ brief })

function keepDrafts(drafts: readonly Draft[]): void {
  desk.set({ drafts })
  try { localStorage.setItem(STORE, JSON.stringify(drafts)) } catch { desk.set({ fault: tr('The browser did not let the draft be saved. The page address holds all of it.') }) }
}
function newDraft(brief: Brief, more: { town?: string; name?: string } = {}): Draft { const d = { id: 1 + Math.max(0, ...now().drafts.map(o => o.id)), brief, ...more }; keepDrafts([...now().drafts, d].slice(-KEEP)); return d }
function put(d: Draft): Draft { if (now().open?.id === d.id) desk.set({ open: d }); keepDrafts(now().drafts.map(o => (o.id === d.id ? d : o))); return d }

/** Fields of the brief that the address holds as JSON. */
const LISTS = new Set(['pins', 'nuclei', 'widths', 'hills', 'ridges', 'ravines', 'oxbows', 'backwaters', 'rivers', 'canals', 'seas', 'isles', 'areas', 'bridges', 'ways', 'avenues', 'outline', 'squares', 'halls', 'greens', 'ponds', 'marshes', 'wharves', 'moles', 'ferries', 'embankments', 'docks', 'mills', 'quarries', 'forts', 'castles', 'suburbs', 'villages', 'chains', 'arms'])
/** An empty list of them means none; without the list the town has its usual ones. */
const EMPTY = new Set(['rivers', 'isles', 'bridges', 'suburbs', 'villages', 'ridges', 'ravines', 'oxbows', 'backwaters'])
/** The address holds the whole brief, so a plan can be opened again. The 3D page hands a draft over after the hash: no server has to take an address that long. `seed` opens one plan, `from` a sheet of them. */
function readAddress(query: URLSearchParams): void {
  try {
    const raw: Record<string, unknown> = {}
    for (const [k, v] of query) if (k !== 'from' && k !== 'sheet' && k !== 'draft' && k !== 'town' && k !== 'name') raw[k] = LISTS.has(k) ? JSON.parse(v) : v === 'true' ? true : v === 'false' ? false : /^-?\d+(\.\d+)?$/.test(v) ? Number(v) : v
    // A new sheet equips its large ports; an address from before keeps its towns as they were.
    const brief = readBrief(location.search.length > 1 ? raw : { ...raw, works: true, compact: true })
    desk.set({ brief, ...(query.has('seed') ? { chosen: brief.seed } : {}), ...(query.get('sheet') === 'drafts' ? { sheet: 'drafts' } : {}), ...(/^\d{1,8}$/.test(query.get('from') ?? '') ? { from: Number(query.get('from')) } : {}) })
    if (!query.has('draft')) return
    const b = readBrief(JSON.parse(query.get('draft')!)), name = query.get('name')?.trim().slice(0, LONGEST)
    let open = now().drafts.find(d => same(d.brief, b)) ?? newDraft(b, name ? { name } : {})
    if (name && !open.name && name !== titleOf(open)) open = put({ ...open, name })
    desk.set({ open, chosen: null })
  } catch (e) { desk.set({ fault: e instanceof BriefError ? tr('The address does not work. {0}', e.message) : tr('The address does not work: the conditions in it are broken.') }) }
}
/** What the address says about this page. */
let written = ''
function writeAddress(): void {
  const { brief, from, chosen, sheet, open } = now(), q = new URLSearchParams(), d = defaultBrief()
  for (const [k, v] of Object.entries(brief)) if (k !== 'seed' && (k === 'arms' ? Object.keys(v as object).length > 0 : LISTS.has(k) ? (v as unknown[]).length > 0 || EMPTY.has(k) : v !== d[k as keyof Brief])) q.set(k, LISTS.has(k) ? JSON.stringify(v) : String(v))
  q.set('from', String(from))
  if (chosen !== null) q.set('seed', String(chosen))
  if (sheet === 'drafts' && !alone(now())) q.set('sheet', 'drafts')
  if (open?.town) q.set('town', open.town)
  else if (open) { q.set('draft', JSON.stringify(open.brief)); if (open.name) q.set('name', open.name) }
  written = `?${q}`
  address('plan', `/plan.html${written}`)
}

/** Place of the plan on the screen. */
const paper = () => document.querySelector<SVGElement>('#one .picture > svg')?.getBoundingClientRect()
/** Pencil over the plan. */
export const marks: Marks = new Marks({
  over: e => !!(e.target as Element).closest('.picture'), hint: tr('Draw on the plan with the left button. Esc ends it'),
  pick: (x, y) => { const b = paper(), s = now().shown; if (!b || !s) return null; const u = (x - b.left) / b.width, v = (y - b.top) / b.height, { view } = s.plan; return u < 0 || v < 0 || u > 1 || v > 1 ? null : [(2 * u - 1) * view, (1 - 2 * v) * view, 0] },
  place: ([x, y]) => { const b = paper(), s = now().shown; if (!b || !s) return null; const { view } = s.plan; return [b.left + ((x + view) / (2 * view)) * b.width, b.top + ((view - y) / (2 * view)) * b.height] },
  changed: on => document.body.classList.toggle('marking', on),
})
export const lens: Lens = new Lens(() => marks.draw())

let round = 0, pick: { key: string | null; focus: boolean } = { key: null, focus: false }
/** The map for 3D is made ahead once the plan has been left alone for a while. */
let ahead: Making | null = null, pause = 0
function foresee(text: string, name: string): void { pause = window.setTimeout(() => { warm(); ahead = mapOfPlan(text, name); ahead.map.catch(() => {}) }, 2500) }

/** The town that the page is about: the open one, or the first one on the sheet. */
export function present(): { name: string; brief: Brief } {
  const { open, chosen, from, brief } = now()
  return open ? { name: titleOf(open), brief: open.brief } : { name: tr('Variant {0}', chosen ?? from), brief: { ...brief, seed: chosen ?? from } }
}
export async function show(): Promise<void> {
  const mine = ++round
  clearTimeout(pause)
  ahead?.stop()
  ahead = null
  forget()
  writeAddress()
  document.body.dataset.ready = ''
  await (alone(now()) ? showOne(mine) : showSheet(mine))
  if (mine !== round) return
  const { name, brief } = present(), a = await ask(brief)
  if (mine === round) desk.set({ ready: mine, arms: 'error' in a ? null : { name, arms: a.arms } })
}
/** The page tells when what was asked last is on the screen. */
export const complete = (n: number): boolean => n > 0 && n === round

async function showSheet(mine: number): Promise<void> {
  const { sheet, drafts, from, brief } = now()
  marks.toggle(false)
  marks.state.set({ offered: false })
  const card = (name: string, b: Brief, open: () => void): Card => ({ name, brief: b, answer: ready(b), open })
  const cards = sheet === 'drafts' ? [...drafts].reverse().map(d => card(titleOf(d), d.brief, () => enter(d, null))) : Array.from({ length: VARIANTS }, (_, i) => card(tr('Variant {0}', from + i), { ...brief, seed: from + i }, () => enter(null, from + i)))
  desk.set({ cards, shown: null, failed: '' })
  await Promise.all(cards.map(async (c, i) => { if (c.answer) return; const answer = await ask(c.brief); if (mine === round) desk.set({ cards: now().cards.map((o, k) => (k === i ? { ...o, answer } : o)) }) }))
}
async function showOne(mine: number): Promise<void> {
  const plan = await ask(present().brief)
  if (mine !== round) return
  if ('error' in plan) { desk.set({ shown: null, failed: plan.error }); return }
  foresee(JSON.stringify(plan.settled), calledIn3D())
  desk.set({ failed: '', shown: { plan, editor: new Editor({ shown: plan, selected: pick.key, focus: pick.focus, send: (e, keep) => alter(plan, e, keep) }) } })
  marks.state.set({ offered: true })
}
/** Checked briefs keep their fields in one order, so they can be compared as text. */
const centresOf = (b: object) => JSON.stringify(readBrief(b).nuclei)
/** The real town whose centres the brief has. */
export const townOf = (brief: Brief): Town | undefined => (brief.nuclei && TOWNS.find(t => centresOf(t.brief) === centresOf(brief)))
/** A variant of a real town takes its name along. */
export const calledIn3D = (): string => (now().open ? undefined : townOf(now().brief)?.name) ?? present().name

/** Where the open town stands in 3D. The brief goes after the hash: the address may be long, and no server has to see it. */
export function there(plan: Shown, mode?: string): string {
  const { open } = now()
  return `/#${new URLSearchParams({ ...(open?.town ? { town: open.town } : { plan: JSON.stringify(plan.settled), name: calledIn3D() }), ...(mode ? { mode } : {}) })}`
}

/** The page goes off the screen. */
export function rest(): void { clearTimeout(pause); marks.toggle(false) }

/** Opens a draft or a variant; without both, the sheet. */
export function enter(open: Draft | null, chosen: number | null, more: Partial<Desk> = {}): void {
  marks.toggle(false)
  marks.clear()
  lens.reset()
  pick = { key: null, focus: false }
  desk.set({ ...more, open, chosen, past: [], shown: null, failed: '' })
  void show()
}
export const back = (): void => enter(null, null, { sheet: now().open ? 'drafts' : 'new', returned: present().name })
export const others = (): void => enter(null, null, { from: now().from + VARIANTS })
export function dropDraft(d: Draft): void { keepDrafts(now().drafts.filter(o => o.id !== d.id)); enter(null, null, { sheet: 'drafts' }) }

/** Changes the open plan. A variant becomes a draft with the first edit and itself stays on the sheet. */
async function alter(plan: Shown, e: Edit, keep: { key: string | null; known: string[] }): Promise<string | null> {
  const mine = round, next = await ask(plan.settled, e)
  if (mine !== round) return ''
  if ('error' in next) return next.error
  const { open, past } = now()
  if (open) share(put({ ...open, brief: next.settled })); else desk.set({ open: newDraft(next.settled) })
  desk.set({ chosen: null, past: [...past, plan.settled] })
  // What was added is selected at once.
  pick = { key: keep.key === 'new' ? next.places.find(p => !keep.known.includes(p.key))?.key ?? null : keep.key, focus: true }
  await show()
  return null
}
/** Changes the open draft as a whole. */
export async function alterTown(to: Extract<Edit, { do: 'town' }>['to']): Promise<void> {
  const { open } = now(), a = open && await ask(open.brief)
  if (!open || !a || 'error' in a || now().open?.id !== open.id) return
  desk.set({ fault: await alter(a, { do: 'town', to }, { key: null, known: [] }) ?? '' })
}
export function undo(): void {
  const { open, past } = now(), brief = past.at(-1)
  if (!open || !brief) return
  desk.set({ past: past.slice(0, -1) })
  share(put({ ...open, brief }))
  pick = { key: null, focus: false }
  void show()
}
/** Names the open town. A variant that gets a name becomes a draft. False when it has to keep its name. */
export function rename(to: string): boolean {
  const { open, shown } = now()
  if (to === present().name) return true
  // The assistant's town cannot be without a name.
  if (!to && (!open || open.town)) return false
  if (open) { const { name: _, ...rest } = open; share(put(to ? { ...rest, name: to } : rest), true) } else if (shown) desk.set({ open: newDraft(shown.plan.settled, { name: to }), chosen: null, past: [] })
  void show()
  return true
}

let timer = 0
/** A new brief shows on the sheet; a plan already open is built again with the same seed. */
export function change(part: Partial<Brief> | Brief): void {
  desk.set({ brief: { ...now().brief, ...part }, sheet: 'new', fault: '' })
  clearTimeout(timer)
  timer = window.setTimeout(() => void show(), 180)
}
/** The same for a brief that has lost some of its fields. */
export function replace(brief: Brief): void { desk.set({ brief }); change({}) }

/** An edit by hand goes to the town of the assistant, so that both see the same one. */
let sharing: Promise<void> = Promise.resolve()
function share({ town, brief, name }: Draft, renamed = false): void {
  if (!town) return
  sharing = sharing.then(async () => {
    try { const r = await fetch('/api/towns', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: town, brief, ...(renamed ? { name } : {}) }) }); if (!r.ok) throw new Error(fromServer((await r.json() as { error: string }).error)) } catch (e) { desk.set({ fault: tr('The edit stayed only in the browser. {0}', (e as Error).message) }) }
  })
}
/** Opens a town of the assistant, or shows what became of the open one. */
export async function follow(id: string): Promise<void> {
  try {
    await sharing
    const t = await savedTown(id), brief = readBrief(t.brief), { open, drafts, past } = now(), d = drafts.find(o => o.town === id)
    if (t.sources) origins.set(id, { sources: t.sources, ...(t.idea ? { idea: t.idea } : {}) })
    if (open?.town === id) { if (same(open.brief, brief) && open.name === t.name) return; if (!same(open.brief, brief)) desk.set({ past: [...past, open.brief] }) } else desk.set({ past: [] })
    desk.set({ open: d ? put({ ...d, brief, name: t.name }) : newDraft(brief, { town: id, name: t.name }), chosen: null })
    pick = { key: null, focus: false }
  } catch (e) { desk.set({ fault: (e as Error).message }) }
}

/** What Claude has to know about the page. A plan that is open gets a number on the server, so that it can be changed. */
export async function about(): Promise<string> {
  const { chosen, brief, from } = now()
  if (!now().open && chosen !== null) {
    const a = await ask({ ...brief, seed: chosen })
    if (!('error' in a)) { desk.set({ open: newDraft(a.settled, { name: tr('Variant {0}', chosen) }), chosen: null, past: [] }); await show() }
  }
  let d = now().open
  if (!d) return `The plan page. It shows variants with seeds ${from} to ${from + VARIANTS - 1} for the conditions ${JSON.stringify(brief)}. None is chosen.`
  if (!d.town) { d = put({ ...d, town: await saveTown(titleOf(d), d.brief), name: titleOf(d) }); if (now().open?.id === d.id) await show() }
  await sharing
  const key = now().shown?.editor.state.now.selected
  return [`The plan page. The open town is ${d.town} “${titleOf(d)}”. ${key ? `Selected: ${key}.` : 'Nothing is selected.'}`, ...(marks.list.length ? [await marked()] : [])].join('\n')
}
async function marked(): Promise<string> {
  const { shown } = now()
  if (!marks.list.length || !shown) return 'There are no marks on the screen.'
  return `${marks.sent ? 'Marks of the previous message, still on the screen' : 'The user drew marks over the plan'}:\n${await readMarks(shown.plan.settled, marks.list)}`
}
/** The plan as it is on the screen, with the marks, for Claude. */
export async function look(): Promise<EditorAnswer> {
  const { shown } = now()
  if (!shown) return { text: `${await about()}\nThe screen shows the sheet of variants, there are no marks. To draw, one plan has to be open.` }
  const { large, view } = shown.plan, side = 1280, picture = new DOMParser().parseFromString(large, 'image/svg+xml').documentElement, canvas = Object.assign(document.createElement('canvas'), { width: side, height: side }), ctx = canvas.getContext('2d')!, img = new Image()
  const box = picture.getAttribute('viewBox')!.split(/[ ,]+/).map(Number) as [number, number, number, number], seen = lens.part
  picture.setAttribute('viewBox', [box[0] + box[2] * seen.x, box[1] + box[3] * seen.y, box[2] * seen.size, box[3] * seen.size].join(' '))
  picture.setAttribute('width', String(side)); picture.setAttribute('height', String(side))
  img.src = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(picture)], { type: 'image/svg+xml' }))
  try { await img.decode() } finally { URL.revokeObjectURL(img.src) }
  const x0 = view * (2 * seen.x - 1), y1 = view * (1 - 2 * seen.y), wide = 2 * view * seen.size
  ctx.fillStyle = '#e4e0c4'
  ctx.fillRect(0, 0, side, side)
  ctx.drawImage(img, 0, 0, side, side)
  marks.paint(ctx, ([x, y]) => [((x - x0) / wide) * side, ((y1 - y) / wide) * side], 1.2)
  const text = await about()
  return { text: `${text}\nPicture: ${lens.zoom > 1 ? 'the part of the plan that the user has zoomed in on, ' : ''}the square from [${Math.round(x0)}, ${Math.round(y1 - wide)}] to [${Math.round(x0 + wide)}, ${Math.round(y1)}] m.${marks.list.length ? '' : ' There are no marks on the screen.'}`, image: canvas.toDataURL('image/jpeg', 0.86).split(',')[1]! }
}

/** Whether the page shows this already, as it does when the user comes back from 3D. */
function stands(query: URLSearchParams, search: string): boolean {
  const { open, shown } = now()
  if (search && search === written) return true
  try { return query.has('draft') && !!shown && !open?.town && same(readBrief(JSON.parse(query.get('draft')!)), readBrief(shown.plan.settled)) } catch { return false }
}
let begun = false
/** Shows what the address asks for. What was open before stays when it is the same. */
export async function begin(url: URL): Promise<void> {
  const query = new URLSearchParams(url.hash.startsWith('#draft=') ? url.hash.slice(1) : url.search), town = query.get('town')
  if (begun && stands(query, url.search)) { if (town) await follow(town); await show(); return }
  if (begun && !(town && now().open?.town === town)) {
    marks.clear()
    lens.reset()
    pick = { key: null, focus: false }
    desk.set({ open: null, chosen: null, past: [], shown: null, failed: '', fault: '', sheet: 'new' })
  }
  // A draft brings its own conditions; those of the sheet stay as they are.
  const sheet = begun && query.has('draft') ? now().brief : null
  begun = true
  readAddress(query)
  if (sheet) desk.set({ brief: sheet })
  if (query.has('town')) await follow(query.get('town')!)
  await show()
}
