import type { City } from '../core/city.ts'
import { changedHouses, kindsOf, type Edits } from '../core/edits.ts'
import { Ground, type GroundGrid } from '../core/ground.ts'
import { cellOf, MeshSink, type MeshPart } from '../core/mesh.ts'
import type { StyleOptions } from '../core/options.ts'
import { learnModels } from '../core/things.ts'
import type { Kind } from '../core/trades.ts'
import type { HouseFact } from './buildings/house.ts'
import { buildHalls } from './buildings/halls.ts'
import { buildBuildings } from './buildings/index.ts'
import { buildEnvironment, type PartGroup } from './environment/index.ts'
import { strung } from './environment/garlands.ts'
import { onFloors } from './environment/floors.ts'
import { keepFloors } from './environment/walls.ts'
import type { CityMeshes } from './result.ts'

/** What an edit needs to know about the city it changes. */
export interface Built { ground: Ground; options: StyleOptions; edits: Edits; kinds: Kind[]; /** Heights of the eaves that garlands hang from, by house. */ eaves?: ReadonlyMap<number, number> }

export function buildCity(city: City, grid: GroundGrid, options: StyleOptions, edits: Edits): CityMeshes & { built: Built; facts: Map<number, HouseFact> } {
  learnModels(edits.models)
  const ground = new Ground(city, grid, options), houses = new MeshSink(), rest = new MeshSink(), kinds = kindsOf(city, options, edits)
  const facts = buildBuildings(city, onFloors(ground, keepFloors(city, ground, options)), options, houses, { edits, kinds })
  buildHalls(city, ground, options, rest)
  const eaves = new Map(strung(city).flatMap(({ a, b }) => [a.house, b.house]).flatMap(id => { const z = id === undefined ? undefined : facts.get(id)?.eave; return z === undefined ? [] : [[id!, z] as const] })), trees = buildEnvironment(city, ground, options, rest, eaves, edits)
  return { houses: houses.finish(), parts: rest.finish(), trees, wheels: rest.wheels, piers: rest.piers, beacons: [...houses.beacons, ...rest.beacons], facts, built: { ground, options, edits, kinds, eaves } }
}

/** Everything but the houses once more, sorted by what it is. */
export function groupsOf(city: City, { ground, options, edits, eaves }: Built): { group: PartGroup; parts: MeshPart[] }[] {
  const sinks = new Map<PartGroup, MeshSink>(), to = (group: PartGroup) => { let s = sinks.get(group); if (!s) sinks.set(group, (s = new MeshSink())); return s }
  buildHalls(city, ground, options, to('landmarks'))
  buildEnvironment(city, ground, options, to, eaves, edits)
  return [...sinks].map(([group, s]) => ({ group, parts: s.finish() })).filter(g => g.parts.length)
}

export interface Patch { cells: string[]; houses: MeshPart[]; facts: Map<number, HouseFact>; built: Built }

/** Rebuilds the map cells touched by new edits; null when the city options changed too. */
export function patchCity(city: City, last: Built, options: StyleOptions, edits: Edits): Patch | null {
  if (models(options) !== models(last.options)) return null
  if (JSON.stringify(edits.bridges) !== JSON.stringify(last.edits.bridges)) return null
  learnModels(edits.models)
  const changed = changedHouses(city, last.edits, edits)
  // A lighthouse that becomes a house takes its light with it.
  if (changed.some(id => city.given?.makes?.[id] === 'beacon')) return null
  const kinds = kindsOf(city, options, edits), cells = new Set(changed.map(id => cellOf(city.houses[id]!.centre)))
  kinds.forEach((k, id) => { if (k !== last.kinds[id]) cells.add(cellOf(city.houses[id]!.centre)) })
  const sink = new MeshSink(), facts = buildBuildings(city, onFloors(last.ground, keepFloors(city, last.ground, options)), options, sink, { edits, kinds, only: id => cells.has(cellOf(city.houses[id]!.centre)) })
  // Garlands hang from the eaves of these houses.
  for (const [id, z] of last.eaves ?? []) if (facts.has(id) && facts.get(id)!.eave !== z) return null
  return { cells: [...cells], houses: sink.finish(), facts, built: { ...last, options, edits, kinds } }
}

/** Options that shape the models. Things are laid out separately and roads are drawn on the ground. */
function models({ things: _t, roads: { stairs }, ...rest }: StyleOptions): string { return JSON.stringify([rest, stairs]) }
