import * as THREE from 'three'
import { leafyGeometry, type Fineness } from '../build/environment/leafyGeometry.ts'
import type { TreeKind } from '../build/result.ts'
import type { MeshArrays } from '../core/mesh.ts'
import { after, before, hook } from './hook.ts'
import { leafSheet } from './leaves.ts'

/** How far plants of each fineness are seen, in metres from the eye, and how many of them there may be. Where they crowd, the distance shrinks. */
const REACH = { near: 75, far: 640 } as const, MOST = { near: 450, far: 2800 } as const
/** The lists are made with this much to spare and made again when the eye has moved further than that, metres. */
const SPARE = 6
const BINS = 96

const NOISE = 'fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(0.06711, 0.00584))))'
/** Share of the pixels that leafy models take over at a distance: x = by the finest ones, y = by any. */
const HEAD = `uniform vec3 leafRange; flat varying vec2 vLeafy;`
const TAKE = /* glsl */ `
{ float away = distance(cameraPosition, (modelMatrix * vec4(instanceMatrix[3].xyz, 1.0)).xyz); vLeafy = leafRange.z * (1.0 - smoothstep(vec2(0.78, 0.84) * leafRange.xy, leafRange.xy, vec2(away))); }`
/** A vertex outside the picture; a triangle of them costs nothing more. */
const GONE = 'gl_Position = vec4(2.0, 2.0, 2.0, 1.0);'

interface Source { kind: TreeKind; mesh: THREE.InstancedMesh; away: Float32Array }
interface Layer { mesh: THREE.InstancedMesh; count: number }

/** Trees with twigs and leaves in place of the simple ones near the eye. The simple ones stay for the distance, for shadows and for files. */
export class Plants {
  readonly group = new THREE.Group()
  private readonly range = { value: new THREE.Vector3(0, 0, 0) }
  private readonly materials: Record<Fineness, THREE.MeshStandardMaterial>
  private readonly layers: Record<Fineness, Map<TreeKind, Layer>> = { near: new Map(), far: new Map() }
  private readonly shape: (a: MeshArrays) => THREE.BufferGeometry
  private readonly sun: { value: THREE.Vector3 }
  private readonly shapes = new Map<string, THREE.BufferGeometry>()
  private sources: Source[] = []
  private readonly at = new THREE.Vector3(Infinity, 0, 0)
  private sheet: THREE.Texture | null = null
  private live = false

  /** `finish` lets the weather and the lamps act on a material. */
  constructor(shape: (a: MeshArrays) => THREE.BufferGeometry, sun: { value: THREE.Vector3 }, finish: (m: THREE.MeshStandardMaterial) => void) {
    this.shape = shape
    this.sun = sun
    this.group.visible = false
    this.materials = { near: this.material('near', finish), far: this.material('far', finish) }
  }

  private material(fine: Fineness, finish: (m: THREE.MeshStandardMaterial) => void): THREE.MeshStandardMaterial {
    const m = leafMaterial()
    finish(m)
    hook(m, `leafy ${fine}`, s => {
      Object.assign(s.uniforms, { leafRange: this.range, sunWay: this.sun })
      s.vertexShader = after(s.vertexShader, 'common', `${HEAD}\nuniform vec3 sunWay;`)
      // The simple crown throws the shadow. Leaves look for it a little closer to the sun, or it would lie on its own lit side.
      s.vertexShader = after(before(s.vertexShader, 'shadowmap_vertex', 'worldPosition.xyz += sunWay * length(instanceMatrix[0].xyz) * 0.46;'), 'shadowmap_vertex', `${TAKE}\nif (${fine === 'near' ? 'vLeafy.x <= 0.0' : 'vLeafy.y <= 0.0 || vLeafy.x >= 1.0'}) ${GONE}`)
      s.fragmentShader = before(after(s.fragmentShader, 'common', HEAD), 'map_fragment', `{ float n = ${NOISE}; if (${fine === 'near' ? 'n >= vLeafy.x' : 'n < vLeafy.x || n >= vLeafy.y'}) discard; }`)
    })
    return m
  }

  /** Makes room in the material of the simple trees. */
  thin(m: THREE.Material): void {
    hook(m, 'thinned', s => {
      s.uniforms.leafRange = this.range
      s.vertexShader = after(after(s.vertexShader, 'common', HEAD), 'shadowmap_vertex', `${TAKE}\nif (vLeafy.y >= 1.0) ${GONE}`)
      s.fragmentShader = before(after(s.fragmentShader, 'common', HEAD), 'map_fragment', `if (${NOISE} < vLeafy.y) discard;`)
    })
  }

  /** The leaves of all plants, painted on first use. */
  get leaves(): THREE.Texture { return (this.sheet ??= leafSheet()) }

  /** Takes over the trees of a city; without them nothing leafy is kept. */
  take(trees: readonly THREE.InstancedMesh[]): void {
    this.sources = trees.map(mesh => ({ mesh, kind: mesh.userData.kind as TreeKind, away: new Float32Array(mesh.count) }))
    this.renew()
    if (!trees.length) return
    for (const m of Object.values(this.materials)) m.map = this.leaves
    for (const kind of new Set(this.sources.map(s => s.kind))) for (const fine of ['near', 'far'] as const) this.layer(fine, kind, 16)
  }

