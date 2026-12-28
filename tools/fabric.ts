// Builds the streets and houses of many towns and prints what is wrong with them.
// node tools/fabric.ts <site…|all|towns> [count] [first seed] ; BRIEF='{"core":"grid"}' changes every brief
import { readBrief, SITES } from '../src/plan/brief.ts'
import { flaws, weave } from '../src/plan/fabric.ts'
import { buildPlan } from '../src/plan/plan.ts'
import { TOWNS } from '../src/plan/towns.ts'

const [what = 'all', count = '3', first = '1'] = process.argv.slice(2), extra = JSON.parse(process.env.BRIEF ?? '{}') as object
const list: { name: string; brief: object }[] = what === 'all' ? SITES.map(([s]) => ({ name: s, brief: { site: s } })) : what === 'towns' ? TOWNS.map(t => ({ name: t.id, brief: t.brief })) : what.split(',').map(s => TOWNS.find(t => t.id === s) ? { name: s, brief: TOWNS.find(t => t.id === s)!.brief } : { name: s, brief: { site: s } })
let bad = 0
for (const { name, brief } of list) for (let k = 0; k < Number(count); k++) {
  const seed = Number(first) + k, people = [1200, 3500, 9000, 24000][k % 4]!, p = buildPlan(readBrief({ ...(what === 'towns' ? {} : { population: people, epochs: 1 + (k % 3) }), ...brief, ...extra, seed })), t = performance.now(), w = weave(p), ms = performance.now() - t, f = flaws(p, w)
  bad += f.length
  console.log(`${name} ${seed}: ${p.brief.population} people, houses ${w.facts.houses}, ${w.facts.people.toFixed(1)} in each, built up ${(w.facts.built * 100).toFixed(0)}%, a house ${w.facts.size.toFixed(0)} m², ${ms.toFixed(0)} ms${f.length ? `\n   ${f.slice(0, 6).join('\n   ')}` : ''}`)
}
console.log(`Issues: ${bad}`)
