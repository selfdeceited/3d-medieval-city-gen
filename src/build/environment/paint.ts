import type { City } from '../../core/city.ts'
import { bounds, centroid, dist, dot, lineDistance, pointInRing, rowsOf, sub, unit, type Pt, type Ring } from '../../core/geom.ts'
import { mix, rgb, shade, type Rgb } from '../../core/mesh.ts'
import type { StyleOptions } from '../../core/options.ts'
import { hash, noise2, Rng } from '../../core/random.ts'
import { abbeyOf } from '../../core/abbey.ts'
import { arenaOf, rimOf } from '../../core/arena.ts'
import { barracksOf } from '../../core/barracks.ts'
import { leperOf } from '../../core/leper.ts'
import { freeEnds } from '../../core/streets.ts'
import { Pit, quarryRing } from '../../core/quarry.ts'
import { barrowsIn } from '../../core/barrows.ts'
import { campIn, tourneyIn } from '../../core/grounds.ts'
import { orchardsOf, plantedFields, rowsIn, widths } from '../../core/orchards.ts'
import { AISLE, greenKind } from './graveyard.ts'
import { rockOf } from './quarries.ts'
import { obstaclesOf } from './obstacles.ts'
import { yardsOf } from './yards.ts'

type Ctx = OffscreenCanvasRenderingContext2D
const css = (c: Rgb, a = 1) => (a === 1 ? `rgb(${c.join(',')})` : `rgba(${c.join(',')},${a})`)

/**
 * Paints the ground seen from above. Called twice: a sharp map of the town and a coarse one of `city.extent`.
 * The canvas crops, so always paint the whole extent; skip details finer than a pixel.
 * The context is already scaled and flipped: draw in map metres with y pointing north.
 */
export function paintGround(ctx: OffscreenCanvasRenderingContext2D, city: City, options: StyleOptions, metresPerPixel: number): void {
  const e = options.environment, grass = rgb(e.grassColour), road = rgb(e.roadColour), px = metresPerPixel
  const earth = mix(road, [122, 96, 66], 0.34), lush = mix(grass, [74, 122, 56], 0.4), dark = mix(shade(earth, 0.4), [34, 30, 34], 0.4)
  const { minX, minY, maxX, maxY } = city.extent, seen = onCanvas(ctx), buildings = city.buildings.filter(seen)
  ctx.lineJoin = ctx.lineCap = 'round'
  ctx.fillStyle = css(grass)
  ctx.fillRect(minX, minY, maxX - minX, maxY - minY)
  meadows(ctx, city, grass, options.seed)
  fields(ctx, city, options, grass, px, seen)
  marsh(ctx, city, grass, options.seed)

  // Roads, streets and squares are not here: the scene draws them from core/streets.ts.
  // Trodden earth: the town inside the walls, and a worn halo around every house.
  const walls = city.walls.map(w => w.ring)
  trace(ctx, walls)
  soften(ctx, earth, [[26, 0.22], [16, 0.35]])
  ctx.fillStyle = css(earth)
  ctx.fill()
  trace(ctx, buildings)
  soften(ctx, earth, [[24, 0.16], [17, 0.26], [11, 0.42], [6, 0.6]])

  gardens(ctx, city, lush, earth, px, seen)
  greens(ctx, city, lush, earth, road)
  orchards(ctx, city, options, grass, earth, seen)
  abbeys(ctx, city, lush, earth, road)
  shores(ctx, city, options, grass, road)
  quarries(ctx, city, options, earth, road, px)
  trails(ctx, city, earth, road)

  ctx.lineCap = 'butt'
  for (const c of city.circuits) {
    trace(ctx, c.spans, false)
    soften(ctx, dark, [[c.width * 1.15, 0.1], [c.width * 0.9, 0.14], [c.width * 0.65, 0.2]])
  }
  ctx.lineCap = 'round'
  trace(ctx, buildings)
  soften(ctx, dark, px < 1 ? [[4.6, 0.09], [3, 0.12], [1.6, 0.17]] : [[4, 0.18]])
  ctx.fillStyle = css(dark, 0.6)
  ctx.fill()
  grain(ctx, city, px)
}

