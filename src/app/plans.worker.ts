import { tr } from '../core/lang.ts'
import { applyEdit, EditError, settle, type Edit } from '../plan/edit.ts'
import { writeMap, type OwnMap } from '../core/ownMap.ts'
import type { Brief } from '../plan/brief.ts'
import { mapOf } from '../plan/map.ts'
import { drawPlan, flightsOn } from '../plan/draw.ts'
import { weave } from '../plan/fabric.ts'
import { nameStreets } from '../plan/names.ts'
import { centroid, dist, inWater, lineDistance } from '../core/geom.ts'
import { describeMarks, type Mark } from '../core/marks.ts'
import { districtAt } from '../plan/districts.ts'
import { placesOf } from '../plan/edit.ts'
import { WARD_TITLES } from '../core/wards.ts'
import { buildPlan, type Plan } from '../plan/plan.ts'
import { report, type Report } from '../plan/report.ts'

export interface Shown extends Report { key: string; small: string; large: string }
export type PlanAnswer = Shown | { key: string; error: string }
/** `map` asks for the town as the 3D scene reads it, under this name. */
export interface Job { key: string; brief: Brief; edit?: Edit; map?: string; /** Asks what these marks point at. */ marks?: Mark[] }
export interface MarksAnswer { key: string; marks: string }
export type MapAnswer = { map: string; /** The same plan with every place written down. */ settled: Brief; halls?: NonNullable<OwnMap['given']['halls']> } | { error: string }

function show(key: string, p: Plan): Shown {
  const fabric = weave(p)
  return { key, small: drawPlan(p, { labels: false, fabric }), large: drawPlan(p, { labels: true, fabric }), ...report(p, fabric) }
}

/** The plan being edited is built once, not before every edit. */
let last: { text: string; plan: Plan } | null = null
const built = (brief: Brief): Plan => { const text = JSON.stringify(brief); if (last?.text !== text) last = { text, plan: buildPlan(brief) }; return last.plan }

const ROLES: Record<string, string> = { house: 'house', church: 'church', cathedral: 'cathedral', castle: 'castle keep' }
/** Marks on the plan in words, with the districts and places that commands know by their keys. */
function under(p: Plan, marks: Mark[]): string {
  const fabric = weave(p), { roads, buildings, rivers, water, given } = mapOf(p, '', fabric), g = p.site.grid, places = placesOf(p), streets = nameStreets(p, fabric.lanes)
  const text = describeMarks(marks, {
    streets: [...roads, ...given.lanes], main: roads.length, houses: buildings.map((ring, i) => { const k = given.fronts[i]!, a = ring[Math.max(0, k)]!, b = ring[(Math.max(0, k) + 1) % ring.length]!; return { ring, door: k < 0 ? centroid(ring) : [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] } }),
    name: i => ROLES[given.roles[i]!] ?? 'house', flights: flightsOn(p, fabric), height: (x, y) => g.read(p.site.height, [x, y]), things: [], fences: [], rivers, water,
  })
  const more = marks.flatMap(({ n, strokes }) => {
    const l = strokes.reduce((a, b) => (b.length > a.length ? b : a), []), at = l[l.length >> 1]
    if (!at) return []
    const q = [at[0], at[1]] as const, way = streets.map(s => ({ s, m: lineDistance(q, s.pts) })).sort((a, b) => a.m - b.m)[0], d = districtAt(p.districts, q), near = places.map(o => ({ o, m: Math.round(dist(o.at, q)) })).sort((a, b) => a.m - b.m).slice(0, 2)
    return [`Mark ${n}, middle: ${d ? `district district:${d.id}, ${WARD_TITLES[d.ward].toLowerCase()}` : inWater(q, water) ? 'water' : 'outside the districts'}; nearby ${[...near.map(({ o, m }) => `${o.key} “${o.name}” ${m} m`), ...(way && way.m < 12 ? [`street ${way.s.key} “${way.s.name}”`] : [])].join(', ')}.`]
  })
  return [text, ...more].join('\n')
}

self.onmessage = (e: MessageEvent<Job>) => {
  const { key, brief, edit, map, marks } = e.data
  if (map !== undefined) {
    let made: MapAnswer
    try { const p = buildPlan(brief), m = mapOf(p, map); made = { map: writeMap(m), settled: settle(p), ...(m.given.halls ? { halls: m.given.halls } : {}) } } catch (error) { console.error(error); made = { error: tr('This plan could not be built.') } }
    self.postMessage(made)
    return
  }
  if (marks) {
    let said = 'What is under the marks could not be found out.'
    try { said = under(built(brief), marks) } catch (error) { console.error(error) }
    self.postMessage({ key, marks: said } satisfies MarksAnswer)
    return
  }
  let answer: PlanAnswer
  try {
    let p = built(brief)
    if (edit) { p = applyEdit(p, edit); last = { text: JSON.stringify(settle(p)), plan: p } }
    answer = show(key, p)
  } catch (error) { if (error instanceof EditError) answer = { key, error: error.message }; else { console.error(error); answer = { key, error: tr('This plan could not be built. Choose another variant.') } } }
  self.postMessage(answer)
}
