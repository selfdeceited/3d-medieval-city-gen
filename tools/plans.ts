// Builds many plans of one site and lists what is wrong with them: node tools/plans.ts cape [count] [first seed] [works]
// With `works` the towns equip themselves, as new towns on the page do.
// A fifth word, `parts` or `whole`, leaves the old wall standing.
// The site `mix` takes any dominants together, `towns` goes through the briefs after real towns.
import { readBrief, RELIEFS, RIVERS, SEAS } from '../src/plan/brief.ts'
import { faults } from '../src/plan/check.ts'
import { buildPlan } from '../src/plan/plan.ts'
import { TOWNS } from '../src/plan/towns.ts'

const [site = 'ford', count = '40', first = '1000', works = '', inner = ''] = process.argv.slice(2), all = new Map<string, string[]>()
let bad = 0, spent = 0
for (let i = 0; i < Number(count); i++) {
  const any = <T extends readonly (readonly [string, string])[]>(l: T, k: number) => l[(k * 2654435761 >>> 8) % l.length]![0], n = Number(first) + i, town = TOWNS[i % TOWNS.length]!
  const land = site === 'mix' ? { site: 'plain', sea: any(SEAS, n), river: any(RIVERS, n * 3 + 1), relief: any(RELIEFS, n * 7 + 2), springs: n % 4 === 0, ...(n % 3 ? {} : { centres: 1 + (n % 5) }) } : { site }
  const brief = site === 'towns' ? { ...town.brief, seed: n, ...(inner ? { inner } : {}) } : { ...land, seed: Number(first) + i, population: [400, 1200, 3000, 8000, 15000, 5000][i % 6], epochs: 1 + (i % 3), walls: ['land', 'full', 'land', 'none'][i % 4], ...(inner ? { inner } : {}) }, start = performance.now()
  let found: string[]
  try { found = faults(buildPlan(readBrief(works ? { ...brief, works: true } : brief))) } catch (e) { found = [`crash: ${(e as Error).stack?.split('\n').slice(0, 2).join(' ')}`] }
  spent += performance.now() - start
  if (found.length) bad++
  for (const f of found) { const kind = f.replace(/-?\d+(\.\d+)?/g, '#'); all.set(kind, [...(all.get(kind) ?? []), `${site === 'mix' ? JSON.stringify(brief) : site === 'towns' ? town.id : ''} ${brief.seed}/${brief.population}/${brief.epochs}/${brief.walls}: ${f}`]) }
}
console.log(`${site}: ${bad} of ${count} with faults, ${(spent / Number(count)).toFixed(0)} ms each`)
for (const [k, v] of all) console.log(`  ${v.length} × ${k} | ${v.slice(0, 3).join(' ; ')}`)
process.exitCode = bad ? 1 : 0
