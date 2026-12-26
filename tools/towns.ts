// Compares plans made after real towns with the towns themselves: node tools/towns.ts [town…] [count]
import { readBrief } from '../src/plan/brief.ts'
import { faults } from '../src/plan/check.ts'
import type { Measure } from '../src/plan/measure.ts'
import { measurePlan } from '../src/plan/measure.ts'
import { buildPlan } from '../src/plan/plan.ts'
import { TOWNS } from '../src/plan/towns.ts'

const args = process.argv.slice(2), count = Number(args.find(a => /^\d+$/.test(a)) ?? 9), wanted = args.filter(a => !/^\d+$/.test(a))
const f = (v: number) => v.toFixed(2).replace(/\.?0+$/, '')
for (const t of TOWNS.filter(o => !wanted.length || wanted.includes(o.id))) {
  const plans = Array.from({ length: count }, (_, i) => buildPlan(readBrief({ ...t.brief, seed: i + 1 }))), all = plans.map(measurePlan), bad = plans.flatMap(p => [...faults(p), ...p.issues.map(i => `${i.what}: ${i.reason}`)])
  const row = (Object.keys(t.real) as (keyof Measure)[]).map(k => { const v = all.map(m => m[k]).sort((a, b) => a - b), lo = v[0]!, hi = v.at(-1)!, r = t.real[k], in_ = r >= lo - 0.005 && r <= hi + 0.005; return `${in_ ? ' ' : '!'}${k} ${f(r)} [${f(lo)}..${f(v[count >> 1]!)}..${f(hi)}]` })
  console.log(`${t.id}: ${row.join('  ')}${bad.length ? `\n  faults: ${[...new Set(bad)].slice(0, 4).join('; ')}` : ''}`)
}