/** The sharp map shows a part of the world only, so outlines far outside it are skipped. */
function onCanvas(ctx: Ctx): (r: Ring) => boolean {
  if (!ctx.canvas || !ctx.getTransform) return () => true
  const { a, d, e, f } = ctx.getTransform(), { width, height } = ctx.canvas, pad = 30
  const x0 = -e / a - pad, x1 = (width - e) / a + pad, y0 = (height - f) / d - pad, y1 = -f / d + pad
  return r => { const b = bounds([r]); return b.maxX > x0 && b.minX < x1 && b.maxY > y0 && b.minY < y1 }
}

/** Repeats the current path in ever narrower translucent strokes: a cheap blur. */
function soften(ctx: Ctx, c: Rgb, layers: readonly (readonly [width: number, alpha: number])[]): void {
  for (const [w, a] of layers) { ctx.lineWidth = w; ctx.strokeStyle = css(c, a); ctx.stroke() }
}

function trace(ctx: Ctx, lines: readonly (readonly Pt[])[], close = true): void {
  ctx.beginPath()
  for (const l of lines) {
    l.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])))
    if (close) ctx.closePath()
  }
}

function dots(ctx: Ctx, spots: readonly { at: Pt; radius: number }[], grow: number): void {
  ctx.beginPath()
  for (const { at: [x, y], radius } of spots) { ctx.moveTo(x + radius * grow, y); ctx.arc(x, y, radius * grow, 0, Math.PI * 2) }
}

/** Small image drawn over a box with smoothing. Missing in Node, where only the structure is tested. */
function picture(w: number, h: number, colour: (x: number, y: number) => readonly [Rgb, number]): OffscreenCanvas | null {
  if (typeof OffscreenCanvas === 'undefined') return null
  const canvas = new OffscreenCanvas(w, h), ctx = canvas.getContext('2d')!, image = ctx.createImageData(w, h)
  for (let y = 0, k = 0; y < h; y++) for (let x = 0; x < w; x++, k += 4) {
    const [c, a] = colour(x, y)
    image.data[k] = c[0]; image.data[k + 1] = c[1]; image.data[k + 2] = c[2]; image.data[k + 3] = a * 255
  }
  ctx.putImageData(image, 0, 0)
  return canvas
}

/** Both maps of one build use the same tones, so the last picture is kept. */
let lastMeadow: { city: City; key: string; image: OffscreenCanvas | null } | null = null

function meadows(ctx: Ctx, city: City, grass: Rgb, seed: number): void {
  const { minX, minY, maxX, maxY } = city.extent, w = maxX - minX, h = maxY - minY, cell = Math.max(5, Math.max(w, h) / 360)
  const cool = mix(shade(grass, 0.84), [70, 112, 62], 0.3), warm = mix(shade(grass, 1.12), [206, 200, 118], 0.28)
  const key = `${seed},${grass.join()}`
  if (lastMeadow?.city !== city || lastMeadow.key !== key) lastMeadow = { city, key, image: picture(Math.ceil(w / cell), Math.ceil(h / cell), (x, y) => {
    const v = noise2((x * cell) / 230, (y * cell) / 230, seed + 21) * 0.62 + noise2((x * cell) / 55, (y * cell) / 55, seed + 22) * 0.38 - 0.5
    return v > 0 ? [warm, Math.min(0.7, v * 1.8)] : [cool, Math.min(0.7, -v * 1.8)]
  }) }
  const { image } = lastMeadow
  if (!image) return
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(image, minX, minY, w, h)
}

function grain(ctx: Ctx, city: City, px: number): void {
  if (px > 1) return
  const tile = picture(256, 256, (x, y) => { const v = (hash(x, y, 5) & 255) / 255 * 0.55 + (hash(x >> 2, y >> 2, 6) & 255) / 255 * 0.45 - 0.5; return [v > 0 ? [255, 246, 222] : [40, 34, 24], Math.abs(v) * 0.2] })
  const pattern = tile && ctx.createPattern(tile, 'repeat')
  if (!pattern) return
  pattern.setTransform({ a: 0.55, b: 0, c: 0, d: 0.55, e: 0, f: 0 })
  ctx.fillStyle = pattern
  ctx.fillRect(city.extent.minX, city.extent.minY, city.extent.maxX - city.extent.minX, city.extent.maxY - city.extent.minY)
}

