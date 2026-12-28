import { tr } from './lang.ts'

/** Writes glTF 2.0 in its binary form, only what a city needs. Space is that of the map: z up; the caller turns the root. */

export interface GlbImage { name: string; mime: 'image/png' | 'image/jpeg'; data: Uint8Array }
export interface GlbMaterial {
  name: string
  /** Linear, 0..1, with opacity last; it multiplies the colours of the vertices. */
  colour?: readonly [number, number, number, number]
  roughness: number
  metalness?: number
  emissive?: readonly [number, number, number]
  /** Numbers of images. They repeat. */
  map?: number
  normalMap?: number
  /** Seen from both sides. */
  double?: boolean
  /** Shines in its own colour. */
  unlit?: boolean
}
export interface GlbPrimitive {
  positions: Float32Array
  /** Signed bytes, three a vertex. */
  normals: Int8Array
  uvs?: Float32Array
  /** Linear 16-bit colours, three a vertex. */
  colours?: Uint16Array
  indices: Uint32Array
  material: number
}
export interface GlbNode {
  name: string
  mesh?: number
  children?: GlbNode[]
  at?: readonly [number, number, number]
  /** Quaternion. */
  turn?: readonly [number, number, number, number]
  size?: number
}
export interface GlbScene { images: GlbImage[]; materials: GlbMaterial[]; meshes: { name: string; primitives: GlbPrimitive[] }[]; root: GlbNode }

const FLOAT = 5126, BYTE = 5120, USHORT = 5123, UINT = 5125, VERTICES = 34962, INDICES = 34963, REPEAT = 10497

/** Unit length as far as bytes can hold it, four bytes a vertex. */
function padNormals(from: Int8Array): Int8Array {
  const n = from.length / 3, out = new Int8Array(n * 4)
  for (let i = 0; i < n; i++) {
    const x = from[i * 3]!, y = from[i * 3 + 1]!, z = from[i * 3 + 2]!, l = Math.hypot(x, y, z)
    if (l < 1) out[i * 4 + 2] = 127
    else { out[i * 4] = Math.round((x / l) * 127); out[i * 4 + 1] = Math.round((y / l) * 127); out[i * 4 + 2] = Math.round((z / l) * 127) }
  }
  return out
}
function padColours(from: Uint16Array): Uint16Array {
  const n = from.length / 3, out = new Uint16Array(n * 4)
  for (let i = 0; i < n; i++) { out[i * 4] = from[i * 3]!; out[i * 4 + 1] = from[i * 3 + 1]!; out[i * 4 + 2] = from[i * 3 + 2]!; out[i * 4 + 3] = 65535 }
  return out
}
function boxOf(p: Float32Array): { min: number[]; max: number[] } {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity]
  for (let i = 0; i < p.length; i++) { const k = i % 3, v = p[i]!; if (v < min[k]!) min[k] = v; if (v > max[k]!) max[k] = v }
  return { min, max }
}

