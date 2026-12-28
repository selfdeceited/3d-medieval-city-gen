import * as THREE from 'three'
import { ACROSS, CELLS, ROWS, type Cell } from '../build/environment/leafyGeometry.ts'
import { Rng } from '../core/random.ts'
import { after, hook } from './hook.ts'
import { leafMaterial } from './plants.ts'

/** Rings of tufts around the place one looks at: metres between tufts, tufts on a side, how much wider and taller they are than near the eye, how far the eye may be. Thin ones stand only where the ring before them ends. */
export const RINGS = [
  { step: 0.36, side: 176, wide: 1, tall: 1, cards: 2, sight: 70 },
  { step: 0.78, side: 176, wide: 1.8, tall: 1.12, cards: 2, sight: 150 },
  { step: 1.75, side: 184, wide: 3.4, tall: 1.25, cards: 1, sight: 260 },
] as const
type Ring = (typeof RINGS)[number]
export const reachOf = ({ step, side }: Pick<Ring, 'step' | 'side'>): number => (side * step) / 2
/** A ring gets lower from this part of its reach on, and the next one grows there. */
export const EDGE = 0.72
/** Metres of a cell of the map that tells what stands below trees. */
const SHADE = 3

/** Maps of the ground that tell where grass grows: the painted land and the distances to roads, one set for the town and one for everything. */
export interface Lawn {
  town: { map: THREE.Texture; zones: THREE.Texture | null; around: THREE.Texture | null; box: readonly [x: number, y: number, w: number, h: number] }
  all: Lawn['town']
}

