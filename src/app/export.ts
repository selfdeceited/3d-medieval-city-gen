import type { TreeKind } from '../build/result.ts'
import { tr } from '../core/lang.ts'
import * as THREE from 'three'
import { writeGlb, type GlbMaterial, type GlbNode, type GlbPrimitive, type GlbScene } from '../core/glb.ts'
import { thing } from '../core/things.ts'
import type { Groups } from './engine.ts'
import type { CityScene } from './scene.ts'

/** Shades of the leaves: every tree of a file takes the nearest one. */
const SHADES = 4
/** Pixels on a metre of the ground, and the longest side of its pictures. */
const TOWN = { fine: 6, most: 8192 }, LAND = { fine: 2, most: 4096 }
const breath = () => new Promise<void>(ok => setTimeout(ok))

type Attribute = THREE.BufferAttribute | THREE.InterleavedBufferAttribute
/** Collects shapes, materials and pictures; what is used twice is written once. */
class Book {
  readonly scene: GlbScene = { images: [], materials: [], meshes: [], root: { name: 'city', turn: [-Math.SQRT1_2, 0, 0, Math.SQRT1_2], children: [] } }
  private readonly made = new Map<string, number>()
  private readonly stretched = new WeakMap<Attribute, Map<string, Float32Array>>()

  async image(name: string, from: HTMLCanvasElement | OffscreenCanvas, mime: 'image/png' | 'image/jpeg'): Promise<number> {
    const blob = 'convertToBlob' in from ? await from.convertToBlob({ type: mime, quality: 0.88 }) : await new Promise<Blob | null>(ok => from.toBlob(ok, mime, 0.9))
    if (!blob) throw new Error(tr('The picture “{0}” could not be saved.', name))
    return this.scene.images.push({ name, mime, data: new Uint8Array(await blob.arrayBuffer()) }) - 1
  }

  async material(key: string, make: () => Promise<GlbMaterial> | GlbMaterial): Promise<number> {
    let n = this.made.get(key)
    if (n === undefined) { n = this.scene.materials.push(await make()) - 1; this.made.set(key, n) }
    return n
  }
  /** A material of the scene with its grain. */
  stuff(m: THREE.MeshStandardMaterial): Promise<number> {
    return this.material(m.name, async () => ({
      name: m.name, roughness: m.roughness, metalness: m.metalness, ...(m.name === 'glow' ? { unlit: true } : {}),
      ...(m.map ? { map: await this.image(m.name, m.map.image as HTMLCanvasElement, 'image/jpeg') } : {}), ...(m.normalMap ? { normalMap: await this.image(`${m.name} normal`, m.normalMap.image as HTMLCanvasElement, 'image/png') } : {}),
    }))
  }

  mesh(name: string, primitives: GlbPrimitive[]): number { return this.scene.meshes.push({ name, primitives }) - 1 }

  /** `map` gives the scale of the texture; its pictures are drawn from the top down here, but not in the scene. */
  shape(g: THREE.BufferGeometry, material: number, map: THREE.Texture | null, index?: Uint32Array): GlbPrimitive {
    const { position, normal, uv, color } = g.attributes, whole = index ?? (g.index!.array instanceof Uint32Array ? g.index!.array : new Uint32Array(g.index!.array))
    return {
      positions: position!.array as Float32Array, normals: normal!.array instanceof Int8Array ? normal!.array : Int8Array.from(normal!.array, v => Math.round(v * 127)), indices: whole, material,
      ...(map && uv ? { uvs: this.uvs(uv, map) } : {}), ...(color ? { colours: color.array as Uint16Array } : {}),
    }
  }
  private uvs(uv: Attribute, map: THREE.Texture): Float32Array {
    const { x, y } = map.repeat, key = `${x} ${y} ${map.flipY}`
    let known = this.stretched.get(uv)
    if (!known) this.stretched.set(uv, (known = new Map()))
    let out = known.get(key)
    if (!out) {
      const from = uv.array
      out = new Float32Array(from.length)
      for (let i = 0; i < from.length; i += 2) { out[i] = from[i]! * x; out[i + 1] = map.flipY ? 1 - from[i + 1]! * y : from[i + 1]! * y }
      known.set(key, out)
    }
    return out
  }
}

