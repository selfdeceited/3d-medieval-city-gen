import * as THREE from 'three'
import { noEdits, type Edits } from '../core/edits.ts'
import { centroid, lineDistance, pointInRing, type Pt } from '../core/geom.ts'
import { WATER_LEVEL } from '../core/ground.ts'
import { CHOICES, defaultOptions, PRESETS } from '../core/options.ts'
import { writeProject } from '../core/project.ts'
import { standing } from '../core/relay.ts'
import { builtIn } from '../core/restyle.ts'
import { settleNew } from '../core/site.ts'
import { FREE_PLACE, houseOf, modelOf, ownKind, placeTitle, thing, type Thing, type ThingKind } from '../core/things.ts'
import { isKind, KINDS, type Kind } from '../core/trades.ts'
import { Card } from './card.ts'
import { Compass } from './compass.ts'
import { cityDialog, FIRST, fromFile, fromPlan, newTown, sample, type Source } from './cities.ts'
import { Engine } from './engine.ts'
import { plural } from './form.ts'
import { firstGraphics, keepGraphics, lookOf, type Look } from './graphics.ts'
import { settingsPanel } from './panel.ts'
import { OwnModels } from './ownModels.ts'
import { Photo } from './photo.ts'
import { packScene } from './foundry.ts'
import { Table } from './table.ts'
import { mountChat } from './chat/Chat.tsx'
import { Handwork } from './handwork.ts'
import { Marks } from './marks.ts'
import { savedTown, saveTown } from './link.ts'
import { isSource } from './chat/sources.ts'
import { dressed, placed, type TownLook } from '../core/look.ts'
import { restyle } from '../core/restyle.ts'
import { Remote } from './remote.ts'
import { CityScene } from './scene.ts'
import { ThingList } from './thingList.ts'
import { Store } from './ui/store.ts'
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
const walk = new Walk(scene), notice = $('#notice'), busy = $('#busy')
const compass = new Compass($('#compass')), compassButton = $<HTMLButtonElement>('#toggle-compass')
let guided = true
const showCompass = () => { compassButton.hidden = !walk.active; compassButton.setAttribute('aria-pressed', String(guided)); compass.shown = walk.active && guided && !photo.active }
// The mouse belongs to the view while walking, so there is a key as well.
window.addEventListener('keydown', e => { if (e.code === 'KeyC' && walk.active && !photo.active && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) compassButton.click() })
compassButton.onclick = () => { guided = !guided; showCompass(); $('#view').focus() }
// A walker overtaken by the tide steps back to dry land.
scene.onLevel = () => { if (engine.info) walk.settle(engine.info.plots) }
const warn = (message: string) => { notice.querySelector('p')!.textContent = message; notice.hidden = false }
notice.querySelector('button')!.onclick = () => { notice.hidden = true }
let busyTimer = 0
engine.onBusy = on => {
  clearTimeout(busyTimer)
  // Short rebuilds while dragging a slider should not flash a message.
  if (on) busyTimer = window.setTimeout(() => { busy.hidden = false }, 500)
  else busy.hidden = true
}
engine.onError = warn
engine.onBuilt = ms => {
  showCounts()
  own.recount()
  scene.hearths = [...engine.facts].flatMap(([id, f]) => (f.smoke && (id * 0.618) % 1 < 0.28 ? [f.smoke] : []))
  card.refresh()
  walk.settle(engine.info!.plots)
  compass.set(engine.info!, engine.goals)
  for (const id of ['#walk', '#photo', '#table']) $<HTMLButtonElement>(id).disabled = false
  const v = query.get('view')?.split(',').map(Number)
  if (v?.length === 6 && !('built' in window)) scene.lookFrom(new THREE.Vector3(v[0], v[2], -v[1]!), new THREE.Vector3(v[3], v[5], -v[4]!), false)
  const [kind, nth] = (query.get('visit') ?? '').split(',')
  if (isKind(kind) && !('built' in window)) { const id = ofKind(kind)[Number(nth ?? 0)]; if (id !== undefined) { const p = engine.info!.plots[id]!; if (query.has('walk')) card.open(id); scene.visit(p.door, p.front, false) } }
  if (query.has('walk') && !('built' in window)) startWalk()
  Object.assign(window, { built: ms })
}

/** The open map, kept for saving. */
let source: Source | null = null
/** Edits and points of the photo mode as they were when last saved or opened. */
const work = () => JSON.stringify([engine.edits, photo.points])
let saved = JSON.stringify([noEdits(), []])
const unsaved = () => work() !== saved

