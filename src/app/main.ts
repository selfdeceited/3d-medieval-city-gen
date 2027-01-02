import { many, tr } from '../core/lang.ts'
import { flushSync } from 'react-dom'
import * as THREE from 'three'
import { noEdits, type Edits } from '../core/edits.ts'
import { centroid, lineDistance, pointInRing, type Pt } from '../core/geom.ts'
import { WATER_LEVEL } from '../core/ground.ts'
import { CHOICES, defaultOptions, PRESETS } from '../core/options.ts'
import { writeProject } from '../core/project.ts'
import { squareLooks } from '../core/paving.ts'
import { standing } from '../core/relay.ts'
import { builtIn } from '../core/restyle.ts'
import { settleNew } from '../core/site.ts'
import { FREE_PLACE, houseOf, modelOf, ownKind, placeTitle, thing, type Thing, type ThingKind } from '../core/things.ts'
import { isKind, KINDS, type Kind } from '../core/trades.ts'
import { stripOf, wayAt } from '../core/ways.ts'
import { Card } from './city/card.ts'
import { Handwork } from './city/handwork.ts'
import { FIRST_PAGE, type PageState } from './city/host.ts'
import { OwnModels } from './city/models.ts'
import { cityPage } from './city/page.tsx'
import { Settings } from './city/settings.ts'
import { ThingList, withThing } from './city/things.ts'
import { Compass } from './compass.ts'
import { FIRST, fromFile, fromPlan, newTown, sample, type Source } from './cities.ts'
import { Engine } from './engine.ts'
import { firstGraphics, keepGraphics, lookOf, type Look } from './graphics.ts'
import { Photo } from './photo.ts'
import { packScene } from './foundry.ts'
import { Table } from './table.ts'
import { talkIn } from './chat/talk.ts'
import { Marks } from './marks.ts'
import { SITE } from './home.ts'
import { savedTown, saveTown } from './link.ts'
import { isSource } from './chat/sources.ts'
import { dressed, placed, type TownLook } from '../core/look.ts'
import { restyle } from '../core/restyle.ts'
import { Remote } from './remote.ts'
import { CityScene } from './scene.ts'
import { Store } from './ui/store.ts'
import { address as write, onScreen, stage, type View } from './views.ts'
import { Walk } from './walk.ts'

const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!
// Address parameters open a given view: city, plan=brief of our own generator with name=title, preset, hour, view=eyeX,eyeY,eyeZ,targetX,targetY,targetZ in map metres,
// graphics=simple|normal|high, weather=kind,
// visit=kind[,number] to look at a building of that kind, walk to start on foot there.
const query = new URLSearchParams(location.search)
const options = structuredClone(PRESETS.find(p => p.id === query.get('preset'))?.options ?? defaultOptions())
const sky = CHOICES.weather.find(([k]) => k === query.get('weather'))
if (sky) options.weather.kind = sky[0]
const graphics = firstGraphics(query.get('graphics'))
const scene = new CityScene($<HTMLCanvasElement>('#view')), engine = new Engine(scene, options)

scene.graphics = graphics
void scene.warm()
/** What the page shows around the city. */
const page = new Store<PageState>(FIRST_PAGE), canvas = $('#view')
document.title = tr('3D Medieval City Generator')
canvas.setAttribute('aria-label', tr('3D city'))
const walk = new Walk(scene), compass = new Compass($('#compass'))
const guide = () => { compass.shown = page.now.mode === 'walk' && page.now.compass }
/** The buttons of another mode are there at once, so that one of them can get the focus. */
function show(): void {
  flushSync(() => page.set({ mode: photo.active ? 'photo' : table.active ? 'table' : walk.active ? 'walk' : 'city' }))
  guide()
  inset()
}
const turnCompass = () => { page.set({ compass: !page.now.compass }); guide(); canvas.focus() }
// The mouse belongs to the view while walking, so there is a key as well.
window.addEventListener('keydown', e => { if (e.code === 'KeyC' && walk.active && !photo.active && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) turnCompass() })
// A walker overtaken by the tide steps back to dry land.
scene.onLevel = () => { if (engine.info) walk.settle(engine.info.plots) }
const warn = (warning: string) => page.set({ warning })
let busyTimer = 0
engine.onBusy = on => {
  clearTimeout(busyTimer)
  // Short rebuilds while dragging a slider should not flash a message.
  if (on) busyTimer = window.setTimeout(() => page.set({ busy: true }), 500)
  else page.set({ busy: false })
}
engine.onError = warn
engine.onBuilt = ms => {
  showCounts()
  own.recount()
  scene.hearths = [...engine.facts].flatMap(([id, f]) => (f.smoke && (id * 0.618) % 1 < 0.28 ? [f.smoke] : []))
  card.refresh()
  walk.settle(engine.info!.plots)
  compass.set(engine.info!, engine.goals)
  page.set({ built: true })
  const v = query.get('view')?.split(',').map(Number)
  if (v?.length === 6 && !('built' in window)) scene.lookFrom(new THREE.Vector3(v[0], v[2], -v[1]!), new THREE.Vector3(v[3], v[5], -v[4]!), false)
  const [kind, nth] = (query.get('visit') ?? '').split(',')
  if (isKind(kind) && !('built' in window)) { const id = ofKind(kind)[Number(nth ?? 0)]; if (id !== undefined) { const p = engine.info!.plots[id]!; if (query.has('walk')) card.open(id); scene.visit(p.door, p.front, false) } }
  if (query.has('walk') && !('built' in window)) startWalk()
  const mode = wished
  wished = null
  if (mode && onScreen('scene')) go(mode)
  Object.assign(window, { built: ms })
}