let lastMarsh: { city: City; key: string; image: OffscreenCanvas | null } | null = null
/** Wet land: sour grass with dark peat and pale sedge in patches. */
function marsh(ctx: Ctx, city: City, grass: Rgb, seed: number): void {
  const rings = city.given?.marshes
  if (!rings?.length) return
  const { minX, minY, maxX, maxY } = city.extent, w = maxX - minX, h = maxY - minY, cell = Math.max(3, Math.max(w, h) / 900), key = `${seed},${grass.join()}`
  const sour = mix(shade(grass, 0.86), [112, 108, 64], 0.55), peat = mix(shade(grass, 0.42), [52, 48, 38], 0.7), sedge = mix(shade(grass, 1.05), [196, 180, 112], 0.7), pool = mix(peat, [58, 78, 72], 0.55)
  trace(ctx, rings)
  soften(ctx, sour, [[34, 0.14], [22, 0.22], [10, 0.4]])
  ctx.fillStyle = css(sour)
  ctx.fill()
  // Hummocks of pale sedge, dark peat between them, and water standing in the lowest places.
  if (lastMarsh?.city !== city || lastMarsh.key !== key) lastMarsh = { city, key, image: picture(Math.ceil(w / cell), Math.ceil(h / cell), (i, j) => {
    const x = i * cell, y = j * cell, v = noise2(x / 80, y / 80, seed + 31) * 0.34 + noise2(x / 27, y / 27, seed + 32) * 0.4 + noise2(x / 11, y / 11, seed + 33) * 0.26
    return v < 0.36 ? [pool, Math.min(0.85, 0.5 + (0.36 - v) * 5)] : v < 0.48 ? [peat, Math.min(0.5, (0.48 - v) * 4.2)] : [sedge, Math.min(0.55, (v - 0.48) * 3)]
  }) }
  const { image } = lastMarsh
  if (!image) return
  ctx.save()
  trace(ctx, rings)
  ctx.clip()
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(image, minX, minY, w, h)
  ctx.restore()
}

function fields(ctx: Ctx, city: City, o: StyleOptions, grass: Rgb, px: number, seen: (r: Ring) => boolean): void {
  if (!city.fields.length || !o.environment.fieldColours.length) return
  const margin = mix(shade(grass, 0.72), [86, 82, 48], 0.3)
  const planted = plantedFields(city, o.environment.orchards, o.seed)
  trace(ctx, city.fields.filter(seen))
  soften(ctx, margin, [[5, 0.25], [2.6, 0.45]])
  // One path per tone keeps thousands of furrows down to a few strokes.
  const groups = new Map<string, { colour: Rgb; rings: Ring[] }>()
  city.fields.forEach((ring, i) => {
    if (!seen(ring) || planted.has(i)) return
    const r = new Rng(o.seed, 41, i), c = r.int(0, o.environment.fieldColours.length - 1), tone = r.int(0, 2), key = `${c},${tone}`, g = groups.get(key)
    if (g) g.rings.push(ring)
    else groups.set(key, { colour: mix(shade(rgb(o.environment.fieldColours[c]!), 0.93 + tone * 0.07), grass, 0.12), rings: [ring] })
  })
  const gap = Math.max(2.8, px * 3.4)
  ctx.lineCap = 'butt'
  for (const { colour, rings } of groups.values()) {
    trace(ctx, rings)
    ctx.fillStyle = css(colour)
    ctx.fill()
    ctx.beginPath()
    for (const r of rings) furrows(ctx, r, gap)
    ctx.lineWidth = gap * 0.42
    ctx.strokeStyle = css(mix(shade(colour, 0.7), [96, 78, 48], 0.25), px < 1 ? 0.55 : 0.42)
    ctx.stroke()
  }
  ctx.lineCap = 'round'
}

