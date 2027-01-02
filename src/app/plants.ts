import * as THREE from 'three'
import { leafyGeometry, ROWS } from '../build/environment/leafyGeometry.ts'
import { treeGeometry } from '../build/environment/treeGeometry.ts'
import type { TreeKind } from '../build/result.ts'
import type { MeshArrays } from '../core/mesh.ts'
import { after, before, hook } from './hook.ts'
import { leafSheet } from './leaves.ts'

/** What stands near the eye in place of the lean models: `near` and `far` have leaves, `full` is the plain model with all its facets. */
const LAYERS = ['near', 'far', 'full'] as const
type Layer = (typeof LAYERS)[number]
/** How far plants of each layer are seen, in metres from the eye for a plant of a usual size, and how many of them there may be around. Where they crowd, the distance shrinks. */
const REACH: Record<Layer, number> = { near: 75, far: 560, full: 260 }, MOST: Record<Layer, number> = { near: 400, far: 2600, full: 1800 }
/** The lists are made again when the eye has moved further than this, metres, or has turned further than that, as a cosine. */
const SPARE = 6, TURNED = Math.cos(0.14)
/** Plants this near are kept whichever way one looks. */
const ABOUT = 14
const BINS = 96
/** Small plants give way to the lean ones sooner, large ones later. */
const USUAL = 6, NEARER = 2.2, FURTHER = 0.45

const NOISE = 'fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(0.06711, 0.00584))))'
/** leafRange: how far the first and the second layer go and what is on: 0 nothing, 1 layers that melt into each other, 2 one layer that ends at once. vLeafy: share of the pixels that the first layer takes and that both take. It is the same for a whole plant, but not declared `flat`: on Windows the browser would send every triangle through a geometry shader for that, and a frame would take twice as long. */
const HEAD = `uniform vec3 leafRange; varying vec2 vLeafy;`
const TAKE = /* glsl */ `
{ float away = distance(cameraPosition, (modelMatrix * vec4(instanceMatrix[3].xyz, 1.0)).xyz) * clamp(${USUAL.toFixed(1)} / length(instanceMatrix[0].xyz), ${FURTHER}, ${NEARER}); vLeafy = leafRange.z > 1.5 ? vec2(0.0, step(away, leafRange.y)) : leafRange.z * (1.0 - smoothstep(vec2(0.78, 0.84) * leafRange.xy, leafRange.xy, vec2(away))); }`
/** A vertex outside the picture; a triangle of them costs nothing more. */
const GONE = 'gl_Position = vec4(2.0, 2.0, 2.0, 1.0);'

interface Source { kind: TreeKind; mesh: THREE.InstancedMesh; away: Float32Array; /** 1 where the eye may see it. */ seen: Uint8Array }
interface Rows { mesh: THREE.InstancedMesh; count: number }

/** Finer trees in place of the lean ones near the eye. The lean ones stay for the distance, for shadows and for the mirror in the water. */
export class Plants {
  readonly group = new THREE.Group()
  private readonly range = { value: new THREE.Vector3(0.01, 0.01, 0) }
  private readonly materials: Record<Layer, THREE.MeshStandardMaterial>
  private readonly layers: Record<Layer, Map<TreeKind, Rows>> = { near: new Map(), far: new Map(), full: new Map() }
  private readonly shape: (a: MeshArrays) => THREE.BufferGeometry
  private readonly sun: { value: THREE.Vector3 }
  private readonly shapes = new Map<string, THREE.BufferGeometry>()
  private sources: Source[] = []
  private readonly at = new THREE.Vector3(Infinity, 0, 0)
  private readonly way = new THREE.Vector3()
  private wide = 0
  private sheet: THREE.Texture | null = null
  private leafy = false
  private cold = false

  /** `finish` lets the weather and the lamps act on a material. */
  constructor(shape: (a: MeshArrays) => THREE.BufferGeometry, sun: { value: THREE.Vector3 }, finish: (m: THREE.MeshStandardMaterial) => void) {
    this.shape = shape
    this.sun = sun
    this.materials = { near: this.material('near', finish), far: this.material('far', finish), full: this.material('full', finish) }
  }

