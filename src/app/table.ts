import type { Pt } from '../core/geom.ts'
import type { Pt3 } from '../core/marks.ts'
import { across, alongLine, BOARD_LIMITS, defaultBoard, fitted, quarterNames, roomFor, shotSize, tooLarge, under, type BoardKey, type Label } from '../core/table.ts'
import { el } from './form.ts'
import { lookOf, PLAIN, type Look } from './graphics.ts'
import { lookTools } from './LookTools.tsx'
import type { CityInfo } from './protocol.ts'
import type { FoundryWish } from './foundry.ts'
import type { CityScene } from './scene.ts'
import { Store } from './ui/store.ts'

const PACK = 'Сцена для Foundry'
const NAMED = 'city-upscale-3d names'
const LOOK = 'city-upscale-3d map look'
const firstLook = (): Look => { try { return lookOf(JSON.parse(localStorage.getItem(LOOK) ?? '{}') as Record<string, unknown>) } catch { return PLAIN } }
const FIELDS: readonly (readonly [BoardKey, string, number])[] = [['cell', 'Клетка, м', 0.5], ['pixels', 'Пикселей на клетку', 1], ['cols', 'Клеток вширь', 1], ['rows', 'Клеток в высоту', 1], ['turn', 'Поворот, °', 1]]
/** Pixels of the page on a metre, at most and at least. */
const NEAR = 160, FAR = 0.15

export interface TableSource {
  scene: CityScene
  info: () => CityInfo | null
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
  private readonly over = el('canvas', { id: 'over' })
  private readonly fields = new Map<BoardKey, HTMLInputElement>()
  private readonly grid = el('input', { type: 'checkbox', checked: true, id: 'table-grid' })
  private readonly size = el('output', { id: 'table-size' })
  private readonly told = el('output', { id: 'table-told' })
  private readonly feet = el('select', { id: 'table-units', title: 'Единицы сцены: 5 футов считаются за 1,5 м' }, el('option', { value: 'ft' }, 'футы'), el('option', { value: 'm' }, 'метры'))
  private readonly parts = ([['doors', 'Двери'], ['lamps', 'Фонари'], ['places', 'Метки']] as const).map(([key, title]) => ({ key, title, input: el('input', { type: 'checkbox', checked: true, id: `table-${key}` }) }))
  private readonly pack = el('button', { type: 'button', id: 'table-foundry', title: 'Архив: карта, стены, двери и свет для Foundry VTT' }, PACK)
  private readonly shoot = el('button', { type: 'button', id: 'table-shot', className: 'primary' }, 'Сохранить снимок')
  private readonly names: HTMLButtonElement
  /** The filter of maps. It has nothing to do with the one of the city itself. */
  readonly look = new Store<Look>(firstLook())
  private readonly pointers = new Map<number, Pt>()
  private board = defaultBoard()
  private scale = 10
  private named = false
  private drawn = ''
  private busy = false
  active = false

