import { dot, scale, signedArea, sub, unit, type Pt, type Ring } from '../../core/geom.ts'
import { circle, GLASS_DARK, mix, shade, type Rgb, type V3 } from '../../core/mesh.ts'
import type { TemplePlan } from '../../core/options.ts'
import { disc, frustum, sweep, vault, type Vault } from '../environment/frame.ts'
import { block, facade, panel, plan as spot, plate, point, type Facade } from './brush.ts'
import { bays, entrance, frontEdge, type Site } from './landmarks.ts'
import { archOutline, drawArchWindow, drawPortal } from './openings.ts'
import { mainAxis, Plan, type Slot } from './plan.ts'
import { roofHeight } from './roof.ts'
import { cross3, free, reach, tier } from './timberTemples.ts'

const GOLD: Rgb = [222, 178, 74], GREEN: Rgb = [62, 122, 92], BLUE: Rgb = [56, 88, 150], SILVER: Rgb = [156, 160, 160], PATINA: Rgb = [104, 124, 114], DARK: Rgb = [52, 46, 42]
/** Colours of the great dome and of those around it. */
const DOMES: readonly (readonly [Rgb, Rgb])[] = [[GOLD, GOLD], [GOLD, BLUE], [GOLD, GREEN], [SILVER, SILVER], [GREEN, GREEN], [BLUE, BLUE]]
/** Pilasters and arches stand out so far. */
const OUT = 0.2
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x))

/** Points of a half circle over a wall, from its right foot to the left one. */
const arc = (f: Facade, x: number, z: number, r: number, off: number, n: number, past = 0): V3[] => Array.from({ length: n + 1 }, (_, i) => point(f, clamp(x + Math.cos((i / n) * Math.PI) * r, -past, f.len + past), z + Math.sin((i / n) * Math.PI) * r, off))

/** White walls that end in a row of round gables, each with a vault of its own behind it. Returns the height of the crown. */
function vaulted(site: Site, ring: Ring, z0: number, spring: number, count: (edge: number) => number, skirt = z0): number {
  const { brush, s } = site, m = brush.base('masonry'), cover = brush.base('plaster'), light = shade(s.stone, 1.05), tin = mix(PATINA, s.roof, 0.25), lens = ring.map((_, i) => facade(ring, i).len), n = Math.max(...lens) > 5 ? 10 : 6, thick = Math.min(0.16, Math.min(...lens) * 0.03)
  const wide = Math.max(...ring.map((_, i) => lens[i]! / count(i))), deep = Math.min(wide * 0.95, Math.min(...lens) * 0.36), crown = spring + wide / 2 + thick
  ring.forEach((_, i) => {
    const f = facade(ring, i), k = count(i), w = f.len / k, r = w / 2, pier = clamp(w * 0.16, 0.18, 0.95), out = Math.min(OUT, w * 0.07)
    panel(m, f, 0, f.len, z0, spring, 0, s.stone)
    for (let j = 0; j <= k; j++) block(m, f, j ? j * w - pier / 2 - (j === k ? pier / 2 : 0) : -out, j === k ? f.len + out : j * w + pier / (j ? 2 : 1), skirt, spring, out, light)
    for (let j = 0; j < k; j++) {
      const x = (j + 0.5) * w, wall = arc(f, x, spring, r, 0, n), rim = r - pier / 2, a = arc(f, x, spring, r + thick, out + 0.12, n, thick), o = arc(f, x, spring, r + thick, 0, n, thick), t = arc(f, x, spring, r + thick, 0, n, -0.03), b = arc(f, x, spring, r + thick, -deep, n, -0.03), c = arc(f, x, spring, r, out + 0.12, n), d = arc(f, x, spring, r, 0, n), e = arc(f, x, spring, r, out, n), g = arc(f, x, spring, rim, out, n), h = arc(f, x, spring, rim, 0, n)
      m.polygon(wall, s.stone)
      for (let q = 0; q < n; q++) {
        // Past the corner goes only the eave: the vault itself would come out of the other wall.
        plate(cover, a[q]!, o[q]!, o[q + 1]!, a[q + 1]!, tin); plate(cover, t[q]!, b[q]!, b[q + 1]!, t[q + 1]!, tin)
        plate(cover, c[q]!, a[q]!, a[q + 1]!, c[q + 1]!, shade(tin, 0.8)); plate(cover, d[q]!, c[q]!, c[q + 1]!, d[q + 1]!, shade(tin, 0.55))
        plate(m, g[q]!, e[q]!, e[q + 1]!, g[q + 1]!, light); plate(m, h[q]!, g[q]!, g[q + 1]!, h[q + 1]!, shade(light, 0.86))
      }
    }
  })
  // The middle rises a little towards the drum.
  const c: Pt = scale(ring.reduce((a, p): Pt => [a[0] + p[0], a[1] + p[1]], [0, 0]), 1 / ring.length), core = ring.map((p, i): Pt => { const a = ring[(i + ring.length - 1) % ring.length]!, b = ring[(i + 1) % ring.length]!, u = unit(sub(a, p)), v = unit(sub(b, p)); return [p[0] + (u[0] + v[0]) * deep, p[1] + (u[1] + v[1]) * deep] })
  core.forEach((p, i) => { const q = core[(i + 1) % core.length]!; cover.wall(p, q, spring, crown, shade(tin, 0.85)); cover.polygon([[p[0], p[1], crown], [q[0], q[1], crown], [c[0], c[1], crown + deep * 0.35]], tin) })
  return crown
}