  private material(layer: Layer, finish: (m: THREE.MeshStandardMaterial) => void): THREE.MeshStandardMaterial {
    const full = layer === 'full', m = full ? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }) : leafMaterial()
    finish(m)
    hook(m, `plants ${layer}`, s => {
      Object.assign(s.uniforms, { leafRange: this.range, sunWay: this.sun })
      s.vertexShader = after(s.vertexShader, 'common', `${HEAD}\nuniform vec3 sunWay;`)
      // The lean crown throws the shadow. Leaves look for it a little closer to the sun, or it would lie on its own lit side.
      s.vertexShader = after(before(s.vertexShader, 'shadowmap_vertex', `worldPosition.xyz += sunWay * length(instanceMatrix[0].xyz) * ${full ? '0.12' : '0.46'};`), 'shadowmap_vertex', `${TAKE}\nif (${layer === 'near' ? 'vLeafy.x <= 0.0' : 'vLeafy.y <= 0.0 || vLeafy.x >= 1.0'}) ${GONE}`)
      if (!full) s.fragmentShader = before(after(s.fragmentShader, 'common', HEAD), 'map_fragment', `{ float n = ${NOISE}; if (${layer === 'near' ? 'n >= vLeafy.x' : 'n < vLeafy.x || n >= vLeafy.y'}) discard; }`)
    })
    return m
  }

  /** Makes room in a material of the lean trees. Only one that melts may leave out pixels: this slows the card down. */
  thin(m: THREE.Material, melts: boolean): void {
    hook(m, `thinned ${melts}`, s => {
      s.uniforms.leafRange = this.range
      s.vertexShader = after(after(s.vertexShader, 'common', HEAD), 'shadowmap_vertex', `${TAKE}\nif (vLeafy.y >= 1.0) ${GONE}`)
      if (melts) s.fragmentShader = before(after(s.fragmentShader, 'common', HEAD), 'map_fragment', `if (${NOISE} < vLeafy.y) discard;`)
    })
  }

  /** The leaves of all plants, painted on first use. */
  get leaves(): THREE.Texture { return (this.sheet ??= leafSheet()) }

  /** Takes over the trees of a city. */
  take(trees: readonly THREE.InstancedMesh[]): void {
    this.sources = trees.map(mesh => ({ mesh, kind: mesh.userData.kind as TreeKind, away: new Float32Array(mesh.count), seen: new Uint8Array(mesh.count) }))
    this.renew()
  }

  /** Meshes to make programs for before they are shown: with leaves or without. */
  ready(leafy: boolean): THREE.Object3D[] {
    if (leafy) for (const l of ['near', 'far'] as const) this.materials[l].map = this.leaves
    const kinds = new Set(this.sources.map(s => s.kind))
    return (leafy ? ['near', 'far'] as const : ['full'] as const).flatMap(l => [...kinds].map(kind => this.rows(l, kind, 16).mesh))
  }

  /** Something was hidden or came back. */
  renew(): void { this.at.x = Infinity }

  /** Trees with leaves, or the plain ones with all their facets. */
  set on(on: boolean) { this.leafy = on; this.renew() }
  get on(): boolean { return this.leafy }
  show(on: boolean): void { this.group.visible = on; this.range.value.z = on ? (this.leafy ? 1 : 2) : 0 }

  /** Without leaves, as in the snow. */
  set winter(on: boolean) {
    if (on === this.cold) return
    this.cold = on
    for (const l of LAYERS) for (const [kind, { mesh }] of this.layers[l]) mesh.geometry = this.model(l, kind)
  }
  get winter(): boolean { return this.cold }

  /** The model of a kind with all its facets. */
  full(kind: TreeKind): THREE.BufferGeometry { return this.model('full', kind) }

  private model(layer: Layer, kind: TreeKind): THREE.BufferGeometry {
    const id = `${layer} ${kind} ${this.cold}`, known = this.shapes.get(id)
    if (known) return known
    const made = this.shape(layer === 'full' ? treeGeometry(kind, this.cold) : leafyGeometry(kind, layer, this.cold))
    this.shapes.set(id, made)
    return made
  }

  private rows(layer: Layer, kind: TreeKind, room: number): Rows {
    const all = this.layers[layer], old = all.get(kind)
    if (old && old.mesh.instanceMatrix.count >= room) return old
    const mesh = new THREE.InstancedMesh(this.model(layer, kind), this.materials[layer], Math.ceil(room * 1.4))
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

  /** Sorts the plants by their distance from the eye and leaves out those behind it. */
  update(camera: THREE.PerspectiveCamera): void {
    const eye = camera.position, look = camera.getWorldDirection(new THREE.Vector3()), up = Math.tan((camera.fov * Math.PI) / 360), wide = Math.atan(up * Math.hypot(1, camera.aspect))
    if (this.at.distanceTo(eye) < SPARE - 1 && this.way.dot(look) > TURNED && Math.abs(wide - this.wide) < 0.02) return
    this.at.copy(eye)
    this.way.copy(look)
    this.wide = wide
    const mine: readonly Layer[] = this.leafy ? ['near', 'far'] : ['full'], first = mine[0]!, last = mine.at(-1)!
    // A cone around the picture, wider by what one may turn and by the crown of a tree.
    const cone = Math.cos(Math.min(Math.PI, wide + 0.3)), ex = eye.x, ey = -eye.z, ez = eye.y, lx = look.x, ly = -look.z, lz = look.y, count = mine.map(() => new Uint32Array(BINS))
    for (const { mesh, away, seen } of this.sources) {
      const m = mesh.instanceMatrix.array
      for (let i = 0, k = 0; i < away.length; i++, k += 16) {
        const dx = m[k + 12]! - ex, dy = m[k + 13]! - ey, dz = m[k + 14]! - ez, d = Math.hypot(dx, dy, dz), size = Math.hypot(m[k]!, m[k + 1]!, m[k + 2]!), eff = (away[i] = d * Math.max(FURTHER, Math.min(NEARER, USUAL / size)))
        seen[i] = d < ABOUT + size || dx * lx + dy * ly + dz * lz > cone * d ? 1 : 0
        mine.forEach((l, n) => { if (eff < REACH[l]) count[n]![Math.floor((eff / REACH[l]) * BINS)]!++ })
      }
    }
    // All plants around count, also those behind: turning the head must not change what a tree looks like.
    const reach = (l: Layer) => { const c = count[mine.indexOf(l)]!; let n = 0; for (let i = 0; i < BINS; i++) { if (n + c[i]! > MOST[l]) return (REACH[l] * (i + (MOST[l] - n) / c[i]!)) / BINS; n += c[i]! } return REACH[l] }
    const near = this.leafy ? reach(first) : 0.01, far = Math.max(near, reach(last)), spare = SPARE * NEARER
    this.range.value.set(near, far, this.range.value.z)
    for (const l of LAYERS) {
      const all = this.layers[l], used = mine.includes(l)
      for (const r of all.values()) { r.count = 0; r.mesh.visible = false }
      if (!used) continue
      const from = l === 'far' ? near * 0.78 - spare : -1, to = (l === 'near' ? near : far) + spare, need = new Map<TreeKind, number>()
      for (const { kind, away, seen } of this.sources) { let n = 0; for (let i = 0; i < away.length; i++) if (seen[i] && away[i]! > from && away[i]! < to) n++; if (n) need.set(kind, (need.get(kind) ?? 0) + n) }
      for (const [kind, n] of need) this.rows(l, kind, n)
      for (const { kind, mesh, away, seen } of this.sources) {
        if (!need.has(kind)) continue
        const r = all.get(kind)!, m = mesh.instanceMatrix.array as Float32Array, c = mesh.instanceColor!.array as Float32Array, tm = r.mesh.instanceMatrix.array as Float32Array, tc = r.mesh.instanceColor!.array as Float32Array
        for (let i = 0; i < away.length; i++) if (seen[i] && away[i]! > from && away[i]! < to) {
          for (let k = 0; k < 16; k++) tm[r.count * 16 + k] = m[i * 16 + k]!
          for (let k = 0; k < 3; k++) tc[r.count * 3 + k] = c[i * 3 + k]!
          r.count++
        }
      }
      for (const { mesh, count: n } of all.values()) {
        mesh.count = n
        mesh.visible = n > 0
        for (const [a, size] of [[mesh.instanceMatrix, 16], [mesh.instanceColor!, 3]] as const) { a.clearUpdateRanges(); if (n) { a.addUpdateRange(0, n * size); a.needsUpdate = true } }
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
      { vec4 leaf = texture2D(map, vMapUv); vec2 t = vMapUv * vec2(1024.0, ${(256 * ROWS).toFixed(1)}), x = dFdx(t), y = dFdy(t); leaf.a = min(1.0, leaf.a * (1.0 + 0.24 * max(0.0, 0.5 * log2(max(dot(x, x), dot(y, y)))))); diffuseColor *= leaf; }
      #endif`), 'normal_fragment_begin', 'normal = normalize(vNormal); nonPerturbedNormal = normal;')
  })
  return m
}