/** The open map, kept for saving. */
let source: Source | null = null
/** Edits and points of the photo mode as they were when last saved or opened. */
const work = () => JSON.stringify([engine.edits, photo.points])
let saved = JSON.stringify([noEdits(), []])
const unsaved = () => work() !== saved

/** What stood before the hash when the city came first, and what stands after it. */
let hash = '', search = ''
/** Writes the town into the address, and shows the way to its plan when it has one. */
function address(text: string): void {
  hash = text
  write('scene', `/${search}${text && `#${text}`}`)
  const town = new URLSearchParams(text).get('town'), plan = source?.plan
  page.set({ plan: town ? `/plan.html?town=${encodeURIComponent(town)}` : plan ? `/plan.html#${new URLSearchParams({ draft: plan, name: source?.name ?? '' })}` : null })
}
async function open(next: Promise<Source>, discard = false): Promise<Source> {
  if (unsaved() && !discard && !confirm(tr('Edits or saved shots are not saved and will be lost. Open another city?'))) {
    next.catch(() => {})
    throw new Error(tr('No city is open. Save your edits with the “Save” button and try again.'))
  }
  const s = await next
  // The address names the town it opens, so another town takes its plan away.
  if (source && hash) address('')
  photo.leave()
  table.leave()
  walk.stop()
  page.set({ built: false })
  const dress = s.look ? dressed(s.look) : null, info = await engine.load(s.name, s.text, dress ?? (s.project && { options: s.project.options, edits: s.project.edits }))
  // Buildings of the look need the city to stand first. One without room is left out and told about.
  const left: string[] = []
  if (s.look?.things?.length) await engine.idle()
  // What stood on the screen before belongs to another city, so only the edits tell what is there.
  let look = { options: engine.options, edits: engine.edits }
  if (s.look) for (const c of placed(s.look)) try { look = restyle(look, c, { ...remote.scope(), thingsOf: p => look.edits.places[p] ?? [] }) } catch (e) { left.push((e as Error).message) }
  // The plan has cleared the ground for its buildings, so they stand exactly there.
  const halls = s.project ? [] : (s.halls ?? []).filter(h => h.model)
  if (halls.length) {
    await own.load()
    const all = new Map(own.all.map(m => [m.id, m])), found = halls.filter(h => all.has(h.model!) || !left.push(tr('The model of “{0}” is not in the library, its place stayed empty.', h.name ?? h.model))), { options, edits } = look
    const things = found.map(({ at: [x, y], turn, model }, i): Thing => ({ kind: ownKind(model!), x, y, turn: (turn * Math.PI) / 180, v: i }))
    if (things.length) look = { options, edits: { ...edits, models: { ...edits.models, ...Object.fromEntries(found.map(h => [h.model!, all.get(h.model!)!])) }, places: { ...edits.places, [FREE_PLACE]: [...(edits.places[FREE_PLACE] ?? []), ...things] } } }
  }
  // All of it in one go: a large city takes half a second for every change.
  if (look.edits !== engine.edits) { engine.restyle(look.options, look.edits); await engine.idle() }
  source = s
  if (s.address) address(s.address); else address(hash)
  photo.points = s.project?.shots ?? []
  saved = work()
  card.close()
  stopPlacing()
  if (s.project) {
    settings.show(s.project.options)
    if (s.project.hour !== undefined) setHour(s.project.hour)
    if (s.project.camera) { const c = s.project.camera as [number, number, number, number, number, number]; scene.lookFrom(new THREE.Vector3(c[0], c[1], c[2]), new THREE.Vector3(c[3], c[4], c[5]), false) }
  }
  if (dress) { settings.show(engine.options); if (s.look!.hour !== undefined) setHour(s.look!.hour) }
  settings.state.set({ edits: engine.edits, city: info, base: s.base ?? null })
  own.refresh()
  document.title = tr('{0}, 3D city', info.name)
  const facts = [
    many(info.buildings, '{0} building|{0} buildings'), info.districts.length ? many(info.districts.length, '{0} district|{0} districts') : '', s.seed !== undefined ? `seed ${s.seed}` : '',
  ].filter(Boolean).join(', ')
  page.set({ name: info.name, facts, open: true, warning: '' })
  if (left.length) warn(tr('Some of the city’s look did not fit. {0}', left.join(' ')))
  remote.forget()
  hand.forget()
  marks.toggle(false)
  marks.clear()
  return s
}

const own = new OwnModels({
  edits: () => engine.edits, change: e => { changeEdits(e); card.refresh() }, put: kind => putThing(kind),
  count: id => [...engine.facts.values()].filter(f => f.model?.id === id).length + scene.things.all.filter(t => modelOf(t.kind) === id).length,
  find: id => {
    const houses = Object.entries(engine.edits.houses).flatMap(([k, h]) => (h.model === id && engine.facts.has(Number(k)) ? [Number(k)] : [])), at = card.id === null ? -1 : houses.indexOf(card.id)
    // First the plots, then what stands on free land and in the streets.
    if (at + 1 < houses.length && !(at < 0 && things.selected?.kind === ownKind(id))) { const p = engine.info!.plots[houses[at + 1]!]!; select(houses[at + 1]!); scene.visit(p.door, p.front) } else if (scene.things.all.some(t => modelOf(t.kind) === id)) findThing(ownKind(id)); else if (houses.length) { const p = engine.info!.plots[houses[0]!]!; select(houses[0]!); scene.visit(p.door, p.front) }
  },
})
function changeEdits(e: Edits): void { const full = own.supply(e); engine.restyle(engine.options, full); settings.state.set({ edits: full }); own.refresh() }
const putThing = (kind: ThingKind) => point(kind, t => { changeEdits(withThing(engine.edits, FREE_PLACE, scene.things.of(FREE_PLACE), t)); openAt(FREE_PLACE, t) })
/** The city stands in the middle of what the panel at the left leaves free. */
let panelWidth = 0
function inset(): void { scene.setInset(page.now.mode !== 'city' || query.has('bare') || innerWidth < 900 ? 0 : -panelWidth - 16) }
/** The filter of the picture, for the panel and for the photo mode. */
const look = new Store<Look>(lookOf({ ...graphics }))
const settings = new Settings(options, graphics, {
  changed: o => engine.restyle(o),
  graphics: g => { scene.graphics = g; keepGraphics(g); look.set(lookOf({ ...g })) },
  dropPlaces: () => {
    if (!Object.keys(engine.edits.places).length) return true
    if (!confirm(tr('Also remove the objects that were placed by hand?'))) return false
    changeEdits({ ...engine.edits, places: {} })
    return true
  },
})
const things = new ThingList({
  of: place => scene.things.of(place), edits: () => engine.edits, change: changeEdits, point,
  mark: (t, fly) => {
    if (!t) { scene.mark(card.id === null ? spotRing(card.spot) : engine.info!.plots[card.id]!.ring); return }
    const placed = scene.things.of(card.spot!).find(o => o.kind === t.kind && Math.abs(o.x - t.x) + Math.abs(o.y - t.y) < 0.01), [deep, long] = thing(t.kind).half, c = Math.cos(t.turn), s = Math.sin(t.turn)
    const foot = thing(t.kind).water ? scene.level : placed?.z ?? scene.ground(t.x, t.y) + (t.up ?? 0)
    scene.mark(([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([a, b]): Pt => [t.x + c * a * deep - s * b * long, t.y + s * a * deep + c * b * long]), { foot })
    if (fly) scene.approach({ ...t, z: foot, place: '' })
  },
})
const card = new Card({ info: () => engine.info, facts: () => engine.facts, options: () => engine.options, edits: () => engine.edits, change: changeEdits, things, halfRoad: () => scene.halfRoad, tree: at => scene.tree(at), models: () => own.all.filter(m => m.sort === 'building' && !m.floats), closed: () => { stopPlacing(); scene.mark(null); canvas.focus() } })

/** Buildings of a kind, the most central first. */
function ofKind(kind: Kind): number[] {
  const { centre: [x, y], plots } = engine.info!, far = (id: number) => Math.hypot(plots[id]!.centre[0] - x, plots[id]!.centre[1] - y)
  return [...engine.facts].filter(([, f]) => f.kind === kind).map(([id]) => id).sort((a, b) => far(a) - far(b))
}
function findNext(kind: Kind): void {
  const ids = ofKind(kind), id = ids[(card.id === null ? -1 : ids.indexOf(card.id)) + 1] ?? ids[0]
  if (id === undefined) return
  select(id)
  const p = engine.info!.plots[id]!
  scene.visit(p.door, p.front)
}
function showCounts(): void {
  const n = new Map<Kind, number>()
  for (const f of engine.facts.values()) if (KINDS[f.kind].group !== 'home') n.set(f.kind, (n.get(f.kind) ?? 0) + 1)
  const placed = new Map<ThingKind, number>()
  for (const t of scene.things.all) placed.set(t.kind, (placed.get(t.kind) ?? 0) + 1)
  settings.state.set({ kinds: n, placed })
}

/** The place that was clicked. Squares may lie on one another, and the top one comes last. */
const spotAt = (p: Pt) => { const all = (engine.info?.spots ?? []).filter(s => pointInRing(p, s.ring)), first = all[0]; return first?.key.startsWith('s') ? all.filter(s => s.key.startsWith('s')).at(-1) : first }
const spotRing = (key: string | null) => engine.info?.spots.find(s => s.key === key)?.ring ?? null
function placeName(key: string): string { const id = houseOf(key), f = id === null ? undefined : engine.facts.get(id); return f ? KINDS[f.kind].title : placeTitle(key) }
/** Opens the card at the things of a place, with one of them selected. */
function openAt(place: string, t: Thing | null): void {
  const id = houseOf(place)
  if (id === null) card.openPlace(place); else if (engine.facts.has(id)) card.open(id, true); else return
  if (t) things.select(t)
}
function goTo(place: string): void {
  const id = houseOf(place), p = id === null ? undefined : engine.info!.plots[id], ring = spotRing(place), first = scene.things.of(place)[0]
  openAt(place, null)
  if (p) scene.visit(p.door, p.front)
  else if (ring) { const [x, y] = centroid(ring); scene.approach({ kind: 'barrel', x, y, z: scene.ground(x, y), turn: 0, v: 0, place }) } else if (first) scene.approach(first)
}
/** Goes to the next thing of a kind, the most central first. */
function findThing(kind: ThingKind): void {
  const { centre: [x, y] } = engine.info!, all = scene.things.all.filter(t => t.kind === kind).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y)), s = things.selected
  const next = all[(s?.kind === kind ? all.findIndex(t => Math.abs(t.x - s.x) + Math.abs(t.y - s.y) < 0.01) : -1) + 1] ?? all[0]
  if (!next) return
  openAt(next.place, next)
  scene.approach(next)
}