  constructor(root: HTMLElement, names: HTMLButtonElement, source: TableSource) {
    this.source = source
    this.names = names
    const { canvas } = this
    this.over.setAttribute('aria-hidden', 'true')
    canvas.after(this.over)
    for (const [key, title, step] of FIELDS) {
      const [min, max] = BOARD_LIMITS[key], input = el('input', { type: 'number', min: String(min), max: String(max), step: String(step), id: `table-${key}` })
      input.onchange = () => { this.board = { ...this.board, [key]: fitted(key, input.valueAsNumber, this.board[key]) }; if (key !== 'turn' && key !== 'pixels') this.fit(); this.show() }
      this.fields.set(key, input)
      root.append(el('label', {}, el('span', {}, title), input))
    }
    this.grid.onchange = () => { this.drawn = '' }
    root.append(el('label', { className: 'check' }, this.grid, 'Сетка'), lookTools(this.look, 'table'), this.shoot, this.size, el('button', { type: 'button', id: 'leave-table', title: 'Клавиша Esc', onclick: () => this.leave() }, 'Выйти'))
    this.shoot.onclick = () => void this.picture()
    this.look.watch(() => { try { localStorage.setItem(LOOK, JSON.stringify(this.look.now)) } catch { /* storage is closed */ } this.place() })
    root.append(el('div', { id: 'table-pack' }, el('b', {}, 'Foundry'), ...this.parts.map(p => el('label', { className: 'check' }, p.input, p.title)), this.feet, this.pack, this.told))
    this.pack.onclick = () => void this.foundry()
    try { this.named = localStorage.getItem(NAMED) === '1' } catch { /* storage is closed */ }
    names.onclick = () => { this.named = !this.named; try { localStorage.setItem(NAMED, this.named ? '1' : '0') } catch { /* storage is closed */ } this.label() }
    this.label()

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

  private get canvas(): HTMLCanvasElement { return this.source.scene.renderer.domElement }

  async enter(): Promise<void> {
    if (this.active || !this.source.info()) return
    const { x, z } = this.source.scene.controls.target
    this.active = true
    document.body.classList.add('table')
    this.source.changed(true)
    this.board = { ...this.board, at: [x, -z] }
    this.fit()
    this.show()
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

  /** The whole board on the page, with room for the tools below it. */
  private fit(): void {
    const { cols, rows, cell } = this.board, { clientWidth: w, clientHeight: h } = this.canvas
    this.scale = Math.max(FAR, Math.min(NEAR, (w * 0.92) / (cols * cell), Math.max(120, h - 350) / (rows * cell)))
    if (this.source.scene.table) this.place()
  }
  private zoom(by: number): void { this.scale = Math.max(FAR, Math.min(NEAR, this.scale * by)); this.place() }
  private slide(x: number, y: number): void {
    const e = this.source.info()!.extent, [u, v] = under(this.board, [-x / this.scale, -y / this.scale])
    this.board = { ...this.board, at: [Math.max(e.minX, Math.min(e.maxX, u)), Math.max(e.minY, Math.min(e.maxY, v))] }
    this.place()
  }
  private place(): void { if (this.active) this.source.scene.table = { at: this.board.at, turn: this.board.turn, scale: this.scale, look: this.look.now, page: [this.board.cols * this.board.cell * this.scale, this.board.rows * this.board.cell * this.scale] } }

  private show(): void {
    for (const [k, input] of this.fields) input.value = String(this.board[k])
    const [w, h] = shotSize(this.board), much = tooLarge(this.board)
    this.size.textContent = much ? `${w}×${h}: слишком много, уменьшите поле или клетку` : `${w}×${h} пикселей`
    this.size.classList.toggle('bad', much)
    this.shoot.disabled = this.pack.disabled = much || this.busy
    if (this.source.scene.table) this.place()
  }

  private label(): void { this.names.setAttribute('aria-pressed', String(this.named)); this.drawn = '' }

  private async picture(): Promise<void> {
    if (this.busy) return
    const { board, source } = this, { cols, rows, cell, pixels } = board, fine = pixels / cell
    this.busy = true
    this.shoot.textContent = 'Рисую…'
    this.show()
    try {
      const canvas = await source.scene.tablePicture({ at: board.at, turn: board.turn, w: cols * cell, h: rows * cell, fine, look: this.look.now }), ctx = canvas.getContext('2d')!
      if (this.grid.checked) lines(ctx, 0, 0, pixels, cols, rows, Math.max(1, Math.round(pixels / 70)))
      if (this.named) { const place = (at: Pt): Pt | null => { const [r, d] = across(board, at), x = r * fine + canvas.width / 2, y = d * fine + canvas.height / 2; return x > 0 && y > 0 && x < canvas.width && y < canvas.height ? [x, y] : null }; this.write(ctx, place, place, Math.max(1, Math.min(canvas.width, canvas.height) / 900)) }
      source.save(await canvas.convertToBlob({ type: 'image/png' }), `${cols}x${rows}.png`)
    } catch { source.warn('Снимок не получился: видеокарте не хватило памяти. Уменьшите поле или число пикселей на клетку.') } finally {
      this.busy = false
      this.shoot.textContent = 'Сохранить снимок'
      this.show()
    }
  }

  private async foundry(): Promise<void> {
    if (this.busy) return
    const { board, source } = this, on = Object.fromEntries(this.parts.map(p => [p.key, p.input.checked])) as Record<'doors' | 'lamps' | 'places', boolean>
    this.busy = true
    this.pack.textContent = 'Собираю…'
    this.told.textContent = ''
    this.show()
    try {
      const { file, told } = await source.pack({ board, look: this.look.now, units: this.feet.value === 'm' ? 'm' : 'ft', grid: this.grid.checked, ...on })
      source.save(file, `${board.cols}x${board.rows}.foundry.zip`)
      this.told.textContent = told
    } catch (e) { source.warn(`Сцена не получилась: ${(e as Error).message}. Попробуйте уменьшить поле или число пикселей на клетку.`) } finally {
      this.busy = false
      this.pack.textContent = PACK
      this.show()
    }
  }

  private labels(): Label[] {
    const info = this.source.info()!, { centre, radius } = info, names = quarterNames(info.districts)
    return [{ text: info.name, at: [centre[0], centre[1] + radius * 0.92], weight: Infinity }, ...info.districts.map((d, i): Label => ({ ...names[i]!, at: d.at, weight: d.area }))]
  }

  /** Names of quarters where `place` puts them, and of streets along their lines on the picture. */
  private write(ctx: Brush, place: (at: Pt) => Pt | null, onGround: (at: Pt) => Pt | null, k: number): void {
    const quarters = this.labels().flatMap(l => { const p = place(l.at); return p ? [{ ...l, x: p[0], y: p[1] }] : [] })
    ctx.font = streetFont(k)
    const streets = this.source.info()!.streets.flatMap(({ name, pts, main }) => {
      // The longest part that is in sight.
      let now: Pt[] = [], seen: Pt[] = []
      const long = (l: readonly Pt[]) => l.reduce((s, p, i) => s + (i ? Math.hypot(p[0] - l[i - 1]![0], p[1] - l[i - 1]![1]) : 0), 0)
      for (const at of dense(pts)) { const p = onGround(at); if (p) now.push(p); else { if (long(now) > long(seen)) seen = now; now = [] } }
      if (long(now) > long(seen)) seen = now
      const spot = alongLine(seen, ctx.measureText(name).width + 12 * k)
      return spot ? [{ text: name, at: pts[0]!, weight: (main ? 0.5 : 0) + Math.min(0.4, long(seen) / 1e4), ...spot }] : []
    })
    write(ctx, [...quarters, ...streets], k)
  }

  /** Called after every frame; draws again only what has moved. */
  draw(): void {
    const { over, canvas, source, board } = this, info = source.info(), { clientWidth: w, clientHeight: h } = canvas, names = this.named && !!info && !source.onFoot(), on = this.active && !!source.scene.table
    const key = names || on ? JSON.stringify([w, h, devicePixelRatio, names && info!.name, on ? [board, this.scale, this.grid.checked] : source.scene.camera.matrixWorld.elements.map(v => v.toFixed(3)), source.scene.camera.projectionMatrix.elements[8]]) : 'none'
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
      if (this.grid.checked && step > 4) lines(ctx, x, y, step, board.cols, board.rows, 1)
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