/** Writes the town into the address, and shows the way to its plan when it has one. */
function address(text: string): void {
  if (text !== location.hash.slice(1)) history.replaceState(null, '', location.pathname + location.search + (text && `#${text}`))
  const link = $<HTMLAnchorElement>('#to-plan'), town = new URLSearchParams(text).get('town'), plan = source?.plan
  link.hidden = !town && !plan
  link.href = town ? `/plan.html?town=${encodeURIComponent(town)}` : `/plan.html#${new URLSearchParams({ draft: plan ?? '', name: source?.name ?? '' })}`
  panelView.plan(link.hidden ? null : link.href)
}
async function open(next: Promise<Source>, discard = false): Promise<Source> {
  if (unsaved() && !discard && !confirm('Правки или точки съёмки не сохранены и пропадут. Открыть другой город?')) {
    next.catch(() => {})
    throw new Error('Город не открыт. Сохраните правки кнопкой «Сохранить» и попробуйте снова.')
  }
  const s = await next
  // The address names the town it opens, so another town takes its plan away.
  if (source && location.hash) address('')
  photo.leave()
  table.leave()
  walk.stop()
  for (const id of ['#walk', '#photo', '#table']) $<HTMLButtonElement>(id).disabled = true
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
    const all = new Map(own.all.map(m => [m.id, m])), found = halls.filter(h => all.has(h.model!) || !left.push(`Модели здания «${h.name ?? h.model}» нет в библиотеке, его место осталось пустым.`)), { options, edits } = look
    const things = found.map(({ at: [x, y], turn, model }, i): Thing => ({ kind: ownKind(model!), x, y, turn: (turn * Math.PI) / 180, v: i }))
    if (things.length) look = { options, edits: { ...edits, models: { ...edits.models, ...Object.fromEntries(found.map(h => [h.model!, all.get(h.model!)!])) }, places: { ...edits.places, [FREE_PLACE]: [...(edits.places[FREE_PLACE] ?? []), ...things] } } }
  }
  // All of it in one go: a large city takes half a second for every change.
  if (look.edits !== engine.edits) { engine.restyle(look.options, look.edits); await engine.idle() }
  source = s
  if (s.address) address(s.address); else address(location.hash.slice(1))
  photo.points = s.project?.shots ?? []
  saved = work()
  card.close()
  stopPlacing()
  if (s.project) {
    panelView.show(s.project.options)
    if (s.project.hour !== undefined) { hour.value = String(s.project.hour); setHour() }
    if (s.project.camera) { const c = s.project.camera as [number, number, number, number, number, number]; scene.lookFrom(new THREE.Vector3(c[0], c[1], c[2]), new THREE.Vector3(c[3], c[4], c[5]), false) }
  }
  if (dress) { panelView.show(engine.options); if (s.look!.hour !== undefined) { hour.value = String(s.look!.hour); setHour() } }
  panelView.edits(engine.edits)
  own.refresh()
  panelView.city(info)
  $('#city-name').textContent = info.name
  document.title = `${info.name}, объёмный город`
  $('#city-facts').textContent = [
    plural(info.buildings, 'здание', 'здания', 'зданий'), info.districts.length ? plural(info.districts.length, 'квартал', 'квартала', 'кварталов') : '', s.seed !== undefined ? `seed ${s.seed}` : '',
  ].filter(Boolean).join(', ')
  notice.hidden = true
  if (left.length) warn(`Не всё из вида города встало на место. ${left.join(' ')}`)
  $<HTMLButtonElement>('#save').disabled = $<HTMLButtonElement>('#export').disabled = false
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
function changeEdits(e: Edits): void { const full = own.supply(e); engine.restyle(engine.options, full); panelView.edits(full); own.refresh() }
const putThing = (kind: ThingKind) => point(kind, t => { changeEdits(ThingList.with(engine.edits, FREE_PLACE, scene.things.of(FREE_PLACE), t)); openAt(FREE_PLACE, t) })
const panel = $('#panel')
let ready = false
/** The city stands in the middle of what the panel leaves free. A function, since the panel asks for it while it is being made. */
function inset(): void { scene.setInset(walk.active || photo.active || table.active || query.has('bare') || innerWidth < 900 ? 0 : panel.offsetWidth + 16) }
/** The filter of the picture, for the panel and for the photo mode. */
const look = new Store<Look>(lookOf({ ...graphics }))
const panelView = settingsPanel(panel, options, {
  resized: () => { if (ready) inset() },
  graphics, setGraphics: g => { scene.graphics = g; keepGraphics(g); look.set(lookOf({ ...g })) },
  changed: o => engine.restyle(o), find: findNext,
  findThing, openPlace: goTo, placeName,
  putThing, own: own.root,
  dropPlaces: () => {
    if (!Object.keys(engine.edits.places).length) return true
    if (!confirm('Убрать и те предметы, которые расставлены вручную?')) return false
    changeEdits({ ...engine.edits, places: {} })
    return true
  },
  mendLand: () => hand.land(),
  dropEdits: () => { if (confirm('Вернуть все изменённые здания, кварталы и предметы к общим настройкам?')) { changeEdits(noEdits()); card.refresh() } },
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
const card = new Card($('#card'), { info: () => engine.info, facts: () => engine.facts, options: () => engine.options, edits: () => engine.edits, change: changeEdits, things, move: id => hand.move(id), home: id => hand.home(id), models: () => own.all.filter(m => m.sort === 'building' && !m.floats), closed: () => { stopPlacing(); scene.mark(null); $('#view').focus() } })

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
  panelView.count(n, placed)
}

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
const prompt = $('#placing')
function point(kind: ThingKind, done: (t: Thing) => void): void {
  hand.stop()
  placing = { kind, done }
  prompt.querySelector('p')!.textContent = `${thing(kind).title}: щёлкните место в городе`
  prompt.hidden = false
  document.body.classList.add('placing')
}
function endPoint(): void { placing = null; prompt.hidden = true; document.body.classList.remove('placing') }
function stopPlacing(): void { endPoint(); hand.stop() }
prompt.querySelector('button')!.onclick = stopPlacing
/** Why a thing cannot stand here. */
function blocked(kind: ThingKind, [x, y]: Pt, z: number): string | null {
  const ground = scene.ground(x, y), afloat = thing(kind).water ?? false
  if (engine.info!.plots.some(p => !p.gone && pointInRing([x, y], p.ring))) return 'Здесь стоит здание. Щёлкните свободное место'
  if (scene.pond(x, y)) return 'Здесь пруд. Щёлкните его берег'
  if (afloat && ground >= WATER_LEVEL - 0.1) return 'Лодку можно поставить только на воду'
  return !afloat && ground < scene.level - 0.1 && z < scene.level + 0.15 ? 'Здесь вода. Щёлкните берег, причал или мост' : null
}
function putAt({ at: [x, y], z, sight }: NonNullable<ReturnType<CityScene['pick']>>): void {
  const { kind, done } = placing!, { model, half } = thing(kind)
  if (model?.sort === 'building' && !model.floats) {
    // A building looks for room like a house that is moved, and faces the street. The one that is being moved is not in its own way.
    const { edits, info } = engine, put = settleNew(standing(info!.land, edits.streets, edits.site), half, [x, y], undefined, builtIn(edits, things.selected ?? undefined))
    if ('why' in put) { prompt.querySelector('p')!.textContent = `Не встаёт: ${put.why}. Щёлкните другое место`; return }
    stopPlacing()
    done({ kind, x: put.at[0], y: put.at[1], turn: (put.turn * Math.PI) / 180, v: Math.floor(Math.random() * 1000) })
    return
  }
  const afloat = thing(kind).water ?? false, up = z - scene.ground(x, y), reason = blocked(kind, [x, y], z)
  if (reason) { prompt.querySelector('p')!.textContent = reason; return }
  stopPlacing()
  const r = (v: number) => Math.round(v * 1000) / 1000
  // It looks at the user; on a pier, a bridge or a wall it remembers how far above the ground it stands.
  done({ kind, x: r(x), y: r(y), turn: r(Math.atan2(-sight[1], -sight[0])), v: Math.floor(Math.random() * 1000), ...(!afloat && up > 0.3 && up < 60 ? { up: r(up) } : {}) })
}

function select(id: number): void {
  if (!engine.facts.has(id)) return
  card.open(id)
}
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
$('#view').addEventListener('pointerdown', e => { press = e.button === 0 && e.isPrimary ? { x: e.clientX, y: e.clientY, id: e.pointerId } : null })
window.addEventListener('pointerup', e => {
  const p = press
  press = null
  // A drag moves the map; only a still click selects.
  if (walk.active || photo.active || table.active || !p || p.id !== e.pointerId || Math.hypot(e.clientX - p.x, e.clientY - p.y) > 4) return
  if (hand.click(e.clientX, e.clientY)) return
  const hit = scene.pick(e.clientX, e.clientY)
  if (placing) { if (hit) putAt(hit); return }
  hand.stop()
  if (hit?.thing) { openAt(hit.thing.place, hit.thing); return }
  // A tower may stand close to a house or beside a gate, which has a card.
  const tower = hit && !engine.info?.plots.some(p => !p.gone && pointInRing(hit.at, p.ring)) ? hit.at : null, id = hit && plotAt(hit.at, hit.sight), spot = hit && engine.info?.spots.find(s => pointInRing(hit.at, s.ring))
  if (tower && !spot && hand.find(tower)) { card.close(); hand.towerAt(tower); return }
  const hall = id === null && hit ? hallAt(hit.at, hit.sight) : -1
  if (hall >= 0) { card.openHall(hall); scene.mark(engine.info!.halls[hall]!.ring); $('#hint').classList.add('gone'); return }
  if (id !== null) select(id); else if (spot) { card.openPlace(spot.key); $('#hint').classList.add('gone'); hand.towerAt(hit!.at) } else card.close()
})
window.addEventListener('keydown', e => {
  if (walk.active || photo.active || table.active || document.querySelector('dialog[open]')) return
  if (e.key === 'Escape') { if (placing || hand.active) stopPlacing(); else card.close() }
  if (e.key === 'Delete' && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement)) things.remove()
})
window.addEventListener('beforeunload', e => { if (unsaved()) e.preventDefault() })