/** Waits for a click that puts a thing on the map. */
let placing: { kind: ThingKind; done: (t: Thing) => void } | null = null
function point(kind: ThingKind, done: (t: Thing) => void): void {
  hand.stop()
  placing = { kind, done }
  page.set({ prompt: tr('{0}: click a place in the city', thing(kind).title) })
  document.body.classList.add('placing')
}
function endPoint(): void { placing = null; page.set({ prompt: '' }); document.body.classList.remove('placing') }
function stopPlacing(): void { endPoint(); hand.stop() }
/** Why a thing cannot stand here. */
function blocked(kind: ThingKind, [x, y]: Pt, z: number): string | null {
  const ground = scene.ground(x, y), afloat = thing(kind).water ?? false
  if (engine.info!.plots.some(p => !p.gone && pointInRing([x, y], p.ring))) return tr('A building stands here. Click a free place')
  if (scene.pond(x, y)) return tr('There is a pond here. Click its bank')
  if (afloat && ground >= WATER_LEVEL - 0.1) return tr('A boat can only be placed on water')
  return !afloat && ground < scene.level - 0.1 && z < scene.level + 0.15 ? tr('There is water here. Click a bank, a jetty or a bridge') : null
}
function putAt({ at: [x, y], z, sight }: NonNullable<ReturnType<CityScene['pick']>>): void {
  const { kind, done } = placing!, { model, half } = thing(kind)
  if (model?.sort === 'building' && !model.floats) {
    // A building looks for room like a house that is moved, and faces the street. The one that is being moved is not in its own way.
    const { edits, info } = engine, put = settleNew(standing(info!.land, edits.streets, edits.site), half, [x, y], undefined, builtIn(edits, things.selected ?? undefined))
    if ('why' in put) { page.set({ prompt: tr('Does not fit: {0}. Click another place', put.why) }); return }
    stopPlacing()
    done({ kind, x: put.at[0], y: put.at[1], turn: (put.turn * Math.PI) / 180, v: Math.floor(Math.random() * 1000) })
    return
  }
  const afloat = thing(kind).water ?? false, up = z - scene.ground(x, y), reason = blocked(kind, [x, y], z)
  if (reason) { page.set({ prompt: reason }); return }
  stopPlacing()
  const r = (v: number) => Math.round(v * 1000) / 1000
  // It looks at the user; on a pier, a bridge or a wall it remembers how far above the ground it stands.
  done({ kind, x: r(x), y: r(y), turn: r(Math.atan2(-sight[1], -sight[0])), v: Math.floor(Math.random() * 1000), ...(!afloat && up > 0.3 && up < 60 ? { up: r(up) } : {}) })
}