/** Grass under the fruit trees, mown between the rows; bare soil under the vines. */
function orchards(ctx: Ctx, city: City, o: StyleOptions, grass: Rgb, earth: Rgb, seen: (r: Ring) => boolean): void {
  const all = orchardsOf(city, o.environment.orchards, o.seed), wide = widths(all)
  for (const one of all) {
    if (!seen(one.ring)) continue
    const rows = rowsIn(one, wide[one.vines ? 'vines' : 'trees']), lush = mix(shade(grass, 0.92), [104, 138, 60], 0.35), d: Pt = rows[0] ? [Math.cos(rows[0].turn), Math.sin(rows[0].turn)] : [1, 0]
    ctx.save()
    trace(ctx, [one.ring]); ctx.clip()
    ctx.fillStyle = css(one.vines ? mix(lush, earth, 0.55) : lush); ctx.fill()
    ctx.beginPath()
    for (const { at: [x, y] } of rows) { ctx.moveTo(x - d[0] * 3.2, y - d[1] * 3.2); ctx.lineTo(x + d[0] * 3.2, y + d[1] * 3.2) }
    if (one.vines) soften(ctx, mix(earth, [96, 74, 52], 0.4), [[1.5, 0.3], [0.8, 0.35]])
    else soften(ctx, mix(lush, earth, 0.5), [[2.6, 0.2], [1.5, 0.28]])
    ctx.restore()
  }
}

/** Lines parallel to the longest side, clipped to the outline. */
function furrows(ctx: Ctx, ring: Ring, gap: number): void {
  let d: Pt = [1, 0], best = 0
  ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length]!, l = dist(a, b); if (l > best) { best = l; d = unit(sub(b, a)) } })
  const n: Pt = [-d[1], d[0]], q = ring.map((p): Pt => [dot(p, d), dot(p, n)]), hi = Math.max(...q.map(p => p[1]))
  for (let t = Math.min(...q.map(p => p[1])) + gap * 0.6; t < hi - gap * 0.3; t += gap) {
    const hits: number[] = []
    q.forEach((a, i) => { const b = q[(i + 1) % q.length]!; if (a[1] > t !== b[1] > t) hits.push(a[0] + ((b[0] - a[0]) * (t - a[1])) / (b[1] - a[1])) })
    hits.sort((a, b) => a - b)
    for (let i = 0; i + 1 < hits.length; i += 2) {
      const a = hits[i]! + 1, b = hits[i + 1]! - 1
      if (b - a < 2) continue
      ctx.moveTo(d[0] * a + n[0] * t, d[1] * a + n[1] * t)
      ctx.lineTo(d[0] * b + n[0] * t, d[1] * b + n[1] * t)
    }
  }
}

/** Yards behind the houses: grass, trodden earth and kitchen gardens in beds. */
function gardens(ctx: Ctx, city: City, lush: Rgb, earth: Rgb, px: number, seen: (r: Ring) => boolean): void {
  if (!city.given) return
  const { yards, closes } = city.given, tones: Ring[][] = [[], [], []], beds: Ring[] = []
  for (const r of yards) if (seen(r)) { const c = centroid(r), roll = new Rng(47, c[0] * 10, c[1] * 10), k = roll.int(0, 2); tones[k]!.push(r); if (px < 1 && roll.chance(0.45)) beds.push(r) }
  ;[0.75, 0.5, 0.25].forEach((a, k) => { trace(ctx, tones[k]!); ctx.fillStyle = css(mix(lush, earth, 0.12), a); ctx.fill() })
  ctx.beginPath()
  // Beds keep off the fences.
  for (const r of beds) { const c = centroid(r); furrows(ctx, r.map((p): Pt => [c[0] + (p[0] - c[0]) * 0.72, c[1] + (p[1] - c[1]) * 0.72]), 1.5) }
  ctx.lineWidth = 0.65; ctx.strokeStyle = css(mix(shade(earth, 0.72), [70, 88, 46], 0.3), 0.6); ctx.stroke()
  trace(ctx, closes.filter(seen)); ctx.fillStyle = css(lush); ctx.fill()
}

