import * as THREE from 'three'
import { ACROSS, CELLS } from '../build/environment/leafyGeometry.ts'
import { Rng } from '../core/random.ts'
import { after, hook } from './hook.ts'
import { leafMaterial } from './plants.ts'

/** Metres between tufts, and tufts on a side of the patch around the place one looks at. */
const STEP = 0.46, SIDE = 184, REACH = (SIDE * STEP) / 2
/** From further away nobody sees blades, metres. */
const SIGHT = 120

/** Maps of the ground that tell where grass grows: the painted land and the distances to roads, one set for the town and one for everything. */
export interface Lawn {
  town: { map: THREE.Texture; zones: THREE.Texture | null; around: THREE.Texture | null; box: readonly [x: number, y: number, w: number, h: number] }
  all: Lawn['town']
}

const PLACE = /* glsl */ `
attribute vec4 spot;
uniform sampler2D airNoise, townMap, townZones, townAround, allMap, allZones, allAround;
uniform vec4 townBox, allBox; uniform vec3 middle; uniform float halfRoad, snowFrom, snowing;
varying vec3 vBlade;
`
const GROW = /* glsl */ `
vec2 land = (spot.xy - townBox.xy) / townBox.zw; vec3 soilHere; vec4 zone, near;
if (all(greaterThan(land, vec2(0.001))) && all(lessThan(land, vec2(0.999)))) { soilHere = textureLod(townMap, vec2(land.x, 1.0 - land.y), 1.0).rgb; zone = textureLod(townZones, land, 0.0); near = textureLod(townAround, land, 0.0); }
else { land = (spot.xy - allBox.xy) / allBox.zw; soilHere = textureLod(allMap, vec2(land.x, 1.0 - land.y), 0.0).rgb; zone = textureLod(allZones, land, 0.0); near = textureLod(allAround, land, 0.0); }
float street = (zone.g * 255.0 - 128.0) / 16.0, square = (zone.b * 255.0 - 128.0) / 16.0, road = halfRoad - (1.0 - zone.r) * 255.0 / 16.0, paved = max(max(street, square), road);
float lush = smoothstep(0.015, 0.13, (soilHere.g - soilHere.r) / max(soilHere.g, 0.02)) * smoothstep(-0.35, -1.5, paved) * smoothstep(0.3, 1.1, near.r * 8.0) * step(0.6, spot.z) * step(spot.z, snowFrom - 20.0) * smoothstep(0.75, 0.35, snowing);
float patchy = texture2D(airNoise, spot.xy / 47.0).r, own = fract(spot.w * 17.31), size = lush * smoothstep(1.0, 0.72, distance(spot.xy, middle.xy) / ${REACH.toFixed(1)}) * (0.55 + 0.55 * own + 0.55 * smoothstep(0.45, 0.8, patchy));
size *= step(0.22, size) * step(own, 0.35 + lush);
size *= step(0.0, min(min(land.x, land.y), min(1.0 - land.x, 1.0 - land.y)));
vec2 turnAt = vec2(cos(spot.w * 6.2832), sin(spot.w * 6.2832));
transformed = vec3(mat2(turnAt.x, turnAt.y, -turnAt.y, turnAt.x) * position.xy * size, position.z * size);
float sway = 0.5 + 0.5 * sin(airTime * (1.3 + wind.z) - dot(spot.xy, wind.xy) * 0.55 + spot.w * 2.0);
transformed.xy += wind.xy * wind.z * position.z * position.z * size * (0.35 + 0.75 * sway);
transformed += spot.xyz;
vBlade = soilHere * (1.08 + 0.85 * position.z / 0.34) * (0.88 + 0.24 * fract(spot.w * 5.7)) * mix(vec3(1.0), vec3(1.1, 1.0, 0.84), smoothstep(0.55, 0.9, fract(spot.w * 9.1)) * 0.7);
`

