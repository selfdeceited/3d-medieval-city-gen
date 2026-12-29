import { arenaOf, halvesOf } from '../../core/arena.ts'
import { INKS } from '../../core/arms.ts'
import { add, dist, lerp, scale, sub, unit, type Pt } from '../../core/geom.ts'
import type { Lot } from '../../core/halls.ts'
import { circle, GLASS_DARK, GLASS_LIT, mix, shade, type Rgb, type V3 } from '../../core/mesh.ts'
import { waving } from '../environment/flag.ts'
import { disc, Frame, frustum, vault } from '../environment/frame.ts'
import { TIMBER, TIMBER_DARK } from '../environment/palette.ts'
import { block, facade, panel, plate, type Facade } from './brush.ts'
import type { Mansion } from './halls.ts'
import { domeOf, tip, type Site } from './landmarks.ts'
import { archOutline, drawArchWindow } from './openings.ts'

const V = ([x, y]: Pt, z: number): V3 => [x, y, z]
/** The dark behind an open arch. */
const hollow = (c: Rgb): Rgb => shade(mix(c, [70, 58, 50], 0.45), 0.5)

/** Rows of seats around the sand. The two passages stay open, so the walk leads right through it. */
export function drawArena(site: Site, seed: number): void {
  const { s, brush, ground, low } = site, a = arenaOf(site.ring), { lot, deep, podium, walk, gap, n } = a, m = brush.base('masonry'), fine = brush.detail('masonry'), foot = ground.range(site.ring).max
  const stone = s.stone, trim = shade(stone, 1.08), roofed = walk > 0, seats = foot + a.high, top = seats + (roofed ? 4.6 : 1.15), base = foot + podium
  // From the outer wall to the sand: metres inside it, and the height from there on.
  const rows = Math.max(4, Math.min(26, Math.round((deep - walk) / 0.95))), inner = walk || 1.1, aisle = rows > 12 ? Math.round(rows * 0.45) : -1
  const steps = Array.from({ length: rows + 1 }, (_, i) => ({ d: inner + ((deep - inner) * i) / (rows + 1), z: seats - ((seats - base) * i) / rows })), end = deep
  const line = (d: number) => halvesOf(a, d).map(h => h.map(([u, v]) => lot.p(u, v))), outer = line(0), edges = steps.map(o => line(o.d)), brim = line(end)
  const flat = (o: readonly Pt[], i: readonly Pt[], j: number, z: number, c: Rgb) => plate(m, V(o[j]!, z), V(o[j + 1]!, z), V(i[j + 1]!, z), V(i[j]!, z), c)
  const tone = (i: number, j: number) => shade(stone, (i % 2 ? 0.97 : 1.03) * (i === aisle ? 0.88 : 1) * (j % 8 === 4 ? 0.9 : 1))
  // Low enough to walk under, the seats go on over the passage.
  const clear = foot + 4.6, over = steps.findLastIndex(o => o.z > clear + 0.7), vaulted = over >= 1 && steps[over]!.d > 2.4

  for (let h = 0; h < 2; h++) {
    const out = outer[h]!, last = brim[h]!, wall = edges.map(e => e[h]!), k = out.length - 1
    for (let j = 0; j < k; j++) {
      m.wall(out[j]!, out[j + 1]!, low, top, stone)
      // The parapet, or the back wall of the covered walk.
      m.wall(wall[0]![j + 1]!, wall[0]![j]!, seats - 0.01, roofed ? seats : top, shade(stone, 0.94))
      if (!roofed) flat(out, wall[0]!, j, top, trim)
      else { const f = facade([out[j + 1]!, out[j]!, out[j]!], 0); panel(m, f, 0, f.len, seats, top, -0.05, shade(stone, 0.8)); flat(out, wall[0]!, j, seats, shade(stone, 0.9)) }
      steps.forEach((o, i) => {
        const from = wall[i]!, to = i < rows ? wall[i + 1]! : last
        flat(from, to, j, o.z, tone(i, j))
        if (i < rows) m.wall(to[j + 1]!, to[j]!, steps[i + 1]!.z, o.z, shade(tone(i, j), 0.8))
      })
      // The wall by the sand, with a rail in the colours of the town.
      m.wall(last[j + 1]!, last[j]!, low, base, shade(stone, 0.92))
      const f = facade([last[j + 1]!, last[j]!, last[j]!], 0)
      panel(brush.detail('plaster'), f, 0, f.len, foot + podium * 0.5, foot + podium * 0.86, 0.04, j % 2 ? INKS[s.arms.field] : INKS[s.arms.second])
      block(m, f, 0, f.len, base, base + 0.7, 0.02, trim, false, -0.3); m.wall(sub(last[j]!, scale(f.n, 0.3)), sub(last[j + 1]!, scale(f.n, 0.3)), base, base + 0.7, trim)
      if (j % 7 === 3) { brush.detail('planks').polygon(archOutline(f, f.len / 2, foot, Math.min(1.5, f.len * 0.6), Math.min(2.1, podium - 0.2), 0.05, false), TIMBER_DARK) }
    }
    // The cut faces beside the passage.
    for (const j of [0, k]) {
      const pts: V3[] = [V(out[j]!, low), V(out[j]!, roofed ? seats : top)]
      if (!roofed) pts.push(V(wall[0]![j]!, top))
      steps.forEach((o, i) => { pts.push(V(wall[i]![j]!, o.z), V((i < rows ? wall[i + 1]! : last)[j]!, o.z)) })
      pts.push(V(last[j]!, low))
      m.polygon(j ? pts.reverse() : pts, shade(stone, 0.86))
    }
    stairs(h)
  }
  /** Ways up between the seats, two half steps for each row. */
  function stairs(h: number): void {
    for (let j = 4; j < n - 1; j += 8) for (let i = 0; i < rows; i++) {
      if (i === aisle) continue
      const p = lerp(edges[i + 1]![h]![j]!, edges[i + 1]![h]![j + 1]!, 0.5), q = lerp(edges[i]![h]![j]!, edges[i]![h]![j + 1]!, 0.5), d = unit(sub(p, q)), z = steps[i + 1]!.z
      fine.box(add(p, scale(d, 0.22)), d, 0.44, 1.3, z, (z + steps[i]!.z) / 2, trim, { top: true })
    }
  }

  const spans = [[outer[1]!.at(-1)!, outer[0]![0]!, 1, 0], [outer[0]!.at(-1)!, outer[1]![0]!, 0, 1]] as const
  spans.forEach(([p, q, g, h]) => {
    const at = (e: Pt[][]) => [e[g]!.at(-1)!, e[h]![0]!] as [Pt, Pt], f = facade([p, q, q], 0), mid = lerp(p, q, 0.5), along = f.d, out = f.n
    if (vaulted) {
      const far = at(edges[over]!), z0 = clear
      m.wall(p, q, z0, top, stone)
      if (roofed) { const [x, y] = at(edges[0]!); plate(m, V(p, seats), V(q, seats), V(y, seats), V(x, seats), shade(stone, 0.9)); const g = facade([q, p, p], 0); panel(m, g, 0, g.len, seats, top, -0.05, shade(stone, 0.8)) }
      else { const [x, y] = at(edges[0]!); plate(m, V(p, top), V(q, top), V(y, top), V(x, top), trim); m.wall(y, x, seats, top, shade(stone, 0.94)) }
      for (let i = 0; i < over; i++) { const [x, y] = at(edges[i]!), [u, w] = at(edges[i + 1]!); plate(m, V(x, steps[i]!.z), V(y, steps[i]!.z), V(w, steps[i]!.z), V(u, steps[i]!.z), tone(i, 0)); m.wall(w, u, steps[i + 1]!.z, steps[i]!.z, shade(tone(i, 0), 0.8)) }
      m.wall(far[1], far[0], z0, steps[over]!.z + 0.9, shade(stone, 0.92))
      plate(m, V(q, z0), V(p, z0), V(far[0], z0), V(far[1], z0), shade(stone, 0.55))
    }
    // The gate stands out of the wall and above it.
    const head = vaulted ? top + 2.2 : foot + 6.6, wide = 2 * gap + 4.6
    for (const t of [-1, 1]) m.box(add(add(mid, scale(along, t * (gap + 1.15))), scale(out, 0.3)), along, 2.3, 2.6, low, head, trim, { top: true })
    m.box(add(mid, scale(out, 0.3)), along, 2 * gap + 0.02, 2.6, clear, head, trim, { top: true, bottom: true })
    m.box(add(mid, scale(out, 0.35)), along, wide + 0.8, 3.3, head, head + 0.5, shade(stone, 1.14), { top: true, bottom: true })
    const face = facade([add(add(mid, scale(along, -wide / 2)), scale(out, 1.6)), add(add(mid, scale(along, wide / 2)), scale(out, 1.6)), mid], 0), x = face.len / 2
    fine.polygon(archOutline(face, x, clear + 0.3, Math.min(3, wide * 0.36), Math.min(4.4, head - clear - 0.8), 0.05, false), shade(stone, 1.18)); brush.detail('plaster').polygon(archOutline(face, x, clear + 0.5, Math.min(2.4, wide * 0.3), Math.min(3.9, head - clear - 1.2), 0.08, false), INKS[s.arms.field])
    const pole = add(mid, scale(out, 0.3)), c = Math.atan2(along[1], along[0])
    for (const t of [-1, 1]) mast(add(pole, scale(along, t * (gap + 1.1))), head + 0.5, 6, c)
  })

  // Tiers of arches around the outside.
  const tiers = Math.max(1, Math.min(4, Math.round((top - foot) / 7))), tall = (top - foot - 0.9) / tiers, deepShade = hollow(stone), plaster = brush.base('plaster')
  outer.forEach(out => {
    for (let j = 0; j + 1 < out.length; j++) {
      const f = facade([out[j]!, out[j + 1]!, out[j]!], 0), from = j ? 0 : 1.4, to = f.len - (j + 2 < out.length ? 0 : 1.4), room = to - from, count = Math.max(1, Math.round(room / 5)), w = room / count
      if (room < 1.4) continue
      for (let t = 0; t < tiers; t++) {
        const z = foot + t * tall, high = tall * (t ? 0.68 : 0.76)
        for (let i = 0; i < count; i++) { const x = from + (i + 0.5) * w, wide = Math.min(w * 0.58, high * 0.62); fine.polygon(archOutline(f, x, z + (t ? 0.55 : 0), wide + 0.7, high + 0.35, 0.05, false), trim); plaster.polygon(archOutline(f, x, z + (t ? 0.55 : 0), wide, high, 0.09, false), deepShade) }
        for (let i = 0; i <= count; i++) block(m, f, from + i * w - 0.28, from + i * w + 0.28, z, z + tall, 0.38, shade(stone, 1.03))
        block(m, f, 0, f.len, z + tall - 0.35, z + tall + 0.15, 0.62, trim, true)
      }
      block(m, f, 0, f.len, top - 0.35, top + 0.02, 0.5, trim, true)
    }
  })
  if (roofed) {
    // A roof on columns over the walk at the top.
    const cover = brush.base(s.cover), eave = line(walk + 0.7), stand = line(walk - 0.5), ridge = line(-0.55), z0 = top + 0.9, z1 = top - 0.75
    const pairs = [...[0, 1].flatMap(h => Array.from({ length: outer[h]!.length - 1 }, (_, j) => ({ r: [ridge[h]![j]!, ridge[h]![j + 1]!], e: [eave[h]![j]!, eave[h]![j + 1]!], c: stand[h]![j]! }))), ...(vaulted ? [[1, 0], [0, 1]].map(([g, h]) => ({ r: [ridge[g!]!.at(-1)!, ridge[h!]![0]!], e: [eave[g!]!.at(-1)!, eave[h!]![0]!], c: stand[g!]!.at(-1)! })) : [])] as { r: [Pt, Pt]; e: [Pt, Pt]; c: Pt }[]
    for (const { r, e, c } of pairs) {
      const along = unit(sub(r[1], r[0])), u: V3 = [along[0], along[1], 0]
      plate(cover, V(r[0], z0), V(r[1], z0), V(e[1], z1), V(e[0], z1), s.roof, u)
      plate(cover, V(r[1], z0 - 0.3), V(r[0], z0 - 0.3), V(e[0], z1 - 0.3), V(e[1], z1 - 0.3), shade(s.roof, 0.5), u)
      cover.wall(e[1], e[0], z1 - 0.3, z1, shade(s.roof, 0.8)); cover.wall(r[0], r[1], z0 - 0.3, z0, shade(s.roof, 0.8))
      m.wall(r[0], r[1], top - 0.02, z0 - 0.3, shade(stone, 0.9))
      frustum(m, c, 0.36, seats, 0.28, z1 - 0.3, 8, trim)
      m.box(c, along, 0.9, 0.9, z1 - 0.62, z1 - 0.28, trim, { bottom: true })
    }
  }
  // Masts with flags all around.
  const every = Math.max(3, Math.round(n / 5)), wind = 0.6 + (seed % 5) * 0.2
  outer.forEach(out => { for (let j = every >> 1; j < out.length - 1; j += every) mast(out[j]!, top + (roofed ? 0.7 : 0), roofed ? 7 : 4.6, wind) })
  function mast(p: Pt, z: number, high: number, turn: number): void {
    frustum(brush.base('timber'), p, 0.15, z - 0.4, 0.08, z + high, 6, TIMBER); frustum(brush.base('metal'), p, 0.17, z + high, 0, z + high + 0.5, 6, s.metal)
    waving(brush.base('plaster'), p, turn, high * 0.5, [[0, -high * 0.3, 0], [1, -high * 0.27, -0.12]], z + high - 0.2, s.arms)
  }
  box()
  /** The seat of the lord of the town in the middle of one side, under a cloth. */
  function box(): void {
    const h = seed % 2, j = Math.floor(outer[h]!.length / 2) - 1, p = lerp(brim[h]![j]!, brim[h]![j + 1]!, 0.5), away = lerp(outer[h]![j]!, outer[h]![j + 1]!, 0.5), f = new Frame(p, sub(p, away)), wide = Math.min(5, 1.6 + deep * 0.12), back = -Math.min(deep * 0.42, 9), z = base + 1.7, wood = brush.base('timber'), cloth = brush.base('plaster'), eave = z + 3.3
    f.box(m, back, 0.7, -wide, wide, low, z, trim)
    for (const y of [-wide + 0.2, wide - 0.2]) for (const x of [back + 0.3, 0.4]) wood.box(f.pt(x, y), f.dir, 0.24, 0.24, z, eave, TIMBER, { top: true })
    f.box(m, 0.45, 0.7, -wide, wide, z, z + 0.95, stone); for (const y of [-wide, wide - 0.25]) f.box(m, back, 0.7, y, y + 0.25, z, z + 0.95, stone)
    const strips = 8
    for (let i = 0; i < strips; i++) {
      const y0 = -wide - 0.3 + ((2 * wide + 0.6) * i) / strips, y1 = -wide - 0.3 + ((2 * wide + 0.6) * (i + 1)) / strips, c = i % 2 ? INKS[s.arms.field] : INKS[s.arms.second], x0 = back - 0.2, x1 = 1.1
      f.poly(cloth, [[x0, y0, eave + 1], [x1, y0, eave], [x1, y1, eave], [x0, y1, eave + 1]], c); f.poly(cloth, [[x0, y1, eave + 0.96], [x1, y1, eave - 0.04], [x1, y0, eave - 0.04], [x0, y0, eave + 0.96]], shade(c, 0.6))
      f.poly(cloth, [[x1, y0, eave - 0.55], [x1, y1, eave - 0.55], [x1, y1, eave], [x1, y0, eave]], shade(c, 0.94)); f.poly(cloth, [[x1 - 0.02, y1, eave - 0.55], [x1 - 0.02, y0, eave - 0.55], [x1 - 0.02, y0, eave], [x1 - 0.02, y1, eave]], shade(c, 0.6))
    }
    f.box(wood, back + 1.4, back + 2.4, -0.55, 0.55, z, z + 0.55, TIMBER_DARK); f.box(wood, back + 1.3, back + 1.5, -0.6, 0.6, z, z + 2, TIMBER_DARK)
    f.poly(cloth, [[0.74, -1.1, foot + podium * 0.4], [0.74, 1.1, foot + podium * 0.4], [0.74, 1.1, z + 0.6], [0.74, -1.1, z + 0.6]], INKS[s.arms.field])
  }
  if (a.spine) {
    // A low wall in the middle, turning posts at its ends and an obelisk.
    const [p, q] = a.spine.map(o => lot.p(...o)) as [Pt, Pt], d = unit(sub(q, p)), mid = lerp(p, q, 0.5), long = dist(p, q)
    m.box(mid, d, long, 4.4, low, foot + 1.3, trim, { top: true }); m.box(mid, d, long + 0.4, 4.8, foot + 1.3, foot + 1.55, shade(stone, 1.14), { top: true, bottom: true })
    for (const [e, t] of [[p, 1], [q, -1]] as const) for (const [x, y] of [[1.2, -1.1], [1.2, 1.1], [2.8, 0]] as const) { const c = add(add(e, scale(d, t * x)), scale([-d[1], d[0]], y)); frustum(m, c, 0.6, foot + 1.5, 0.12, foot + 5, 8, s.metal) }
    m.box(mid, d, 2.6, 2.6, foot + 1.5, foot + 2.9, stone, { top: true }); frustum(m, mid, 1.05, foot + 2.9, 0.62, foot + 14, 4, trim, Math.PI / 4 + Math.atan2(d[1], d[0])); frustum(brush.base('metal'), mid, 0.62, foot + 14, 0, foot + 15.2, 4, s.metal, Math.PI / 4 + Math.atan2(d[1], d[0]))
    for (const t of [-0.28, 0.28]) { const c = add(mid, scale(d, t * long)); for (const y of [-1.2, 1.2]) for (const x of [-1.6, 1.6]) frustum(m, add(add(c, scale(d, x)), scale([-d[1], d[0]], y)), 0.24, foot + 1.5, 0.2, foot + 5, 8, trim); m.box(c, d, 4.4, 3.4, foot + 5, foot + 5.5, stone, { top: true, bottom: true }) }
  }
}