function select(id: number): void {
  if (!engine.facts.has(id)) return
  card.open(id)
}
/** Light along the selected road. */
function glowWay(): void { const w = card.road; if (w) scene.mark(stripOf(w.pts, w.width / 2), 'ground') }
/** Bridge under a point of its deck, its arches or the shops on it. */
const bridgeAt = (p: Pt, sight: Pt): number => [0, 0.8].map(k => (engine.info?.bridges ?? []).findIndex(b => b.kind !== 'draw' && lineDistance([p[0] + sight[0] * k, p[1] + sight[1] * k], b.pts) < b.width / 2 + 0.9)).find(i => i >= 0) ?? -1
function glowBridge(): void { const b = engine.info?.bridges[card.bridge ?? -1]; if (b) scene.mark(stripOf(b.pts, b.width / 2 + 1)) }
/** Ring of light around the selected tree. */
function glowTree(): void { const t = card.tree && scene.tree(card.tree), r = t ? Math.max(0.9, t.tall * 0.3) : 0; if (t) scene.mark(Array.from({ length: 24 }, (_, i): Pt => [t.at[0] + Math.cos((i * Math.PI) / 12) * r, t.at[1] + Math.sin((i * Math.PI) / 12) * r]), 'ground') }
function openTree(at: Pt): void { card.openTree(at); glowTree(); page.set({ moved: true }) }
/** Place of a removed tree near a point. */
const stump = (p: Pt): Pt | null => (engine.edits.felled ?? []).map(t => ({ t, d: Math.hypot(t[0] - p[0], t[1] - p[1]) })).filter(({ t, d }) => d < 1.6 && scene.tree(t)).sort((a, b) => a.d - b.d)[0]?.t ?? null
/** Big building of the plan under a point, or just behind its wall. */
const hallAt = (p: Pt, sight: Pt): number => [0, 0.8, 2].map(k => (engine.info?.halls ?? []).findIndex(h => pointInRing([p[0] + sight[0] * k, p[1] + sight[1] * k], h.ring))).find(i => i >= 0) ?? -1
/** Building under a point on its wall or roof; eaves and signs reach a little past the outline. */
function plotAt(p: Pt, sight: Pt): number | null {
  const plots = engine.info?.plots ?? [], within = (q: Pt) => plots.findIndex(o => !o.gone && pointInRing(q, o.ring)), direct = within(p)
  if (direct >= 0) return direct
  const behind = within([p[0] + sight[0] * 0.8, p[1] + sight[1] * 0.8])
  if (behind >= 0) return behind
  let best: number | null = null, reach = 1.6
  plots.forEach((o, id) => { if (o.gone || Math.abs(o.centre[0] - p[0]) + Math.abs(o.centre[1] - p[1]) > 120) return; const d = lineDistance(p, o.ring, true); if (d < reach) { reach = d; best = id } })
  return best
}
let press: { x: number; y: number; id: number } | null = null
canvas.addEventListener('pointerdown', e => { press = e.button === 0 && e.isPrimary ? { x: e.clientX, y: e.clientY, id: e.pointerId } : null })
window.addEventListener('pointerup', e => {
  const p = press
  press = null
  // A drag moves the map; only a still click selects.
  if (walk.active || photo.active || table.active || !p || p.id !== e.pointerId || Math.hypot(e.clientX - p.x, e.clientY - p.y) > 4) return
  if (hand.click(e.clientX, e.clientY)) return
  const hit = scene.pick(e.clientX, e.clientY)
  if (placing) { if (hit) putAt(hit); return }
  hand.stop()
  const tree = scene.treeUnder(e.clientX, e.clientY)
  if (tree) { openTree(tree); return }
  if (hit?.thing) { openAt(hit.thing.place, hit.thing); return }
  // A tower may stand close to a house or beside a gate, which has a card.
  const tower = hit && !engine.info?.plots.some(p => !p.gone && pointInRing(hit.at, p.ring)) ? hit.at : null, id = hit && plotAt(hit.at, hit.sight), spot = hit && spotAt(hit.at)
  if (tower && !spot && hand.find(tower)) { card.close(); hand.towerAt(tower); return }
  // A wall or a fence is met before the slack around a house; a gate has a card of its own.
  const wall = tower && !spot?.key.startsWith('g') ? hand.wallAt(tower, hit!.z) : null
  if (wall) { card.close(); hand.openWall(wall.key, wall.leg); return }
  const empty = id === null && hit ? hand.razedAt(hit.at) : null
  if (empty !== null) { card.close(); hand.emptyAt(empty); return }
  const root = id === null && hit && hit.z - scene.ground(...hit.at) < 0.7 ? stump(hit.at) : null
  if (root) { openTree(root); return }
  const hall = id === null && hit ? hallAt(hit.at, hit.sight) : -1
  if (hall >= 0) { card.openHall(hall); scene.mark(engine.info!.halls[hall]!.ring); page.set({ moved: true }); return }
  const bridge = id === null && hit ? bridgeAt(hit.at, hit.sight) : -1
  if (bridge >= 0) { card.openBridge(bridge); glowBridge(); page.set({ moved: true }); return }
  // A road is met before the square that it runs over; a gate has a card of its own.
  const way = id === null && hit && Math.abs(hit.z - scene.ground(...hit.at)) < 0.7 && !spot?.key.startsWith('g') && (!spot?.key.startsWith('s') || squareLooks(engine.options, Number(spot.key.slice(1)) + 1, engine.info!.grounds, engine.edits.squares).at(-1)!.roads) ? wayAt(hit.at, card.net!) : null
  if (way) { card.openWay(way); glowWay(); page.set({ moved: true }); return }
  if (id !== null) select(id); else if (spot) { card.openPlace(spot.key); page.set({ moved: true }); hand.towerAt(hit!.at) } else card.close()
})
window.addEventListener('keydown', e => {
  if (!onScreen('scene') || walk.active || photo.active || table.active || document.querySelector('dialog[open]')) return
  if (e.key === 'Escape') { if (placing || hand.active) stopPlacing(); else card.close() }
  if (e.key === 'Delete' && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement)) { if (hand.remove()) return; if (card.tree) { if (!scene.tree(card.tree)?.gone) card.fell(true); return } if (things.selected || card.id === null) things.remove(); else if (engine.info?.plots[card.id]?.role === 'house') { const id = card.id; card.close(); hand.razeHouse(id) } }
})
window.addEventListener('beforeunload', e => { if (unsaved()) e.preventDefault() })

