// Builds many plans of one site and lists what is wrong with them: node tools/plans.ts cape [count] [first seed]
import { readBrief } from '../src/plan/brief.ts'
import { faults } from '../src/plan/check.ts'
import { buildPlan } from '../src/plan/plan.ts'

const [site = 'ford', count = '40', first = '1000'] = process.argv.slice(2), all = new Map<string, string[]>()
let bad = 0, spent = 0
for (let i = 0; i < Number(count); i++) {
  const brief = { site, seed: Number(first) + i, population: [400, 1200, 3000, 8000, 15000][i % 5], epochs: 1 + (i % 3), walls: ['land', 'full', 'land', 'none'][i % 4] }, start = performance.now()
  let found: string[]
  try { found = faults(buildPlan(readBrief(brief))) } catch (e) { found = [`crash: ${(e as Error).stack?.split('\n').slice(0, 2).join(' ')}`] }
  spent += performance.now() - start
  if (found.length) bad++
  for (const f of found) { const kind = f.replace(/-?\d+(\.\d+)?/g, '#'); all.set(kind, [...(all.get(kind) ?? []), `${brief.seed}/${brief.population}/${brief.epochs}/${brief.walls}: ${f}`]) }
}
console.log(`${site}: ${bad} of ${count} with faults, ${(spent / Number(count)).toFixed(0)} ms each`)
for (const [k, v] of all) console.log(`  ${v.length} × ${k} | ${v.slice(0, 3).join(' ; ')}`)
process.exitCode = bad ? 1 : 0
