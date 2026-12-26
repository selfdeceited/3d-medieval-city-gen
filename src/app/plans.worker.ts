import { describeIssue } from '../plan/anchors.ts'
import type { Brief } from '../plan/brief.ts'
import type { DistrictKind } from '../plan/districts.ts'
import { drawPlan } from '../plan/draw.ts'
import { buildPlan, type Plan } from '../plan/plan.ts'

export interface Shown {
  key: string
  small: string
  large: string
  facts: Plan['facts']
  districts: { id: string; kind: DistrictKind; hectares: number }[]
  nuclei: { name: string; stage: number }[]
  issues: { text: string; hard: boolean }[]
}
export type PlanAnswer = Shown | { key: string; error: string }

self.onmessage = (e: MessageEvent<{ key: string; brief: Brief }>) => {
  const { key, brief } = e.data
  let answer: PlanAnswer
  try {
    const p = buildPlan(brief)
    answer = { key, small: drawPlan(p, { labels: false }), large: drawPlan(p, { labels: true }), facts: p.facts, districts: p.districts.map(d => ({ id: d.id, kind: d.kind, hectares: d.area / 1e4 })), nuclei: p.nuclei.map(n => ({ name: n.kind === 'market' && n === p.nuclei[0] && n.name === 'Торг' ? 'Рынок' : n.name, stage: n.stage })), issues: p.issues.map(i => ({ text: describeIssue(i), hard: i.hard })) }
  } catch (error) { console.error(error); answer = { key, error: 'Этот план построить не удалось. Выберите другой вариант.' } }
  self.postMessage(answer)
}