function save(): void {
  if (!source) return
  const text = writeProject({ name: engine.info!.name, map: source.text, options: engine.options, edits: engine.edits, hour: page.now.hour, camera: scene.viewpoint, ...(source.base ? { city: source.base.city } : {}), ...(photo.points.length ? { shots: [...photo.points] } : {}), ...(source.seed === undefined ? {} : { seed: source.seed }) })
  download(new Blob([text], { type: 'application/json' }), 'city3d.json')
  saved = work()
}
function download(what: Blob, end: string): void {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(what)
  a.download = `${engine.info!.name.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'city'}.${end}`
  a.click()
  // A big file takes a while to be written.
  setTimeout(() => URL.revokeObjectURL(a.href), 120_000)
}
async function saveModel(): Promise<void> {
  const { name } = engine.info!
  page.set({ exporting: true })
  try {
    const groups = await engine.groups(), model = await (await import('./export.ts')).cityModel(scene, groups, engine.options.environment.waterColour)
    if (engine.info!.name !== name) return
    download(model, 'glb')
    say(tr('City model saved: {0} MB.', Math.max(1, Math.round(model.size / 2 ** 20))))
  } catch (e) { warn(tr('The model could not be saved: {0}', (e as Error).message)) } finally { page.set({ exporting: false }) }
}