/** A drum with slits for windows, a carved belt and a dome. Returns the height of its top. */
function head(site: Site, at: Pt, r: number, z0: number, z1: number, shape: Vault, c: Rgb): number {
  const { brush, s } = site, m = brush.base('masonry'), light = shade(s.stone, 1.05), n = 16, lip = r * 1.13, belt = Math.min(0.5, r * 0.24), wall = circle(at, r, n)
  frustum(m, at, r, z0, r, z1, n, s.stone)
  frustum(m, at, r, z1 - belt * 2.2, lip, z1 - belt, n, light); frustum(m, at, lip, z1 - belt, lip, z1, n, light); disc(m, at, lip, z1, n, light)
  const high = z1 - belt * 2.6 - Math.max(z0, z1 - r * 2.3)
  if (s.windows && high > 0.8) for (let i = 0; i < n; i += r > 1.3 ? 2 : 4) {
    const f = facade(wall, i), w = clamp(f.len * 0.5, 0.2, 0.8), z = z1 - belt * 2.6 - high * 0.82
    brush.detail('masonry').polygon(archOutline(f, f.len / 2, z - 0.12, w + 0.24, high * 0.78 + 0.24, 0.04, false, 2), light)
    brush.detail('glass').polygon(archOutline(f, f.len / 2, z, w, high * 0.78, 0.07, false, 2), GLASS_DARK)
  }
  const top = vault(brush.base('metal'), at, r * (shape === 'onion' ? 1.04 : 1.02), z1, shape, c, 18)
  frustum(brush.base('metal'), at, r * 0.09, top - r * 0.2, r * 0.05, top + r * 0.12, 6, GOLD)
  cross3({ ...site, s: { ...s, metal: GOLD } }, at, top + r * 0.05, clamp(r * 1.15, 0.9, 3.4))
  return top
}

