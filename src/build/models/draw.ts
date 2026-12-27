import { measure, mirrored, posesOf, put, SKINS, spin, type Model, type Part, type Pose, type Skin } from '../../core/models.ts'
import type { Pt } from '../../core/geom.ts'
import { GLASS_LIT, MeshBuffer, rgb, shade, type MaterialId, type MeshArrays, type Rgb, type V3 } from '../../core/mesh.ts'
import { disc, frustum, vault } from '../environment/frame.ts'
import { CLOTH, GLOW, Kit, PLAIN } from '../things/kit.ts'

/** `kit` is the material of ordinary things: wood grain, bare colour, cloth and lamps, told apart by texture coordinates; see things/kit.ts. */
export type Stuff = MaterialId | 'kit'
export interface Drawn {
  meshes: { stuff: Stuff; arrays: MeshArrays }[]
  triangles: number
  /** Half depth, half length and height; the middle of the foot is at 0, 0. */
  half: readonly [number, number]
  high: number
  /** Lamps that light the ground: place and strength. */
  lights: { at: V3; power: number }[]
}

const STUFF: Record<Skin, Stuff> = { wood: 'kit', plain: 'kit', cloth: 'kit', lamp: 'kit', planks: 'planks', logs: 'logs', plaster: 'plaster', stone: 'masonry', brick: 'brick', tile: 'tile', slate: 'slate', shingle: 'shingle', thatch: 'thatch', turf: 'turf', metal: 'metal', glass: 'glass', glow: 'glow' }
const USUAL: Record<Part['shape'], Skin> = { box: 'wood', tube: 'wood', ball: 'stone', dome: 'slate', roof: 'tile', beam: 'wood', slab: 'stone', wheel: 'wood', cloth: 'cloth', door: 'wood', window: 'wood', battlements: 'stone', steps: 'stone', barrel: 'wood', crate: 'wood', sack: 'plain', basket: 'wood' }
/** The foot of a building goes this deep, so that no gap opens on a slope. */
const DEEP = 2.6
const O: Pt = [0, 0], MOST_LIGHTS = 6

/** Pieces of one part in its own axes, by what they are made of. */
class Pieces {
  readonly all = new Map<Skin, MeshBuffer>()
  readonly made: MeshArrays[] = []
  of(s: Skin): MeshBuffer { let b = this.all.get(s); if (!b) this.all.set(s, (b = new MeshBuffer())); return b }
}

/** A plate with some thickness below it: a slope of a roof. */
function slope(top: MeshBuffer, below: MeshBuffer, pts: readonly V3[], c: Rgb, under: Rgb): void {
  const T = 0.12, low = pts.map(([x, y, z]): V3 => [x, y, z - T])
  top.polygon(pts, c)
  below.polygon(low.slice().reverse(), under)
  pts.forEach((p, i) => { const k = (i + 1) % pts.length; below.polygon([low[i]!, low[k]!, pts[k]!, p], shade(under, 1.15)) })
}

function roof(p: Extract<Part, { shape: 'roof' }>, out: Pieces, s: Skin, c: Rgb): void {
  const along = p.ridge === 'x', [deep, long] = along ? [p.size[1], p.size[0]] : [p.size[0], p.size[1]], h = p.size[2], o = p.over ?? 0.3, x = deep / 2, y = long / 2, form = p.form ?? 'gable'
  // A ridge along x is the same roof turned by a quarter.
  const at = (a: number, b: number, z: number): V3 => (along ? [-b, a, z] : [a, b, z]), wood = rgb('#5a4330'), top = out.of(s), below = out.of('wood')
  const gable = (pts: V3[]) => out.of(p.gable?.skin ?? 'plaster').polygon(pts, rgb(p.gable?.colour ?? SKINS[p.gable?.skin ?? 'plaster']))
  if (form === 'shed') {
    const k = h / deep, z = (a: number) => (x - a) * k + 0.12
    slope(top, below, [at(x + o, -y - o, z(x + o)), at(x + o, y + o, z(x + o)), at(-x - o, y + o, z(-x - o)), at(-x - o, -y - o, z(-x - o))], c, wood)
    gable([at(-x, y, 0), at(-x, y, h), at(x, y, 0)]); gable([at(-x, -y, 0), at(x, -y, 0), at(-x, -y, h)]); gable([at(-x, -y, 0), at(-x, -y, h), at(-x, y, h), at(-x, y, 0)])
    return
  }
  const k = h / x, z = -o * k + 0.12, peak = h + 0.12
  if (form === 'hip') {
    // Where the plan is deeper than long the ridge would run the other way; a square one ends in a point.
    const r = Math.max(0, y - x), ky = r > 0 ? 1 : y / x
    for (const q of [1, -1]) {
      slope(top, below, r > 0.05 ? [at(q * (x + o), -q * (y + o), z), at(q * (x + o), q * (y + o), z), at(0, q * r, peak), at(0, -q * r, peak)] : [at(q * (x + o), -q * (y + o * ky), z), at(q * (x + o), q * (y + o * ky), z), at(0, 0, peak)], c, wood)
      slope(top, below, r > 0.05 ? [at(q * (x + o), q * (y + o), z), at(-q * (x + o), q * (y + o), z), at(0, q * r, peak)] : [at(q * (x + o), q * (y + o * ky), z), at(-q * (x + o), q * (y + o * ky), z), at(0, 0, peak)], shade(c, 0.95), wood)
    }
    return
  }
  for (const q of [1, -1]) {
    slope(top, below, [at(q * (x + o), -q * (y + o), z), at(q * (x + o), q * (y + o), z), at(0, q * (y + o), peak), at(0, -q * (y + o), peak)], c, wood)
    gable(q > 0 ? [at(x, y, 0), at(-x, y, 0), at(0, y, h)] : [at(-x, -y, 0), at(x, -y, 0), at(0, -y, h)])
  }
}

