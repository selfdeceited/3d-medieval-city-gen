import type { TownLook } from '../core/look.ts'
import { nameFromFile } from '../core/parse.ts'
import { readProject, type Project } from '../core/project.ts'
import { checkRequest, parseLink, randomSeed, type CityRequest } from '../core/request.ts'
import { townName } from '../core/townNames.ts'
import { SITES } from '../plan/brief.ts'
import { mapOfPlan } from './ready.ts'
import type { FetchedCity } from '../server/bridge.ts'

/** `project` holds the saved settings when a project file was opened. */
export interface Source { name: string; text: string; seed?: number; project?: Project; /** How a town made from sources wants to look. */ look?: TownLook; /** Conditions of a town of our own generator with every place written down, for the plan page. */ plan?: string; /** What the address says after the hash once it is open. */ address?: string; /** Buildings of its plan, see `Given`. */ halls?: { at: readonly [number, number]; turn: number; model?: string; name?: string }[] }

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
export async function fromPlan(text: string, name: string): Promise<Source> {
  const { map, halls, settled } = await mapOfPlan(text, name).map
  return { name, text: map, plan: JSON.stringify(settled), seed: (JSON.parse(text) as { seed?: number }).seed ?? 1, ...(halls ? { halls } : {}) }
}

/** The town of the first start: a river, a castle and a market, and small enough to be there soon. */
export const FIRST = { brief: { site: 'ford', population: 4000, walls: 'land', works: true, seed: 3 }, name: 'Старый Брод' } as const
/** A new town, which the address then holds. */
export async function newTown(brief: object, name: string): Promise<Source> {
  const plan = JSON.stringify(brief)
  return { ...(await fromPlan(plan, name)), address: new URLSearchParams({ plan, name }).toString() }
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

  const make = $<HTMLFormElement>('#make'), plans = $<HTMLAnchorElement>('#see-plans')
  make.querySelector('select')!.append(...SITES.map(([k, t]) => new Option(t, k)))
  const wanted = () => {
    const f = new FormData(make), has = f.getAll('feature'), site = String(f.get('site'))
    return { ...(site ? { site } : {}), population: Number(f.get('size')), walls: has.includes('walls') ? 'land' : 'none', castle: has.includes('castle'), harbour: has.includes('harbour'), ...(has.includes('works') ? { works: true } : {}) }
  }
  const lead = () => { plans.href = `/plan.html?${new URLSearchParams(Object.entries(wanted()).map(([k, v]) => [k, String(v)]))}` }
  make.onchange = lead
  lead()
  make.onsubmit = e => {
    e.preventDefault()
    const f = new FormData(make), typed = String(f.get('seed')).trim(), name = String(f.get('name')).trim()
    void run(async () => {
      if (typed && !/^\d{1,9}$/.test(typed)) throw new Error('Seed это целое число, до девяти цифр.')
      const seed = typed ? Number(typed) : 1 + Math.floor(Math.random() * 999_999), site = wanted().site ?? SITES[seed % SITES.length]![0]
      return newTown({ ...wanted(), site, seed }, name || townName(site, seed))
    }, make.querySelector<HTMLButtonElement>('button[type=submit]')!, 'Строю город…')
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