/** Half round choir under half a cone; the other half is inside the church. */
function apse(site: Site, at: Pt, out: Pt, r: number, z0: number, z1: number): void {
  const { brush, s } = site, m = brush.base('masonry'), light = shade(s.stone, 1.05), n = 16, turn = Math.atan2(out[1], out[0]) + Math.PI / n, ring = circle(at, r, n, turn), belt = Math.min(0.45, r * 0.14)
  frustum(m, at, r, z0, r, z1, n, s.stone, turn); frustum(m, at, r + 0.05, z1 - belt * 2, r + 0.22, z1 - belt, n, light, turn); frustum(m, at, r + 0.22, z1 - belt, r + 0.22, z1, n, light, turn)
  sweep(brush.base('plaster'), at, r + 0.3, z1, z1 + r * 0.62, n, mix(PATINA, s.roof, 0.25), 0, turn)
  ring.forEach((_, i) => {
    const f = facade(ring, i), face = dot(f.n, out)
    if (face < 0.2) return
    // Thin half columns between the windows.
    block(brush.detail('masonry'), f, -0.07, 0.07, site.floor, z1 - belt * 2, 0.12, light)
    if (s.windows && (face > 0.97 || (r > 2.4 && face > 0.66 && face < 0.75))) drawArchWindow(brush, f, f.len / 2, site.floor + (z1 - site.floor) * 0.4, Math.min(0.6, f.len * 0.4), (z1 - site.floor) * 0.34, s.stone, site.rng, false)
  })
}

/** A belt of little blind arches. */
function arcature(site: Site, f: Facade, x0: number, x1: number, z: number, h: number): void {
  const n = Math.max(1, Math.round((x1 - x0) / (h * 0.55))), w = (x1 - x0) / n, m = site.brush.detail('masonry'), light = shade(site.s.stone, 1.05)
  for (let i = 0; i < n; i++) m.polygon(archOutline(f, x0 + (i + 0.5) * w, z, w * 0.72, h, 0.03, false, 2), shade(site.s.stone, 0.8))
  block(m, f, x0, x1, z + h + 0.06, z + h + 0.24, 0.14, light); block(m, f, x0, x1, z - 0.2, z - 0.04, 0.1, light)
}

/** Openings with bells in a tier of a tower with eight sides, or in a wall. */
function bell(site: Site, f: Facade, x: number, z: number, w: number, h: number): void {
  const { brush, s } = site
  brush.detail('masonry').polygon(archOutline(f, x, z - 0.05, w + 0.3, h + 0.2, 0.05, false, 3), shade(s.stone, 1.08)); brush.detail('planks').polygon(archOutline(f, x, z, w, h, 0.08, false, 3), DARK)
  const at = spot(f, x, 0.1), metal = brush.detail('metal'), r = Math.min(0.42, w * 0.3)
  frustum(metal, at, r, z + h * 0.4, r * 0.55, z + h * 0.4 + r * 1.5, 8, [150, 112, 58])
}

