import { signedArea, type Pt, type Ring } from '../core/geom.ts'
import { wholeIsles } from './canals.ts'
import { areaOf, common, cut, grow, join, pieces, simplify, type Shape } from './poly.ts'
import { isMinor, SETBACK, type Site } from './site.ts'

/** A border traced beside the water means the water: strips up to this wide are built over. */
const STRIP = 34
/** Half the width of the bites that are filled beside such a strip. */
const BITE = 50

/** The land of a town whose border the brief gives. */
export function drawnTown(site: Site, outline: readonly (readonly Pt[])[]): Shape {
  const { firm, streams } = site, edge = site.grid.half - 3 * site.grid.cell, frame: Ring = [[-edge, -edge], [edge, -edge], [edge, edge], [-edge, edge]]
  const drawn = common(join(...outline.map(r => [signedArea(r) > 0 ? [...r] : [...r].reverse()])), [frame])
  if (!drawn.length) return []
  const both = join(drawn, site.water), closed = grow(grow(both, STRIP / 2 + SETBACK / 2), -STRIP / 2 - SETBACK / 2)
  // Only strips that touch the town, and only on dry land.
  const beside = grow(drawn, 1.5), strips = pieces(cut(common(closed, firm), join(drawn, site.banks))).filter(s => areaOf(common(s, beside)) > 0.5)
  let shape = common(grow(grow(join(drawn, ...strips), 0.6), -0.6), firm)
  // Where a strip begins or ends the border would jump: a narrow bite beside it is filled, a step becomes a slope.
  if (strips.length) {
    const near = grow(strips.flat(), 1.5), bites = pieces(cut(common(grow(grow(shape, BITE), -BITE), firm), shape)).filter(s => areaOf(common(s, near)) > 0.5)
    if (bites.length) shape = common(grow(grow(join(shape, ...bites), 0.6), -0.6), firm)
  }
  if (site.canals.length) shape = wholeIsles(site, shape, () => false, true)
  // A river belongs to the town only where it has the town on both sides.
  if (streams.length) {
    const banks = cut(shape, streams), half = Math.max(...site.rivers.filter(o => !o.canal && !isMinor(o)).map(o => o.width)) / 2 + SETBACK + 2
    shape = join(banks, common(common(grow(grow(banks, half), -half), streams), shape))
  }
  const all = pieces(shape), sum = all.reduce((s, p) => s + areaOf(p), 0)
  return all.filter(p => areaOf(p) > Math.max(400, 0.004 * sum)).map(p => p[0]!)
}

/** The border of a town as few points that can be dragged. */
export function borderOf(town: Shape): Pt[][] {
  return town.filter(r => signedArea(r) > 0).sort((a, b) => signedArea(b) - signedArea(a)).slice(0, 6).map(r => {
    let by = 4, s = simplify(r, by, true)
    while (s.length > 48) s = simplify(r, by *= 1.35, true)
    return s.map((p): Pt => [Math.round(p[0]), Math.round(p[1])])
  })
}
