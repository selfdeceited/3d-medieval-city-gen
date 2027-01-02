import { tr } from '../core/lang.ts'
import type { Shot } from '../core/project.ts'
import { Flight } from './flight.ts'
import { Music } from './music.ts'
import type { CityInfo } from './protocol.ts'
import type { CityScene } from './scene.ts'
import { Store } from './ui/store.ts'
import type { Walk } from './walk.ts'

/** Without a move of the mouse the controls leave the picture after this many milliseconds. */
const IDLE = 3000, IDLE_BUSY = 9000
const STEPS = /^(Key[WASD]|Arrow.*|Shift.*)$/
const QUIET = 'city-upscale-3d quiet'
const wantsMusic = (): boolean => { try { return localStorage.getItem(QUIET) !== '1' } catch { return true } }

export interface PhotoSource {
  scene: CityScene
  walk: Walk
  info: () => CityInfo | null
  /** The controls that go away while nobody uses them. */
  dock: () => HTMLElement
  changed: (on: boolean) => void
  save: (picture: Blob, end: string) => void
  warn: (text: string) => void
}

interface Shown {
  shots: readonly Shot[]
  /** The saved point the camera is fixed to, or -1. */
  current: number
  fixed: boolean
  playing: boolean
  /** The camera flies by itself. */
  flying: boolean
  /** A picture is being made. */
  taking: boolean
  /** The controls have left the picture. */
  still: boolean
}
/** Nothing but the city on the whole screen, with a camera that can be nailed to its place. */
export class Photo {
  private readonly source: PhotoSource
  private readonly music = new Music()
  readonly flight: Flight
  readonly state = new Store<Shown>({ shots: [], current: -1, fixed: false, playing: false, flying: false, taking: false, still: false })
  private full = false
  private idle = 0
  private mouse = [0, 0]
  /** The mode began on foot. */
  private onFoot = false
  active = false

  constructor(source: PhotoSource) {
    this.source = source
    this.flight = new Flight(source.scene)
    this.flight.onStop = () => { this.state.set({ flying: false }) }
    // Whoever takes hold of the view flies on alone; heard before the view itself, so that the same move already turns it.
    for (const kind of ['pointerdown', 'wheel'] as const) window.addEventListener(kind, e => { if (this.active && e.target === source.scene.renderer.domElement) this.flight.stop() }, { capture: true, passive: true })
    document.addEventListener('fullscreenchange', () => {
      if (document.fullscreenElement) this.full = this.active
      else if (this.full) { this.full = false; this.leave() }
    })
    window.addEventListener('keydown', e => {
      if (!this.active) return
      // Walking about should not bring the controls back.
      if (!STEPS.test(e.code) || source.dock().contains(e.target as Node)) this.wake()
      if (e.key === 'Escape') this.leave()
    })
    window.addEventListener('pointerdown', e => { if (this.active && e.pointerType !== 'mouse') this.wake() })
    window.addEventListener('pointermove', e => {
      // Hiding the pointer can report a move that never happened, and dragging the view should not bring the controls back.
      if (!this.active || (e.buttons && !source.dock().contains(e.target as Node)) || (e.clientX === this.mouse[0] && e.clientY === this.mouse[1])) return
      this.mouse = [e.clientX, e.clientY]
      this.wake()
    })
  }

  get points(): readonly Shot[] { return this.state.now.shots }
  set points(shots: readonly Shot[]) { this.state.set({ shots, current: -1 }) }

  /** Lets the camera fly around by itself, or stops it where it is. */
  fly(): void {
    const { walk, info } = this.source, city = info()
    if (this.flight.on) { this.flight.stop(); return }
    if (!city) return
    this.fix(false)
    walk.stop(false)
    this.flight.start(city)
    this.state.set({ flying: true })
  }

  /** Remembers this view and holds the camera there. */
  keep(): void { const shots = [...this.points, this.here()]; this.fix(true); this.state.set({ shots, current: shots.length - 1 }) }
  drop(): void { this.state.set({ shots: this.points.filter((_, i) => i !== this.state.now.current), current: -1 }) }
  sound(): void {
    this.play(!this.music.playing)
    try { localStorage.setItem(QUIET, this.music.playing ? '0' : '1') } catch { /* storage is closed */ }
  }
  private play(on: boolean): void { if (on) this.music.start(); else this.music.stop(); this.state.set({ playing: this.music.playing }) }

  enter(): void {
    if (this.active) return
    const { walk } = this.source
    this.active = true
    this.onFoot = walk.active
    walk.quiet = true
    if (document.pointerLockElement) document.exitPointerLock()
    document.body.classList.add('photo')
    if (wantsMusic()) this.play(true)
    // Refused in some embedded pages; the mode then fills the window.
    try { void Promise.resolve(document.documentElement.requestFullscreen() as unknown).then(() => { if (!this.active && document.fullscreenElement) void document.exitFullscreen() }, () => {}) } catch { /* no full screen here */ }
    this.source.scene.distant = true
    this.source.changed(true)
    this.wake()
    this.source.scene.renderer.domElement.focus()
  }

  leave(): void {
    if (!this.active) return
    const { walk } = this.source
    this.active = false
    clearTimeout(this.idle)
    document.body.classList.remove('photo')
    this.rest(false)
    this.fix(false)
    walk.quiet = false
    this.play(false)
    this.full = false
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {})
    // A point at eye level may have put the user on the street; the overview returns.
    if (walk.active && !this.onFoot) walk.stop()
    this.source.scene.distant = false
    this.source.changed(false)
  }

  async picture(): Promise<void> {
    const { scene, save, warn } = this.source
    this.state.set({ taking: true })
    try { save(await scene.photograph(), 'png') } catch { warn(tr('The picture failed: the graphics card ran out of memory. Close other tabs and try again.')) } finally { this.state.set({ taking: false }) }
  }

  /** Heights are kept above the ground, so a point follows the land when the relief changes. */
  private here(): Shot {
    const { scene, walk } = this.source, view = scene.viewpoint, foot = walk.active, [x, , z] = foot ? view : view.slice(3), low = scene.ground(x!, -z!)
    return { view: view.map((v, i) => (i % 3 === 1 ? Math.round((v - low) * 100) / 100 : v)), foot }
  }

  /** Back to a saved point. */
  go(index: number): void {
    const { scene, walk } = this.source, { view, foot } = this.points[index]!, [x, , z] = foot ? view : view.slice(3), low = scene.ground(x!, -z!)
    const eye = scene.controls.target.clone().set(view[0]!, view[1]! + low, view[2]!), target = eye.clone().set(view[3]!, view[4]! + low, view[5]!), flies = !foot && !walk.active
    this.fix(true)
    this.state.set({ current: index })
    if (foot) walk.stand(eye, target); else { walk.stop(false); scene.lookFrom(eye, target, flies) }
  }

  fix(on: boolean): void {
    this.flight.stop()
    this.source.scene.fixed = on
    this.source.walk.paused = on
    this.state.set(on ? { fixed: true } : { fixed: false, current: -1 })
  }

  private rest(still: boolean): void { this.state.set({ still }); document.body.classList.toggle('still', still) }
  private wake(): void {
    const { dock } = this.source
    this.rest(false)
    clearTimeout(this.idle)
    // Someone at the controls gets more time, but a mouse left there does not keep them in the picture.
    const busy = dock().matches(':hover') || dock().querySelector('select:focus') !== null
    this.idle = window.setTimeout(() => this.rest(true), busy ? IDLE_BUSY : IDLE)
  }
}