/** Grass inside the walls of a monastery, with its trodden ways, and the gravel of a parade ground. */
function abbeys(ctx: Ctx, city: City, lush: Rgb, earth: Rgb, road: Rgb): void {
  for (const h of city.given?.built ?? []) {
    if (h.form === 'barracks') {
      const { lot, yard } = barracksOf(h.ring, h.seed), sand = mix(road, [198, 184, 152], 0.45)
      trace(ctx, [h.ring]); ctx.fillStyle = css(mix(earth, road, 0.5)); ctx.fill()
      trace(ctx, [lot.box(yard[0] - 0.5, yard[1] + 1.5, yard[2] - 0.5, yard[3] + 0.5)]); ctx.fillStyle = css(sand); ctx.fill(); soften(ctx, shade(road, 0.9), [[3.2, 0.3], [1.6, 0.4]])
      continue
    }
    if (h.form === 'arena') {
      const a = arenaOf(h.ring), { lot, gap } = a, sand = mix(road, [214, 192, 146], 0.7)
      trace(ctx, [rimOf(a, -2.4)]); ctx.fillStyle = css(mix(earth, road, 0.6)); ctx.fill(); soften(ctx, mix(earth, road, 0.6), [[3, 0.3], [1.5, 0.4]])
      trace(ctx, [rimOf(a, a.deep - 0.6)]); ctx.fillStyle = css(sand); ctx.fill()
      trace(ctx, [lot.box(-lot.D, lot.D, -gap - 0.3, gap + 0.3)]); ctx.fill()
      // Where they ran and fought the sand is dark.
      trace(ctx, [rimOf(a, a.deep + Math.min(6, (Math.min(lot.D, lot.W) - a.deep) * 0.32))]); soften(ctx, shade(sand, 0.86), [[5, 0.25], [2.4, 0.35]])
      continue
    }
    if (h.form === 'leper') {
      const { lot, green, beds, paths } = leperOf(h.ring, h.seed), worn = mix(road, earth, 0.35)
      trace(ctx, [h.ring]); ctx.fillStyle = css(mix(lush, earth, 0.3)); ctx.fill()
      trace(ctx, [lot.box(...green)]); ctx.fillStyle = css(lush); ctx.fill()
      for (const { line, width } of paths) { trace(ctx, [line.map(q => lot.p(...q))], false); soften(ctx, worn, [[width + 1.2, 0.3], [width, 0.75]]) }
      trace(ctx, beds.map(b => lot.box(b[0] - 0.3, b[1] + 0.3, b[2] - 0.3, b[3] + 0.3))); ctx.fillStyle = css(worn, 0.7); ctx.fill()
      continue
    }
    if (h.form !== 'abbey') continue
    const { lot, paths, garth, beds } = abbeyOf(h.ring, h.seed), worn = mix(road, earth, 0.35)
    trace(ctx, [h.ring]); ctx.fillStyle = css(mix(lush, earth, 0.12)); ctx.fill()
    for (const { line, width } of paths) { trace(ctx, [line.map(q => lot.p(...q))], false); soften(ctx, worn, [[width + 1.6, 0.3], [width, 0.8]]) }
    trace(ctx, beds.map(b => lot.box(b[0] - 0.5, b[1] + 0.5, b[2] - 0.5, b[3] + 0.5))); ctx.fillStyle = css(worn, 0.7); ctx.fill()
    const [u0, u1, v0, v1] = garth, c = [(u0 + u1) / 2, (v0 + v1) / 2] as const
    trace(ctx, [lot.box(...garth)]); ctx.fillStyle = css(shade(lush, 1.06)); ctx.fill()
    trace(ctx, [[lot.p(u0, c[1]), lot.p(u1, c[1])], [lot.p(c[0], v0), lot.p(c[0], v1)]], false); soften(ctx, worn, [[2.2, 0.35], [1.4, 0.85]])
  }
}

