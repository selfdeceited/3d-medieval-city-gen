import { tr } from '../core/lang.ts'
import type { Pt } from '../core/geom.ts'
import type { Pt3 } from '../core/marks.ts'
import { across, alongLine, defaultBoard, fitted, quarterNames, roomFor, tooLarge, under, type Board, type BoardKey, type Label } from '../core/table.ts'
import { lookOf, PLAIN, type Look } from './graphics.ts'
import type { CityInfo } from './protocol.ts'
import type { FoundryWish } from './foundry.ts'
import type { CityScene } from './scene.ts'
import { Store } from './ui/store.ts'

const NAMED = 'city-upscale-3d names'
const LOOK = 'city-upscale-3d map look'
const firstLook = (): Look => { try { return lookOf(JSON.parse(localStorage.getItem(LOOK) ?? '{}') as Record<string, unknown>) } catch { return PLAIN } }
/** Pixels of the page on a metre, at most and at least. */
const NEAR = 160, FAR = 0.15

interface Shown {
  board: Board
  /** Names over the city, in all modes. */
  named: boolean
  grid: boolean
  /** What goes into the scene of Foundry, and its units. */
  doors: boolean
  lamps: boolean
  places: boolean
  units: 'ft' | 'm'
  /** What was in the last scene. */
  told: string
  busy: 'shot' | 'pack' | null
}
export interface TableSource {
  scene: CityScene
  info: () => CityInfo | null
  /** Names and the grid are drawn here, over the city. */
  over: HTMLCanvasElement
  onFoot: () => boolean
  changed: (on: boolean) => void
  save: (picture: Blob, end: string) => void
  /** The board as a scene of Foundry, with a word about what is in it. */
  pack: (wish: FoundryWish) => Promise<{ file: Blob; told: string }>
  warn: (text: string) => void
}

/** Names over the city, and the flat view with a grid for games on a virtual table. */
export class Table {
  private readonly source: TableSource
  readonly state: Store<Shown>
  /** The filter of maps. It has nothing to do with the one of the city itself. */
  readonly look = new Store<Look>(firstLook())
  private readonly pointers = new Map<number, Pt>()
  private scale = 10
  private drawn = ''
  active = false