/** Outline of an opening, seen from the front, from its right foot over the top to its left foot. */
function opening(w: number, h: number, form: 'flat' | 'arch' | 'round', grow = 0): Pt[] {
  const r = w / 2 + grow
  if (form === 'round') return Array.from({ length: 16 }, (_, i): Pt => { const a = (i / 16) * Math.PI * 2 - Math.PI / 2; return [Math.cos(a) * r, h / 2 + Math.sin(a) * (h / 2 + grow)] })
  if (form === 'flat') return [[r, 0], [r, h + grow], [-r, h + grow], [-r, 0]]
  const spring = Math.max(0.05, h - w / 2), n = 8
  return [[r, 0], ...Array.from({ length: n + 1 }, (_, i): Pt => { const a = (i / n) * Math.PI; return [Math.cos(a) * r, spring + Math.sin(a) * (h - spring + grow)] }), [-r, 0]]
}
/** A door or a window: a frame with the leaf or the pane set back in it. */
function hole(p: Extract<Part, { shape: 'door' | 'window' }>, out: Pieces, s: Skin, c: Rgb): void {
  const [w, h] = p.size, form = p.form ?? 'flat', rim = Math.min(0.12, w * 0.12), inner = opening(w, h, form), outer = opening(w, h, form, rim), door = p.shape === 'door', frame = door ? shade(c, 0.72) : c, b = out.of(s), F = 0.1, B = -0.12, L = 0.02
  const on = (q: Pt, x: number): V3 => [x, q[0], q[1]], last = inner.length - 1
  inner.forEach((q, i) => {
    // The foot has no frame; a round window has it all around.
    if (i === last && form !== 'round') return
    const k = (i + 1) % inner.length, r = inner[k]!, a = outer[i]!, e = outer[k]!
    b.polygon([on(a, F), on(e, F), on(r, F), on(q, F)], frame)
    b.polygon([on(e, F), on(a, F), on(a, B), on(e, B)], frame)
    b.polygon([on(q, F), on(r, F), on(r, L), on(q, L)], shade(frame, 0.8))
  })
  if (door) {
    b.polygon(inner.map(q => on(q, L)), c)
    for (const z of [0.18, 0.72]) box(out.of('metal'), L, L + 0.02, -w / 2 + 0.03, w / 2 * 0.55, h * z, h * z + 0.06, [62, 58, 54])
    box(out.of('metal'), L, L + 0.05, w / 2 - 0.2, w / 2 - 0.12, h * 0.44, h * 0.44 + 0.1, [62, 58, 54])
    return
  }
  out.of('glass').polygon(inner.map(q => on(q, L)), p.skin === 'glass' ? c : GLASS_LIT)
  const bar = 0.045, top = form === 'arch' ? h - 0.03 : h
  if (w > 0.35) box(b, L, L + 0.04, -bar / 2, bar / 2, 0, top, frame)
  for (let n = Math.max(1, Math.round(h / 0.75)), i = 1; i < n; i++) box(b, L, L + 0.04, -w / 2, w / 2, (h * i) / n - bar / 2, (h * i) / n + bar / 2, frame)
  if (form !== 'round') box(b, B, F + 0.08, -w / 2 - rim - 0.05, w / 2 + rim + 0.05, -0.1, 0, shade(frame, 0.9))
}
function box(b: MeshBuffer, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, c: Rgb): void { b.prism([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], z0, z1, c, { top: true, bottom: true }) }