/** Bare rock in the pit of a quarry, with darker faces between its shelves, and trodden ground around it. */
function quarries(ctx: Ctx, city: City, o: StyleOptions, earth: Rgb, road: Rgb, px: number): void {
  for (const q of city.given?.quarries ?? []) {
    const pit = new Pit(q, () => 50), rock = rockOf(o), r = new Rng(61, q.at[0] * 10, q.at[1] * 10), yard = mix(mix(earth, road, 0.6), rock, 0.35), line = (u: number, v: number) => pit.pt(u, v)
    trace(ctx, [quarryRing(q).map((p): Pt => [q.at[0] + (p[0] - q.at[0]) * 0.94, q.at[1] + (p[1] - q.at[1]) * 0.94])]); soften(ctx, yard, [[9, 0.25], [6, 0.3], [3, 0.4]]); ctx.fillStyle = css(yard, 0.85); ctx.fill()
    trace(ctx, [pit.outline(-0.8)]); ctx.fillStyle = css(shade(rock, 0.98)); ctx.fill()
    for (let i = 1; i <= pit.levels; i++) { trace(ctx, [pit.outline(pit.foot(i) - 0.6)]); ctx.lineWidth = 2; ctx.strokeStyle = css(shade(rock, 0.72), 0.9); ctx.stroke(); trace(ctx, [pit.outline(pit.foot(i) + 1.1)]); ctx.lineWidth = 1.6; ctx.strokeStyle = css(shade(rock, 0.86), 0.5); ctx.stroke() }
    if (px < 1) for (let k = 0; k < 420; k++) { const t = r.range(0, Math.PI * 2), l = pit.reach(t) * Math.sqrt(r.next()), [x, y] = line(-10 + Math.cos(t) * l, Math.sin(t) * l), s = r.range(0.2, 0.9); ctx.fillStyle = css(shade(rock, r.range(0.76, 1.14)), 0.7); ctx.fillRect(x - s / 2, y - s / 2, s, s) }
    // The road spreads out over the yard on its way to the ramp.
    const way = mix(rgb(o.roads.countryColour), yard, 0.25)
    trace(ctx, [[line(41, 0), line(30, pit.ramp * 0.2), line(19, pit.ramp * 0.85)]], false); soften(ctx, way, [[22, 0.12], [17, 0.16], [12, 0.22], [7, 0.3]])
    trace(ctx, [[line(-9, pit.ramp), line(17, pit.ramp), line(28, pit.ramp * 0.5), line(39, 0)]], false); soften(ctx, yard, [[6.4, 0.35], [4.6, 0.8]])
    trace(ctx, [[-0.9, 0.9].map(s => line(-7, pit.ramp + s)).slice(0, 1).concat([line(17, pit.ramp - 0.9)]), [line(-7, pit.ramp + 0.9), line(17, pit.ramp + 0.9)]], false); ctx.lineWidth = 0.35; ctx.strokeStyle = css(shade(yard, 0.75), 0.6); ctx.stroke()
  }
}

/** Footpaths over the grass, and trodden ground where a road runs out before the place it leads to. */
function trails(ctx: Ctx, city: City, earth: Rgb, road: Rgb): void {
  const worn = mix(road, earth, 0.4)
  for (const { pts, width } of city.given?.trails ?? []) { trace(ctx, [pts], false); soften(ctx, worn, [[width + 2.2, 0.16], [width + 0.9, 0.3], [width, 0.55]]) }
  if (!city.given) return
  for (const { at, width } of freeEnds({ ...city, lanes: city.given.lanes }, 'roads')) {
    // Uneven, wider than the road: carts turn here.
    const r = new Rng(67, at[0] * 10, at[1] * 10), spots = Array.from({ length: 9 }, () => { const t = r.range(0, Math.PI * 2), l = r.range(0, width * 0.7); return { at: [at[0] + Math.cos(t) * l, at[1] + Math.sin(t) * l] as Pt, radius: r.range(0.45, 0.85) * width } })
    for (const [k, a] of [[1.25, 0.16], [1, 0.22], [0.7, 0.3]] as const) { dots(ctx, spots, k); ctx.fillStyle = css(worn, a); ctx.fill() }
  }
}

