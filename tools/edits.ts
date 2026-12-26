// Settles plans and makes random edits on them, one after another, and lists what goes wrong: node tools/edits.ts [count] [first seed]
import { dist, type Pt } from '../src/core/geom.ts'
import { Rng } from '../src/core/random.ts'
import { readBrief, SITES } from '../src/plan/brief.ts'
import { faults } from '../src/plan/check.ts'
import { drawPlan, viewOf } from '../src/plan/draw.ts'
import { applyEdit, EditError, KINDS, placesOf, settle, type Edit } from '../src/plan/edit.ts'
import { buildPlan, type Plan } from '../src/plan/plan.ts'
import { walkLine } from '../src/plan/poly.ts'
import { TOWNS } from '../src/plan/towns.ts'

const [count = '13', first = '1'] = process.argv.slice(2), text = (p: Plan) => drawPlan(p, { labels: true })
let bad = 0, made = 0, refused = 0
const reasons = new Map<string, number>()
for (let i = 0; i < Number(count); i++) {
  const seed = Number(first) + i, r = new Rng(seed, 77), town = seed % 5 === 0 ? TOWNS[(seed / 5) % TOWNS.length]! : null
  const brief = readBrief(town && town.brief.population < 100000 ? { ...town.brief, seed } : { site: SITES[seed % SITES.length]![0], population: [1500, 5000, 12000][seed % 3], epochs: 1 + ((seed >> 1) % 3), walls: ['land', 'full', 'none'][seed % 4] ?? 'land', seed })
  const say = (what: string) => { bad++; console.log(`${town?.id ?? brief.site}/${seed}: ${what}`) }
  let p = buildPlan(brief)
  const again = buildPlan(settle(p))
  if (text(again) !== text(p)) say('закреплённый план другой')
  if (JSON.stringify(settle(again)) !== JSON.stringify(settle(p))) say('второе закрепление меняет задание')
  p = again
  for (let k = 0; k < 6; k++) {
    const h = viewOf(p) * 0.6, at: Pt = [Math.round(r.range(-h, h)), Math.round(r.range(-h, h))], places = placesOf(p), one = r.pick(places), kind = r.pick(KINDS)
    // Most points of a map are far from its rivers.
    const water = p.site.water.flat(), wet = p.site.isles.length && r.chance(0.5) ? r.pick(p.bridges.length ? p.bridges.flatMap(b => b.line) : water) : p.site.rivers.length ? r.pick(walkLine(r.pick(p.site.rivers).line, 20)) : at, quarter = r.pick(p.districts)
    const e: Edit = r.chance(0.12) ? { do: 'set', key: `district:${quarter.id}`, to: r.chance(0.5) ? { ward: r.pick(['rich', 'poor', 'craft', null]) } : { density: r.pick([0.3, 1.6, 2, null]) } } : one.kind === 'bridge' ? (r.chance(0.3) ? { do: 'remove', key: one.key } : { do: 'move', key: one.key, at: wet }) : one.kind === 'isle' && r.chance(0.6) ? (r.chance(0.3) ? { do: 'set', key: one.key, to: { radius: Math.round(one.radius! * r.range(0.6, 1.4)) } } : r.chance(0.3) ? { do: 'remove', key: one.key } : { do: 'move', key: one.key, at: [Math.round(one.at[0] + r.range(-120, 120)), Math.round(one.at[1] + r.range(-120, 120))] }) : (kind === 'isle' || r.chance(0.06)) && water.length ? { do: 'add', kind: 'isle', at: p.site.land.sea === 'none' ? wet : r.pick(Array.from({ length: 200 }, (): Pt => [r.range(-h, h), r.range(-h, h)]).filter(q => p.site.grid.read(p.site.sea, q) < -60).concat([wet])) } : kind === 'bridge' ? { do: 'add', kind, at: wet } : r.chance(0.45) ? { do: 'add', kind, at, line: [at, [at[1], -at[0]]] } : r.chance(0.3) ? { do: 'remove', key: one.key } : one.line ? { do: 'move', key: `${one.key}:${one.line.length >> 1}`, at } : { do: 'move', key: one.key, at: r.chance(0.6) ? [Math.round(one.at[0] + r.range(-90, 90)), Math.round(one.at[1] + r.range(-90, 90))] : at }
    try {
      const next = applyEdit(p, e), moved = placesOf(next).filter(q => !q.line && q.kind !== 'river' && q.kind !== 'isle' && q.kind !== 'bridge').filter(q => { const old = places.find(o => o.key === q.key); // Another shore moves a quay along with it, but not far.
        const river = q.kind === 'quay' && (('kind' in e && (e.kind === 'river' || e.kind === 'isle')) || ('key' in e && /^(river|isle)/.test(e.key)))
        return old && !('key' in e && (e.key === q.key || e.do === 'remove' || (e.do === 'move' && e.key.startsWith('isle')))) && dist(old.at, q.at) > (river ? 131 : 1) })
      made++
      if (moved.length) say(`${JSON.stringify(e)}: сдвинулись ${moved.map(m => m.key).join()}`)
      for (const o of next.brief.bridges ?? []) if (!next.bridges.some(({ line: [a, b] }) => dist([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], o.at) < 25)) say(`${JSON.stringify(e)}: нет моста у ${o.at.map(Math.round).join()}`)
      if (next.brief.bridges && next.bridges.length !== next.brief.bridges.length) say(`${JSON.stringify(e)}: мостов ${next.bridges.length}, задано ${next.brief.bridges.length}`)
      for (const f of faults(next)) say(`${JSON.stringify(e)}: ${f}`)
      p = next
    } catch (x) { if (x instanceof EditError) { refused++; const t = x.message.replace(/\d+/g, '#'); reasons.set(t, (reasons.get(t) ?? 0) + 1) } else say(`${JSON.stringify(e)}: ${(x as Error).stack?.split('\n').slice(0, 3).join(' ')}`) }
  }
}
console.log(`${count} черновиков, ${made} правок принято, ${refused} отклонено, ошибок ${bad}`)
for (const [t, n] of [...reasons].sort((a, b) => b[1] - a[1])) console.log(`  ${n} × ${t}`)
process.exitCode = bad ? 1 : 0