/** A round temple: a wide ring with a walk of columns, seven towers on it, and a great dome over the middle. */
export function drawDome(site: Site, house: Mansion, l: Lot, seed: number): void {
  const { s, brush, floor, low, rng } = site, k = s.scale, R = Math.min(l.D, l.W) - 0.6, m = brush.base('masonry'), fine = brush.detail('masonry'), c = l.at, turn = Math.atan2(l.d[1], l.d[0]), N = Math.max(20, Math.min(56, 4 * Math.round(R / 2))), phase = turn + Math.PI / N, trim = shade(s.stone, 1.08), gold = s.metal
  const ringR = R * 0.84, bodyR = R * 0.6, drumR = R * 0.46, low1 = floor + Math.max(5, R * 0.27) * k, high1 = low1 + Math.max(4, R * 0.24) * k, drum = high1 + Math.max(3, R * 0.2) * k
  // Three steps up to the floor.
  for (let i = 0; i < 3; i++) { const z = floor - (2 - i) * 0.24, r = R - i * 0.55; frustum(m, c, r, low, r, z, N, shade(s.stone, 0.9 + i * 0.03), phase); disc(m, c, r, z, N, shade(s.stone, 0.98), phase) }
  const drumOf = (r: number, z0: number, z1: number, colour: Rgb) => { frustum(m, c, r, z0, r, z1, N, colour, phase); frustum(m, c, r + 0.45, z1 - 0.5, r + 0.45, z1, N, trim, phase); disc(m, c, r + 0.45, z1, N, trim, phase, r * 0.5); disc(m, c, r + 0.45, z1 - 0.5, N, shade(s.stone, 0.6), phase, r - 0.05, true) }
  const sides = (r: number): Facade[] => { const p = circle(c, r, N, phase); return p.map((_, i) => facade(p, i)) }
  drumOf(ringR - 2.4, low, low1, shade(s.stone, 0.92)); drumOf(bodyR, low1 - 0.5, high1, s.stone); drumOf(drumR, high1 - 0.5, drum, s.stone)
  // The walk around the foot, on columns.
  const columns = circle(c, ringR, 2 * N, phase), step = Math.max(1, Math.round((2.6 * 2 * N) / (2 * Math.PI * ringR)))
  columns.forEach((p, i) => { if (i % step) return; frustum(m, p, 0.42, floor, 0.34, low1 - 1.5, 8, trim); m.box(p, unit(sub(p, c)), 0.95, 0.95, low1 - 1.5, low1 - 1.15, trim, { bottom: true }) })
  frustum(m, c, ringR + 0.55, low1 - 1.15, ringR + 0.55, low1 - 0.1, N, trim, phase); disc(m, c, ringR + 0.55, low1 - 1.15, N, shade(s.stone, 0.55), phase, ringR - 2.5, true)
  frustum(brush.base(s.cover), c, ringR + 0.8, low1 - 0.1, bodyR + 0.3, low1 + (ringR - bodyR) * 0.32, N, s.roof, phase)
  if (s.windows) {
    for (const f of sides(ringR - 2.4)) if (f.len > 1.6) drawArchWindow(brush, f, f.len / 2, floor + 1.3, Math.min(1.3, f.len * 0.45), (low1 - floor) * 0.48, s.stone, rng, false)
    for (const f of sides(bodyR)) if (f.len > 1.3) drawArchWindow(brush, f, f.len / 2, low1 + (ringR - bodyR) * 0.32 + 0.6, Math.min(1.5, f.len * 0.46), Math.max(1.6, high1 - low1 - (ringR - bodyR) * 0.32 - 1.8), s.stone, rng, false)
    sides(drumR).forEach((f, i) => { if (f.len > 1) brush.detail('glass').polygon(archOutline(f, f.len / 2, high1 + 0.7, Math.min(1.2, f.len * 0.5), drum - high1 - 1.7, 0.06, false, 3), i % 3 ? GLASS_DARK : GLASS_LIT) })
  }
  for (const [r, z0, z1] of [[bodyR, low1, high1 - 0.5], [drumR, high1, drum - 0.5]] as const) for (const f of sides(r)) block(m, f, -0.24, 0.24, z0, z1, 0.4, trim)
  // The dome, with ribs of metal and a lantern.
  const shape = domeOf(s) ?? 'half', r = drumR * 1.02, peak = vault(brush.base('plaster'), c, r, drum, shape, s.roof, N, phase), lantern = Math.max(0.9, r * 0.13)
  frustum(m, c, lantern, peak - 0.5, lantern, peak + lantern * 2, 8, trim); if (s.windows) { const p = circle(c, lantern, 8); p.forEach((_, i) => { const f = facade(p, i); brush.detail('glass').polygon(archOutline(f, f.len / 2, peak + 0.2, f.len * 0.6, lantern * 1.5, 0.04, false, 2), GLASS_LIT) }) }
  const cap = vault(brush.base('metal'), c, lantern * 1.15, peak + lantern * 2, shape === 'half' ? 'half' : shape, gold, 10); tip(site, c, cap)
  // Seven towers; the front between two of them is for the door.
  const tower = Math.max(1.5, R * 0.085), at = ringR - tower * 0.9
  for (let i = 0; i < 7; i++) {
    const t = turn + ((i + 0.5) * 2 * Math.PI) / 7, p: Pt = [c[0] + Math.cos(t) * at, c[1] + Math.sin(t) * at], z1 = drum + (i === 3 ? 3 : 0) + tower * 2.2 * k, ring = circle(p, tower, 8, t + Math.PI / 8)
    frustum(m, p, tower * 1.12, low, tower * 1.12, low1 + 1, 8, trim, t + Math.PI / 8); disc(m, p, tower * 1.12, low1 + 1, 8, trim, t + Math.PI / 8); frustum(m, p, tower, low1, tower * 0.94, z1, 8, s.stone, t + Math.PI / 8)
    frustum(m, p, tower * 1.18, z1 - 0.4, tower * 1.18, z1, 8, trim, t + Math.PI / 8); disc(m, p, tower * 1.18, z1, 8, trim, t + Math.PI / 8); disc(m, p, tower * 1.18, z1 - 0.4, 8, shade(s.stone, 0.6), t + Math.PI / 8, 0, true)
    if (s.windows) ring.forEach((_, j) => { const f = facade(ring, j); for (const z of [z1 - tower * 2.1, low1 + (z1 - low1) * 0.35]) brush.detail('glass').polygon(archOutline(f, f.len / 2, z, Math.min(0.9, f.len * 0.5), tower * 1.5, 0.12, false, 2), j % 3 ? GLASS_DARK : GLASS_LIT) })
    tip(site, p, seed % 2 ? vault(brush.base('plaster'), p, tower * 1.02, z1, shape, s.roof, 10) : (frustum(brush.base(s.cover), p, tower * 1.12, z1, 0, z1 + tower * 3.4, 8, s.roof, t + Math.PI / 8), z1 + tower * 3.4))
  }
  // A porch with a gable over the steps.
  const half = Math.max(3.4, Math.min(R * 0.24, at * Math.sin(Math.PI / 7) - tower - 0.8)), x1 = R - 0.9, x0 = ringR - 3.2, eave = low1 + 0.9, f = new Frame(c, l.d), n = half > 6 ? 6 : 4
  f.box(m, x0, x1, -half, half, low, floor, trim); for (let i = 0; i < n; i++) { const y = -half + 0.6 + ((2 * half - 1.2) * i) / (n - 1), p = f.pt(x1 - 0.6, y); frustum(m, p, 0.52, floor, 0.42, eave - 1.1, 10, trim); m.box(p, l.d, 1.15, 1.15, eave - 1.1, eave - 0.7, trim, { bottom: true }) }
  f.box(m, x0, x1, -half, half, eave - 0.7, eave, trim, true)
  const rise = half * 0.42, over = 0.5, cover = brush.base(s.cover)
  f.poly(m, [[x1, -half, eave], [x1, half, eave], [x1, 0, eave + rise]], s.stone)
  for (const t of [-1, 1]) { const e: V3 = [x1 + over, t * (half + over), eave - 0.1], g: V3 = [x0 - R * 0.16, t * (half + over), eave - 0.1], p: V3 = [x1 + over, 0, eave + rise + 0.2], q: V3 = [x0 - R * 0.16, 0, eave + rise + 0.2]; f.poly(cover, t > 0 ? [e, g, q, p] : [g, e, p, q], s.roof); f.poly(cover, t > 0 ? [p, q, g, e] : [q, p, e, g], shade(s.roof, 0.5)) }
  tip(site, f.pt(x1 + 0.2, 0), eave + rise + 0.2)
  const face = facade([f.pt(x0 + 0.05, -half), f.pt(x0 + 0.05, half), c], 0)
  m.wall(f.pt(x0, -half), f.pt(x0, half), floor, eave, s.stone)
  house.door(face, half, Math.min(3.6, half * 0.7), Math.min(6, (low1 - floor) * 0.7))
  const badge = facade([f.pt(x1, -half), f.pt(x1, half), c], 0); fine.polygon(Array.from({ length: 14 }, (_, i): V3 => { const t = (i / 14) * Math.PI * 2, p = [half + Math.cos(t) * rise * 0.3, Math.sin(t) * rise * 0.3] as const; return [badge.a[0] + badge.d[0] * p[0] + badge.n[0] * 0.05, badge.a[1] + badge.d[1] * p[0] + badge.n[1] * 0.05, eave + rise * 0.36 + p[1]] }), gold)
}