$('#save').onclick = () => {
  if (!source) return
  const text = writeProject({ name: engine.info!.name, map: source.text, options: engine.options, edits: engine.edits, hour: hour.valueAsNumber, camera: scene.viewpoint, ...(photo.points.length ? { shots: [...photo.points] } : {}), ...(source.seed === undefined ? {} : { seed: source.seed }) })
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
$('#export').onclick = async () => {
  const button = $<HTMLButtonElement>('#export'), title = button.textContent, name = engine.info!.name
  button.disabled = true
  button.textContent = 'Собираю модель…'
  try {
    const groups = await engine.groups(), model = await (await import('./export.ts')).cityModel(scene, groups, engine.options.environment.waterColour)
    if (engine.info!.name !== name) return
    download(model, 'glb')
    say(`Модель города сохранена: ${Math.max(1, Math.round(model.size / 2 ** 20))} МБ.`)
  } catch (e) { warn(`Не удалось сохранить модель: ${(e as Error).message}`) } finally { button.disabled = false; button.textContent = title }
}
const hour = $<HTMLInputElement>('#hour')
cityDialog(open)
$('#overview').onclick = () => scene.overview()

const photo = new Photo($('#photo-tools'), {
  scene, walk, look, save: download, warn, weather: () => engine.options.weather.kind, setWeather: w => panelView.set('weather.kind', w),
  changed: on => { if (on) { stopPlacing(); card.close() } showCompass(); inset(); if (!on) $('#photo').focus() },
})
look.watch(() => panelView.look(look.now))
$('#photo').onclick = () => photo.enter()
const table = new Table($('#table-tools'), $('#names'), {
  scene, info: () => engine.info, onFoot: () => walk.active, save: download, warn, pack: wish => packScene(scene, engine, wish),
  changed: on => { if (on) { if (walk.active) walk.stop(); stopPlacing(); card.close(); scene.mark(null) } inset(); $(on ? '#view' : '#table').focus() },
})
$('#table').onclick = () => void table.enter()
window.addEventListener('keydown', e => {
  const typing = e.target instanceof HTMLInputElement && e.target.type !== 'range' && e.target.type !== 'checkbox'
  if (e.code === 'KeyP' && !table.active && !typing && !(e.target instanceof HTMLSelectElement) && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !document.querySelector('dialog[open]') && !$<HTMLButtonElement>('#photo').disabled) photo.enter()
})

/** On foot: in front of the selected building, or in the middle of the view. */
function startWalk(): void {
  stopPlacing()
  const { plots, centre } = engine.info!, plot = card.id === null ? null : plots[card.id]!, t = scene.controls.target, middle: Pt = [t.x, -t.z]
  scene.mark(null)
  const near: Pt = plot ? [plot.door[0] + plot.front[0] * 6, plot.door[1] + plot.front[1] * 6] : middle
  if (!walk.start(near, plot && plot.door, plots) && !walk.start(centre, null, plots)) warn('Рядом нет свободного места для прогулки. Передвиньте вид к улице.')
}
const forward = $('#forward')
let hintTimer = 0
$('#walk').onclick = () => { if (walk.active) walk.stop(); else startWalk() }
walk.onChange = on => {
  document.body.classList.toggle('walking', on)
  $('#walk').textContent = on ? 'Закончить прогулку' : 'Прогулка'
  $('#walk-hint').hidden = !on
  $('#walk-hint').classList.remove('gone')
  clearTimeout(hintTimer)
  if (on) hintTimer = window.setTimeout(() => $('#walk-hint').classList.add('gone'), 9000)
  forward.hidden = !on || !matchMedia('(pointer: coarse)').matches
  if (!on) card.close()
  showCompass()
  inset()
}
const hold = (on: boolean) => { walk.forward = on; forward.toggleAttribute('data-held', on) }
forward.onpointerdown = e => { forward.setPointerCapture(e.pointerId); hold(true) }
forward.onpointerup = forward.onpointercancel = () => hold(false)

function setHour(): void {
  const h = hour.valueAsNumber
  scene.setHour(h)
  const minutes = Math.round(h * 60)
  $('#hour-value').textContent = `${Math.floor(minutes / 60) % 24}:${String(minutes % 60).padStart(2, '0')}`
  document.body.classList.toggle('night', h < 6.4 || h > 17.8)
}
hour.oninput = setHour
/** Time runs by itself: a day in two minutes. */
const run = $<HTMLButtonElement>('#run-time')
let running = 0
run.onclick = () => {
  const on = !running
  clearInterval(running)
  running = 0
  run.setAttribute('aria-pressed', String(on))
  if (!on) return
  let last = performance.now(), now = hour.valueAsNumber
  running = window.setInterval(() => {
    const t = performance.now(), shown = hour.valueAsNumber
    // The slider rounds; a bigger difference means that the user moved it.
    if (Math.abs(shown - now) > 0.3) now = shown
    now = (now + Math.min(0.5, (t - last) / 1000) * 0.2) % 24
    last = t
    hour.value = String(now)
    setHour()
  }, 40)
}
if (query.has('hour')) hour.value = query.get('hour')!
setHour()

window.addEventListener('resize', inset)
ready = true
inset()
scene.controls.addEventListener('end', () => $('#hint').classList.add('gone'))

const drop = $('#drop')
let depth = 0
const hasFile = (e: DragEvent) => e.dataTransfer?.types.includes('Files') ?? false
window.addEventListener('dragenter', e => { if (hasFile(e)) { depth++; drop.hidden = false } })
window.addEventListener('dragleave', e => { if (hasFile(e) && --depth <= 0) { depth = 0; drop.hidden = true } })
window.addEventListener('dragover', e => { if (hasFile(e)) e.preventDefault() })
window.addEventListener('drop', e => {
  if (!hasFile(e)) return
  e.preventDefault()
  depth = 0
  drop.hidden = true
  // Pictures and texts are sources for a town, a city comes as JSON.
  const all = [...e.dataTransfer!.files], file = all.find(f => !isSource(f))
  if (all.some(isSource)) talk.attach(all.filter(isSource))
  if (file) open(fromFile(file)).then(() => $<HTMLDialogElement>('#city-dialog').close(), (error: Error) => warn(error.message))
})

if (query.has('bare')) document.body.classList.add('bare')
const told = $('#told')
let toldTimer = 0
function say(text: string): void { told.textContent = text; told.hidden = false; clearTimeout(toldTimer); toldTimer = window.setTimeout(() => { told.hidden = true }, 6000) }
/** Pencil over the city. On foot the walk stands still meanwhile. */
const marks = new Marks({
  hint: 'Рисуйте левой кнопкой. Вид двигают правая кнопка и колесо', place: p => scene.project(p), pick: (x, y) => { const h = scene.pick(x, y); return h && [...h.at, h.z] },
  changed: on => {
    document.body.classList.toggle('marking', on)
    if (on) { stopPlacing(); if (document.pointerLockElement) document.exitPointerLock() }
    if (walk.active) walk.paused = on
  },
})
marks.over($('#view'))
const pencil = $<HTMLButtonElement>('#mark')
pencil.onclick = () => marks.toggle()
scene.onFrame = () => { table.draw(); if (walk.at && guided && !photo.active) compass.update(walk.at, walk.facing); if (marks.list.length) marks.draw() }
window.addEventListener('keydown', e => { if (e.code === 'KeyM' && walk.active && !photo.active && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !document.querySelector('dialog[open]')) marks.toggle() })
const worn = async (s: Promise<Source>, look?: TownLook): Promise<Source> => ({ ...(await s), ...(look ? { look } : {}) })
const remote = new Remote({
  engine, scene, marks, unsaved,
  open: async ({ town, name, brief, look }) => { const s = await open(worn(fromPlan(JSON.stringify(brief), name), look), true); address(`town=${town}`); return s },
  hour: { get: () => hour.valueAsNumber, set: h => { hour.value = String(h); setHour() } },
  look: l => { panelView.show(l.options); engine.restyle(l.options, l.edits); panelView.edits(l.edits); own.refresh(); card.refresh() },
  free: () => { photo.leave(); table.leave(); if (walk.active) walk.stop(); stopPlacing(); card.close() },
  blocked: (kind, at) => blocked(kind as ThingKind, at, scene.ground(...at)),
  library: () => void own.load(),
  // The field shows what happens there; the line is for changes from elsewhere.
  tell: text => { if (!talk.busy) say(`Claude: ${text}`) },
})
const hand = new Handwork($('#view'), {
  scene, info: () => engine.info, edits: () => engine.edits, act: c => remote.byHand(c), put: e => { changeEdits(e); card.refresh() }, started: endPoint,
  rest: () => { if (card.hall !== null) scene.mark(engine.info!.halls[card.hall]!.ring); else if (card.spot === null) scene.mark(null); else card.refresh() },
})
/** What Claude has to know about the page to understand "this house" and "here". */
async function about(): Promise<string> {
  const { info, facts } = engine, q = hashed(), t = scene.controls.target
  if (!info) return 'Страница 3D. Город ещё строится.'
  let town = q.get('town')
  // A plan that came in the address gets a number, so that its streets can be changed too.
  if (!town && q.has('plan')) { town = await saveTown(info.name, JSON.parse(q.get('plan')!)); address(`town=${town}`) }
  const f = card.id === null ? undefined : facts.get(card.id)
  return [`Страница 3D. Открыт город «${info.name}»${town ? `, его план: ${town}` : '. Плана у него нет (город из файла или другого генератора): улицы и районы менять нельзя, можно менять вид'}.`,
    f ? `Выбрано здание #${card.id}: ${KINDS[f.kind].title.toLowerCase()}, район ${info.plots[card.id!]!.district}.` : card.spot ? `Выбрано место ${card.spot}: ${placeTitle(card.spot)}.` : 'Ничего не выбрано.',
    ...(remote.marked() ? [remote.marked()] : []),
    `Середина вида: [${Math.round(t.x)}, ${Math.round(-t.z)}]. Несохранённые правки: ${unsaved() ? 'есть' : 'нет'}.`].join('\n')
}
/** The strip of Claude stands beside the lower panel while there is room for both, and above it otherwise. */
const dock = $('#dock'), arrange = () => {
  const wide = dock.offsetWidth, free = innerWidth - wide - 52
  document.body.classList.toggle('stacked', free < 370)
  document.body.style.setProperty('--dock', `${wide}px`)
  document.body.style.setProperty('--panel', `${panel.offsetWidth}px`)
}
new ResizeObserver(arrange).observe(dock)
new ResizeObserver(arrange).observe(panel)
addEventListener('resize', arrange)
const talk = mountChat($('#chat'), { about, marks, examples: ['Сделай порт кирпичным', 'Поставь ярмарку на главной площади', 'Осенний вечер с туманом'] })
Object.assign(window, { scene, engine, walk, photo, table })
const ofPlan = (q: URLSearchParams) => fromPlan(q.get('plan')!, q.get('name')?.slice(0, 80) || 'Город по плану'), hashed = () => new URLSearchParams(location.hash.slice(1))
const ofTown = async (id: string) => { const t = await savedTown(id); return worn(fromPlan(JSON.stringify(t.brief), t.name), t.look) }
const planned = [query, hashed()].find(q => q.has('plan') || q.has('town')), ours = (q: URLSearchParams) => (q.has('town') ? ofTown(q.get('town')!) : ofPlan(q))
open(planned ? ours(planned) : query.has('city') ? sample(query.get('city')!) : newTown(FIRST.brief, FIRST.name)).catch((e: Error) => warn(e.message))
window.addEventListener('hashchange', () => { source = null; const q = hashed(); if (q.has('plan') || q.has('town')) open(ours(q)).catch((e: Error) => warn(e.message)) })
