import validator from 'gltf-validator'
import { describe, expect, it } from 'vitest'
import { writeGlb, type GlbScene } from '../src/core/glb.ts'

const join = (parts: Uint8Array[]): Uint8Array => { const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0)); let n = 0; for (const p of parts) { out.set(p, n); n += p.length } return out }
const square = { positions: new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0]), normals: new Int8Array([0, 0, 126, 73, 73, 73, 0, 0, 0]), uvs: new Float32Array(6), colours: new Uint16Array(9).fill(30000), indices: new Uint32Array([0, 1, 2]) }
const scene: GlbScene = {
  images: [], materials: [{ name: 'stone', roughness: 0.9 }, { name: 'water', roughness: 0.1, colour: [0.1, 0.2, 0.3, 0.8] }],
  meshes: [{ name: 'a', primitives: [{ ...square, material: 0 }] }, { name: 'b', primitives: [{ ...square, material: 1 }] }],
  root: { name: 'Город', turn: [-Math.SQRT1_2, 0, 0, Math.SQRT1_2], children: [{ name: 'buildings', mesh: 0 }, { name: 'trees', children: [{ name: 'tree 1', mesh: 1, at: [4, 5, 6], size: 2 }, { name: 'tree 2', mesh: 1 }] }] },
}

describe('a model file', () => {
  it('passes the check of the format', async () => {
    const { issues, info } = await validator.validateBytes(join(await writeGlb(scene)))
    expect(issues.messages.filter(m => m.severity < 2)).toEqual([])
    expect(info.totalTriangleCount).toBe(2)
  })
  it('writes shared shapes once and names everything', async () => {
    const bytes = join(await writeGlb(scene)), view = new DataView(bytes.buffer), json = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + view.getUint32(12, true))))
    expect(view.getUint32(8, true)).toBe(bytes.length)
    expect(json.accessors.length).toBe(5)
    expect(json.nodes.map((n: { name: string }) => n.name)).toEqual(['Город', 'buildings', 'trees', 'tree 1', 'tree 2'])
  })
})