/** A round hall of stone: tall windows between buttresses, a great pointed roof with a lantern, and a porch. Wide ones have a lower walk around them. */
export function drawRound(site: Site, house: Mansion, l: Lot, seed: number): void {
  const { s, brush, floor, low, rng } = site, k = s.scale, R = Math.min(l.D, l.W) - 0.6, m = brush.base('masonry'), cover = brush.base(s.cover), c = l.at, turn = Math.atan2(l.d[1], l.d[0]), trim = shade(s.stone, 1.08)
  // An even number of bays with a corner on both sides of the door.
  const N = Math.max(10, Math.min(28, 2 * Math.round((Math.PI * R) / 5.4))), phase = turn + Math.PI / N, deep = Math.max(0.8, Math.min(1.7, R * 0.075)), wide = R - deep - 0.3, aisle = R > 15
  const inner = aisle ? wide * 0.7 : wide, low1 = floor + (aisle ? Math.max(5.5, R * 0.3) : 0) * k, foot = aisle ? low1 + (wide - inner) * 0.5 : floor, eave = foot + Math.max(6.5, Math.min(12, R * (aisle ? 0.3 : 0.62))) * k, walled = seed % 3 === 1, pointed = seed % 2 === 0
  // A plot longer than wide has room for wings.
  const across = l.W >= l.D, long = Math.max(l.D, l.W), end = long - 0.6
  if (end - R > 6) { const half = Math.max(4, Math.min(8, R * 0.42)); for (const t of across ? [-1, 1] : [-1]) { const [a, b] = t < 0 ? [-end, -wide * 0.8] : [wide * 0.8, end]; house.wing(across ? l.box(-half, half, a, b) : l.box(a, b, -half, half), [[Math.min(5.2, (aisle ? low1 : eave) - floor - 1) * k, 'tall']], 0.9, { type: 'gable', rise: 6, pilasters: true }) } }
  frustum(m, c, R, low, R, floor - 0.25, N, shade(s.stone, 0.86), phase); disc(m, c, R, floor - 0.25, N, shade(s.stone, 0.96), phase)
  const wall = (r: number, z0: number, z1: number) => { frustum(m, c, r, z0, r, z1, N, s.stone, phase); frustum(m, c, r + 0.3, z1 - 0.55, r + 0.3, z1, N, trim, phase); disc(m, c, r + 0.3, z1 - 0.55, N, shade(s.stone, 0.6), phase, r - 0.05, true); disc(m, c, r + 0.3, z1, N, trim, phase, r - 0.6) }
  /** Buttresses on the corners and a window between two of them. */
  const bays = (r: number, z0: number, z1: number, out: number, base: number) => {
    circle(c, r, N, phase).forEach(p => {
      const d = unit(sub(p, c)), w = Math.min(1.15, r * 0.09), at = (x: number): Pt => [p[0] + d[0] * x, p[1] + d[1] * x], split = z0 + (z1 - z0) * 0.6
      m.box(at(out / 2 - 0.2), d, out + 0.4, w, base, split, trim); m.box(at(out * 0.3 - 0.2), d, out * 0.6 + 0.4, w, split, z1 - 0.2, trim)
      // Sloping stones shed the rain.
      const slope = (x0: number, x1: number, z: number, up: number) => { const q = (x: number, y: number, h: number): V3 => [p[0] + d[0] * x - d[1] * y, p[1] + d[1] * x + d[0] * y, h]; const a = w / 2 + 0.06; m.polygon([q(x1, -a, z), q(x1, a, z), q(x0, a, z + up), q(x0, -a, z + up)], shade(trim, 1.03)); m.polygon([q(x1, a, z), q(x0, a, z), q(x0, a, z + up)], trim); m.polygon([q(x0, -a, z), q(x1, -a, z), q(x0, -a, z + up)], trim) }
      slope(out * 0.55, out + 0.08, split, out * 0.55); slope(-0.1, out * 0.6 + 0.08, z1 - 0.2, out * 0.6)
    })
    if (s.windows) { const p = circle(c, r, N, phase); p.forEach((_, i) => { const f = facade(p, i), door = i === N - 1 && base < floor; if (f.len > 1.7 && !door) drawArchWindow(brush, f, f.len / 2, z0 + 1.5, Math.min(2.2, f.len * 0.4), z1 - z0 - 3, s.stone, rng, pointed) }) }
  }
  if (aisle) { wall(wide, low, low1); bays(wide, floor, low1, deep, low); disc(cover, c, wide + 0.55, low1 - 0.02, N, shade(s.roof, 0.5), phase, wide - 0.4, true); frustum(cover, c, wide + 0.55, low1, inner - 0.05, foot + 0.35, N, s.roof, phase) }
  wall(inner, aisle ? low1 - 0.5 : low, eave); bays(inner, foot, eave, aisle ? deep * 0.6 : deep, aisle ? foot - 0.3 : low)
  // Some have a walk behind battlements, and the roof stands back from it.
  if (walled) {
    const out = inner + 0.55, rim = circle(c, out, N, phase); frustum(m, c, inner, eave - 0.3, out, eave + 0.25, N, trim, phase)
    frustum(m, c, out, eave + 0.25, out, eave + 1.1, N, s.stone, phase); frustum(m, c, out - 0.5, eave + 0.2, out - 0.5, eave + 1.1, N, shade(s.stone, 0.9), phase, true); disc(m, c, out, eave + 1.1, N, trim, phase, out - 0.5); disc(m, c, out - 0.5, eave + 0.2, N, shade(s.stone, 0.95), phase)
    rim.forEach((_, i) => { const f = facade(rim, i), n = Math.max(1, Math.round(f.len / 2)); for (let j = 0; j < n; j++) { const a = ((j + 0.22) * f.len) / n, b = ((j + 0.78) * f.len) / n; m.box(lerp(add(f.a, scale(f.d, a)), add(f.a, scale(f.d, b)), 0.5).map((v, q) => v - f.n[q]! * 0.25) as unknown as Pt, f.d, b - a, 0.5, eave + 1.08, eave + 1.95, s.stone, { top: true }) } })
  }
  const r = walled ? inner - 1.6 : inner + 0.75, z = walled ? eave + 0.2 : eave - 0.05, round = s.flat || s.temple === 'minarets', gold = s.metal
  let peak: number
  if (round) { frustum(m, c, r - 0.9, z, r - 0.9, z + 1.4, N, trim, phase); disc(m, c, r - 0.9, z + 1.4, N, trim, phase); peak = vault(brush.base('plaster'), c, r - 1, z + 1.4, s.temple === 'minarets' ? 'pointed' : 'half', s.roof, N, phase) - 0.3 } else {
    const pitch = [1.05, 0.95, 1.3][seed % 3]!, small = Math.max(0.9, r * 0.13), knee = z + r * 0.16
    if (!walled) disc(cover, c, r, z, N, shade(s.roof, 0.5), phase, inner - 0.4, true)
    frustum(cover, c, r, z, r * 0.82, knee, N, s.roof, phase)
    peak = z + r * pitch; frustum(cover, c, r * 0.82, knee, small, peak, N, s.roof, phase)
    const rib = brush.detail(s.cover)
    circle(c, 1, N, phase).forEach(p => { const d = sub(p, c), at = (x: number, h: number): V3 => [c[0] + d[0] * x, c[1] + d[1] * x, h]; rib.beam(at(r * 0.82, knee + 0.04), at(small, peak), 0.2, 0.16, shade(s.roof, 0.8)) })
    // Dormers let light into the loft of a large one.
    if (r > 9 && !walled && s.windows) for (let i = 0; i < N; i += 2) {
      const t = turn + (i * 2 * Math.PI) / N, f = new Frame(c, [Math.cos(t), Math.sin(t)]), h = 0.3, x = small + (r * 0.82 - small) * (1 - h), base = knee + (peak - knee) * h, slope = (peak - knee) / (r * 0.82 - small), w = 0.75, wall = 1.5, back = x - (wall + 0.9) / slope
      f.poly(m, [[x, -w, base - 0.3], [x, w, base - 0.3], [x, w, base + wall], [x, 0, base + wall + 0.9], [x, -w, base + wall]], s.stone)
      for (const e of [-1, 1]) { const q = [[x, e * w, base - 0.3], [x - wall / slope, e * w, base + wall], [x, e * w, base + wall]] as V3[]; f.poly(m, e > 0 ? [q[0]!, q[1]!, q[2]!] : [q[0]!, q[2]!, q[1]!], shade(s.stone, 0.9)); const g: V3[] = [[x + 0.25, 0, base + wall + 1], [back - 0.3, 0, base + wall + 1], [x - wall / slope - 0.3, e * (w + 0.2), base + wall - 0.12], [x + 0.25, e * (w + 0.2), base + wall - 0.12]]; f.poly(cover, e > 0 ? g : [...g].reverse(), s.roof) }
      const face = facade([f.pt(x, -w), f.pt(x, w), c], 0); brush.detail('glass').polygon(archOutline(face, w, base, 0.8, wall * 0.95, 0.05, pointed, 2), i % 4 ? GLASS_DARK : GLASS_LIT)
    }
  }
  // The lantern over the hearth.
  const lamp = Math.max(0.85, r * 0.12), high = lamp * 1.9, tall = lamp * 2.6
  frustum(m, c, lamp, peak - 0.6, lamp, peak + high, 8, trim); if (s.windows) { const p = circle(c, lamp, 8); p.forEach((_, i) => { const f = facade(p, i); brush.detail('glass').polygon(archOutline(f, f.len / 2, peak + 0.2, f.len * 0.6, high - 0.5, 0.04, pointed, 2), GLASS_LIT) }) }
  disc(cover, c, lamp * 1.35, peak + high, 8, shade(s.roof, 0.5), 0, 0, true)
  if (round) tip(site, c, vault(brush.base('metal'), c, lamp * 1.2, peak + high, s.temple === 'minarets' ? 'pointed' : 'half', gold, 10)); else { frustum(cover, c, lamp * 1.35, peak + high, 0, peak + high + tall, 8, s.roof); tip(site, c, peak + high + tall) }
  // The porch stands between two buttresses and reaches the front of the plot.
  const half = Math.max(2.1, Math.min(4.6, R * 0.2)), x1 = Math.min(l.D - 0.2, R + 0.4), x0 = wide * Math.cos(Math.PI / N) - 0.6, top = floor + Math.min((aisle ? low1 : eave) - floor - 1.2, Math.max(4, half * 1.35)), f = new Frame(c, l.d), rise = half * 1.05, over = 0.35
  f.box(m, x0, x1, -half, half, low, top, s.stone); f.poly(m, [[x1, -half, top], [x1, half, top], [x1, 0, top + rise]], s.stone)
  for (const t of [-1, 1]) { const e: V3 = [x1 + over, t * (half + over), top - rise * 0.05], g: V3 = [x0 - rise, t * (half + over), top - rise * 0.05], p: V3 = [x1 + over, 0, top + rise + 0.15], q: V3 = [x0 - rise, 0, top + rise + 0.15]; f.poly(cover, t > 0 ? [e, g, q, p] : [g, e, p, q], s.roof); f.poly(cover, t > 0 ? [p, q, g, e] : [q, p, e, g], shade(s.roof, 0.5)) }
  const face = facade([f.pt(x1, -half), f.pt(x1, half), c], 0)
  house.door(face, half, Math.min(2.8, half * 0.95), Math.min(4.6, top - floor - 0.6))
  tip(site, f.pt(x1 + 0.1, 0), top + rise + 0.1)
}
