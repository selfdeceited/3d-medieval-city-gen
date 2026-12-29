import { dist, dot, scale, sub, unit, type Pt } from '../core/geom.ts'
import { UNIT, type Item, type Kings } from './read.ts'

/** Length of one drawn piece of rope with flags, units. */
const PIECE = 0.8
/** Ends of two pieces of one garland are this near, metres, and their directions differ by no more than this cosine. */
const NEAR = 2.4, STRAIGHT = 0.75

interface Bit { at: Pt; d: Pt; half: number }
/** Ropes with flags: the author lays short pieces one after another across a street, and together they are one line. */
export function garlandsOf({ items }: Kings): [Pt, Pt][] {
  const bits = items.filter(o => /^flag_rope_/.test(o.kind)).map((o: Item): Bit => { const a = (o.turn * Math.PI) / 180; return { at: o.at, d: [Math.cos(a), Math.sin(a)], half: (PIECE * UNIT * o.long) / 2 } })
  const left = new Set(bits), out: [Pt, Pt][] = [], ends = (b: Bit): Pt[] => [-1, 1].map(s => [b.at[0] + b.d[0] * b.half * s, b.at[1] + b.d[1] * b.half * s])
  const joined = (a: Bit, b: Bit) => { const way = sub(b.at, a.at), l = Math.hypot(...way); return Math.abs(dot(a.d, b.d)) > STRAIGHT && l > 0.3 && Math.abs(dot(scale(way, 1 / l), a.d)) > STRAIGHT && ends(a).some(p => ends(b).some(q => dist(p, q) < NEAR)) }
  for (const first of bits) {
    if (!left.delete(first)) continue
    const chain = [first]
    for (let i = 0; i < chain.length; i++) for (const b of [...left]) if (joined(chain[i]!, b)) { chain.push(b); left.delete(b) }
    // The line goes between the two ends that are farthest apart.
    const all = chain.flatMap(ends), d = chain.length > 1 ? unit(chain.map(b => sub(b.at, first.at)).reduce((m, v) => (Math.hypot(...v) > Math.hypot(...m) ? v : m))) : first.d, by = all.map(p => dot(sub(p, first.at), d))
    const a = all[by.indexOf(Math.min(...by))]!, b = all[by.indexOf(Math.max(...by))]!
    if (dist(a, b) > 1) out.push([a, b])
  }
  return out
}