  /** Something was hidden or came back. */
  renew(): void { this.at.x = Infinity }

  /** Shows leafy plants; off, the simple ones are everywhere. */
  set on(on: boolean) {
    this.live = on
    if (!on) this.show(false)
    this.renew()
  }
  get on(): boolean { return this.live }
  show(on: boolean): void { this.group.visible = on && this.live; this.range.value.z = this.group.visible ? 1 : 0 }

  private layer(fine: Fineness, kind: TreeKind, room: number): Layer {
    const all = this.layers[fine], old = all.get(kind)
    if (old && old.mesh.instanceMatrix.count >= room) return old
    const id = `${fine} ${kind}`, shape = this.shapes.get(id) ?? this.shape(leafyGeometry(kind, fine)), mesh = new THREE.InstancedMesh(shape, this.materials[fine], Math.ceil(room * 1.4))
    this.shapes.set(id, shape)
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(mesh.count * 3), 3)
    mesh.count = 0
    mesh.frustumCulled = false
    mesh.receiveShadow = true
    if (old) { this.group.remove(old.mesh); old.mesh.dispose() }
    const made = { mesh, count: 0 }
    all.set(kind, made)
    this.group.add(mesh)
    return made
  }

  /** Sorts the plants by their distance from the eye, given in the space of the page. */
  update(eye: THREE.Vector3): void {
    if (!this.live || this.at.distanceTo(eye) < SPARE - 1) return
    this.at.copy(eye)
    const ex = eye.x, ey = -eye.z, ez = eye.y, count = { near: new Uint32Array(BINS), far: new Uint32Array(BINS) }
    for (const { mesh, away } of this.sources) {
      const m = mesh.instanceMatrix.array
      for (let i = 0, k = 12; i < away.length; i++, k += 16) {
        const d = (away[i] = Math.hypot(m[k]! - ex, m[k + 1]! - ey, m[k + 2]! - ez))
        if (d < REACH.far) { count.far[Math.floor((d / REACH.far) * BINS)]!++; if (d < REACH.near) count.near[Math.floor((d / REACH.near) * BINS)]!++ }
      }
    }
    const reach = (fine: Fineness) => { let n = 0; for (let i = 0; i < BINS; i++) { const c = count[fine][i]!; if (n + c > MOST[fine]) return (REACH[fine] * (i + (MOST[fine] - n) / c)) / BINS; n += c } return REACH[fine] }
    const near = reach('near'), far = Math.max(near, reach('far'))
    this.range.value.set(near, far, this.range.value.z)
    for (const fine of ['near', 'far'] as const) {
      const from = fine === 'near' ? -1 : near * 0.78 - SPARE, to = (fine === 'near' ? near : far) + SPARE, need = new Map<TreeKind, number>()
      for (const { kind, away } of this.sources) { let n = 0; for (const d of away) if (d > from && d < to) n++; if (n) need.set(kind, (need.get(kind) ?? 0) + n) }
      for (const l of this.layers[fine].values()) l.count = 0
      for (const [kind, n] of need) this.layer(fine, kind, n)
      for (const { kind, mesh, away } of this.sources) {
        if (!need.has(kind)) continue
        const l = this.layers[fine].get(kind)!, m = mesh.instanceMatrix.array as Float32Array, c = mesh.instanceColor!.array as Float32Array, tm = l.mesh.instanceMatrix.array as Float32Array, tc = l.mesh.instanceColor!.array as Float32Array
        for (let i = 0; i < away.length; i++) if (away[i]! > from && away[i]! < to) {
          for (let k = 0; k < 16; k++) tm[l.count * 16 + k] = m[i * 16 + k]!
          for (let k = 0; k < 3; k++) tc[l.count * 3 + k] = c[i * 3 + k]!
          l.count++
        }
      }
      for (const { mesh, count: n } of this.layers[fine].values()) {
        mesh.count = n
        mesh.visible = n > 0
        for (const [a, size] of [[mesh.instanceMatrix, 16], [mesh.instanceColor!, 3]] as const) { a.clearUpdateRanges(); a.addUpdateRange(0, n * size); a.needsUpdate = n > 0 }
      }
    }
  }
}

/** Cut-out leaves lit from both sides alike. Small copies keep their cover, so that crowns do not melt away in the distance. */
export function leafMaterial(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, side: THREE.DoubleSide, alphaTest: 0.4, alphaToCoverage: true })
  hook(m, 'leaves', s => {
    s.fragmentShader = after(s.fragmentShader.replace('#include <map_fragment>', /* glsl */ `
      #ifdef USE_MAP
      { vec4 leaf = texture2D(map, vMapUv); vec2 t = vMapUv * 1024.0, x = dFdx(t), y = dFdy(t); leaf.a = min(1.0, leaf.a * (1.0 + 0.24 * max(0.0, 0.5 * log2(max(dot(x, x), dot(y, y)))))); diffuseColor *= leaf; }
      #endif`), 'normal_fragment_begin', 'normal = normalize(vNormal); nonPerturbedNormal = normal;')
  })
  return m
}
