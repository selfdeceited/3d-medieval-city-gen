import type { City, Gate, WallCircuit } from '../../core/city.ts'
import { add, dist, lerp, outward, scale, sub, unit, type Pt } from '../../core/geom.ts'
import type { Ground } from '../../core/ground.ts'
import { shade, type MeshSink, type Rgb, type V3 } from '../../core/mesh.ts'
import type { StyleOptions } from '../../core/options.ts'
import { Rng } from '../../core/random.ts'
import { buildGate, gatePlan } from './gate.ts'
import { wallColours, type WallColours } from './palette.ts'
import { buildTower, slit } from './tower.ts'

/** What a circuit looks like. MFCG draws every wall as thick as a house, so the 3D wall is slimmer and centred on the same line. */
export interface WallShape { thickness: number; height: number; towerRadius: number; towerHeight: number; gateRadius: number }

export function wallShape(city: City, circuit: WallCircuit, o: StyleOptions): WallShape {
  const strong = circuit.role === 'citadel', height = o.walls.height * (strong ? 1.25 : 1)
  return {
    thickness: circuit.width * (strong ? 0.56 : 0.46), height,
    towerRadius: city.towerRadius * (strong ? 0.86 : 0.7),
    towerHeight: Math.max(o.walls.towerHeight * (strong ? 1.25 : 1), height + 1.5),
    gateRadius: city.towerRadius * (strong ? 0.6 : 0.5),
  }
}

export function buildWalls(city: City, ground: Ground, o: StyleOptions, all: MeshSink): void {
  const sink = o.walls.brick ? all.swap('masonry', 'brick') : all
  const c = wallColours(o), towers = city.circuits.flatMap(k => k.towers.map(at => ({ at, r: wallShape(city, k, o).towerRadius })))
  const gates = city.circuits.flatMap(k => k.gates.map(g => ({ g, r: wallShape(city, k, o).gateRadius })))
  for (const circuit of city.circuits) {
    const shape = wallShape(city, circuit, o)
    for (const span of circuit.spans) {
      // Ends run into the middle of a tower, so no seam shows.
      const end = (p: Pt): { p: Pt; hidden: number } => {
        for (const { g, r } of gates) for (const side of [0, 1] as const) if (dist(g.jambs[side], p) < 0.5) return { p: gateEnd(g, r, side), hidden: r }
        const t = towers.find(q => dist(q.at, p) < 1)
        if (t) return { p, hidden: t.r }
        const z = ground.height(...p) + shape.height
        buildTower(sink, ground, { at: p, radius: shape.thickness * 0.72, top: z, roof: 'open', battlements: false, sides: 10, flare: 0.5, phase: 0, flag: false }, c)
        return { p, hidden: shape.thickness * 0.72 }
      }
      const a = end(span[0]), b = end(span[1])
      curtain(sink, ground, a.p, b.p, a.hidden, b.hidden, shape, o.walls.battlements, c)
    }
    for (const at of circuit.towers) {
      const r = new Rng(o.seed, 31, at[0] * 10, at[1] * 10)
      buildTower(sink, ground, {
        at, radius: shape.towerRadius * r.range(0.94, 1.06), top: ground.height(...at) + shape.towerHeight * r.range(0.95, 1.08), roof: o.walls.towerRoof,
        battlements: o.walls.battlements, sides: 16, flare: 0.9, phase: r.next(), flag: r.chance(circuit.role === 'citadel' ? 0.8 : 0.3),
      }, c)
    }
    for (const g of circuit.gates) buildGate(sink, ground, g, shape, o, c)
  }
}

function gateEnd(g: Gate, r: number, side: 0 | 1): Pt {
  const { frame, flank } = gatePlan(g, r), j = sub(g.jambs[side], g.pos), other = sub(g.jambs[1 - side as 0 | 1], g.pos)
  const left = (p: Pt) => frame.dir[0] * p[1] - frame.dir[1] * p[0]
  return frame.pt(0, left(j) > left(other) ? flank : -flank)
}

const STEP = 8, PIECE = 96