const photo = new Photo({
  scene, walk, info: () => engine.info, save: download, warn, dock: () => $('#dock'),
  changed: on => { if (on) { stopPlacing(); card.close() } show(); if (!on) $('#photo').focus() },
})
look.watch(() => settings.look(look.now))
const table = new Table({
  scene, over: $<HTMLCanvasElement>('#over'), info: () => engine.info, onFoot: () => walk.active, save: download, warn, pack: wish => packScene(scene, engine, wish),
  changed: on => { if (on) { if (walk.active) walk.stop(); stopPlacing(); card.close(); scene.mark(null) } show(); $(on ? '#view' : '#table').focus() },
})
window.addEventListener('keydown', e => {
  const typing = e.target instanceof HTMLInputElement && e.target.type !== 'range' && e.target.type !== 'checkbox'
  if (e.code === 'KeyP' && onScreen('scene') && !table.active && !typing && !(e.target instanceof HTMLSelectElement) && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !document.querySelector('dialog[open]') && page.now.built) photo.enter()
})

/** On foot: in front of the selected building, or in the middle of the view. */
function startWalk(): void {
  stopPlacing()
  const { plots, centre } = engine.info!, plot = card.id === null ? null : plots[card.id]!, t = scene.controls.target, middle: Pt = [t.x, -t.z]
  scene.mark(null)
  const near: Pt = plot ? [plot.door[0] + plot.front[0] * 6, plot.door[1] + plot.front[1] * 6] : middle
  if (!walk.start(near, plot && plot.door, plots) && !walk.start(centre, null, plots)) warn(tr('There is no free ground to walk on nearby. Move the view to a street.'))
}
/** From any mode to any other. A map that is just being drawn is not left. */
function go(mode: PageState['mode']): void {
  if (mode === page.now.mode || !engine.info) return
  photo.leave()
  table.leave()
  if (table.active) return
  // The photo mode and the map can begin on foot and take their place from there.
  if (walk.active && mode === 'city') walk.stop()
  if (mode === 'walk' && !walk.active) startWalk()
  if (mode === 'photo') photo.enter()
  if (mode === 'table') void table.enter()
}
/** The plan can lead right into a walk, a photo or the map; it waits until the city stands. */
let wished: PageState['mode'] | null = null
walk.onChange = on => { if (!on) card.close(); show() }

function setHour(h: number): void { const hour = Math.round(h * 20) / 20; page.set({ hour }); scene.setHour(hour) }
/** Time runs by itself: a day in two minutes. */
let running = 0
function run(): void {
  const on = !page.now.running
  clearInterval(running)
  page.set({ running: on })
  if (!on) return
  let last = performance.now(), now = page.now.hour
  running = window.setInterval(() => {
    const t = performance.now(), { hour } = page.now
    // The hour is kept in steps; a bigger difference means that the user moved it.
    if (Math.abs(hour - now) > 0.3) now = hour
    now = (now + Math.min(0.5, (t - last) / 1000) * 0.2) % 24
    last = t
    setHour(now)
  }, 40)
}
setHour(Math.max(0, Math.min(24, Number(query.get('hour') ?? page.now.hour) || 0)))

window.addEventListener('resize', inset)
scene.controls.addEventListener('end', () => page.set({ moved: true }))

