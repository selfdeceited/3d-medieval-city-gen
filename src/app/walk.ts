import * as THREE from 'three'
import { lineDistance, pointInRing, type Pt } from '../core/geom.ts'
import { EYE, Walker } from '../core/walk.ts'
import type { CityScene } from './scene.ts'

const WALK = 3, RUN = 8, FORWARD: Record<string, [number, number]> = { KeyW: [1, 0], ArrowUp: [1, 0], KeyS: [-1, 0], ArrowDown: [-1, 0], KeyA: [0, -1], KeyD: [0, 1] }

/** First person view: keys move, the mouse looks around. */
export class Walk {
  private readonly scene: CityScene
  private readonly canvas: HTMLCanvasElement
  private walker: Walker | null = null
  /** Direction of sight on the map, radians from east, and its elevation. */
  private turn = 0
  private tilt = 0
  private eye = 0
  private readonly held = new Set<string>()
  private drag: { id: number; x: number; y: number } | null = null
  /** A button on touch screens holds this. */
  forward = false
  onChange: ((walking: boolean) => void) | null = null
  /** In the photo mode the pointer stays free and Esc belongs to the mode. */
  quiet = false
  private stopped = false

  constructor(scene: CityScene) {
    this.scene = scene
    this.canvas = scene.renderer.domElement
    window.addEventListener('keydown', e => {
      if (!this.active || document.querySelector('dialog[open]') || e.ctrlKey || e.metaKey || e.altKey) return
      if (e.code === 'Escape') { if (!this.quiet) this.stop(); return }
      const slider = e.target instanceof HTMLInputElement
      if (!slider && (e.code in FORWARD || e.code === 'ArrowLeft' || e.code === 'ArrowRight' || e.key === 'Shift')) { this.held.add(e.key === 'Shift' ? 'Shift' : e.code); e.preventDefault() }
    })
    window.addEventListener('keyup', e => { this.held.delete(e.key === 'Shift' ? 'Shift' : e.code) })
    window.addEventListener('blur', () => { this.held.clear(); this.forward = false })
    this.canvas.addEventListener('pointerdown', e => {
      if (!this.active || !e.isPrimary) return
      this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY }
      if (e.pointerType === 'mouse' && !this.quiet) this.capture()
    })
    window.addEventListener('pointerup', e => { if (e.pointerId === this.drag?.id) this.drag = null })
    window.addEventListener('pointercancel', () => { this.drag = null })
    window.addEventListener('pointermove', e => {
      if (!this.active) return
      if (document.pointerLockElement === this.canvas) this.look(e.movementX, e.movementY)
      else if (this.drag?.id === e.pointerId) { this.look(e.clientX - this.drag.x, e.clientY - this.drag.y); this.drag.x = e.clientX; this.drag.y = e.clientY }
    })
    scene.onStep = seconds => this.step(seconds)
  }

  get active(): boolean { return this.walker !== null }
  /** Direction of sight on the map, radians from east. */
  get facing(): number { return this.turn }
  get at(): Pt | null { return this.walker?.at ?? null }

  /** Stands on the free spot nearest to `near`, looking at `to`. False when there is none. */
  start(near: Pt, to: Pt | null, houses: readonly { ring: readonly Pt[] }[]): boolean {
    const walker = new Walker(this.scene.world()), spot = freeSpot(walker, near, houses)
    if (!spot) return false
    walker.place(spot)
    const aim = to ?? this.sight(spot)
    this.turn = Math.atan2(aim[1] - spot[1], aim[0] - spot[0])
    this.tilt = 0.06
    this.eye = walker.z + EYE
    this.walker = walker
    this.held.clear()
    this.scene.walking = true
    this.show()
    this.canvas.focus()
    this.capture()
    this.onChange?.(true)
    return true
  }

  /** Nobody moves and nothing pushes the walker aside. */
  set paused(on: boolean) {
    this.stopped = on
    this.held.clear()
    const w = this.walker
    // The street may have changed meanwhile. On a bridge or a pier the ground below does not matter.
    if (!on && w && w.z - this.scene.ground(...w.at) < 0.6) this.settle(this.houses)
  }
  private houses: readonly { ring: readonly Pt[] }[] = []

  /** Takes exactly this place and direction of sight. */
  stand(eye: THREE.Vector3, target: THREE.Vector3): void {
    const d = target.clone().sub(eye).normalize(), fresh = !this.walker
    this.walker ??= new Walker(this.scene.world())
    this.walker.place([eye.x, -eye.z])
    this.walker.z = eye.y - EYE
    this.turn = Math.atan2(-d.z, d.x)
    this.tilt = Math.asin(Math.max(-1, Math.min(1, d.y)))
    this.eye = eye.y
    if (fresh) { this.scene.walking = true; this.onChange?.(true) }
    this.show()
  }

  /** Ends the walk; the camera rises above the place unless something else will move it. */
  stop(rise = true): void {
    const w = this.walker
    if (!w) return
    this.walker = null
    this.held.clear()
    this.forward = false
    this.drag = null
    if (document.pointerLockElement) document.exitPointerLock()
    this.scene.walking = false
    this.onChange?.(false)
    if (!rise) return
    const target = new THREE.Vector3(w.at[0], w.z, -w.at[1])
    this.scene.lookFrom(target.clone().add(new THREE.Vector3(-Math.cos(this.turn) * 60, 62, Math.sin(this.turn) * 60)), target, true)
  }

  /** After a rebuild the street may have changed: step aside if something stands here now. */
  settle(houses: readonly { ring: readonly Pt[] }[]): void {
    const w = this.walker
    this.houses = houses
    if (!w || this.stopped || w.fits(w.at)) return
    const spot = freeSpot(w, w.at, houses)
    if (spot) w.place(spot); else this.stop()
  }

  private capture(): void {
    // Refused without a click or in an embedded page; dragging still works then.
    try { void Promise.resolve(this.canvas.requestPointerLock() as unknown).catch(() => {}) } catch { /* no pointer lock here */ }
  }

  /** Where the camera looked before, so that the street view keeps the direction. */
  private sight(spot: Pt): Pt {
    const d = this.scene.camera.getWorldDirection(new THREE.Vector3())
    return [spot[0] + d.x, spot[1] - d.z]
  }

  private look(dx: number, dy: number): void {
    if (this.stopped) return
    this.turn -= dx * 0.0024
    this.tilt = Math.max(-1.3, Math.min(1.35, this.tilt - dy * 0.0024))
    this.show()
  }

  private step(seconds: number): void {
    const w = this.walker
    if (!w || this.stopped) return
    let ahead = this.forward ? 1 : 0, side = 0
    for (const [k, [a, s]] of Object.entries(FORWARD)) if (this.held.has(k)) { ahead += a; side += s }
    const spin = Number(this.held.has('ArrowLeft')) - Number(this.held.has('ArrowRight')), l = Math.hypot(ahead, side), t = Math.min(0.25, seconds)
    if (l) {
      const v = ((this.held.has('Shift') ? RUN : WALK) * t) / l, c = Math.cos(this.turn), s = Math.sin(this.turn)
      w.move((c * ahead + s * side) * v, (s * ahead - c * side) * v)
    }
    this.turn += spin * t * 1.9
    // Steps and bridges raise the eye gently.
    const goal = w.z + EYE, rest = goal - this.eye
    this.eye = Math.abs(rest) < 0.003 ? goal : this.eye + rest * Math.min(1, t * 12)
    if (l || spin || rest) this.show()
  }

  private show(): void {
    const [x, y] = this.walker!.at, eye = new THREE.Vector3(x, this.eye, -y), c = Math.cos(this.tilt)
    this.scene.standAt(eye, new THREE.Vector3(Math.cos(this.turn) * c, Math.sin(this.tilt), -Math.sin(this.turn) * c))
  }
}

function freeSpot(w: Walker, near: Pt, houses: readonly { ring: readonly Pt[] }[]): Pt | null {
  const close = houses.filter(h => lineDistance(near, h.ring, true) < 90 || pointInRing(near, h.ring))
  // A trunk right before the eyes would hide the street; accept it only when nothing else is free.
  for (const air of [3, 0]) for (let r = 0; r <= 60; r += 1.5) for (let i = 0, n = Math.max(1, Math.round(r * 2.5)); i < n; i++) {
    const a = (i / n) * Math.PI * 2, p: Pt = [near[0] + Math.cos(a) * r, near[1] + Math.sin(a) * r]
    if (!close.some(h => pointInRing(p, h.ring)) && w.fits(p) && w.clearOfTrees(p, air)) return p
  }
  return null
}
