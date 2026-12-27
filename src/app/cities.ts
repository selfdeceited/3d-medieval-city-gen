import type { TownLook } from '../core/look.ts'
import { nameFromFile } from '../core/parse.ts'
import { readProject, type Project } from '../core/project.ts'
import { checkRequest, parseLink, randomSeed, type CityRequest } from '../core/request.ts'
import { BriefError, readBrief, type Brief } from '../plan/brief.ts'
import type { Job, MapAnswer } from './plans.worker.ts'
import type { FetchedCity } from '../server/bridge.ts'

/** `project` holds the saved settings when a project file was opened. */
export interface Source { name: string; text: string; seed?: number; project?: Project; /** How a town made from sources wants to look. */ look?: TownLook; /** Buildings of its plan, see `Given`. */ halls?: { at: readonly [number, number]; turn: number; model?: string; name?: string }[] }

export const SAMPLES = [
  { file: 'blackgrove', title: 'Blackgrove, 58 зданий' },
  { file: 'lowfair', title: 'Lowfair, 480 зданий' },
  { file: 'ashhill', title: 'Ashhill, 3780 зданий' },
]

export async function sample(file: string): Promise<Source> {
  const r = await fetch(`/samples/${file}.json`)
  if (!r.ok) throw new Error('Пример не найден.')
  return { name: nameFromFile(file), text: await r.text() }
}

/** A project file or a plain export of the generator. */
export async function fromFile(file: File): Promise<Source> {
  const text = await file.text(), project = readProject(text)
  if (!project) return { name: nameFromFile(file.name), text }
  return { name: project.name, text: project.map, project, ...(project.seed === undefined ? {} : { seed: project.seed }) }
}

/** A town of our own generator, built beside the page. */
export function fromPlan(text: string, name: string): Promise<Source> {
  return new Promise((ok, no) => {
    let brief: Brief
    try { brief = readBrief(JSON.parse(text)) } catch (e) { no(new Error(e instanceof BriefError ? `План из адреса не подходит. ${e.message}` : 'План в адресе записан с ошибкой.')); return }
    const worker = new Worker(new URL('./plans.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = (e: MessageEvent<MapAnswer>) => { worker.terminate(); if ('error' in e.data) no(new Error(e.data.error)); else ok({ name, text: e.data.map, seed: brief.seed, ...(e.data.halls ? { halls: e.data.halls } : {}) }) }
    worker.onerror = e => { worker.terminate(); no(new Error(`План построить не удалось: ${e.message}`)) }
    worker.postMessage({ key: '', brief, map: name } satisfies Job)
  })
}

/** Asks the local bridge to get a city from the MFCG page. */
export async function fromGenerator(request: CityRequest): Promise<Source> {
  const offline = 'Мост к генератору не отвечает. Запустите приложение командой npm start или откройте город из файла.'
  let response: Response, body: Partial<FetchedCity> & { error?: string }
  try {
    response = await fetch('/api/mfcg', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(request) })
    body = await response.json() as typeof body
  } catch { throw new Error(offline) }
  if (!response.ok || !body.text) throw new Error(body.error ? `${body.error} Файлы и примеры доступны и без генератора.` : offline)
  return { name: request.name ?? nameFromFile(body.file ?? ''), text: body.text, seed: request.seed }
}

/** The dialog closes only when the chosen city was really loaded; otherwise it shows the reason. */
export function cityDialog(open: (s: Promise<Source>) => Promise<unknown>): HTMLDialogElement {
  const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!
  const dialog = $<HTMLDialogElement>('#city-dialog'), error = $('#dialog-error'), generate = $<HTMLFormElement>('#generate'), link = $<HTMLFormElement>('#by-link')
  const file = $<HTMLInputElement>('#file')
  let running = false

  async function run(source: () => Promise<Source>, button?: HTMLButtonElement, label?: string): Promise<void> {
    if (running) return
    running = true
    error.textContent = ''
    const text = button?.textContent ?? ''
    if (button) { button.disabled = true; if (label) button.textContent = label }
    try { await open(source()); dialog.close() } catch (e) { error.textContent = (e as Error).message } finally {
      running = false
      if (button) { button.disabled = false; button.textContent = text }
    }
  }

  generate.onsubmit = e => {
    e.preventDefault()
    const f = new FormData(generate), seed = String(f.get('seed')).trim()
    void run(async () => fromGenerator(checkRequest({ seed: seed ? Number(seed) : randomSeed(), size: f.get('size'), features: f.getAll('feature'), name: f.get('name') })), generate.querySelector('button')!, 'Генератор рисует карту…')
  }
  link.onsubmit = e => {
    e.preventDefault()
    void run(async () => fromGenerator(parseLink(String(new FormData(link).get('link')))), link.querySelector('button')!, 'Открываю…')
  }
  file.onchange = () => {
    const picked = file.files?.[0]
    file.value = ''
    if (picked) void run(() => fromFile(picked))
  }
  $('#samples').append(...SAMPLES.map(s => {
    const b = document.createElement('button')
    b.type = 'button'
    b.textContent = s.title
    b.onclick = () => void run(() => sample(s.file), b)
    return b
  }))
  $('#close-city').onclick = () => dialog.close()
  $('#open-city').onclick = () => { error.textContent = ''; dialog.showModal() }
  return dialog
}