function greens(ctx: Ctx, city: City, lush: Rgb, earth: Rgb, road: Rgb): void {
  const yards = yardsOf(city, obstaclesOf(city))
  for (const [k, a] of [[1, 0.2], [0.82, 0.28], [0.6, 0.35]] as const) { dots(ctx, yards, k); ctx.fillStyle = css(mix(lush, earth, 0.15), a); ctx.fill() }
  if (!city.greens.length) return
  trace(ctx, city.greens)
  ctx.fillStyle = css(lush)
  ctx.fill()
  soften(ctx, mix(lush, earth, 0.5), [[5, 0.35], [2.4, 0.5]])
  const { ponds } = obstaclesOf(city)
  for (const [i, g] of city.greens.entries()) {
    const kind = greenKind(city, i), worn = mix(road, earth, 0.45)
    if (kind === 'wood') {
      ctx.save()
      trace(ctx, [g]); ctx.clip()
      ctx.fillStyle = css(mix(mix(lush, [70, 78, 46], 0.62), earth, 0.12)); ctx.fill()
      soften(ctx, lush, [[9, 0.3], [5, 0.35]])
      ctx.restore()
    }
    const way = barrowsIn(city, i)?.way
    if (way) { trace(ctx, [way], false); soften(ctx, worn, [[4, 0.25], [2.6, 0.6]]) }
    const camp = campIn(city, i), field = tourneyIn(city, i)
    if (camp) {
      // Grass is left only under the palisade.
      ctx.save()
      trace(ctx, [g]); ctx.clip()
      const tents = camp.tents.map(t => ({ at: t.at, radius: t.r + 1.9 })), patches = camp.wall ? [{ at: centroid(g), radius: 0 }] : []
      if (patches.length) { ctx.fillStyle = css(mix(lush, worn, 0.72)); ctx.fill() }
      for (const [k, a] of [[1.5, 0.14], [1.15, 0.22], [0.85, 0.3]] as const) { dots(ctx, tents, k); ctx.fillStyle = css(worn, a); ctx.fill() }
      if (camp.chief) for (const [k, a] of [[1.05, 0.3], [0.9, 0.55]] as const) { dots(ctx, [{ at: camp.chief.at, radius: camp.chief.room }], k); ctx.fillStyle = css(worn, a); ctx.fill() }
      ctx.restore()
      for (const w of camp.ways) { trace(ctx, [w.pts], false); soften(ctx, worn, [[w.width + 2, 0.3], [w.width, 0.7]]) }
    }
    if (field) {
      const tents = field.tents.map(t => ({ at: t.at, radius: t.r + 1.4 })), sand = mix(road, [214, 194, 148], 0.6)
      for (const [k, a] of [[1.3, 0.16], [1, 0.26]] as const) { dots(ctx, tents, k); ctx.fillStyle = css(worn, a); ctx.fill() }
      for (const w of field.ways) { trace(ctx, [w.pts], false); soften(ctx, worn, [[w.width + 1.8, 0.2], [w.width, 0.45]]) }
      if (field.ring) for (const [k, a] of [[1.06, 0.3], [0.97, 0.85]] as const) { dots(ctx, [{ at: field.ring.at, radius: field.ring.r }], k); ctx.fillStyle = css(sand, a); ctx.fill() }
      if (field.lists) { const { at, dir: [x, y], long, wide } = field.lists, box = (u: number, v: number): Pt[] => [[-u, -v], [u, -v], [u, v], [-u, v]].map(([a, b]): Pt => [at[0] + x * a! - y * b!, at[1] + y * a! + x * b!]); trace(ctx, [box(long + 1.4, wide + 1.2)]); ctx.fillStyle = css(sand, 0.4); ctx.fill(); trace(ctx, [box(long - 0.2, wide - 0.2)]); ctx.fillStyle = css(sand, 0.92); ctx.fill(); trace(ctx, [box(long - 3, wide * 0.42)]); soften(ctx, shade(sand, 0.82), [[2.6, 0.22], [1.2, 0.25]]) }
    }
    if (kind === 'cemetery') {
      const { at, box: [u0, u1, v0, v1] } = rowsOf(g)
      ctx.save()
      trace(ctx, [g]); ctx.clip()
      trace(ctx, [[at(u0, 0), at(u1, 0)], [at(0, v0), at(0, v1)]], false)
      soften(ctx, mix(road, earth, 0.3), [[AISLE * 2 + 1.4, 0.35], [AISLE * 2, 0.85]])
      ctx.restore()
    }
    if (kind !== 'park') continue
    const c = centroid(g), r = new Rng(43, c[0], c[1]), radius = Math.min(14, lineDistance(c, g, true) * 0.45)
    if (city.given?.greens && (ponds.find(c) || !pointInRing(c, g))) continue
    ctx.beginPath()
    // Winding footpaths meet at a small round place.
    for (let i = 0, k = r.int(0, g.length - 1); i < 4; i++) {
      const p = g[(k + Math.round((i * g.length) / 4)) % g.length]!, bend: Pt = [(p[0] + c[0]) / 2 + (p[1] - c[1]) * 0.16, (p[1] + c[1]) / 2 - (p[0] - c[0]) * 0.16]
      // A path does not lead into a pond.
      if (city.given?.ponds && Array.from({ length: 12 }, (_, s) => bow(p, bend, c, s / 12)).some(q => ponds.find(q))) continue
      ctx.moveTo(p[0], p[1]); ctx.quadraticCurveTo(bend[0], bend[1], c[0], c[1])
    }
    soften(ctx, mix(road, earth, 0.3), [[4.4, 0.35], [2.8, 0.85]])
    dots(ctx, [{ at: c, radius }], 1)
    ctx.fillStyle = css(mix(lush, [196, 206, 120], 0.22)); ctx.fill()
    soften(ctx, mix(road, earth, 0.3), [[4, 0.35], [2.4, 0.85]])
  }
}