let depth = 0
const hasFile = (e: DragEvent) => onScreen('scene') && (e.dataTransfer?.types.includes('Files') ?? false)
window.addEventListener('dragenter', e => { if (hasFile(e)) { depth++; page.set({ dropping: true }) } })
window.addEventListener('dragleave', e => { if (hasFile(e) && --depth <= 0) { depth = 0; page.set({ dropping: false }) } })
window.addEventListener('dragover', e => { if (hasFile(e)) e.preventDefault() })
window.addEventListener('drop', e => {
  if (!hasFile(e)) return
  e.preventDefault()
  depth = 0
  page.set({ dropping: false })
  // Pictures and texts are sources for a town, a city comes as JSON.
  const all = [...e.dataTransfer!.files], file = all.find(f => !isSource(f))
  if (!SITE && all.some(isSource)) talk.attach(all.filter(isSource))
  if (file) open(fromFile(file)).then(() => $<HTMLDialogElement>('#city-dialog').close(), (error: Error) => warn(error.message))
})

if (query.has('bare')) document.body.classList.add('bare')
let toldTimer = 0
function say(told: string): void { page.set({ told }); clearTimeout(toldTimer); toldTimer = window.setTimeout(() => page.set({ told: '' }), 6000) }
/** Pencil over the city. On foot the walk stands still meanwhile. */
const marks = new Marks({
  hint: tr('Draw with the left button. The right button and the wheel move the view'), place: p => scene.project(p), pick: (x, y) => { const h = scene.pick(x, y); return h && [...h.at, h.z] },
  changed: on => {
    document.body.classList.toggle('marking', on)
    if (on) { stopPlacing(); if (document.pointerLockElement) document.exitPointerLock() }
    if (walk.active) walk.paused = on
  },
})
marks.over(canvas)
scene.onFrame = () => { table.draw(); hand.frame(); if (walk.at && page.now.mode === 'walk' && page.now.compass) compass.update(walk.at, walk.facing); if (marks.list.length) marks.draw() }
window.addEventListener('keydown', e => { if (!SITE && e.code === 'KeyM' && walk.active && !photo.active && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !document.querySelector('dialog[open]')) marks.toggle() })
const worn = async (s: Promise<Source>, look?: TownLook): Promise<Source> => ({ ...(await s), ...(look ? { look } : {}) })
const remote = new Remote({
  engine, scene, marks, unsaved,
  open: async ({ town, name, brief, look }) => { const s = await open(worn(fromPlan(JSON.stringify(brief), name), look), true); address(`town=${town}`); return s },
  hour: { get: () => page.now.hour, set: setHour },
  look: l => { settings.show(l.options); engine.restyle(l.options, l.edits); settings.state.set({ edits: l.edits }); own.refresh(); card.refresh() },
  free: () => { photo.leave(); table.leave(); if (walk.active) walk.stop(); stopPlacing(); card.close() },
  blocked: (kind, at) => blocked(kind as ThingKind, at, scene.ground(...at)),
  library: () => void own.load(),
  // The field shows what happens there; the line is for changes from elsewhere.
  tell: text => { if (!talk.busy) say(`Claude: ${text}`) },
})
const hand = new Handwork(canvas, {
  scene, info: () => engine.info, edits: () => engine.edits, walls: () => engine.options.walls, fences: () => engine.options.fences, act: c => remote.byHand(c), put: e => { changeEdits(e); card.refresh() }, started: endPoint,
  rest: () => { if (card.way !== null) glowWay(); else if (card.tree !== null) glowTree(); else if (card.bridge !== null) glowBridge(); else if (card.hall !== null) scene.mark(engine.info!.halls[card.hall]!.ring); else if (card.spot === null) scene.mark(null); else card.refresh() },
})
/** What Claude has to know about the page to understand "this house" and "here". */
async function about(): Promise<string> {
  const { info, facts } = engine, q = new URLSearchParams(hash), t = scene.controls.target
  if (!info) return 'The 3D page. The city is still being built.'
  let town = q.get('town')
  // A plan that came in the address gets a number, so that its streets can be changed too.
  if (!town && q.has('plan')) { town = await saveTown(info.name, JSON.parse(q.get('plan')!)); address(`town=${town}`) }
  const f = card.id === null ? undefined : facts.get(card.id)
  return [`The 3D page. The open city is “${info.name}”${town ? `, its plan: ${town}` : '. It has no plan (a city from a file or another generator): streets and districts cannot be changed, only the look can'}.`,
    f ? `Selected building #${card.id}: ${KINDS[f.kind].title.toLowerCase()}, district ${info.plots[card.id!]!.district}.` : card.spot ? `Selected place ${card.spot}: ${placeTitle(card.spot)}.` : card.road ? `Selected road ${card.road.name ?? card.way} at [${card.road.pts[card.road.pts.length >> 1]!.map(Math.round).join(', ')}].` : 'Nothing is selected.',
    ...(remote.marked() ? [remote.marked()] : []),
    `Middle of the view: [${Math.round(t.x)}, ${Math.round(-t.z)}]. Unsaved edits: ${unsaved() ? 'yes' : 'no'}.`].join('\n')
}
const host = { about, marks, examples: [tr('Make the harbour quarter brick'), tr('Put a fair on the main square'), tr('An autumn evening with fog')] }, talk = talkIn(host)
const controls = cityPage({
  page, settings, things, own, card, hand, photo, table, look, talk, marks,
  act: {
    find: findNext, findThing, putThing, cancel: stopPlacing, openPlace: goTo, placeName,
    dropEdits: () => {
      const base = source?.base
      if (!base) { if (confirm(tr('Return all changed buildings, districts and objects to the general settings?'))) { changeEdits(noEdits()); card.refresh() } return }
      if (!confirm(tr('Return the city to the look it came with? Your changes will be lost.'))) return
      stopPlacing()
      settings.show(base.options)
      engine.restyle(settings.state.now.options, base.edits)
      settings.state.set({ edits: base.edits })
      own.refresh()
      card.refresh()
    },
    overview: () => scene.overview(), zoom: by => { scene.zoom(by); page.set({ moved: true }) }, go, forward: on => { walk.forward = on }, compass: turnCompass,
    hour: setHour, run, save, saveModel: () => void saveModel(), open, resized: w => { if (w) panelWidth = w; inset() },
  },
})
Object.assign(window, { scene, engine, walk, photo, table })