/** Pieces of the file in their order, ready for a Blob: a big city does not fit twice into memory. `breathe` runs after every shape, so that a page can go on meanwhile. */
export async function writeGlb({ images, materials, meshes, root }: GlbScene, breathe: () => Promise<void> | void = () => {}): Promise<Uint8Array<ArrayBuffer>[]> {
  const chunks: Uint8Array<ArrayBuffer>[] = [], views: object[] = [], accessors: object[] = [], nodes: object[] = [], known = new Map<ArrayBufferView, number>()
  let size = 0
  const view = (data: ArrayBufferView, more: object = {}): number => {
    const bytes = new Uint8Array(data.buffer as ArrayBuffer, data.byteOffset, data.byteLength), gap = (4 - (bytes.length % 4)) % 4
    views.push({ buffer: 0, byteOffset: size, byteLength: bytes.length, ...more })
    chunks.push(bytes)
    if (gap) chunks.push(new Uint8Array(gap))
    size += bytes.length + gap
    return views.length - 1
  }
  /** The same array is written once, so meshes can share it. */
  const accessor = (key: ArrayBufferView, make: () => object): number => {
    let n = known.get(key)
    if (n === undefined) { known.set(key, (n = accessors.length)); accessors.push(make()) }
    return n
  }
  const shapes: object[] = []
  for (const { name, primitives } of meshes) {
    shapes.push({ name, primitives: primitives.map(p => {
      const count = p.positions.length / 3
      return {
        attributes: {
          POSITION: accessor(p.positions, () => ({ bufferView: view(p.positions, { target: VERTICES, byteStride: 12 }), componentType: FLOAT, count, type: 'VEC3', ...boxOf(p.positions) })),
          NORMAL: accessor(p.normals, () => ({ bufferView: view(padNormals(p.normals), { target: VERTICES, byteStride: 4 }), componentType: BYTE, normalized: true, count, type: 'VEC3' })),
          ...(p.uvs ? { TEXCOORD_0: accessor(p.uvs, () => ({ bufferView: view(p.uvs!, { target: VERTICES, byteStride: 8 }), componentType: FLOAT, count, type: 'VEC2' })) } : {}),
          ...(p.colours ? { COLOR_0: accessor(p.colours, () => ({ bufferView: view(padColours(p.colours!), { target: VERTICES, byteStride: 8 }), componentType: USHORT, normalized: true, count, type: 'VEC4' })) } : {}),
        },
        indices: accessor(p.indices, () => ({ bufferView: view(p.indices, { target: INDICES }), componentType: UINT, count: p.indices.length, type: 'SCALAR' })), material: p.material,
      }
    }) })
    await breathe()
  }
  const put = ({ name, mesh, children, at, turn, size: s }: GlbNode): number => {
    const own: Record<string, unknown> = { name }, k = nodes.push(own) - 1
    if (mesh !== undefined) own.mesh = mesh
    if (at) own.translation = at
    if (turn) own.rotation = turn
    if (s !== undefined && s !== 1) own.scale = [s, s, s]
    if (children?.length) own.children = children.map(put)
    return k
  }
  const top = put(root), pictures = images.map(({ name, mime, data }) => ({ name, mimeType: mime, bufferView: view(data) }))
  const json = {
    asset: { version: '2.0', generator: 'city-upscale-3d' }, extensionsUsed: ['KHR_mesh_quantization', ...(materials.some(m => m.unlit) ? ['KHR_materials_unlit'] : [])], extensionsRequired: ['KHR_mesh_quantization'],
    scene: 0, scenes: [{ name: root.name, nodes: [top] }], nodes, meshes: shapes,
    materials: materials.map(m => ({
      name: m.name, ...(m.double ? { doubleSided: true } : {}), ...(m.colour && m.colour[3] < 1 ? { alphaMode: 'BLEND' } : {}), ...(m.emissive ? { emissiveFactor: m.emissive } : {}), ...(m.unlit ? { extensions: { KHR_materials_unlit: {} } } : {}),
      pbrMetallicRoughness: { baseColorFactor: m.colour ?? [1, 1, 1, 1], metallicFactor: m.metalness ?? 0, roughnessFactor: m.roughness, ...(m.map === undefined ? {} : { baseColorTexture: { index: m.map } }) },
      ...(m.normalMap === undefined ? {} : { normalTexture: { index: m.normalMap } }),
    })),
    ...(images.length ? { images: pictures, textures: images.map((i, source) => ({ name: i.name, source, sampler: 0 })), samplers: [{ wrapS: REPEAT, wrapT: REPEAT }] } : {}),
    accessors, bufferViews: views, buffers: [{ byteLength: size }],
  }
  const text = new TextEncoder().encode(JSON.stringify(json)), blank = (4 - (text.length % 4)) % 4, whole = 12 + 8 + text.length + blank + 8 + size
  if (whole > 0xffffffff) throw new Error(tr('The model is larger than 4 GB, the GLB format does not allow that.'))
  const head = new DataView(new ArrayBuffer(20)), tail = new DataView(new ArrayBuffer(8))
  for (const [i, v] of [0x46546c67, 2, whole, text.length + blank, 0x4e4f534a].entries()) head.setUint32(i * 4, v, true)
  tail.setUint32(0, size, true); tail.setUint32(4, 0x004e4942, true)
  return [new Uint8Array(head.buffer), text, new Uint8Array(blank).fill(32), new Uint8Array(tail.buffer), ...chunks]
}