/** Blades of grass around the place one looks at. They stand only where the painted ground is green and take its colour. */
export class Grass {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.MeshStandardMaterial>
  private readonly own = {
    townMap: { value: null as THREE.Texture | null }, townZones: { value: null as THREE.Texture | null }, townAround: { value: null as THREE.Texture | null }, allMap: { value: null as THREE.Texture | null }, allZones: { value: null as THREE.Texture | null }, allAround: { value: null as THREE.Texture | null },
    townBox: { value: new THREE.Vector4(0, 0, 1, 1) }, allBox: { value: new THREE.Vector4(0, 0, 1, 1) }, middle: { value: new THREE.Vector3() }, halfRoad: { value: 4 }, snowFrom: { value: 1e6 },
  }
  private readonly spots: THREE.InstancedBufferAttribute
  /** Which place of the map a tuft stands for now. */
  private readonly keys = new Float64Array(SIDE * SIDE).fill(NaN)
  private readonly at = new THREE.Vector2(Infinity, 0)
  live = false

  constructor(finish: (m: THREE.MeshStandardMaterial) => void) {
    const g = new THREE.InstancedBufferGeometry(), pos: number[] = [], uvs: number[] = [], up: number[] = [], index: number[] = [], cell = CELLS.indexOf('grass')
    for (const [k, turn] of [0.2, 1.7].entries()) { const c = Math.cos(turn), s = Math.sin(turn); for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]] as const) { const w = (u - 0.5) * 0.56; pos.push(c * w, s * w, v * 0.36 - 0.02); up.push(0, 0, 1); uvs.push((cell % ACROSS + 0.03 + u * 0.94) / ACROSS, (Math.floor(cell / ACROSS) + 0.97 - v * 0.94) / ACROSS) } index.push(k * 4, k * 4 + 1, k * 4 + 2, k * 4, k * 4 + 2, k * 4 + 3) }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(up, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.setIndex(index)
    this.spots = new THREE.InstancedBufferAttribute(new Float32Array(SIDE * SIDE * 4), 4)
    g.setAttribute('spot', this.spots)
    g.instanceCount = SIDE * SIDE
    const m = leafMaterial()
    m.vertexColors = false
    hook(m, 'grass', s => {
      Object.assign(s.uniforms, this.own)
      s.vertexShader = after(after(s.vertexShader, 'common', PLACE), 'begin_vertex', GROW)
      s.fragmentShader = after(s.fragmentShader, 'common', 'varying vec3 vBlade;').replace('vec4 diffuseColor = vec4( diffuse, opacity );', 'vec4 diffuseColor = vec4(vBlade, 1.0);')
    })
    finish(m)
    this.mesh = new THREE.Mesh(g, m)
    this.mesh.frustumCulled = false
    this.mesh.receiveShadow = true
    this.mesh.visible = false
  }

  style(halfRoad: number, snowFrom: number): void { this.own.halfRoad.value = halfRoad; this.own.snowFrom.value = snowFrom }

  /** New maps or new land. */
  lay({ town, all }: Lawn): void {
    const u = this.own
    u.townMap.value = town.map; u.townZones.value = town.zones; u.townAround.value = town.around; u.townBox.value.set(...town.box)
    u.allMap.value = all.map; u.allZones.value = all.zones; u.allAround.value = all.around; u.allBox.value.set(...all.box)
    this.keys.fill(NaN)
    this.at.x = Infinity
  }

  /** Moves the patch to a place of the map; `far` is the way from the eye to it. */
  update(x: number, y: number, far: number, height: (x: number, y: number) => number): void {
    this.mesh.visible = this.live && far < SIGHT && this.own.townMap.value !== null && this.own.townZones.value !== null
    if (!this.mesh.visible) return
    this.own.middle.value.set(x, y, 0)
    if (Math.hypot(this.at.x - x, this.at.y - y) < 2.5) return
    this.at.set(x, y)
    const { keys } = this, out = this.spots.array as Float32Array, i0 = Math.round(x / STEP) - SIDE / 2, j0 = Math.round(y / STEP) - SIDE / 2, wrap = (v: number) => ((v % SIDE) + SIDE) % SIDE
    for (let j = j0; j < j0 + SIDE; j++) for (let i = i0; i < i0 + SIDE; i++) {
      const k = wrap(j) * SIDE + wrap(i), key = j * 1e6 + i
      if (keys[k] === key) continue
      keys[k] = key
      const r = new Rng(411, i, j), px = (i + r.range(-0.5, 0.5)) * STEP, py = (j + r.range(-0.5, 0.5)) * STEP
      out[k * 4] = px; out[k * 4 + 1] = py; out[k * 4 + 2] = height(px, py); out[k * 4 + 3] = r.next()
    }
    this.spots.needsUpdate = true
  }
}
