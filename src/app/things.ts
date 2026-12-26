import * as THREE from 'three'
import { thingModel } from '../build/things/models.ts'
import { circlesOf, thing, type PlacedThing, type ThingKind } from '../core/things.ts'
import { Signs } from './signs.ts'
import { surface } from './textures.ts'

/** Metres from the eye within which things of each size class are drawn. */
const RANGE = [320, 620, Infinity] as const
/** The list of drawn things is renewed after the eye moved this far. */
const STEP = 20
const BIN = 6

interface Batch { mesh: THREE.InstancedMesh; range: number; water: boolean; items: number[]; shown: number[] }
export interface Blocker { x: number; y: number; r: number; thing: true }

/** Draws all things of the city: one instanced mesh for every kind and colour variant. */
export class Things {
  /** In map space, like the rest of the city. */
  readonly group = new THREE.Group()
  private list: readonly PlacedThing[] = []
  private matrices = new Float32Array()
  private tints = new Float32Array()
  /** Height of the highest thing. */
  private top = 0
  private readonly batches = new Map<string, Batch>()
  private readonly places = new Map<string, number[]>()
  private readonly bins = new Map<string, Blocker[]>()
  readonly material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 })
  private readonly eye = new THREE.Vector3(Infinity, 0, 0)
  private readonly models = new Map<string, THREE.BufferGeometry>()
  readonly signs: Signs
  /** Colour of flames. */
  readonly fire = { value: new THREE.Vector3(1, 0.68, 0.34) }
  private readonly toGeometry: (a: ReturnType<typeof thingModel>) => THREE.BufferGeometry

  constructor(night: { value: number }, toGeometry: (a: ReturnType<typeof thingModel>) => THREE.BufferGeometry) {
    this.toGeometry = toGeometry
    this.signs = new Signs(night)
    this.group.add(this.signs.mesh)
    const { map, normalMap } = surface('planks')
    this.material.map = map
    this.material.normalMap = normalMap
    // Texture coordinates far below zero mark parts without wood grain and parts that shine at night; see build/things/kit.ts.
    this.material.onBeforeCompile = s => {
      s.uniforms.night = night
      s.uniforms.fireTint = this.fire
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float night;\nuniform vec3 fireTint;')
        .replace('#include <map_fragment>', 'bool grain = vMapUv.x > -20.0;\nvec4 bare = diffuseColor;\n#include <map_fragment>\nif (!grain) diffuseColor = bare;')
        .replace('#include <normal_fragment_maps>', 'vec3 smoothNormal = normal;\n#include <normal_fragment_maps>\nif (!grain) normal = smoothNormal;')
        .replace('#include <emissivemap_fragment>', 'if (vMapUv.x < -150.0) totalEmissiveRadiance += vColor.rgb * fireTint * (0.12 + night * 1.3);')
    }
  }

  /** Boats go up and down with the water and rock on it; at low tide they lie on the bed. */
  float(level: number, time: number, sway: number, bed: (x: number, y: number) => number): void {
    const x = new THREE.Vector3(), y = new THREE.Vector3(), z = new THREE.Vector3()
    for (const b of this.batches.values()) if (b.water) {
      const { array } = b.mesh.instanceMatrix
      b.shown.forEach((i, k) => {
        const t = this.list[i]!, m = this.matrices, o = i * 16, ground = bed(t.x, t.y) + 0.25, free = Math.min(1, Math.max(0, (level - ground) / 0.3)) * sway
        const pitch = Math.sin(time * 0.9 + t.x) * 0.028 * free, roll = Math.sin(time * 1.25 + t.y) * 0.05 * free
        x.set(m[o]!, m[o + 1]!, -pitch).normalize()
        z.crossVectors(x, y.set(m[o + 4]!, m[o + 5]!, roll)).normalize()
        y.crossVectors(z, x)
        array.set([x.x, x.y, x.z, 0, y.x, y.y, y.z, 0, z.x, z.y, z.z, 0, t.x, t.y, Math.max(level, ground) + Math.sin(time * 1.1 + t.x + t.y) * 0.06 * free, 1], k * 16)
      })
      b.mesh.boundingSphere = null
      b.mesh.instanceMatrix.needsUpdate = b.shown.length > 0
    }
  }

  /** The water shows boats and nothing smaller. */
  mirrored(on: boolean): void {
    this.signs.mesh.layers.set(on ? 1 : 0)
    for (const b of this.batches.values()) b.mesh.layers.set(on && !b.water && b.range !== Infinity ? 1 : 0)
  }

  show(list: readonly PlacedThing[]): void {
    this.list = list
    this.prepare(list)
    this.signs.show(list)
    this.top = list.reduce((m, t) => Math.max(m, t.z), 0)
    this.places.clear()
    this.bins.clear()
    const sorted = new Map<string, number[]>()
    list.forEach((t, i) => {
      const { variants = 1, flat, water } = thing(t.kind), key = `${t.kind} ${t.v % variants}`
      push(sorted, key, i)
      push(this.places, t.place, i)
      if (!flat && !water) for (const { at: [x, y], r } of circlesOf(t)) push(this.bins, bin(x, y), { x, y, r: r * 0.85, thing: true })
    })
    for (const [key, b] of this.batches) if ((sorted.get(key)?.length ?? 0) > b.mesh.instanceMatrix.count || !sorted.has(key)) { this.group.remove(b.mesh); b.mesh.dispose(); this.batches.delete(key) }
    for (const [key, items] of sorted) {
      let b = this.batches.get(key)
      if (!b) {
        const [kind, variant] = key.split(' ') as [ThingKind, string]
        let model = this.models.get(key)
        if (!model) this.models.set(key, (model = this.toGeometry(thingModel(kind, Number(variant)))))
        // Some spare room, so that adding one thing does not make a new buffer.
        const mesh = new THREE.InstancedMesh(model, this.material, items.length + 8)
        mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array((items.length + 8) * 3), 3)
        mesh.castShadow = mesh.receiveShadow = true
        mesh.frustumCulled = false
        this.batches.set(key, (b = { mesh, range: RANGE[thing(kind).far], water: thing(kind).water ?? false, items, shown: [] }))
        this.group.add(mesh)
      }
      b.items = items
    }
    this.eye.x = Infinity
  }

  /** Picks what is near enough to be drawn. The eye is in map space. */
  cull(eye: THREE.Vector3): void {
    if (this.eye.distanceTo(eye) < STEP) return
    const first = this.eye.x === Infinity, { x, y, z } = eye
    this.eye.copy(eye)
    for (const b of this.batches.values()) {
      if (b.range === Infinity) { if (first) this.fill(b, b.items); continue }
      const r2 = b.range * b.range, near: number[] = []
      if (z < b.range + this.top) for (const i of b.items) { const t = this.list[i]!, u = t.x - x, v = t.y - y, w = t.z - z; if (u * u + v * v + w * w < r2) near.push(i) }
      // Mostly the same things stay in sight; then the buffers stay too.
      if (first || near.length !== b.shown.length || near.some((i, k) => i !== b.shown[k])) this.fill(b, near)
    }
  }

  private fill(b: Batch, items: number[]): void {
    const { mesh } = b, colour = mesh.instanceColor!
    b.shown = items
    items.forEach((i, k) => { mesh.instanceMatrix.array.set(this.matrices.subarray(i * 16, i * 16 + 16), k * 16); colour.array.set(this.tints.subarray(i * 3, i * 3 + 3), k * 3) })
    mesh.count = items.length
    mesh.visible = items.length > 0
    // Picking measures the instances again.
    mesh.boundingSphere = null
    for (const [a, size] of [[mesh.instanceMatrix, 16], [colour, 3]] as const) { a.clearUpdateRanges(); a.addUpdateRange(0, items.length * size); a.needsUpdate = items.length > 0 }
  }

  /** Places and tints of all things, ready to be copied to the graphics card. */
  private prepare(list: readonly PlacedThing[]): void {
    this.matrices = new Float32Array(list.length * 16)
    this.tints = new Float32Array(list.length * 3)
    list.forEach((t, i) => {
      const c = Math.cos(t.turn), s = Math.sin(t.turn), tone = 0.86 + ((t.v * 37) % 100) / 400
      this.matrices.set([c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, t.x, t.y, t.z, 1], i * 16)
      this.tints.set([tone, tone * (0.97 + (t.v % 7) / 120), tone * (0.94 + (t.v % 11) / 110)], i * 3)
    })
  }

  get all(): readonly PlacedThing[] { return this.list }
  /** Things of a place in the order the worker keeps them. */
  of(place: string): PlacedThing[] { return (this.places.get(place) ?? []).map(i => this.list[i]!) }

  /** Nearest drawn thing on a ray. */
  hit(ray: THREE.Raycaster): { thing: PlacedThing; distance: number } | null {
    const hit = ray.intersectObjects(this.group.children.filter(o => o.visible), false)[0]
    if (!hit) return null
    if (hit.object === this.signs.mesh) return { thing: this.signs.owner(hit.faceIndex!), distance: hit.distance }
    const b = [...this.batches.values()].find(x => x.mesh === hit.object)!
    return { thing: this.list[b.shown[hit.instanceId!]!]!, distance: hit.distance }
  }

  blockers(x: number, y: number): Blocker[] {
    const out: Blocker[] = []
    for (const a of [-BIN, 0, BIN]) for (const b of [-BIN, 0, BIN]) out.push(...(this.bins.get(bin(x + a, y + b)) ?? []))
    return out
  }
}

const bin = (x: number, y: number) => `${Math.floor(x / BIN)},${Math.floor(y / BIN)}`
function push<K, V>(m: Map<K, V[]>, k: K, v: V): void { const l = m.get(k); if (l) l.push(v); else m.set(k, [v]) }
