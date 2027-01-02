import { tr } from '../core/lang.ts'
import { add, dist, lineDistance, type Pt, type Ring } from '../core/geom.ts'
import { isAbbey, sounds } from '../core/halls.ts'
import { Rng } from '../core/random.ts'
import { nearFort, type Anchors } from './anchors.ts'
import { usual, WORKS, type Brief, type HallWish } from './brief.ts'
import { rectOf } from './plazas.ts'
import { shoreGap, type Site } from './site.ts'

/** Monasteries that a town gets by itself: at the places that grew around one, otherwise towards the edge of a big town. Their churches look west when the land lets them, so that the altar is in the east. */
export function pickAbbeys(site: Site, brief: Brief, { market, nuclei, castle, castles, harbours, entries }: Anchors, fort: Ring | null): HallWish[] {
  const n = brief.population
  if (n < WORKS.abbey || brief.churches === false || brief.outline || brief.halls?.some(isAbbey)) return []
  const g = site.grid, r = new Rng(brief.seed, 41), t = Math.max(0, Math.min(1, Math.log10(n / WORKS.abbey))), size = [Math.round(62 + 34 * t), Math.round(54 + 32 * t)] as const, reach = Math.hypot(...size) / 2, home = site.parts[g.near(market)], out: HallWish[] = []
  const lean = r.range(-14, 14), roads = entries.map(e => [e, market])
  const fit = (at: Pt, roots: boolean): number | null => {
    if (dist(at, market) < reach + 55 || out.some(o => dist(o.at, at) < Math.max(2.6 * reach, 0.75 * site.R)) || harbours.some(h => dist(h.at, at) < reach + 60) || nuclei.some(o => o.kind !== 'abbey' && o.kind !== 'market' && dist(o.at, at) < reach + 20)) return null
    if (fort && fort.some(q => dist(q, at) < reach + 45) || castle && dist(castle.at, at) < reach + 60 || nearFort(castles, at, reach + 12)) return null
    if (roots && (site.parts[g.near(at)] !== home || roads.some(l => lineDistance(at, l) < 0.7 * reach))) return null
    for (const side of [180, 270, 0, 90]) {
      const turn = (side + lean + 360) % 360, a = (turn * Math.PI) / 180, door = add(at, [Math.cos(a) * (size[0] / 2 + 12), Math.sin(a) * (size[0] / 2 + 12)]), all = [at, door, ...[0, 0.5].flatMap(k => rectOf(at, turn, [size[0] * (1 - k), size[1] * (1 - k)], 4))], high = all.map(p => g.read(site.height, p))
      if (all.every(p => Math.max(Math.abs(p[0]), Math.abs(p[1])) < g.half - 40 && shoreGap(site, p) > 16 && g.read(site.canal, p) > 16) && Math.max(...high) - Math.min(...high) < 5) return Math.round(turn * 10) / 10
    }
    return null
  }
  const put = (spots: readonly Pt[], name: string, roots: boolean) => { for (const p of spots) { const at: Pt = [Math.round(p[0]), Math.round(p[1])], turn = fit(at, roots); if (turn !== null) { out.push({ at, size, turn, form: 'abbey', name }); return } } }
  const circle = (c: Pt, l: number, k: number, turn = 0): Pt[] => Array.from({ length: k }, (_, i) => { const a = turn + (2 * Math.PI * i) / k; return [c[0] + Math.cos(a) * l, c[1] + Math.sin(a) * l] })
  for (const o of nuclei) if (o.kind === 'abbey' && out.length < 2) { const own = sounds(o.name, 'abbey'); if (own) put([o.at, ...[20, 40, 60, 80].flatMap(l => circle(o.at, l, 10))], o.name === usual('abbey') ? tr('Monastery') : o.name, false) }
  for (const least of [WORKS.quiet, 3 * WORKS.quiet]) if (n >= least && out.length < (least === WORKS.quiet ? 1 : 2)) put([0.5, 0.62, 0.74].flatMap(k => circle(market, k * site.R, 14, r.range(0, 0.4))).map(p => ({ p, k: r.next() })).sort((a, b) => a.k - b.k).map(o => o.p), out.length ? tr('Abbey') : tr('Monastery'), true)
  return out
}
