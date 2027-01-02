import { fromServer, tr } from '../core/lang.ts'
import type { TownLook } from '../core/look.ts'
import { writeMap } from '../core/ownMap.ts'
import { nameFromFile } from '../core/parse.ts'
import { readProject, type Project } from '../core/project.ts'
import type { CityRequest } from '../core/request.ts'
import { isKings } from '../kings/read.ts'
import { mapOfPlan } from './ready.ts'
import type { FetchedCity } from '../server/bridge.ts'

/** `project` holds the saved settings when a project file was opened. */
export interface Source { name: string; text: string; seed?: number; project?: Project; /** How a famous city came; it can go back to that. */ base?: { city: string; options: Project['options']; edits: Project['edits'] }; /** How a town made from sources wants to look. */ look?: TownLook; /** Conditions of a town of our own generator with every place written down, for the plan page. */ plan?: string; /** The same as they were asked for. */ asked?: string; /** What the address says after the hash once it is open. */ address?: string; /** Buildings of its plan, see `Given`. */ halls?: { at: readonly [number, number]; turn: number; model?: string; name?: string }[] }

export const SAMPLES = [
  { file: 'blackgrove', title: tr('Blackgrove, 58 buildings') },
  { file: 'lowfair', title: tr('Lowfair, 480 buildings') },
  { file: 'ashhill', title: tr('Ashhill, 3,780 buildings') },
]

/** Well-known cities of books and games, laid out anew by `tools/cities.ts`. Each comes with its look and a first view. */
export const FAMOUS = [
  { file: 'edoras', title: tr('Edoras'), hint: tr('The hill town of the horse lords, from “The Lord of the Rings”') },
  { file: 'illian', title: tr('Illian'), hint: tr('The port of canals in the marsh, from “The Wheel of Time”') },
  { file: 'baldurs-gate', title: tr('Baldur’s Gate'), hint: tr('The great port on the Chionthar, from “Forgotten Realms”') },
]
/** One of them. The address then names it. */
export async function famous(file: string): Promise<Source> {
  const c = FAMOUS.find(c => c.file === file), r = c && await fetch(`/cities/${file}.json`), project = r?.ok ? readProject(await r.text()) : null
  if (!c || !project) throw new Error(tr('The example was not found.'))
  return { name: c.title, text: project.map, project: { ...project, name: c.title }, base: { city: file, options: project.options, edits: project.edits }, address: `city=${file}` }
}

export async function sample(file: string): Promise<Source> {
  if (FAMOUS.some(c => c.file === file)) return famous(file)
  const r = await fetch(`/samples/${file}.json`)
  if (!r.ok) throw new Error(tr('The example was not found.'))
  return { name: nameFromFile(file), text: await r.text() }
}

/** A project file, a map of Canvas of Kings or a plain export of the generator. */
export async function fromFile(file: File): Promise<Source> {
  const text = await file.text()
  if (isKings(text)) { const { mapOfKings } = await import('../kings/map.ts'), name = nameFromFile(file.name); return { name, text: writeMap(mapOfKings(text, name)) } }
  const project = readProject(text)
  if (!project) return { name: nameFromFile(file.name), text }
  // A saved famous city still knows how it came, unless it has been laid out anew since.
  const first = project.city ? await famous(project.city).catch(() => null) : null, base = first?.text === project.map ? first.base : undefined
  return { name: project.name, text: project.map, project, ...(base ? { base } : {}), ...(project.seed === undefined ? {} : { seed: project.seed }) }
}

/** A town of our own generator, built beside the page. */
export async function fromPlan(text: string, name: string): Promise<Source> {
  const { map, halls, settled } = await mapOfPlan(text, name).map
  return { name, text: map, plan: JSON.stringify(settled), asked: text, seed: (JSON.parse(text) as { seed?: number }).seed ?? 1, ...(halls ? { halls } : {}) }
}

/** The town of the first start: a river, a castle and a market, and small enough to be there soon. */
export const FIRST = { brief: { site: 'ford', population: 4000, walls: 'land', works: true, seed: 3 }, name: tr('Old Ford') } as const
/** A new town, which the address then holds. */
export async function newTown(brief: object, name: string): Promise<Source> {
  const plan = JSON.stringify(brief)
  return { ...(await fromPlan(plan, name)), address: new URLSearchParams({ plan, name }).toString() }
}

/** Asks the local bridge to get a city from the MFCG page. */
export async function fromGenerator(request: CityRequest): Promise<Source> {
  const offline = tr('The bridge to the generator does not answer. Start the app with npm start or open a city from a file.')
  let response: Response, body: Partial<FetchedCity> & { error?: string }
  try {
    response = await fetch('/api/mfcg', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(request) })
    body = await response.json() as typeof body
  } catch { throw new Error(offline) }
  if (!response.ok || !body.text) throw new Error(body.error ? tr('{0} Files and examples work without the generator too.', fromServer(body.error)) : offline)
  return { name: request.name ?? nameFromFile(body.file ?? ''), text: body.text, seed: request.seed }
}