const PLACE = /* glsl */ `
attribute vec4 spot;
uniform sampler2D airNoise, townMap, townZones, townAround, allMap, allZones, allAround;
uniform vec4 townBox, allBox, ring; uniform vec3 middle; uniform float halfRoad, snowFrom, snowing;
varying vec3 vBlade;
`
/** The way from the picture of grass to another one on the sheet. */
const to = (cell: Cell): string => { const at = (c: Cell) => { const i = CELLS.indexOf(c); return [i % ACROSS, Math.floor(i / ACROSS)] as const }, [x, y] = at(cell), [a, b] = at('grass'); return `vec2(${((x - a) / ACROSS).toFixed(5)}, ${((y - b) / ROWS).toFixed(5)})` }
const GROW = /* glsl */ `
float size = 0.0, high = 1.0, broad = ring.z, own = fract(spot.w), dusk = floor(spot.w) / 3.0; vec3 soilHere = vec3(0.0);
// What is out of the picture needs no look at the maps.
vec4 seenAt = projectionMatrix * modelViewMatrix * vec4(spot.xyz, 1.0);
if (seenAt.w > -2.0 && max(abs(seenAt.x), abs(seenAt.y)) < seenAt.w * 1.05 + 4.0) {
  vec2 land = (spot.xy - townBox.xy) / townBox.zw; vec4 zone, near;
  if (all(greaterThan(land, vec2(0.001))) && all(lessThan(land, vec2(0.999)))) { soilHere = textureLod(townMap, vec2(land.x, 1.0 - land.y), 1.0).rgb; zone = textureLod(townZones, land, 0.0); near = textureLod(townAround, land, 0.0); }
  else { land = (spot.xy - allBox.xy) / allBox.zw; soilHere = textureLod(allMap, vec2(land.x, 1.0 - land.y), 0.0).rgb; zone = textureLod(allZones, land, 0.0); near = textureLod(allAround, land, 0.0); }
  float street = (zone.g * 255.0 - 128.0) / 16.0, square = (zone.b * 255.0 - 128.0) / 16.0, road = halfRoad - (1.0 - zone.r) * 255.0 / 16.0, paved = max(max(street, square), road) + ring.z * 0.28 - 0.28;
  float lush = smoothstep(0.015, 0.13, (soilHere.g - soilHere.r) / max(soilHere.g, 0.02)) * smoothstep(-0.35, -1.5, paved) * smoothstep(0.3, 1.1, near.r * 8.0 + 0.28 - ring.z * 0.28) * step(0.6, spot.z) * step(spot.z, snowFrom - 20.0) * smoothstep(0.75, 0.35, snowing);
  float patchy = textureLod(airNoise, spot.xy / 47.0, 0.0).r, meadow = textureLod(airNoise, spot.xy / 83.0 + 0.37, 0.0).r, away = distance(spot.xy, middle.xy);
  size = lush * smoothstep(1.0, ${EDGE}, away / ring.x) * (ring.y > 0.0 ? smoothstep(${EDGE - 0.08}, 1.0, away / ring.y) : 1.0) * (0.55 + 0.55 * own + 0.55 * smoothstep(0.45, 0.8, patchy));
  size *= step(0.22, size) * step(own, 0.35 + lush);
  size *= step(0.0, min(min(land.x, land.y), min(1.0 - land.x, 1.0 - land.y)));
  vBlade = soilHere * (1.08 + 0.85 * position.z / 0.34) * (0.88 + 0.24 * fract(own * 5.7)) * mix(vec3(1.0), vec3(1.1, 1.0, 0.84), smoothstep(0.55, 0.9, fract(own * 9.1)) * 0.7);
  // Among the grass: ferns below trees, broad leaves, flowers of the meadow, and tall stalks away from houses.
  // Crops are not green enough for them.
  float lot = lush < 0.5 ? 0.5 : fract(own * 53.7), open = smoothstep(0.85, 1.0, near.r);
  if (lot < 0.38 * step(0.5, dusk)) { vMapUv += ${to('fern')}; size *= 1.35; high = 1.25; vBlade *= vec3(0.74, 1.0, 0.62); }
  else if (lot > 0.955 - 0.08 * dusk) { vMapUv += ${to('herb')}; size *= 0.95; high = 0.85; vBlade *= vec3(0.8, 1.04, 0.68); }
  else if (dusk < 0.6 && lot > 0.93 - 0.3 * smoothstep(0.5, 0.72, meadow)) { vMapUv += ${to('wild')} ; size *= 1.05; high = 1.2; broad = min(broad, 2.0); vBlade = vec3(0.62 + 0.3 * position.z / 0.34); }
  else if (dusk < 0.3 && lot < 0.24 * open * smoothstep(0.5, 0.8, patchy)) { vMapUv += ${to('tall')}; high = 1.65; vBlade *= vec3(1.06, 0.93, 0.78); }
}
vec2 turnAt = vec2(cos(own * 6.2832), sin(own * 6.2832));
transformed = vec3(mat2(turnAt.x, turnAt.y, -turnAt.y, turnAt.x) * position.xy * size * broad, position.z * size * high * ring.w);
float sway = 0.5 + 0.5 * sin(airTime * (1.3 + wind.z) - dot(spot.xy, wind.xy) * 0.55 + own * 2.0);
transformed.xy += wind.xy * wind.z * position.z * position.z * size * high * (0.35 + 0.75 * sway);
transformed += spot.xyz;
`
const texture = () => ({ value: null as THREE.Texture | null })

/** One ring. Its tufts lie in a grid that is wound around a torus: when it moves, only the new edge is laid. */
class Belt {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.MeshStandardMaterial>
  readonly ring: Ring
  private readonly spots: THREE.InstancedBufferAttribute
  /** Which place of the map a tuft stands for now. */
  private readonly keys: Float64Array
  private readonly at = new THREE.Vector2(Infinity, 0)
  /** Reach, reach of the ring before while it is seen, width and height. */
  private readonly shape: { value: THREE.Vector4 }

