import * as THREE from 'three'
import { noEdits, type Edits } from '../core/edits.ts'
import { lineDistance, pointInRing, type Pt } from '../core/geom.ts'
import { defaultOptions, PRESETS } from '../core/options.ts'
import { writeProject } from '../core/project.ts'
import { isKind, KINDS, type Kind } from '../core/trades.ts'
import { Card } from './card.ts'
import { cityDialog, fromFile, sample, type Source } from './cities.ts'
import { Engine } from './engine.ts'
import { plural } from './form.ts'
import { settingsPanel } from './panel.ts'
import { CityScene } from './scene.ts'
import { Walk } from './walk.ts'

const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!
// Address parameters open a given view: city, preset, hour, view=eyeX,eyeY,eyeZ,targetX,targetY,targetZ in map metres,
// visit=kind[,number] to look at a building of that kind, walk to start on foot there.
const query = new URLSearchParams(location.search)
const options = structuredClone(PRESETS.find(p => p.id === query.get('preset'))?.options ?? defaultOptions())
const scene = new CityScene($<HTMLCanvasElement>('#view')), engine = new Engine(scene, options)

const walk = new Walk(scene), notice = $('#notice'), busy = $('#busy')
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
  card.refresh()
  walk.settle(engine.info!.plots)
  $<HTMLButtonElement>('#walk').disabled = false
  const v = query.get('view')?.split(',').map(Number)
  if (v?.length === 6 && !('built' in window)) scene.lookFrom(new THREE.Vector3(v[0], v[2], -v[1]!), new THREE.Vector3(v[3], v[5], -v[4]!), false)
  const [kind, nth] = (query.get('visit') ?? '').split(',')
  if (isKind(kind) && !('built' in window)) { const id = ofKind(kind)[Number(nth ?? 0)]; if (id !== undefined) { const p = engine.info!.plots[id]!; if (query.has('walk')) card.open(id); scene.visit(p.door, p.front, false) } }
  if (query.has('walk') && !('built' in window)) startWalk()
  Object.assign(window, { built: ms })
}

/** The open map, kept for saving. */
let source: Source | null = null
/** Edits as they were when last saved or opened. */
let saved = JSON.stringify(noEdits())
const unsaved = () => JSON.stringify(engine.edits) !== saved

async function open(next: Promise<Source>): Promise<void> {
  if (unsaved() && !confirm('Правки зданий не сохранены и пропадут. Открыть другой город?')) {
    next.catch(() => {})
    throw new Error('Город не открыт. Сохраните правки кнопкой «Сохранить» и попробуйте снова.')
  }
  const s = await next
  walk.stop()
  $<HTMLButtonElement>('#walk').disabled = true
  const info = await engine.load(s.name, s.text, s.project && { options: s.project.options, edits: s.project.edits })
  source = s
  saved = JSON.stringify(engine.edits)
  card.close()
  if (s.project) {
    panelView.show(s.project.options)
    if (s.project.hour !== undefined) { hour.value = String(s.project.hour); setHour() }
    if (s.project.camera) { const c = s.project.camera as [number, number, number, number, number, number]; scene.lookFrom(new THREE.Vector3(c[0], c[1], c[2]), new THREE.Vector3(c[3], c[4], c[5]), false) }
  }
  panelView.edits(engine.edits)
  $('#city-name').textContent = info.name
  document.title = `${info.name}, объёмный город`
  $('#city-facts').textContent = [
    plural(info.buildings, 'здание', 'здания', 'зданий'), info.districts.length ? plural(info.districts.length, 'квартал', 'квартала', 'кварталов') : '', s.seed !== undefined ? `seed ${s.seed}` : '',
  ].filter(Boolean).join(', ')
  notice.hidden = true
  $<HTMLButtonElement>('#save').disabled = false
}

function changeEdits(e: Edits): void { engine.restyle(engine.options, e); panelView.edits(e) }
const panelView = settingsPanel($('#panel-body'), options, {
  changed: o => engine.restyle(o), find: findNext,
  dropEdits: () => { if (confirm('Вернуть все изменённые здания и кварталы к общим настройкам?')) { changeEdits(noEdits()); card.refresh() } },
})
const card = new Card($('#card'), { info: () => engine.info, facts: () => engine.facts, options: () => engine.options, edits: () => engine.edits, change: changeEdits, closed: () => { scene.mark(null); $('#view').focus() } })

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
  panelView.count(n)
}