/** Square below, eight sides above, and a tall tent with a small head on it. */
function bellTower(site: Site, ring: Ring, at: Pt, side: number, z0: number, z1: number, turn: number, c: Rgb): void {
  const { brush, s } = site, m = brush.base('masonry'), light = shade(s.stone, 1.05), r = side * 0.52, solid = z1 + side * 0.4, open = solid + side * 0.62, tent = brush.base(s.cover)
  const body = vaulted(site, ring, z0, z1, () => 1, site.low), oct = circle(at, r, 8, turn + Math.PI / 8)
  frustum(m, at, r, z1 - 0.2, r, Math.max(body, open), 8, s.stone, turn + Math.PI / 8)
  for (const z of [solid - 0.3, open - 0.35]) { frustum(m, at, r + 0.2, z, r + 0.2, z + 0.35, 8, light, turn + Math.PI / 8); disc(m, at, r + 0.2, z + 0.35, 8, light, turn + Math.PI / 8); disc(m, at, r + 0.2, z, 8, shade(light, 0.7), turn + Math.PI / 8, 0, true) }
  for (let i = 0; i < 8; i++) { const f = facade(oct, i); bell(site, f, f.len / 2, solid + 0.15, f.len * 0.5, (open - solid) * 0.76) }
  const wide = r * 1.2, peak = open + side * 1.9
  disc(tent, at, wide, open, 8, shade(s.roof, 0.5), turn + Math.PI / 8, 0, true); frustum(tent, at, wide, open, wide * 0.16, peak, 8, s.roof, turn + Math.PI / 8)
  // Small gables with holes for the sound.
  for (let i = 0; i < 8; i += 2) {
    const f = facade(circle(at, wide * 0.8, 8, turn + Math.PI / 8), i), z = open + (peak - open) * 0.16, w = f.len * 0.34, x = f.len / 2, back = -wide * 0.32, h = side * 0.2
    m.polygon([point(f, x - w / 2, z, 0.08), point(f, x + w / 2, z, 0.08), point(f, x + w / 2, z + h, 0.08), point(f, x, z + h * 1.7, 0.08), point(f, x - w / 2, z + h, 0.08)], light)
    m.polygon([point(f, x + w / 2, z, 0.08), point(f, x + w / 2, z, back), point(f, x + w / 2, z + h, back), point(f, x + w / 2, z + h, 0.08)], light); m.polygon([point(f, x - w / 2, z, back), point(f, x - w / 2, z, 0.08), point(f, x - w / 2, z + h, 0.08), point(f, x - w / 2, z + h, back)], light)
    plate(tent, point(f, x + w * 0.6, z + h * 0.9, 0.16), point(f, x + w * 0.6, z + h * 0.9, back), point(f, x, z + h * 1.75, back), point(f, x, z + h * 1.75, 0.16), s.roof); plate(tent, point(f, x, z + h * 1.75, 0.16), point(f, x, z + h * 1.75, back), point(f, x - w * 0.6, z + h * 0.9, back), point(f, x - w * 0.6, z + h * 0.9, 0.16), s.roof)
    brush.detail('planks').polygon(archOutline(f, x, z + 0.05, w * 0.5, h * 1.1, 0.1, false, 2), DARK)
  }
  head(site, at, Math.max(0.42, side * 0.12), peak - side * 0.12, peak + side * 0.22, 'onion', c)
}

/** A wall with openings for the bells, each side under a small roof. */
function bellWall(site: Site, f: Facade, x: number, z: number, wide: number, high: number): void {
  const { brush, s } = site, m = brush.base('masonry'), n = wide > 4.4 ? 3 : 2, thick = 0.8, back: Facade = { a: spot(f, f.len, -thick), d: [-f.d[0], -f.d[1]], n: [-f.n[0], -f.n[1]], len: f.len }, w = wide / n, x0 = x - wide / 2, x1 = x + wide / 2, tall = z + high
  block(m, { ...f, a: spot(f, 0, -thick) }, x0, x1, z - 1.2, tall, thick, s.stone); panel(m, back, f.len - x1, f.len - x0, z - 1.2, tall, 0, s.stone)
  for (let i = 0; i < n; i++) {
    const c = x0 + (i + 0.5) * w, up = tall + w * 0.42, at = (t: number, h: number, o: number): V3 => point(f, t, h, o)
    bell(site, f, c, z + 0.3, w * 0.56, high * 0.86); bell(site, back, f.len - c, z + 0.3, w * 0.56, high * 0.86)
    m.polygon([at(c - w / 2, tall, 0), at(c + w / 2, tall, 0), at(c, up, 0)], s.stone); m.polygon([at(c + w / 2, tall, -thick), at(c - w / 2, tall, -thick), at(c, up, -thick)], s.stone)
    const roof = brush.base(s.cover), o = 0.18, l = w / 2 + 0.06
    plate(roof, at(c + l, tall - 0.02, o), at(c + l, tall - 0.02, -thick - o), at(c, up + 0.12, -thick - o), at(c, up + 0.12, o), s.roof); plate(roof, at(c, up + 0.12, o), at(c, up + 0.12, -thick - o), at(c - l, tall - 0.02, -thick - o), at(c - l, tall - 0.02, o), s.roof)
  }
}