function ball(b: MeshBuffer, r: number, h: number, c: Rgb): void {
  const n = 14, m = 8, first = b.vertexCount, k = h / 2
  for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) {
    const u = (i / n) * Math.PI * 2, v = (j / m) * Math.PI - Math.PI / 2, x = Math.cos(u) * Math.cos(v), y = Math.sin(u) * Math.cos(v), z = Math.sin(v), l = Math.hypot(x / r, y / r, z / k)
    b.vertex([x * r, y * r, k + z * k], [x / r / l, y / r / l, z / k / l], u * r, v * k, c)
  }
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const q = first + j * (n + 1) + i, w = q + n + 1; if (j) b.triangle(q, q + 1, w + 1); if (j < m - 1) b.triangle(q, w + 1, w) }
}

/** One part in its own axes. `down` metres of foot go under it. */
function shape(p: Part, down: number): Pieces {
  const out = new Pieces(), s = p.skin ?? USUAL[p.shape], c = rgb(p.colour ?? SKINS[s]), kit = (draw: (k: Kit) => void) => { const k = new Kit(); draw(k); out.made.push(k.finish()) }
  switch (p.shape) {
    case 'box': {
      const b = out.of(s), [x, y, h] = [p.size[0] / 2, p.size[1] / 2, p.size[2]], t = p.taper ?? 1, z = -down
      if (t === 1) box(b, -x, x, -y, y, z, h, c)
      else {
        const foot: V3[] = [[-x, -y, z], [x, -y, z], [x, y, z], [-x, y, z]], top = foot.map(([a, e]): V3 => [a * t, e * t, h])
        foot.forEach((q, i) => { const k = (i + 1) % 4; b.polygon(t < 0.01 ? [q, foot[k]!, [0, 0, h]] : [q, foot[k]!, top[k]!, top[i]!], c) })
        if (t >= 0.01) b.polygon(top, c)
        b.polygon(foot.slice().reverse(), c)
      }
      break
    }
    case 'tube': { const b = out.of(s), n = p.sides ?? (p.radius > 1.6 ? 18 : p.radius > 0.3 ? 12 : 8), top = p.top ?? p.radius, turn = n <= 8 ? Math.PI / n : 0; if (down) frustum(b, O, p.radius, -down, p.radius, 0, n, c, turn); frustum(b, O, p.radius, 0, top, p.high, n, c, turn); if (top > 0.01) disc(b, O, top, p.high, n, c, turn); disc(b, O, p.radius, -down, n, c, turn, 0, true); break }
    case 'ball': ball(out.of(s), p.radius, p.high ?? p.radius * 2, c); break
    case 'dome': { const b = out.of(s); vault(b, O, p.radius, 0, p.form ?? 'half', c, p.radius > 2 ? 20 : 14); disc(b, O, p.radius * (p.form === 'onion' ? 0.9 : 1), 0, 14, shade(c, 0.6), 0, 0, true); break }
    case 'roof': roof(p, out, s, c); break
    case 'beam': {
      const a = p.at ?? [0, 0, 0], to: V3 = [p.to[0] - a[0], p.to[1] - a[1], p.to[2] - a[2]], thin = p.thin ?? p.thick
      if (p.round || thin !== p.thick) { const k = new Kit(); k.bar([0, 0, 0], to, p.thick / 2, thin / 2, c, p.round ? 8 : 4); append(out.of(s), k.finish()) } else out.of(s).beam([0, 0, 0], to, p.thick, p.thick, c)
      break
    }
    case 'slab': { const ring = p.outline.slice() as Pt[]; if (ring.reduce((t, q, i) => { const r = ring[(i + 1) % ring.length]!; return t + q[0] * r[1] - r[0] * q[1] }, 0) < 0) ring.reverse(); out.of(s).prism(ring, -down, p.high, c, { top: true, bottom: true }); break }
    case 'wheel': kit(k => k.wheel(0, 0, p.radius, p.radius, (p.width ?? 0.1) / 1.1, c)); break
    case 'cloth': { const b = out.of(s); b.polygon(p.points, c); b.polygon(p.points.slice().reverse(), shade(c, 0.9)); break }
    case 'door': case 'window': hole(p, out, s, c); break
    case 'battlements': {
      const b = out.of(s), h = p.high ?? 0.8, thick = 0.35, wide = 0.55
      if (p.radius) { const n = Math.max(4, Math.round((p.radius * 6.283) / 1.05)); for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, d: Pt = [Math.cos(a), Math.sin(a)]; b.box([d[0] * (p.radius - thick / 2), d[1] * (p.radius - thick / 2)], d, thick, wide, 0, h, c) } } else {
        const [x, y] = [p.size![0] / 2, p.size![1] / 2]
        /** Merlons along one pair of sides, half as long as `l`, at `far` from the middle. */
        const pair = (l: number, far: number, side: boolean) => { const n = Math.max(1, Math.round((l * 2 - wide) / 1.05)); for (const q of [1, -1]) for (let i = 0; i <= n; i++) { const t = -l + wide / 2 + ((l * 2 - wide) * i) / n, o = q * (far - thick / 2); b.box(side ? [t, o] : [o, t], [1, 0], side ? wide : thick, side ? thick : wide, 0, h, c) } }
        pair(y, x, false); pair(x, y, true)
      }
      break
    }
    case 'steps': { const [d, l, h] = p.size, n = Math.max(1, Math.round(h / 0.19)); for (let i = 0; i < n; i++) box(out.of(s), -d / 2, d / 2 - (d * i) / n, -l / 2, l / 2, i ? (h * i) / n : -down, (h * (i + 1)) / n, c); break }
    case 'barrel': kit(k => k.barrel(0, 0, 0, p.scale ?? 1)); break
    case 'crate': kit(k => k.crate(0, 0, 0, 0.7 * (p.scale ?? 1), undefined, 0, p.colour ? c : undefined)); break
    case 'sack': kit(k => k.sack(0, 0, 0, p.scale ?? 1, p.colour ? c : undefined)); break
    case 'basket': { const k0 = p.scale ?? 1; kit(k => k.basket(0, 0, 0.3 * k0, 0.36 * k0, p.colour ? c : null)); break }
  }
  return out
}

