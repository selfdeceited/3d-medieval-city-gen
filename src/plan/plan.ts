import type { Pt, Ring } from '../core/geom.ts'
import { chooseAnchors, type Anchors, type Issue, type Nucleus } from './anchors.ts'
import type { Brief } from './brief.ts'
import { makeDistricts, type District } from './districts.ts'
import { areaOf, cut, lengthOf, type Shape } from './poly.ts'
import { findBridges, layRoads, type Bridge, type Ferry, type Road } from './roads.ts'
import { makeSite, type Site } from './site.ts'
import { buildTown, type Gate, type Wall } from './town.ts'

export interface Harbour { at: Pt; out: Pt; piers: (readonly [Pt, Pt])[] }

/** A town in metres, x east and y north. The middle of the map is 0, 0. */
export interface Plan {
  brief: Brief
  site: Site
  roads: Road[]
  bridges: Bridge[]
  ferries: Ferry[]
  /** Places the town grew from; the first one is the main market. */
  nuclei: Nucleus[]
  market: Ring
  castle: Ring | null
  harbour: Harbour | null
  /** Outline of the town at every stage of growth; the last one is today. */
  stages: Shape[]
  walls: Wall[]
  towers: Pt[]
  gates: Gate[]
  rings: Pt[][]
  remains: Pt[][]
  districts: District[]
  issues: Issue[]
  facts: { population: number; hectares: number; wall: number; gates: number; districts: number }
}

export function buildPlan(brief: Brief): Plan {
  const site = makeSite(brief), anchors = chooseAnchors(site, brief), { roads, ferries } = layRoads(site, anchors)
  const town = buildTown(site, anchors, roads, brief), districts = makeDistricts(site, town, roads, anchors, brief.seed)
  const now = town.stages.at(-1) ?? [], land = cut(now, site.banks)
  const quays = piers(site, anchors), harbour = anchors.harbour && quays.length ? { ...anchors.harbour, piers: quays } : null
  if (anchors.harbour && !harbour) anchors.issues.push({ what: 'harbour', reason: 'берег слишком извилист для причалов.', hard: brief.pins.some(p => p.what === 'harbour' && p.strength === 'must') })
  const { stages, castle, market, walls, towers, gates, rings, remains } = town
  return {
    brief, site, roads, bridges: findBridges(site, roads), ferries, nuclei: anchors.nuclei, market, castle, harbour, stages, walls, towers, gates, rings, remains, districts, issues: anchors.issues,
    facts: { population: brief.population, hectares: (areaOf(land) + town.suburbs.reduce((s, o) => s + areaOf(o), 0)) / 1e4, wall: walls.reduce((s, w) => s + lengthOf(w.line), 0), gates: gates.length, districts: districts.length },
  }
}

/** Landing stages across the water, more of them in a bigger town. */
function piers(site: Site, { harbour, market }: Anchors): (readonly [Pt, Pt])[] {
  if (!harbour) return []
  const { at, out } = harbour, side: Pt = [-out[1], out[0]], n = Math.max(1, Math.min(5, Math.round(site.R / 130))), atRiver = site.grid.read(site.sea, at) > 30, long = atRiver ? Math.min(16, Math.max(...site.rivers.map(r => r.width)) * 0.3) : Math.min(70, 26 + site.R * 0.07), found: (readonly [Pt, Pt])[] = []
  const wet = (p: Pt) => site.grid.read(site.height, p) < 0
  for (let i = 0; i < n; i++) {
    const s = (i - (n - 1) / 2) * 34, base: Pt = [at[0] + side[0] * s, at[1] + side[1] * s]
    // The shore is not straight: look for its edge in front of the quay.
    let t = -40
    while (t < 60 && !wet([base[0] + out[0] * t, base[1] + out[1] * t])) t += 2
    const a: Pt = [base[0] + out[0] * (t - 5), base[1] + out[1] * (t - 5)], b: Pt = [base[0] + out[0] * (t + long), base[1] + out[1] * (t + long)]
    if (t < 60 && t > -40 && wet(b) && Math.hypot(a[0] - market[0], a[1] - market[1]) > 30) found.push([a, b])
  }
  return found
}