/** The best rectangle inside the outline: as wide as possible and not longer than a church needs. */
function room(p: Plan, longest: number): Slot | null {
  const breadth = p.v[1] - p.v[0], mid = (p.v[0] + p.v[1]) / 2
  let best: Slot | null = null, top = 0
  for (let q = 1; q > 0.4; q -= 0.05) {
    const w = breadth * q - 0.5, slack = (breadth - w) / 2, slot = p.bestBand(w, false, 0.2, mid - slack, mid + slack), l = slot ? slot.u1 - slot.u0 : 0, score = w * Math.min(l, w * longest)
    if (slot && score > top) { top = score; best = slot }
  }
  return best
}

/** White-stone church: a cube with round gables under one or five heads, with a choir in the east and the bells in the west. */
export function whiteTemple(site: Site, grand: boolean, plan: TemplePlan, own: Rgb | null): void {
  const { ring, clear, floor, low, s, brush, rng } = site, k = s.scale, axis = mainAxis(ring), p = new Plan(ring, axis), door = frontEdge(site, axis), ahead = facade(ring, door), along = dot(ahead.n, p.dir)
  const [great, small] = own ? [own, own] : rng.pick(grand ? DOMES.slice(0, 4) : DOMES), shape: Vault = rng.chance(0.78) ? 'onion' : 'pointed'
  const slot = room(p, plan === 'west' ? 2.4 : 1.7) ?? { u0: p.u[0], u1: p.u[1], v0: p.v[0], v1: p.v[1] }, end = Math.abs(along) > 0.6 ? Math.sign(along) : rng.chance(0.5) ? 1 : -1
  const L = slot.u1 - slot.u0, W = slot.v1 - slot.v0, mid = (slot.v0 + slot.v1) / 2, turn = Math.atan2(axis[1], axis[0])
  /** From the west end inwards, and across. */
  const u = (t: number) => (end > 0 ? slot.u1 - t : slot.u0 + t), P = (t: number, v: number): Pt => p.world(u(t), mid + v), box = (a: number, b: number, half: number): Ring => p.rect({ u0: Math.min(u(a), u(b)), u1: Math.max(u(a), u(b)), v0: mid - half, v1: mid + half })
  const west: Pt = scale(p.dir, end), east: Pt = scale(west, -1), edgeOf = (r: Ring, n: Pt) => r.reduce((b, _, i) => (dot(facade(r, i).n, n) > dot(facade(r, b).n, n) ? i : b), 0)

  // First the size of the cube, then the rest of the length.
  const most = grand ? 30 : 17, stair = plan === 'twin' ? 0.13 : 0
  let C = Math.min(W / (1 + stair * 2.3), most, L / 1.2), t = 0
  if (plan === 'west') { const c = Math.min(C, (L - clamp(C * 0.4, 3, 8.5)) / 1.2); if (c > C * 0.62) { C = c; t = clamp(C * 0.4, 3, 8.5) } }
  const choir = C * 0.2, spare = L - choir - C - t, Cl = C + (spare > 0 ? Math.min(spare, C * (t ? 0.12 : 0.34)) : 0), front = L - choir - Cl, porch = front - t, n = C < 4.6 ? 1 : C < 6 ? 2 : 3, across = n, length = Math.max(n, Math.round((Cl / C) * n))
  const h = (grand ? clamp(C * 0.62, 8.5, 16) : clamp(C * 0.78, 5.4, 10.5)) * k, spring = floor + h, used = (C * (Cl + choir) + (porch > 2 ? porch * C * 0.8 : 0) + t * t) / Math.max(1, signedArea(ring)), closed = used < 0.7 || L * W < signedArea(ring) * 0.8
  const lowEave = floor + Math.min(h * 0.42, (grand ? 5 : 3.6) * k)

  // Around it goes a low gallery where the plot is wider or of another shape.
  const around = closed ? tier(site, { ring, z0: floor, eave: lowEave, body: 'masonry', wall: s.stone, spec: { type: 'hip', slope: 0.5, maxRise: grand ? 3.2 : 2.2 }, reach: reach(site, 0.5), free: free(site) }) : null
  if (around) {
    const x = entrance(site, door, grand ? 3 : 2.1, grand ? 4.2 : 3, false)
    ring.forEach((_, i) => { const f = facade(ring, i); if (clear[i]! > 1.6 && f.len > 3) bays(site, f, floor, lowEave, 3.6, { depth: 0, base: low, pointed: false, fill: 0.3, skip: i === door ? q => Math.abs(q - x) < (grand ? 3 : 2.2) : undefined }) })
  }
  const from = (q: Pt) => (around ? lowEave + (roofHeight(around, q)?.z ?? 0) : floor)

  const cube = box(front, front + Cl, C / 2), flank = (i: number) => Math.abs(dot(facade(cube, i).n, p.dir)) < 0.5, crown = vaulted(site, cube, floor, spring, i => (flank(i) ? length : across), around ? floor : low), heart = P(front + Cl / 2, 0)
  // The door is where the outline has it: in the west, or in the middle of a side.
  const sideways = !around && Math.abs(along) <= 0.6, tower = t > 0 ? box(0, t, t / 2) : null, narthex = porch > 2 ? box(t, front + 0.4, C * (t ? 0.36 : 0.42)) : null, face = sideways ? cube : tower ?? narthex ?? cube, gate = edgeOf(face, sideways ? ahead.n : west)
  cube.forEach((_, i) => {
    const f = facade(cube, i), bay = flank(i) ? length : across, w = f.len / bay, is = dot(f.n, east) > 0.9, hidden = dot(f.n, west) > 0.9 && (narthex || tower), base = around ? from(spot(f, f.len / 2, 0.4)) - floor : 0, pier = clamp(w * 0.16, 0.18, 0.95)
    for (let j = 0; j < bay; j++) {
      const x = (j + 0.5) * w, centre = j === (bay - 1) / 2, wide = clamp(w * 0.2, 0.35, 1.1), z = spring - h * 0.3
      if (s.windows && !(hidden && centre && porch > 2 && h < 7)) drawArchWindow(brush, f, x, z, wide, h * 0.3 + w * 0.18, s.stone, rng, false)
      if (is || hidden || base > h * 0.4) continue
      arcature(site, f, x - w / 2 + pier * 0.7, x + w / 2 - pier * 0.7, floor + h * 0.46, clamp(h * 0.11, 0.6, 1.5))
      if (s.windows && !base && w > 2.2 && !(face === cube && i === gate && Math.abs(x - f.len / 2) < w)) drawArchWindow(brush, f, x, floor + h * 0.16, wide * 0.8, h * 0.2, s.stone, rng, false)
    }
  })
  // The choir: three half rounds on a cathedral, one on a church.
  const w = C / 3, high = floor + h * (grand ? 0.66 : 0.56)
  if (C > 4) { apse(site, P(front + Cl - w * 0.08, 0), east, grand ? w * 0.56 : Math.min(w * 0.78, choir + w * 0.08), around ? floor : low, high); if (grand) for (const j of [-1, 1]) apse(site, P(front + Cl - w * 0.08, j * w), east, w * 0.44, around ? floor : low, high - h * 0.06) }
  if (narthex) {
    const eave = floor + Math.min(h * 0.5, (grand ? 6 : 4) * k)
    tier(site, { ring: narthex, z0: around ? floor : low, eave, body: 'masonry', wall: s.stone, spec: { type: 'gable', slope: 0.8, maxRise: h * 0.34 }, reach: 0.35 })
    if (!around) narthex.forEach((_, i) => { const f = facade(narthex, i); if (Math.abs(dot(f.n, west)) < 0.5) bays(site, f, floor, eave, 3.4, { depth: 0, base: low, pointed: false, fill: 0.3 }) })
    if (!tower && plan === 'hall') { const f = facade(narthex, edgeOf(narthex, west)); bellWall(site, f, f.len / 2, eave + Math.min(h * 0.2, f.len * 0.2), Math.min(f.len * 0.6, 6), clamp(h * 0.24, 1.7, 3)) }
  }
  if (tower) bellTower(site, tower, P(t / 2, 0), t, around ? floor : low, Math.max(floor + h * 0.72, floor + t * 0.9), turn, great)
  if (!around) {
    const f = facade(face, gate), wide = Math.min(grand ? 3 : 2, f.len * 0.34), q = spot(f, f.len / 2, 2)
    brush.door = { at: spot(f, f.len / 2), out: f.n, width: wide }
    drawPortal(brush, f, f.len / 2, floor, Math.min(floor, site.ground.height(...q)), wide, Math.min(wide * 1.75, h * 0.42), s.stone, s.wood, false)
  }

  /** A square foot with round gables under a drum. */
  const foot = (half: number, z: number, up: number, gables: number): number => vaulted(site, p.rect({ u0: dot(heart, p.dir) - half, u1: dot(heart, p.dir) + half, v0: mid - half, v1: mid + half }), z, up, () => gables)
  if (stair) for (const j of [-1, 1]) { const r = C * stair; head(site, P(front + Math.max(r * 0.5, r - front), j * (C / 2 + r * 0.15)), r, around ? floor : low, crown + r * 0.6, 'pointed', small) }
  if (plan === 'crossing' && !grand && C > 5) {
    if (rng.chance(0.4)) {
      // A stone tent on eight sides.
      const r = C * 0.33, z = foot(r * 1.06, crown - C * 0.1, crown + C * 0.1, 2), up = z + r * 1.1, m = brush.base('masonry'), phase = turn + Math.PI / 8, peak = up + r * 3.2, oct = circle(heart, r, 8, phase)
      frustum(m, heart, r, z - r * 0.7, r, up, 8, s.stone, phase); frustum(m, heart, r + 0.18, up - 0.35, r + 0.18, up, 8, shade(s.stone, 1.05), phase); disc(m, heart, r + 0.18, up, 8, s.stone, phase); disc(m, heart, r + 0.18, up - 0.35, 8, shade(s.stone, 0.7), phase, 0, true)
      if (s.windows) for (let i = 0; i < 8; i += 2) { const f = facade(oct, i); drawArchWindow(brush, f, f.len / 2, z + r * 0.15, Math.min(0.8, f.len * 0.32), r * 0.6, s.stone, rng, false) }
      frustum(m, heart, r * 0.98, up, r * 0.2, peak, 8, shade(s.stone, 1.02), phase)
      // White ribs on the edges of the tent.
      for (const [a, b] of circle(heart, 1, 8, phase).map((q): [V3, V3] => { const d = sub(q, heart); return [[heart[0] + d[0] * r * 0.98, heart[1] + d[1] * r * 0.98, up], [heart[0] + d[0] * r * 0.2, heart[1] + d[1] * r * 0.2, peak]] })) brush.detail('masonry').beam(a, b, 0.22, 0.22, shade(s.stone, 1.12))
      head(site, heart, Math.max(0.5, r * 0.26), peak - 0.3, peak + r * 0.45, 'onion', great)
      return
    }
    // Gables stand on gables, like tongues of a flame.
    const a = foot(C * 0.36, crown - C * 0.12, crown + C * 0.04, 3), b = foot(C * 0.25, a - C * 0.08, a + C * 0.05, 2), r = C * 0.165
    head(site, heart, r, b - C * 0.12, b + r * 2, shape, great)
    return
  }
  const five = grand || (plan === 'crossing' && C > 9), r = C * (five ? 0.15 : 0.185), rows = r > 2.3 ? 3 : r > 1.3 ? 2 : 1, up = foot(r * 1.32, crown - r * 0.6, crown + r * ((plan === 'crossing' ? 0.9 : 0.3) + (rows - 1) * 0.3), rows)
  head(site, heart, r, up - r, up + r * 1.9, shape, great)
  if (five) for (const i of [-1, 1]) for (const j of [-1, 1]) { const q = P(front + Cl / 2 + i * (Cl / 2 - Cl / length / 2), j * (C / 2 - C / across / 2)), e = r * 0.66; head(site, q, e, spring, crown + e * 1.9, shape, small) }
}

