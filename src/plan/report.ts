import { armsInWords, type Arms } from '../core/arms.ts'
import type { Ward } from '../core/wards.ts'
import { townArms } from './arms.ts'
import { describeIssue } from './anchors.ts'
import type { Brief } from './brief.ts'
import { densities, heartOf, type DistrictKind } from './districts.ts'
import { viewOf } from './draw.ts'
import { placesOf, settle, type Place } from './edit.ts'
import type { Fabric } from './fabric.ts'
import { gatesOf, nameStreets, ownNames, type PlanStreet } from './names.ts'
import type { Plan } from './plan.ts'
import { walkLine } from './poly.ts'
import { ownWards } from './wards.ts'

/** What can be said about a plan without a picture. The plan page and the MCP server tell the same. */
export interface Report {
  facts: Plan['facts'] & Fabric['facts']
  districts: { id: string; name: string; /** Named by the user. */ named: boolean; kind: DistrictKind | 'village'; hectares: number; /** Its own one, or null when it follows the town. */ density: number | null; ward: Ward; /** Set by hand and not by its place. */ chosen: boolean; /** A point well inside it. */ at: Place['at'] }[]
  nuclei: { name: string; stage: number }[]
  /** Streets with names, the main ones first. */
  streets: PlanStreet[]
  issues: { text: string; hard: boolean }[]
  /** The same plan with every place written down, ready to be edited. */
  settled: Brief
  /** `mark` is where the place is shown: a way into the town may begin outside the picture. */
  places: (Place & { mark: Place['at'] })[]
  /** Half of the side of the picture, in metres. */
  view: number
  /** The coat of arms, and the same in words. */
  arms: Arms
  blazon: string
}

export function report(p: Plan, fabric: Fabric): Report {
  const own = densities(p), chosen = ownWards(p.districts, p.brief.areas), names = ownNames(p.districts, p.brief.areas), view = viewOf(p), clamp = (v: number) => Math.max(-0.95 * view, Math.min(0.95 * view, v))
  const places = placesOf(p).map(o => {
    const road = o.kind === 'entry' ? p.roads.find(r => r.kind === 'trade' && r.line[0]![0] === o.at[0] && r.line[0]![1] === o.at[1]) : undefined, seen = road ? walkLine(road.line, 10).find(q => Math.max(Math.abs(q[0]), Math.abs(q[1])) < 0.95 * view) ?? o.at : o.at
    return { ...o, mark: o.kind === 'entry' ? [clamp(seen[0]), clamp(seen[1])] as const : seen }
  })
  return {
    facts: { ...p.facts, ...fabric.facts, gates: gatesOf(p).length },
    districts: p.districts.map(d => ({ id: d.id, name: d.name, named: names.has(d), kind: d.own === 'village' ? 'village' : d.kind, hectares: d.area / 1e4, density: own.get(d) ?? null, ward: d.ward, chosen: chosen.has(d), at: heartOf(d.shape) })),
    nuclei: p.nuclei.map((n, i) => ({ name: i ? n.name : places[0]!.name, stage: n.stage })), streets: nameStreets(p, fabric.lanes), issues: p.issues.map(i => ({ text: describeIssue(i), hard: i.hard })), settled: settle(p), places, view, arms: townArms(p), blazon: armsInWords(townArms(p)),
  }
}