function select(id: number): void {
  if (!engine.facts.has(id)) return
  scene.mark(engine.info!.plots[id]!.ring)
  card.open(id)
}
/** Building under a point on its wall or roof; eaves and signs reach a little past the outline. */
function plotAt(p: Pt, sight: Pt): number | null {
  const plots = engine.info?.plots ?? [], within = (q: Pt) => plots.findIndex(o => pointInRing(q, o.ring)), direct = within(p)
  if (direct >= 0) return direct
  const behind = within([p[0] + sight[0] * 0.8, p[1] + sight[1] * 0.8])
  if (behind >= 0) return behind
  let best: number | null = null, reach = 1.6
  plots.forEach((o, id) => { if (Math.abs(o.centre[0] - p[0]) + Math.abs(o.centre[1] - p[1]) > 120) return; const d = lineDistance(p, o.ring, true); if (d < reach) { reach = d; best = id } })
  return best
}
let press: { x: number; y: number; id: number } | null = null
$('#view').addEventListener('pointerdown', e => { press = e.button === 0 && e.isPrimary ? { x: e.clientX, y: e.clientY, id: e.pointerId } : null })
window.addEventListener('pointerup', e => {
  const p = press
  press = null
  // A drag moves the map; only a still click selects.
  if (walk.active || !p || p.id !== e.pointerId || Math.hypot(e.clientX - p.x, e.clientY - p.y) > 4) return
  const hit = scene.pick(e.clientX, e.clientY), id = hit && plotAt(hit.at, hit.sight)
  if (id === null) card.close(); else select(id)
})
window.addEventListener('keydown', e => { if (e.key === 'Escape' && !walk.active && !document.querySelector('dialog[open]')) card.close() })
window.addEventListener('beforeunload', e => { if (unsaved()) e.preventDefault() })

$('#save').onclick = () => {
  if (!source) return
  const text = writeProject({ name: engine.info!.name, map: source.text, options: engine.options, edits: engine.edits, hour: hour.valueAsNumber, camera: scene.viewpoint, ...(source.seed === undefined ? {} : { seed: source.seed }) })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
  a.download = `${engine.info!.name.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'city'}.city3d.json`
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 10000)
  saved = JSON.stringify(engine.edits)
}
const hour = $<HTMLInputElement>('#hour')
cityDialog(open)
$('#overview').onclick = () => scene.overview()

/** On foot: in front of the selected building, or in the middle of the view. */
function startWalk(): void {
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
  inset()
}
const hold = (on: boolean) => { walk.forward = on; forward.toggleAttribute('data-held', on) }
forward.onpointerdown = e => { forward.setPointerCapture(e.pointerId); hold(true) }
forward.onpointerup = forward.onpointercancel = () => hold(false)

function setHour(): void {
  const h = hour.valueAsNumber
  scene.setHour(h)
  $('#hour-value').textContent = `${Math.floor(h) % 24}:${String(Math.round((h % 1) * 60)).padStart(2, '0')}`
  document.body.classList.toggle('night', h < 6.4 || h > 17.8)
}
hour.oninput = setHour
if (query.has('hour')) hour.value = query.get('hour')!
setHour()

const panel = $('#panel'), toggle = $('#toggle-panel'), inset = () => scene.setInset(walk.active || query.has('bare') || innerWidth < 900 || panel.classList.contains('closed') ? 0 : panel.offsetWidth + 16)
toggle.onclick = () => {
  const closed = panel.classList.toggle('closed')
  toggle.textContent = closed ? 'Открыть' : 'Свернуть'
  toggle.setAttribute('aria-expanded', String(!closed))
  inset()
}
window.addEventListener('resize', inset)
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
  const file = e.dataTransfer!.files[0]
  if (file) open(fromFile(file)).then(() => $<HTMLDialogElement>('#city-dialog').close(), (error: Error) => warn(error.message))
})

if (query.has('bare')) document.body.classList.add('bare')
Object.assign(window, { scene, engine, walk })
open(sample(query.get('city') ?? 'lowfair')).catch((e: Error) => warn(e.message))