  constructor(source: TableSource) {
    this.source = source
    const { canvas } = this
    let named = false
    try { named = localStorage.getItem(NAMED) === '1' } catch { /* storage is closed */ }
    this.state = new Store<Shown>({ board: defaultBoard(), named, grid: true, doors: true, lamps: true, places: true, units: 'ft', told: '', busy: null })
    this.look.watch(() => { try { localStorage.setItem(LOOK, JSON.stringify(this.look.now)) } catch { /* storage is closed */ } this.place() })

    const take = (type: 'pointerdown' | 'pointermove' | 'pointerup' | 'pointercancel', act: (e: PointerEvent) => void) => canvas.addEventListener(type, e => { if (this.active) { e.stopImmediatePropagation(); act(e) } }, true)
    take('pointerdown', e => { canvas.setPointerCapture(e.pointerId); this.pointers.set(e.pointerId, [e.clientX, e.clientY]) })
    take('pointermove', e => {
      const was = this.pointers.get(e.pointerId)
      if (!was || this.busy) return
      const now: Pt = [e.clientX, e.clientY], other = [...this.pointers].find(([id]) => id !== e.pointerId)?.[1], n = this.pointers.size
      this.pointers.set(e.pointerId, now)
      this.slide((now[0] - was[0]) / n, (now[1] - was[1]) / n)
      if (other) this.zoom(Math.hypot(now[0] - other[0], now[1] - other[1]) / Math.max(1, Math.hypot(was[0] - other[0], was[1] - other[1])))
    })
    for (const end of ['pointerup', 'pointercancel'] as const) take(end, e => { this.pointers.delete(e.pointerId) })
    canvas.addEventListener('wheel', e => { if (!this.active) return; e.preventDefault(); e.stopImmediatePropagation(); if (!this.busy) this.zoom(Math.exp(-e.deltaY * (e.deltaMode ? 0.04 : 0.0015))) }, { capture: true, passive: false })
    window.addEventListener('keydown', e => {
      if (!this.active || this.busy) return
      if (e.key === 'Escape') { this.leave(); return }
      if (e.target instanceof HTMLInputElement) return
      const step = 40, way = ({ ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] } as Record<string, Pt>)[e.key]
      if (way) { e.preventDefault(); this.slide(...way) } else if (e.key === '+' || e.key === '=') this.zoom(1.2); else if (e.key === '-') this.zoom(1 / 1.2)
    })
  }

  private get board(): Board { return this.state.now.board }
  private set board(board: Board) { this.state.set({ board }) }
  private get busy(): boolean { return this.state.now.busy !== null }
  private get canvas(): HTMLCanvasElement { return this.source.scene.renderer.domElement }

  async enter(): Promise<void> {
    if (this.active || !this.source.info()) return
    const { x, z } = this.source.scene.controls.target
    this.active = true
    document.body.classList.add('table')
    this.source.changed(true)
    this.board = { ...this.board, at: [x, -z] }
    this.fit()
    await this.source.scene.readyForTable(this.look.now)
    if (this.active) this.place()
  }

  leave(): void {
    if (!this.active || this.busy) return
    this.active = false
    this.pointers.clear()
    document.body.classList.remove('table')
    this.source.scene.table = null
    this.source.changed(false)
  }

  /** Another cell, size or turn of the board. A number that makes no sense leaves it as it was. */
  measure(key: BoardKey, v: number): void {
    this.board = { ...this.board, [key]: fitted(key, v, this.board[key]) }
    if (key !== 'turn' && key !== 'pixels') this.fit(); else if (this.source.scene.table) this.place()
  }
  name(): void { const named = !this.state.now.named; this.state.set({ named }); try { localStorage.setItem(NAMED, named ? '1' : '0') } catch { /* storage is closed */ } }

  /** The whole board on the page, with room for the bar above it and the tools below it. */
  private fit(): void {
    const { cols, rows, cell } = this.board, { clientWidth: w, clientHeight: h } = this.canvas
    this.scale = Math.max(FAR, Math.min(NEAR, (w * 0.92) / (cols * cell), Math.max(120, h - 420) / (rows * cell)))
    if (this.source.scene.table) this.place()
  }
  private zoom(by: number): void { this.scale = Math.max(FAR, Math.min(NEAR, this.scale * by)); this.place() }
  private slide(x: number, y: number): void {
    const e = this.source.info()!.extent, [u, v] = under(this.board, [-x / this.scale, -y / this.scale])
    this.board = { ...this.board, at: [Math.max(e.minX, Math.min(e.maxX, u)), Math.max(e.minY, Math.min(e.maxY, v))] }
    this.place()
  }
  private place(): void { if (this.active) this.source.scene.table = { at: this.board.at, turn: this.board.turn, scale: this.scale, look: this.look.now, page: [this.board.cols * this.board.cell * this.scale, this.board.rows * this.board.cell * this.scale] } }

  async picture(): Promise<void> {
    const { board, named, grid } = this.state.now, { source } = this
    if (this.busy || tooLarge(board)) return
    const { cols, rows, cell, pixels } = board, fine = pixels / cell
    this.state.set({ busy: 'shot' })
    try {
      const canvas = await source.scene.tablePicture({ at: board.at, turn: board.turn, w: cols * cell, h: rows * cell, fine, look: this.look.now }), ctx = canvas.getContext('2d')!
      if (grid) lines(ctx, 0, 0, pixels, cols, rows, Math.max(1, Math.round(pixels / 70)))
      if (named) { const place = (at: Pt): Pt | null => { const [r, d] = across(board, at), x = r * fine + canvas.width / 2, y = d * fine + canvas.height / 2; return x > 0 && y > 0 && x < canvas.width && y < canvas.height ? [x, y] : null }; this.write(ctx, place, place, Math.max(1, Math.min(canvas.width, canvas.height) / 900)) }
      source.save(await canvas.convertToBlob({ type: 'image/png' }), `${cols}x${rows}.png`)
    } catch { source.warn(tr('The picture failed: the graphics card ran out of memory. Make the board or the number of pixels per cell smaller.')) } finally {
      this.state.set({ busy: null })
    }
  }

  async foundry(): Promise<void> {
    const { board, grid, doors, lamps, places, units } = this.state.now, { source } = this
    if (this.busy || tooLarge(board)) return
    this.state.set({ busy: 'pack', told: '' })
    try {
      const { file, told } = await source.pack({ board, look: this.look.now, units, grid, doors, lamps, places })
      source.save(file, `${board.cols}x${board.rows}.foundry.zip`)
      this.state.set({ told })
    } catch (e) { source.warn(tr('The scene failed: {0}. Try a smaller board or fewer pixels per cell.', (e as Error).message)) } finally {
      this.state.set({ busy: null })
    }
  }

  private labels(): Label[] {
    const info = this.source.info()!, { centre, radius } = info, names = quarterNames(info.districts)
    return [{ text: info.name, at: [centre[0], centre[1] + radius * 0.92], weight: Infinity }, ...info.districts.map((d, i): Label => ({ ...names[i]!, at: d.at, weight: d.area })), ...info.labels.map((l): Label => ({ text: l.name, at: l.at, weight: OWN }))]
  }

  /** Names of quarters where `place` puts them, and of streets along their lines on the picture. */
  private write(ctx: Brush, place: (at: Pt) => Pt | null, onGround: (at: Pt) => Pt | null, k: number): void {
    const quarters = this.labels().flatMap(l => { const p = place(l.at); return p ? [{ ...l, x: p[0], y: p[1] }] : [] })
    ctx.font = streetFont(k)
    const streets = this.source.info()!.streets.flatMap(({ name, pts, main, own }) => {
      // The longest part that is in sight.
      let now: Pt[] = [], seen: Pt[] = []
      const long = (l: readonly Pt[]) => l.reduce((s, p, i) => s + (i ? Math.hypot(p[0] - l[i - 1]![0], p[1] - l[i - 1]![1]) : 0), 0)
      for (const at of dense(pts)) { const p = onGround(at); if (p) now.push(p); else { if (long(now) > long(seen)) seen = now; now = [] } }
      if (long(now) > long(seen)) seen = now
      const spot = alongLine(seen, ctx.measureText(name).width + 12 * k)
      return spot ? [{ text: name, at: pts[0]!, weight: (own ? OWN - 1 : main ? 0.5 : 0) + Math.min(0.4, long(seen) / 1e4), ...spot }] : []
    })
    write(ctx, [...quarters, ...streets], k)
  }

  /** Called after every frame; draws again only what has moved. */
  draw(): void {
    const { canvas, source } = this, { over } = source, { board, named, grid } = this.state.now, info = source.info(), { clientWidth: w, clientHeight: h } = canvas, names = named && !!info && !source.onFoot(), on = this.active && !!source.scene.table
    const key = names || on ? JSON.stringify([w, h, devicePixelRatio, names && info!.name, on ? [board, this.scale, grid] : source.scene.camera.matrixWorld.elements.map(v => v.toFixed(3)), source.scene.camera.projectionMatrix.elements[8]]) : 'none'
    if (key === this.drawn) return
    this.drawn = key
    over.width = w * devicePixelRatio; over.height = h * devicePixelRatio
    if (key === 'none') return
    const ctx = over.getContext('2d')!
    ctx.scale(devicePixelRatio, devicePixelRatio)
    if (on) {
      const step = board.cell * this.scale, W = board.cols * step, H = board.rows * step, x = (w - W) / 2, y = (h - H) / 2
      ctx.fillStyle = 'rgb(16 22 23 / 0.55)'
      ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.rect(x, y, W, H); ctx.fill('evenodd')
      if (grid && step > 4) lines(ctx, x, y, step, board.cols, board.rows, 1)
      ctx.strokeStyle = '#f3d27a'; ctx.lineWidth = 2; ctx.strokeRect(x - 1, y - 1, W + 2, H + 2)
    }
    if (names) {
      const { scene } = source
      const place = (up: number) => (at: Pt): Pt | null => { const q: Pt3 = [...at, scene.ground(...at) + up], p = scene.project(q); return p && p[0] > 0 && p[1] > 0 && p[0] < w && p[1] < h ? [p[0], p[1]] : null }
      this.write(ctx, place(on ? 0 : 16), place(on ? 0 : 1), 1)
    }
  }
}

