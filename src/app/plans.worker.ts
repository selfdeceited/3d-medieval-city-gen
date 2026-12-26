import { applyEdit, EditError, settle, type Edit } from '../plan/edit.ts'
import { writeMap } from '../core/ownMap.ts'
import type { Brief } from '../plan/brief.ts'
import { mapOf } from '../plan/map.ts'
import { drawPlan } from '../plan/draw.ts'
import { weave } from '../plan/fabric.ts'
import { buildPlan, type Plan } from '../plan/plan.ts'
import { report, type Report } from '../plan/report.ts'

export interface Shown extends Report { key: string; small: string; large: string }
export type PlanAnswer = Shown | { key: string; error: string }
/** `map` asks for the town as the 3D scene reads it, under this name. */
export interface Job { key: string; brief: Brief; edit?: Edit; map?: string }
export type MapAnswer = { map: string } | { error: string }

function show(key: string, p: Plan): Shown {
  const fabric = weave(p)
  return { key, small: drawPlan(p, { labels: false, fabric }), large: drawPlan(p, { labels: true, fabric }), ...report(p, fabric) }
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