const turned = (a: number): readonly [number, number, number, number] => [0, 0, Math.sin(a / 2), Math.cos(a / 2)]

/** The whole city as it stands on screen, for Blender, game engines and other programs. Names of its parts are Latin: not every program reads others. */
export async function cityModel(scene: CityScene, groups: Groups, waterColour: string): Promise<Blob> {
  const book = new Book(), { root } = book.scene, put = (name: string, children: GlbNode[]) => { if (children.length) root.children!.push({ name, children }) }
  const s = scene.pieces()

  // Buildings and all that was built, by the cells of the map.
  const cells = new Map<string, THREE.Mesh[]>()
  for (const m of s.houses) { const k = m.userData.houses as string; cells.set(k, [...(cells.get(k) ?? []), m]) }
  const houses: GlbNode[] = []
  for (const [cell, all] of cells) {
    const parts: GlbPrimitive[] = []
    for (const m of all) { const own = m.material as THREE.MeshStandardMaterial; parts.push(book.shape(m.geometry, await book.stuff(own), own.map)) }
    houses.push({ name: `buildings ${cell}`, mesh: book.mesh(`buildings ${cell}`, parts) })
  }
  put('buildings', houses)
  for (const { group, parts } of groups) {
    const own = new Map<string, GlbPrimitive[]>()
    for (const p of parts) { const g = s.geometry(p), m = s.material(p.material); own.set(p.cell, [...(own.get(p.cell) ?? []), book.shape(g, await book.stuff(m), m.map)]) }
    put(group, [...own].map(([cell, list]) => ({ name: `${group} ${cell}`, mesh: book.mesh(`${group} ${cell}`, list) })))
  }
  const wheels: GlbNode[] = []
  for (const [i, { group }] of s.wheels.entries()) {
    const parts: GlbPrimitive[] = []
    for (const m of group.children as THREE.Mesh[]) { const own = m.material as THREE.MeshStandardMaterial; parts.push(book.shape(m.geometry, await book.stuff(own), own.map)) }
    wheels.push({ name: `mill wheel ${i + 1}`, mesh: book.mesh(`mill wheel ${i + 1}`, parts), at: group.position.toArray(), turn: group.quaternion.toArray() as [number, number, number, number] })
  }
  put('mill wheels', wheels)

  // Trees and things: a shape once, and a place for each.
  const trees: GlbNode[] = [], tint = new THREE.Color(), matrix = new THREE.Matrix4()
  for (const m of s.trees) {
    const { data, kind } = m.userData as { data: Float32Array; kind: TreeKind }, shapes = new Map<number, number>()
    for (let i = 0; i < data.length / 6; i++) {
      const [x, y, z, size, turn, shade] = data.subarray(i * 6, i * 6 + 6) as unknown as [number, number, number, number, number, number]
      // Hidden under a building of the user.
      m.getMatrixAt(i, matrix)
      if (matrix.elements[14]! < z - 1000) continue
      const k = Math.min(SHADES - 1, Math.floor(shade * SHADES))
      if (!shapes.has(k)) {
        const material = await book.material(`leaves ${k}`, () => { s.leaves(tint, (k + 0.5) / SHADES); return { name: `leaves ${k + 1}`, roughness: 1, colour: [tint.r, tint.g, tint.b, 1] } })
        shapes.set(k, book.mesh(`${kind} ${k + 1}`, [book.shape(s.plant(kind), material, null)]))
      }
      trees.push({ name: kind, mesh: shapes.get(k)!, at: [x, y, z], turn: turned(turn), size })
    }
  }
  put('trees', trees)

  const things: GlbNode[] = [], known = new Map<string, number>()
  for (const t of scene.things.all) {
    const key = scene.things.keyOf(t), name = t.kind.replace(':', ' ')
    if (!known.has(key)) {
      const parts: GlbPrimitive[] = []
      for (const { shape, material } of scene.things.shapesOf(key)) {
        const m = material as THREE.MeshStandardMaterial
        if (m !== scene.things.material) { parts.push(book.shape(shape, await book.stuff(m), m.map)); continue }
        // Texture coordinates mark smooth and shining parts; see build/things/kit.ts.
        const sorted: number[][] = [[], [], []], index = shape.index!.array, uv = shape.attributes.uv!.array
        for (let i = 0; i < index.length; i += 3) { const u = uv[index[i]! * 2]!; sorted[u > -20 ? 0 : u < -150 ? 2 : 1]!.push(index[i]!, index[i + 1]!, index[i + 2]!) }
        const made = [() => book.material('things wood', async () => ({ name: 'things wood', roughness: m.roughness, map: await book.image('things wood', m.map!.image as HTMLCanvasElement, 'image/jpeg'), normalMap: await book.image('things wood normal', m.normalMap!.image as HTMLCanvasElement, 'image/png') })),
          () => book.material('things', () => ({ name: 'things', roughness: m.roughness })), () => book.material('flame', () => ({ name: 'flame', roughness: 1, unlit: true }))]
        for (const [k, list] of sorted.entries()) if (list.length) parts.push(book.shape(shape, await made[k]!(), k ? null : m.map, new Uint32Array(list)))
      }
      known.set(key, parts.length ? book.mesh(name, parts) : -1)
    }
    const mesh = known.get(key)!, z = thing(t.kind).water ? Math.max(scene.level, scene.ground(t.x, t.y) + 0.25) : t.z
    if (mesh >= 0) things.push({ name, mesh, at: [t.x, t.y, z], turn: turned(t.turn) })
  }
  const boards = scene.things.signs.mesh
  if (boards.visible) {
    const map = boards.material.map!, material = await book.material('boards', async () => ({ name: 'boards', roughness: 0.9, map: await book.image('boards', map.image as HTMLCanvasElement, 'image/jpeg') }))
    things.push({ name: 'signpost boards', mesh: book.mesh('signpost boards', [book.shape(boards.geometry, material, map)]) })
  }
  put('things', things)
  await breath()

  // The land with a picture of its streets, and the water on it.
  const land: GlbNode[] = [], water: GlbNode[] = []
  for (const { mesh, part } of s.land) {
    if (!mesh.geometry.index?.count) continue
    if (part === 'water') {
      const c = new THREE.Color(waterColour), material = await book.material('water', () => ({ name: 'water', roughness: 0.08, colour: [c.r, c.g, c.b, 0.82], double: true }))
      water.push({ name: `water ${water.length + 1}`, mesh: book.mesh(`water ${water.length + 1}`, [book.shape(mesh.geometry, material, null)]), at: mesh.position.toArray() })
    } else if (part === 'side') {
      const m = mesh.material as THREE.MeshStandardMaterial, material = await book.material('earth', async () => ({ name: 'earth', roughness: 1, colour: [...m.color.toArray(), 1] as never, map: await book.image('earth', m.map!.image as HTMLCanvasElement, 'image/jpeg') }))
      land.push({ name: 'slab', mesh: book.mesh('slab', [book.shape(mesh.geometry, material, m.map)]) })
    } else {
      const { fine, most } = part === 'town' ? TOWN : LAND, name = part === 'town' ? 'ground town' : 'ground'
      const material = await book.material(name, async () => ({ name, roughness: 1, map: await book.image(name, await scene.groundPicture(part, fine, most), 'image/jpeg') }))
      land.push({ name: `${name} ${land.length + 1}`, mesh: book.mesh(name, [book.shape(mesh.geometry, material, mesh.material instanceof THREE.MeshStandardMaterial ? PLAIN : null)]) })
    }
  }
  put('ground', land)
  put('water', water)
  // A pause a few times a second is enough.
  let last = performance.now()
  const pieces = await writeGlb(book.scene, () => { if (performance.now() - last < 60) return; return breath().then(() => { last = performance.now() }) })
  return new Blob(pieces, { type: 'model/gltf-binary' })
}

/** The ground is painted from the top down already. */
const PLAIN = Object.assign(new THREE.Texture(), { flipY: false })