type Brush = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D
/** Lines of the grid, each on the first pixels of its cell; the last ones close the board from inside. */
function lines(ctx: Brush, x: number, y: number, step: number, cols: number, rows: number, wide: number): void {
  ctx.fillStyle = 'rgb(12 16 16 / 0.5)'
  const W = cols * step, H = rows * step
  for (let i = 0; i <= cols; i++) ctx.fillRect(x + (i === cols ? W - wide : i * step), y, wide, H)
  for (let j = 0; j <= rows; j++) ctx.fillRect(x, y + (j === rows ? H - wide : j * step), W, wide)
}
/** Names that the user chose go before all but the name of the city. */
const OWN = 1e9
const streetFont = (k: number) => `italic 500 ${12.5 * k}px Georgia, 'Times New Roman', serif`
/** Points along a street no more than eight metres apart. */
const dense = (l: readonly Pt[]): Pt[] => l.flatMap((q, i) => { const p = l[i - 1]; if (!p) return [q]; const n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 8)); return Array.from({ length: n }, (_, j): Pt => [p[0] + ((q[0] - p[0]) * (j + 1)) / n, p[1] + ((q[1] - p[1]) * (j + 1)) / n]) })
function write(ctx: Brush, labels: readonly (Label & { x: number; y: number })[], k: number): void {
  const font = (l: Label, small = false) => l.turn !== undefined ? streetFont(k) : `${small ? 'italic 400' : 600} ${(small ? 12 : l.weight === Infinity ? 26 : 15) * k}px Georgia, 'Times New Roman', serif`
  const wide = (l: Label) => { ctx.font = font(l); const a = ctx.measureText(l.text).width; if (!l.small) return a; ctx.font = font(l, true); return Math.max(a, ctx.measureText(l.small).width) }
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'
  for (const l of roomFor(labels, l => { const W = wide(l) + 14 * k, H = (l.weight === Infinity ? 38 : l.small ? 36 : l.turn !== undefined ? 15 : 22) * k, t = l.turn ?? 0, c = Math.abs(Math.cos(t)), s = Math.abs(Math.sin(t)); return [W * c + H * s, W * s + H * c] })) for (const [text, small, y] of [[l.text, false, l.small ? l.y - 7 * k : l.y], ...(l.small ? [[l.small, true, l.y + 9 * k] as const] : [])] as const) {
    ctx.font = font(l, small)
    if (l.turn !== undefined) {
      ctx.save(); ctx.translate(l.x, l.y); ctx.rotate(l.turn)
      ctx.lineWidth = 3.4 * k; ctx.strokeStyle = 'rgb(20 26 27 / 0.8)'; ctx.strokeText(text, 0, 0); ctx.fillStyle = '#f0e3c0'; ctx.fillText(text, 0, 0)
      ctx.restore()
      continue
    }
    ctx.lineWidth = 4 * k; ctx.strokeStyle = 'rgb(20 26 27 / 0.85)'; ctx.strokeText(text, l.x, y)
    ctx.fillStyle = l.weight === Infinity ? '#f7dc93' : '#fbf6e8'; ctx.fillText(text, l.x, y)
  }
}
