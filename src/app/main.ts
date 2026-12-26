import * as THREE from 'three'
import { defaultOptions, PRESETS } from '../core/options.ts'
import { cityDialog, fromFile, sample, type Source } from './cities.ts'
import { Engine } from './engine.ts'
import { settingsPanel } from './panel.ts'
import { CityScene } from './scene.ts'

const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!
// Address parameters open a given view: city, preset, hour, view=eyeX,eyeY,eyeZ,targetX,targetY,targetZ in map metres.
const query = new URLSearchParams(location.search)
const options = structuredClone(PRESETS.find(p => p.id === query.get('preset'))?.options ?? defaultOptions())
const scene = new CityScene($<HTMLCanvasElement>('#view')), engine = new Engine(scene, options)

const notice = $('#notice'), busy = $('#busy')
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
  const v = query.get('view')?.split(',').map(Number)
  if (v?.length === 6 && !('built' in window)) scene.lookFrom(new THREE.Vector3(v[0], v[2], -v[1]!), new THREE.Vector3(v[3], v[5], -v[4]!), false)
  Object.assign(window, { built: ms })
}

const plural = (n: number, one: string, few: string, many: string) => `${n.toLocaleString('ru')} ${{ one, few }[new Intl.PluralRules('ru').select(n) as string] ?? many}`
async function open(source: Promise<Source>): Promise<void> {
  const { name, text, seed } = await source, info = await engine.load(name, text)
  $('#city-name').textContent = info.name
  document.title = `${info.name}, объёмный город`
  $('#city-facts').textContent = [
    plural(info.buildings, 'здание', 'здания', 'зданий'), info.districts.length ? plural(info.districts.length, 'квартал', 'квартала', 'кварталов') : '', seed ? `seed ${seed}` : '',
  ].filter(Boolean).join(', ')
  notice.hidden = true
}

settingsPanel($('#panel-body'), options, o => engine.restyle(o))
cityDialog(open)
$('#overview').onclick = () => scene.overview()

const hour = $<HTMLInputElement>('#hour')
const setHour = () => {
  const h = hour.valueAsNumber
  scene.setHour(h)
  $('#hour-value').textContent = `${Math.floor(h) % 24}:${String(Math.round((h % 1) * 60)).padStart(2, '0')}`
  document.body.classList.toggle('night', h < 6.4 || h > 17.8)
}
hour.oninput = setHour
if (query.has('hour')) hour.value = query.get('hour')!
setHour()

const panel = $('#panel'), toggle = $('#toggle-panel'), inset = () => scene.setInset(query.has('bare') || innerWidth < 900 || panel.classList.contains('closed') ? 0 : panel.offsetWidth + 16)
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
Object.assign(window, { scene, engine })
open(sample(query.get('city') ?? 'lowfair')).catch((e: Error) => warn(e.message))