  constructor(ring: Ring, shared: Record<string, THREE.IUniform>, finish: (m: THREE.MeshStandardMaterial) => void) {
    const { side, cards } = ring, g = new THREE.InstancedBufferGeometry(), pos: number[] = [], uvs: number[] = [], up: number[] = [], index: number[] = [], cell = CELLS.indexOf('grass')
    this.ring = ring
    for (const [k, turn] of [0.2, 1.7].slice(0, cards).entries()) { const c = Math.cos(turn), s = Math.sin(turn); for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]] as const) { const w = (u - 0.5) * 0.56; pos.push(c * w, s * w, v * 0.36 - 0.02); up.push(0, 0, 1); uvs.push((cell % ACROSS + 0.03 + u * 0.94) / ACROSS, (Math.floor(cell / ACROSS) + 0.97 - v * 0.94) / ROWS) } index.push(k * 4, k * 4 + 1, k * 4 + 2, k * 4, k * 4 + 2, k * 4 + 3) }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(up, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.setIndex(index)
    this.keys = new Float64Array(side * side).fill(NaN)
    this.spots = new THREE.InstancedBufferAttribute(new Float32Array(side * side * 4), 4)
    g.setAttribute('spot', this.spots)
    g.instanceCount = side * side
    const m = leafMaterial(), shape = (this.shape = { value: new THREE.Vector4(reachOf(ring), 0, ring.wide, ring.tall) })
    m.vertexColors = false
    hook(m, 'grass', s => {
      Object.assign(s.uniforms, shared, { ring: shape })
      s.vertexShader = after(after(s.vertexShader, 'common', PLACE), 'begin_vertex', GROW)
      s.fragmentShader = after(s.fragmentShader, 'common', 'varying vec3 vBlade;').replace('vec4 diffuseColor = vec4( diffuse, opacity );', 'vec4 diffuseColor = vec4(vBlade, 1.0);')
    })
    finish(m)
    this.mesh = new THREE.Mesh(g, m)
    this.mesh.frustumCulled = false
    this.mesh.receiveShadow = true
    this.mesh.visible = false
  }

  /** The land has changed. */
  forget(): void { this.keys.fill(NaN); this.at.x = Infinity }
  /** Starts where the ring before it ends; without one it begins in the middle. */
  begin(from: number): void { this.shape.value.y = from }

  /** Lays the tufts around a new place and tells whether it had to. A ring that is only a little behind can wait for a `turn` of its own, so that a walker feels no jerk. */
  move(x: number, y: number, height: (x: number, y: number) => number, dusk: (x: number, y: number) => number, turn = true): boolean {
    const { keys, spots, ring: { step, side } } = this, behind = Math.hypot(this.at.x - x, this.at.y - y) / step
    if (behind < (turn ? 5 : 10)) return false
    this.at.set(x, y)
    const out = spots.array as Float32Array, i0 = Math.round(x / step) - side / 2, j0 = Math.round(y / step) - side / 2, wrap = (v: number) => ((v % side) + side) % side
    for (let j = j0; j < j0 + side; j++) for (let i = i0; i < i0 + side; i++) {
      const k = wrap(j) * side + wrap(i), key = j * 1e6 + i
      if (keys[k] === key) continue
      keys[k] = key
      const r = new Rng(411, i, j), px = (i + r.range(-0.5, 0.5)) * step, py = (j + r.range(-0.5, 0.5)) * step
      out[k * 4] = px; out[k * 4 + 1] = py; out[k * 4 + 2] = height(px, py); out[k * 4 + 3] = dusk(px, py) + Math.min(0.998, r.next())
    }
    spots.needsUpdate = true
    return true
  }
}

/** Grass and small plants around the place one looks at. They stand only where the painted ground is green and take its colour. */
export class Grass {
  readonly group = new THREE.Group()
  private readonly own = {
    townMap: texture(), townZones: texture(), townAround: texture(), allMap: texture(), allZones: texture(), allAround: texture(),
    townBox: { value: new THREE.Vector4(0, 0, 1, 1) }, allBox: { value: new THREE.Vector4(0, 0, 1, 1) }, middle: { value: new THREE.Vector3() }, halfRoad: { value: 4 }, snowFrom: { value: 1e6 },
  }
  private readonly belts: readonly Belt[]
  /** How dark it is below trees, 0 to 3. */
  private shade = { x0: 0, y0: 0, nx: 0, ny: 0, dark: new Uint8Array(0) }
  live = false

