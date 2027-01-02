// Builds the well-known cities that the page offers: node tools/cities.ts [file …]
import { writeFileSync } from 'node:fs'
import type { Hill } from '../src/plan/brief.ts'
import { readBrief } from '../src/plan/brief.ts'
import { buildPlan } from '../src/plan/plan.ts'
import { mapOf } from '../src/plan/map.ts'
import { interpret } from '../src/core/interpret.ts'
import { dressed, type TownLook } from '../src/core/look.ts'
import { writeMap } from '../src/core/ownMap.ts'
import { cleanEdits, writeProject } from '../src/core/project.ts'
import { noSite } from '../src/core/site.ts'
import { lineDistance } from '../src/core/geom.ts'
import { edoras } from './cities/edoras.ts'
import { illian } from './cities/illian.ts'
import { baldur } from './cities/baldur.ts'

type Spot = readonly [number, number, number]
export interface Recipe {
  file: string
  name: string
  hour: number
  /** Its people have churches like ours. */
  churches: boolean
  brief: Record<string, unknown> & { hills?: Hill[] | object[] }
  look: TownLook
  /** Its own things, and what stands on a square instead of the usual market. */
  models?: { id: string; title: string; sort: string; parts: object[] }[]
  places?: Record<string, { kind: string; at: readonly number[]; turn?: number }[]>
  /** Cover of the roofs in the poor quarters. */
  cover?: string
  /** Where the eye stands at first and what it looks at, metres east, north and up. */
  view: readonly [Spot, Spot]
  /** Bridges with shops, by a point on each. */
  shops?: readonly (readonly [number, number])[]
  /** Walls inside the town. */
  walls?: { line: [number, number][] }[]
}
export const RECIPES: readonly Recipe[] = [edoras, illian, baldur]

const wanted = process.argv.slice(2)
for (const r of RECIPES.filter(r => !wanted.length || wanted.includes(r.file))) {
  const began = performance.now(), plan = buildPlan(readBrief(r.brief)), map = mapOf(plan, r.name), city = interpret(map)
  const razed = r.churches ? [] : city.houses.filter(h => h.role === 'church').map(h => h.id)
  const now = dressed(r.look, 300)
  const shops = (r.shops ?? []).map(at => city.bridges.map((b, i) => ({ i, away: lineDistance(at, b.path) })).sort((a, b) => a.away - b.away)[0]!)
  for (const s of shops) if (s.away > 30) console.log('  ! no bridge for shops,', Math.round(s.away), 'm away')
  const walls = Object.fromEntries((r.walls ?? []).map(({ line }, i) => [`n${i + 1}`, { sort: 'wall', line, towers: line.map((_, k) => k) }]))
  // Read back the way a file is, so nothing gets in that the page would drop.
  const edits = cleanEdits({
    ...now.edits, ...(razed.length ? { streets: { ways: [], razed, plain: [] } } : {}),
    ...(r.models ? { models: Object.fromEntries(r.models.map(m => [m.id, m])) } : {}), ...(shops.length ? { bridges: Object.fromEntries(shops.map(s => [s.i, 'shops'])) } : {}),
    places: Object.fromEntries(Object.entries(r.places ?? {}).map(([k, l]) => [k, l.map(({ kind, at, turn = 0 }, v) => ({ kind, x: at[0], y: at[1], turn, v }))])), ...(r.cover ? { districts: Object.fromEntries(city.districts.flatMap((d, i) => (d.ward === 'poor' ? [[i, { roofCover: r.cover }]] : []))) } : {}), ...(r.walls ? { site: { ...noSite(), walls } } : {}),
  })


  if (Object.keys(edits.models ?? {}).length !== (r.models ?? []).length) throw new Error(`${r.file}: a model of its own does not fit the rules.`)
  const text = writeProject({ name: r.name, map: writeMap(map), options: now.options, edits, hour: r.hour, camera: r.view.flatMap(([x, y, z]) => [x, z, -y]) })
  writeFileSync(`public/cities/${r.file}.json`, text)
  for (const i of plan.issues) console.log('  !', JSON.stringify(i).slice(0, 220))
  console.log(r.file, `${city.houses.length} houses, ${Math.round(text.length / 1024)} KB, ${Math.round(performance.now() - began)} ms`)
}
