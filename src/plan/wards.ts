import { dist, type Pt } from '../core/geom.ts'
import { Rng } from '../core/random.ts'
import type { Ward } from '../core/wards.ts'
import { districtAt, heartOf, type District } from './districts.ts'
import type { Plan } from './plan.ts'
import { areaOf, common, edgeDistance, grow } from './poly.ts'

/** How a district of this kind is built up: shares of the usual density and size of houses. */
export const BUILT: Record<Ward, { density: number; houses: number }> = { plain: { density: 1, houses: 1 }, merchant: { density: 1.12, houses: 1.04 }, craft: { density: 1.03, houses: 0.98 }, rich: { density: 0.86, houses: 1.32 }, poor: { density: 0.96, houses: 0.84 }, port: { density: 1.05, houses: 1.1 } }

const near = (d: number, wide: number) => Math.exp(-((d / wide) ** 2)), clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v))

type Skeleton = Pick<Plan, 'site' | 'brief' | 'districts' | 'market' | 'castle' | 'gates' | 'harbours' | 'nuclei' | 'stages'>

/**
 * Tells who lives in every district by its place alone, so that a change at one end of the town leaves the other as it was:
 * merchants at the market, nobles at the castle and higher up, crafts at the water and the gates, the poor on the edge, on low and on steep land.
 */
export function wardsOf({ site, brief, districts, market, castle, gates, harbours, nuclei, stages }: Skeleton): Map<District, Ward> {
  const { grid: g, height, R } = site, own = ownWards(districts, brief.areas), out = new Map<District, Ward>()
  const at = (p: Pt) => g.read(height, p), around = grow([market], 14), side = districts.map(d => (d.kind === 'suburb' ? 0 : areaOf(common(d.shape, around)))), first = side.indexOf(Math.max(...side)), level = at(heartOf([market]))
  districts.forEach((d, i) => {
    const c = heartOf(d.shape), r = new Rng(brief.seed, 26, Math.round(c[0]), Math.round(c[1])), odd = () => r.range(-0.24, 0.24), suburb = d.kind === 'suburb'
    // In a small town everything is close, so distances count in parts of its radius.
    const far = (m: number) => m / R, trade = far(edgeDistance(c, [market])), lord = castle ? far(edgeDistance(c, [castle])) : 9, second = Math.min(9, ...nuclei.slice(1).filter(n => n.kind === 'market' || n.kind === 'colony').map(n => far(dist(n.at, c))))
    const wet = Math.min(g.read(site.bank, c), site.land.sea === 'none' ? 1e5 : g.read(site.sea, c)), water = near(Math.max(0, wet) / 110, 1), gate = near(Math.min(9, ...gates.map(o => far(dist(o.at, c)))), 0.3), rise = clamp((at(c) - level) / 25, -1, 1)
    const slope = Math.hypot(at([c[0] + 20, c[1]]) - at([c[0] - 20, c[1]]), at([c[0], c[1] + 20]) - at([c[0], c[1] - 20])) / 40, age = (stages.length - 1 - Math.min(d.stage, stages.length - 1)) / 2
    const port = harbours.some(h => edgeDistance(h.at, d.shape) < 60)
    const score: Record<Ward, number> = {
      plain: 0.6,
      merchant: 1.05 * near(trade, 0.34) + 0.7 * near(second, 0.25) - (suburb ? 0.5 : 0) + odd(),
      // Without a castle the first families live a little way from the market.
      rich: (castle ? 0.85 * near(lord, 0.45) : 0.5 * near(trade - 0.4, 0.3)) + 0.5 * near(trade, 0.6) + 0.35 * rise + 0.15 * age - 0.3 * water - (suburb ? 0.9 : 0) + odd(),
      craft: 0.52 + 0.42 * water + 0.3 * gate - 0.35 * near(trade, 0.25) - 0.2 * near(lord, 0.4) + odd(),
      poor: 0.7 * clamp((trade - 0.35) / 0.75) + (suburb ? 0.3 : 0) - 0.25 * rise + 1.2 * Math.max(0, slope - 0.12) - 0.15 * age - 0.4 * near(lord, 0.35) + odd(),
      port: port ? 1.6 : 0,
    }
    const best = (Object.keys(score) as Ward[]).reduce((a, b) => (score[b] > score[a] ? b : a))
    out.set(d, own.get(d) ?? (d.own === 'village' ? 'plain' : i === first && side[i]! > 0 ? 'merchant' : best))
  })
  return out
}

/** Districts whose kind the brief decides. */
export function ownWards(districts: readonly District[], areas: Plan['brief']['areas'] = []): Map<District, Ward> {
  const out = new Map<District, Ward>()
  for (const a of areas) { const d = a.ward && districtAt(districts, a.at); if (d) out.set(d, a.ward!) }
  return out
}