  constructor(finish: (m: THREE.MeshStandardMaterial) => void) {
    this.belts = RINGS.map(r => new Belt(r, this.own, finish))
    this.group.add(...this.belts.map(b => b.mesh))
  }

  /** The picture of the leaves. */
  set leaves(map: THREE.Texture | null) { for (const b of this.belts) b.mesh.material.map = map }
  hide(): void { for (const b of this.belts) b.mesh.visible = false }
  /** One of them is enough to make the program ready for all. */
  get meshes(): THREE.Mesh[] { return this.belts.map(b => b.mesh) }

  style(halfRoad: number, snowFrom: number): void { this.own.halfRoad.value = halfRoad; this.own.snowFrom.value = snowFrom }

  /** New maps or new land. */
  lay({ town, all }: Lawn): void {
    const u = this.own
    u.townMap.value = town.map; u.townZones.value = town.zones; u.townAround.value = town.around; u.townBox.value.set(...town.box)
    u.allMap.value = all.map; u.allZones.value = all.zones; u.allAround.value = all.around; u.allBox.value.set(...all.box)
    for (const b of this.belts) b.forget()
  }

  /** Below these crowns, x, y and radius in turn, ferns grow instead of flowers. */
  under(crowns: readonly number[]): void {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
    for (let i = 0; i < crowns.length; i += 3) { x0 = Math.min(x0, crowns[i]!); x1 = Math.max(x1, crowns[i]!); y0 = Math.min(y0, crowns[i + 1]!); y1 = Math.max(y1, crowns[i + 1]!) }
    if (!crowns.length) { this.shade = { x0: 0, y0: 0, nx: 0, ny: 0, dark: new Uint8Array(0) }; return }
    x0 -= 12; y0 -= 12
    const nx = Math.ceil((x1 + 12 - x0) / SHADE), ny = Math.ceil((y1 + 12 - y0) / SHADE), dark = new Uint8Array(nx * ny)
    for (let i = 0; i < crowns.length; i += 3) {
      const [x, y, r] = [crowns[i]!, crowns[i + 1]!, crowns[i + 2]!], reach = r + SHADE * 0.7
      for (let b = Math.max(0, Math.floor((y - reach - y0) / SHADE)); b <= Math.min(ny - 1, (y + reach - y0) / SHADE); b++) for (let a = Math.max(0, Math.floor((x - reach - x0) / SHADE)); a <= Math.min(nx - 1, (x + reach - x0) / SHADE); a++) {
        const d = Math.hypot(x0 + (a + 0.5) * SHADE - x, y0 + (b + 0.5) * SHADE - y), k = b * nx + a
        if (d < reach) dark[k] = Math.min(3, dark[k]! + (d < r ? 2 : 1))
      }
    }
    this.shade = { x0, y0, nx, ny, dark }
    for (const b of this.belts) b.forget()
  }
  private readonly dusk = (x: number, y: number): number => { const { x0, y0, nx, ny, dark } = this.shade, a = Math.floor((x - x0) / SHADE), b = Math.floor((y - y0) / SHADE); return a < 0 || b < 0 || a >= nx || b >= ny ? 0 : dark[b * nx + a]! }

  /** Moves the rings to a place of the map; `far` is the way from the eye to it. */
  update(x: number, y: number, far: number, height: (x: number, y: number) => number): void {
    const ready = this.live && this.own.townMap.value !== null && this.own.townZones.value !== null
    this.own.middle.value.set(x, y, 0)
    let from = 0, turn = true
    for (const b of this.belts) {
      b.mesh.visible = ready && far < b.ring.sight
      if (!b.mesh.visible) continue
      b.begin(from)
      if (b.move(x, y, height, this.dusk, turn)) turn = false
      from = reachOf(b.ring)
    }
  }
}
