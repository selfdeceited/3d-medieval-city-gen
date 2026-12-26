import * as THREE from 'three'
import type { PlacedThing } from '../core/things.ts'

/** Boards of the signposts: metres. */
const TALL = 0.29, TIP = 0.17, THICK = 0.028, GAP = 0.34, TOP = 3.46, LONGEST = 2.1
const PX = 230, ROW = Math.ceil(TALL * PX) + 6, WIDE = 2048, FONT = `600 ${Math.round(TALL * PX * 0.66)}px Constantia, 'Palatino Linotype', 'PT Serif', Georgia, serif`
const WOOD = '#d9bd8b', INK = '#2c1c12'

interface Label { u0: number; u1: number; v0: number; v1: number; length: number }

/** All boards of the city in one mesh; every name is painted once. */
export class Signs {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>
  private owners: PlacedThing[] = []
  private per = 1
  private painted = ''
  private labels = new Map<string, Label>()

  constructor(night: { value: number }) {
    const m = new THREE.MeshStandardMaterial({ roughness: 0.9 })
    // Names can be read at night too, like boards near a window.
    m.onBeforeCompile = s => {
      s.uniforms.night = night
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float night;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.8, 0.55) * min(night, 1.0) * 0.2;')
    }
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), m)
    this.mesh.castShadow = this.mesh.receiveShadow = true
    this.mesh.frustumCulled = false
    this.mesh.visible = false
  }

  private paint(texts: readonly string[]): void {
    const key = texts.join('\n')
    if (key === this.painted) return
    this.painted = key
    const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d')!, pad = TIP * PX + 8, spots: { text: string; x: number; y: number; w: number; squeeze: number }[] = []
    ctx.font = FONT
    let x = 0, y = 0
    for (const text of texts) {
      const full = ctx.measureText(text).width, most = LONGEST * PX - pad * 2 - 20, squeeze = Math.min(1, most / full), w = Math.ceil(Math.max(0.75 * PX, full * squeeze + 20) + pad * 2)
      if (x + w > WIDE) { x = 0; y += ROW }
      spots.push({ text, x, y, w, squeeze })
      x += w
    }
    canvas.width = WIDE
    canvas.height = y + ROW
    ctx.fillStyle = WOOD
    ctx.fillRect(0, 0, WIDE, canvas.height)
    for (const s of spots) {
      // Grain runs along the board.
      for (let i = 0; i < 9; i++) { ctx.fillStyle = `rgb(92 58 30 / ${0.05 + ((i * 37) % 10) / 90})`; ctx.fillRect(s.x, s.y + ((i * 53 + s.x) % ROW), s.w, 1 + (i % 3)) }
      ctx.fillStyle = 'rgb(66 40 22 / 0.5)'
      ctx.fillRect(s.x, s.y, s.w, 5); ctx.fillRect(s.x, s.y + ROW - 5, s.w, 5)
      ctx.save()
      ctx.translate(s.x + s.w / 2, s.y + ROW / 2 + 2)
      ctx.scale(s.squeeze, 1)
      ctx.font = FONT; ctx.fillStyle = INK; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
      ctx.fillText(s.text, 0, 0)
      ctx.restore()
    }
    const map = new THREE.CanvasTexture(canvas)
    map.colorSpace = THREE.SRGBColorSpace
    map.anisotropy = 8
    this.mesh.material.map?.dispose()
    if (!this.mesh.material.map) this.mesh.material.needsUpdate = true
    this.mesh.material.map = map
    this.labels = new Map(spots.map(s => [s.text, { u0: (s.x + 1) / WIDE, u1: (s.x + s.w - 1) / WIDE, v0: 1 - (s.y + ROW - 1) / canvas.height, v1: 1 - (s.y + 1) / canvas.height, length: s.w / PX - TIP }]))
  }

  show(things: readonly PlacedThing[]): void {
    const posts = things.filter(t => t.arms?.length)
    this.mesh.visible = posts.length > 0
    this.owners = []
    this.mesh.geometry.dispose()
    if (!posts.length) return
    this.paint([...new Set(posts.flatMap(t => t.arms!.map(a => a.text)))].sort())
    const pos: number[] = [], normal: number[] = [], uv: number[] = [], index: number[] = []
    for (const t of posts) t.arms!.forEach(({ text, turn }, i) => {
      const l = this.labels.get(text)!, c = Math.cos(turn), s = Math.sin(turn), z = t.z + TOP - i * GAP, from = -0.12, whole = l.length + TIP
      // Outline from below the post to the point and back.
      const outline = [[from, -TALL / 2], [l.length, -TALL / 2], [whole, 0], [l.length, TALL / 2], [from, TALL / 2]] as const
      const point = (a: number, side: number, h: number) => pos.push(t.x + c * a - s * side, t.y + s * a + c * side, z + h)
      const at = (a: number, h: number, flip: boolean) => { const k = (a - from) / (whole - from); uv.push(flip ? l.u1 + (l.u0 - l.u1) * k : l.u0 + (l.u1 - l.u0) * k, l.v0 + (l.v1 - l.v0) * (h / TALL + 0.5)) }
      // Seen from the right-hand side the board points right; from the other side the name still reads from left to right.
      for (const side of [-1, 1]) {
        const base = pos.length / 3
        for (const [a, h] of outline) { point(a, side * THICK, h); normal.push(-s * side, c * side, 0); at(a, h, side > 0) }
        for (let k = 1; k + 1 < outline.length; k++) if (side < 0) index.push(base, base + k, base + k + 1); else index.push(base, base + k + 1, base + k)
      }
      outline.forEach(([a, h], k) => {
        const [b, g] = outline[(k + 1) % outline.length]!, base = pos.length / 3, l2 = Math.hypot(b - a, g - h), na = (g - h) / l2, nz = -(b - a) / l2
        for (const [p, q, side] of [[a, h, -1], [b, g, -1], [b, g, 1], [a, h, 1]] as const) { point(p, side * THICK, q); normal.push(c * na, s * na, nz); uv.push(l.u0, (l.v0 + l.v1) / 2) }
        index.push(base, base + 2, base + 1, base, base + 3, base + 2)
      })
      this.owners.push(t)
    })
    this.per = index.length / 3 / this.owners.length
    const g = (this.mesh.geometry = new THREE.BufferGeometry())
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    g.setIndex(index)
  }

  owner(face: number): PlacedThing { return this.owners[Math.floor(face / this.per)]! }
}