/** Only the town that was asked for last opens; one that comes later than its successor is dropped. */
let turn = 0
const MODES = new Set<string>(['walk', 'photo', 'table'])
/** The city of this plan is open already. */
const stands = (text: string, name: string) => source?.name === name && (text === source.plan || text === source.asked)
/** What stays when a town is changed. Its name does not: a variant becomes a draft with the first edit. */
const land = (text: string): string => { const { seed, ground, site, facing } = JSON.parse(text) as Record<string, unknown>; return JSON.stringify([seed, ground, site, facing]) }
/** Opens the town of an address, unless it stands here already. */
async function visit(q: URLSearchParams, at: { search: string; hash: string }): Promise<void> {
  const mode = q.get('mode'), then: PageState['mode'] = MODES.has(mode ?? '') ? mode as PageState['mode'] : 'city', mine = ++turn, town = q.get('town'), stood = 'built' in window ? window.built : undefined, was = { search, hash }
  const keep = (a: typeof at) => { search = a.search; address(a.hash) }, stay = () => { Object.assign(window, { built: stood }); page.set({ built: engine.info !== null, busy: false }); keep(was) }
  if (source) { Object.assign(window, { built: 0 }); page.set({ built: false, busy: true }) }
  try {
    const t = town ? await savedTown(town) : null, text = t ? JSON.stringify(t.brief) : q.get('plan')!, name = t?.name ?? (q.get('name')?.slice(0, 80) || tr('City by plan'))
    if (mine !== turn) return
    const old = source, sight = scene.viewpoint
    if (stands(text, name)) { stay(); keep(at); if (onScreen('scene')) go(then); return }
    const next = await fromPlan(text, name)
    if (mine !== turn) return
    // The same town after a change is looked at from the same place.
    const changed = !!old?.plan && !!next.plan && land(old.plan) === land(next.plan)
    if (then !== 'city') wished = then
    await open(Promise.resolve({ ...next, ...(t?.look ? { look: t.look } : {}) }))
    keep(at)
    if (changed && !t?.look && then === 'city') scene.lookFrom(new THREE.Vector3(sight[0], sight[1], sight[2]), new THREE.Vector3(sight[3], sight[4], sight[5]), false)
  } catch (e) { if (mine !== turn) return; wished = null; if (source) stay(); warn((e as Error).message) }
}

let begun = false
export const view: View = {
  enter(url) {
    talk.host = host
    stage(controls)
    scene.asleep = false
    remote.listen(true)
    inset()
    if (engine.info) document.title = tr('{0}, 3D city', engine.info.name)
    const inHash = new URLSearchParams(url.hash.slice(1)), asks = (q: URLSearchParams) => q.has('plan') || q.has('town')
    if (!begun) { begun = true; search = url.search; hash = url.hash.slice(1) }
    if (asks(url.searchParams)) void visit(url.searchParams, { search: url.search, hash: '' })
    else if (asks(inHash)) { const q = new URLSearchParams(inHash); q.delete('mode'); void visit(inHash, { search: url.search, hash: inHash.has('mode') ? q.toString() : url.hash.slice(1) }) }
    else if (!source) { const city = inHash.get('city') ?? query.get('city'); open(city ? sample(city) : newTown(FIRST.brief, FIRST.name)).catch((e: Error) => warn(e.message)) }
    else address(hash)
  },
  leave() {
    photo.leave()
    table.leave()
    if (walk.active) walk.stop(false)
    if (document.pointerLockElement) document.exitPointerLock()
    stopPlacing()
    marks.toggle(false)
    remote.listen(false)
    scene.asleep = true
  },
  busy: () => table.state.now.busy !== null || photo.state.now.taking,
}
