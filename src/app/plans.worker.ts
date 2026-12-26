import { describeIssue } from '../plan/anchors.ts'
import { walkLine } from '../plan/poly.ts'
import { applyEdit, EditError, placesOf, settle, type Edit, type Place } from '../plan/edit.ts'
import { writeMap } from '../core/ownMap.ts'
import type { Brief } from '../plan/brief.ts'
import { mapOf } from '../plan/map.ts'
import { densities, type DistrictKind } from '../plan/districts.ts'
import { drawPlan, viewOf } from '../plan/draw.ts'
import { weave, type Fabric } from '../plan/fabric.ts'
import { buildPlan, type Plan } from '../plan/plan.ts'
import { ownWards } from '../plan/wards.ts'
import type { Ward } from '../core/wards.ts'

export interface Shown {
  key: string
  small: string
  large: string
  facts: Plan['facts'] & Fabric['facts']
  districts: { id: string; kind: DistrictKind; hectares: number; /** Its own one, or null when it follows the town. */ density: number | null; ward: Ward; /** Set by hand and not by its place. */ chosen: boolean }[]
  nuclei: { name: string; stage: number }[]
  issues: { text: string; hard: boolean }[]
  /** The same plan with every place written down, ready to be edited. */
  settled: Brief
  /** `mark` is where the place is shown: a way into the town may begin outside the picture. */
  places: (Place & { mark: Place['at'] })[]
  /** Half of the side of the picture, in metres. */
  view: number
}
export type PlanAnswer = Shown | { key: string; error: string }
/** `map` asks for the town as the 3D scene reads it, under this name. */
export interface Job { key: string; brief: Brief; edit?: Edit; map?: string }
export type MapAnswer = { map: string } | { error: string }

function show(key: string, p: Plan): Shown {
  const fabric = weave(p), own = densities(p), chosen = ownWards(p.districts, p.brief.areas), view = viewOf(p), clamp = (v: number) => Math.max(-0.95 * view, Math.min(0.95 * view, v))
  const places = placesOf(p).map(o => {
    const road = o.kind === 'entry' ? p.roads.find(r => r.kind === 'trade' && r.line[0]![0] === o.at[0] && r.line[0]![1] === o.at[1]) : undefined, seen = road ? walkLine(road.line, 10).find(q => Math.max(Math.abs(q[0]), Math.abs(q[1])) < 0.95 * view) ?? o.at : o.at
    return { ...o, mark: o.kind === 'entry' ? [clamp(seen[0]), clamp(seen[1])] as const : seen }
  })
  return { key, small: drawPlan(p, { labels: false, fabric }), large: drawPlan(p, { labels: true, fabric }), facts: { ...p.facts, ...fabric.facts }, districts: p.districts.map(d => ({ id: d.id, kind: d.kind, hectares: d.area / 1e4, density: own.get(d) ?? null, ward: d.ward, chosen: chosen.has(d) })), nuclei: p.nuclei.map((n, i) => ({ name: i ? n.name : places[0]!.name, stage: n.stage })), issues: p.issues.map(i => ({ text: describeIssue(i), hard: i.hard })), settled: settle(p), places, view }
}

/** The plan being edited is built once, not before every edit. */
let last: { text: string; plan: Plan } | null = null
const built = (brief: Brief): Plan => { const text = JSON.stringify(brief); if (last?.text !== text) last = { text, plan: buildPlan(brief) }; return last.plan }

self.onmessage = (e: MessageEvent<Job>) => {
  const { key, brief, edit, map } = e.data
  if (map !== undefined) {
    let made: MapAnswer
    try { made = { map: writeMap(mapOf(buildPlan(brief), map)) } } catch (error) { console.error(error); made = { error: 'Этот план построить не удалось.' } }
    self.postMessage(made)
    return
  }
  let answer: PlanAnswer
  try {
    let p = built(brief)
    if (edit) { p = applyEdit(p, edit); last = { text: JSON.stringify(settle(p)), plan: p } }
    answer = show(key, p)
  } catch (error) { if (error instanceof EditError) answer = { key, error: error.message }; else { console.error(error); answer = { key, error: 'Этот план построить не удалось. Выберите другой вариант.' } } }
  self.postMessage(answer)
}