function append(b: MeshBuffer, m: MeshArrays, o?: Pose, uv?: (u: number, v: number, z: number) => readonly [number, number]): void {
  const first = b.vertexCount, n = m.positions.length / 3, at = (a: ArrayLike<number>, i: number): V3 => [a[i * 3]!, a[i * 3 + 1]!, a[i * 3 + 2]!]
  for (let i = 0; i < n; i++) {
    const q = at(m.positions, i), e = at(m.normals, i), p = o ? put(o, q) : q, r = o ? spin(o, e) : e, u = m.uvs[i * 2]!, v = m.uvs[i * 2 + 1]!, [s, t] = uv ? uv(u, v, p[2]) : [u, v]
    b.vertex(p, [r[0] / 127, r[1] / 127, r[2] / 127], s, t, at(m.colours, i))
  }
  const flip = o && mirrored(o)
  for (let i = 0; i < m.indices.length; i += 3) b.triangle(first + m.indices[i]!, first + m.indices[i + (flip ? 2 : 1)]!, first + m.indices[i + (flip ? 1 : 2)]!)
}

const known = new WeakMap<Model, Drawn>()
/** The finished shape of a model. The same model is worked out once. */
export function drawModel(m: Model): Drawn {
  const before = known.get(m)
  if (before) return before
  const { middle: [x, y], half, high } = measure(m), buffers = new Map<Stuff, MeshBuffer>(), into = (s: Stuff) => { let b = buffers.get(s); if (!b) buffers.set(s, (b = new MeshBuffer())); return b }, lights: Drawn['lights'] = []
  for (const p of m.parts) {
    const s = p.skin ?? USUAL[p.shape], poses = posesOf(p).map(([a, b, c, d]): Pose => [a, b, c, [d[0] - x, d[1] - y, d[2]]])
    const rooted = m.sort === 'building' && !m.floats && !p.tilt && !p.roll && ['box', 'tube', 'slab', 'steps'].includes(p.shape), both = new Map<boolean, Pieces>()
    for (const o of poses) {
      const deep = rooted && o[3][2] <= 0.06 && o[2][2] > 0.99
      let one = both.get(deep)
      if (!one) both.set(deep, (one = shape(p, deep ? DEEP : 0)))
      for (const [skin, b] of one.all) {
        const mesh = b.finish(), top = skin === 'cloth' && p.shape === 'cloth' && p.hangs ? Math.max(...p.points.map(q => put(o, q)[2])) : null
        append(into(STUFF[skin]), mesh, o, skin === 'lamp' ? () => [GLOW, GLOW] : top !== null ? (_, __, z) => [CLOTH, top - z] : skin === 'plain' || skin === 'cloth' ? () => [PLAIN, PLAIN] : skin === 'glow' ? () => [0, 0] : undefined)
      }
      for (const mesh of one.made) append(into('kit'), mesh, o)
      if (s === 'lamp' && lights.length < MOST_LIGHTS) lights.push({ at: [o[3][0], o[3][1], Math.max(0.3, o[3][2])], power: 0.9 })
    }
  }
  const meshes = [...buffers].filter(([, b]) => b.indexCount).map(([stuff, b]) => ({ stuff, arrays: b.finish() })), done: Drawn = { meshes, triangles: meshes.reduce((n, a) => n + a.arrays.indices.length / 3, 0), half, high, lights }
  known.set(m, done)
  return done
}
