import { parentPort } from 'node:worker_threads'
import { applyAll, BatchError, pointOf, type LooseEdit, type Where } from '../plan/batch.ts'
import type { Brief } from '../plan/brief.ts'
import { drawPlan } from '../plan/draw.ts'
import { EditError } from '../plan/edit.ts'
import { weave } from '../plan/fabric.ts'
import { buildPlan, type Plan } from '../plan/plan.ts'
import { report, type Report } from '../plan/report.ts'

/** Plans are counted in a thread of their own, so that the app keeps answering meanwhile. */
export interface PlanAsk { brief: Brief; edits?: LooseEdit[]; /** Leaves numbers and names out of a small picture. */ plain?: boolean; /** Only this part of the picture. */ part?: { at: Where; radius: number } }
export type PlanReply = { report: Report; svg: string } | { error: string; /** The edit that failed. */ index?: number }

/** The last plans, because most questions are about the same few. */
const kept = new Map<string, Plan>()
function built(brief: Brief): Plan {
  const key = JSON.stringify(brief), plan = kept.get(key) ?? buildPlan(brief)
  kept.delete(key)
  kept.set(key, plan)
  if (kept.size > 6) kept.delete(kept.keys().next().value!)
  return plan
}

export function answer({ brief, edits, plain, part }: PlanAsk): PlanReply {
  try {
    let plan = built(brief)
    if (edits) plan = applyAll(plan, edits)
    const fabric = weave(plan), svg = drawPlan(plan, { labels: !plain, fabric }), told = report(plan, fabric)
    if (!part) return { report: told, svg }
    const [x, y] = pointOf(plan, part.at), r = Math.min(part.radius, told.view)
    return { report: told, svg: svg.replace(/viewBox="[^"]*"/, `viewBox="${x - r} ${-y - r} ${2 * r} ${2 * r}"`) }
  } catch (e) {
    if (e instanceof EditError) return { error: e.message, ...(e instanceof BatchError ? { index: e.index } : {}) }
    console.error(e)
    return { error: 'This plan could not be built. Change the conditions or the seed.' }
  }
}

parentPort?.on('message', ({ id, ask }: { id: number; ask: PlanAsk }) => parentPort!.postMessage({ id, reply: answer(ask) }))