function curtain(sink: MeshSink, ground: Ground, a: Pt, b: Pt, hiddenA: number, hiddenB: number, s: WallShape, battlements: boolean, c: WallColours): void {
  const l = dist(a, b), n = Math.max(1, Math.ceil(l / STEP)), out = outward(a, b), d = unit(sub(b, a)), half = s.thickness / 2
  const place = (t: number, off: number): Pt => [a[0] + (b[0] - a[0]) * t + out[0] * off, a[1] + (b[1] - a[1]) * t + out[1] * off]
  const across = Array.from({ length: n + 1 }, (_, i) => [-half, 0, half + 0.8].map(o => ground.height(...place(i / n, o))))
  const high = across.map(v => Math.max(...v)), low = across.map((_, i) => Math.min(...across.slice(Math.max(0, i - 1), i + 2).flat()) - 0.9)
  const at = (i: number, off: number, z: number): V3 => [...place(i / n, off), z]
  const lip = half + 0.35, inner = lip - 0.55
  for (let i = 0; i < n; i++) {
    const piece = Math.floor((i * l) / n / PIECE), stone = sink.get('masonry', 'base', lerp(a, b, Math.min(1, ((piece + 0.5) * PIECE) / l)))
    // Cross-section from the outer foot over the parapet and walk to the inner foot: [offset, height at node, colour of the face that follows].
    const section = (k: number): [number, number, Rgb][] => {
      const walk = high[k]! + s.height - 1.1, sill = walk + (battlements ? 0.95 : 1.2)
      return [
        [half + 0.75, low[k]!, c.base], [half, high[k]! + 2, c.stone], [half, walk - 0.6, c.trim], [lip, walk - 0.1, c.stone],
        [lip, sill, c.trim], [inner, sill, c.stone], [inner, walk, c.walk], [-half, walk, shade(c.stone, 0.96)], [-half, low[k]!, c.stone],
      ]
    }
    const p = section(i), q = section(i + 1)
    for (let k = 0; k + 1 < p.length; k++) {
      const [o0, z0, colour] = p[k]!, [o1, z1] = p[k + 1]!
      stone.quad(at(i, o0, z0), at(i + 1, o0, q[k]![1]), at(i + 1, o1, q[k + 1]![1]), at(i, o1, z1), colour)
    }
    const trim = sink.get('masonry', 'detail', lerp(a, b, Math.min(1, ((piece + 0.5) * PIECE) / l))), m = (i + 0.5) / n
    if (m * l > hiddenA + 1 && (1 - m) * l > hiddenB + 1) slit(trim, { p: place(m, half), n: out }, (high[i]! + high[i + 1]!) / 2 + s.height * 0.52, c.trim)
  }
  if (battlements) {
    const from = hiddenA + 0.2, room = l - hiddenA - hiddenB - 0.4, count = Math.floor(room / 2.7)
    const level = (x: number) => { const f = Math.min(n - 1e-6, (x / l) * n), i = Math.floor(f); return high[i]! + (high[i + 1]! - high[i]!) * (f - i) + s.height - 0.15 }
    for (let i = 0; i < count; i++) {
      const x = from + ((i + 0.5) * room) / count, x0 = x - 0.78, x1 = x + 0.78, top = level(x) + 0.95
      const stone = sink.get('masonry', 'base', lerp(a, b, Math.min(1, ((Math.floor(x / PIECE) + 0.5) * PIECE) / l)))
      const ring = [place(x0 / l, inner), place(x0 / l, lip), place(x1 / l, lip), place(x1 / l, inner)]
      stone.prism(ring, Math.min(level(x0), level(x1)) - 0.05, top, c.stone)
    }
  }
  if (l - hiddenA - hiddenB > 34) stair(sink, ground, add(a, scale(d, hiddenA + 5)), d, out, half, s.height - 1.1, c)
}

/** Stone steps up to the walk, along the inner face. */
function stair(sink: MeshSink, ground: Ground, a: Pt, d: Pt, out: Pt, half: number, rise: number, c: WallColours): void {
  const steps = Math.round(rise / 0.55), run = 0.75, b = sink.get('masonry', 'detail', a), top = ground.height(...a) + rise
  for (let i = 0; i < steps; i++) {
    const p = add(add(a, scale(d, (i + 0.5) * run)), scale(out, -half - 0.85)), z = top - (i * rise) / steps
    if (z > ground.height(...p) - 0.2) b.box(p, d, run, 1.7, ground.height(...p) - 0.8, z, c.walk)
  }
}