/** A point of the bent path from a to c. */
const bow = (a: Pt, b: Pt, c: Pt, t: number): Pt => [0, 1].map(k => (1 - t) ** 2 * a[k]! + 2 * t * (1 - t) * b[k]! + t * t * c[k]!) as unknown as Pt

function shores(ctx: Ctx, city: City, o: StyleOptions, grass: Rgb, road: Rgb): void {
  const sand = mix(road, [226, 208, 164], 0.55), mud = mix(shade(road, 0.86), grass, 0.22), bed = mix(shade(rgb(o.environment.waterColour), 0.8), [120, 110, 80], 0.3)
  const seas = () => trace(ctx, city.water), river = (add: number, c: Rgb, a: number) => {
    // The bank of a canal is dug steep and has no mud.
    for (const r of city.rivers) {
      if (r.canal && add > 0) continue
      trace(ctx, [r.pts], false); ctx.lineWidth = Math.max(1, r.width + add); ctx.strokeStyle = css(c, a); ctx.stroke() }
  }
  for (const m of city.given?.moats ?? []) { trace(ctx, [m.pts], false); ctx.lineCap = 'round'; for (const [add, c, a] of [[2.2, grass, 0.5], [0.4, mix(grass, mud, 0.35), 0.85], [-3.4, mud, 0.8], [-6, mix(mud, bed, 0.6), 0.9]] as const) { ctx.lineWidth = Math.max(0.6, m.width + add); ctx.strokeStyle = css(c, a); ctx.stroke() } ctx.lineCap = 'butt' }
  if (city.given?.ponds) { trace(ctx, city.given.ponds); soften(ctx, mud, [[7, 0.3], [5, 0.45], [2.4, 0.9]]); ctx.fillStyle = css(mix(mud, bed, 0.75)); ctx.fill() }
  if (city.rivers.length) { river(9, mud, 0.3); river(6, mud, 0.45) }
  if (city.water.length) { seas(); soften(ctx, sand, [[20, 0.25], [14, 0.4], [9, 0.7]]) }
  if (city.rivers.length) { river(3, mud, 0.9); river(-6, bed, 0.35); river(-12, bed, 0.5); river(-18, bed, 0.7) }
  if (!city.water.length) return
  // The bed darkens away from the shore: fill it, then lay lighter shallows along the edge.
  ctx.save()
  seas()
  ctx.clip()
  ctx.fillStyle = css(bed)
  ctx.fill()
  soften(ctx, sand, [[34, 0.25], [24, 0.35], [13, 0.8]])
  ctx.restore()
  if (city.rivers.length) river(-14, bed, 0.6)
}
