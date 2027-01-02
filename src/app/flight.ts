import { centroid, dist, type Pt } from '../core/geom.ts'
import { along, tour, type Move, type Sights } from '../core/tour.ts'
import type { CityInfo } from './protocol.ts'
import type { CityScene } from './scene.ts'

/** Seconds of the dark between two moves, and milliseconds of a frame that may go into looking for the next one. */
const DARK = 0.7, BUDGET = 3
/** Without movement on the screen the camera stands this long at every place. */
const STAND = 7

const length = (line: readonly Pt[]) => line.reduce((s, p, i) => (i ? s + dist(p, line[i - 1]!) : 0), 0)

/** What a flight shows: the large buildings, the main roads, the water and the squares. */
export function sightsOf(info: CityInfo): Sights {
  const size = (ring: readonly Pt[]) => { const c = centroid(ring as Pt[]); return { at: c, size: Math.max(...ring.map(p => Math.hypot(p[0] - c[0], p[1] - c[1]))) } }, rank = { castle: 3, cathedral: 3, church: 1.2, house: 0 }
  const big = [...info.plots.filter(p => !p.gone && p.role !== 'house').map(p => ({ ...size(p.ring), rank: rank[p.role] })), ...info.halls.map(h => ({ ...size(h.ring), rank: 1.6 }))].sort((a, b) => b.size * b.rank - a.size * a.rank)
  const landmarks = big.filter((l, i) => !big.slice(0, i).some(o => Math.hypot(o.at[0] - l.at[0], o.at[1] - l.at[1]) < 45)).slice(0, 6)
  return { centre: info.centre, radius: info.radius, streets: info.land.streets.slice(0, info.land.main).map(s => s.pts).filter(p => length(p) > 90), rivers: info.land.rivers.map(s => s.pts).filter(p => p.length > 1), landmarks, squares: info.spots.filter(s => /^s\d/.test(s.key)).map(s => centroid(s.ring)) }
}

/** Flies the camera around the city by itself, one slow move after another with a short dark between them. */
export class Flight {
  private readonly scene: CityScene
  private readonly veil = document.createElement('div')
  private moves: ReturnType<typeof tour> | null = null
  private now: Move | null = null
  private next: Move | null = null
  private time = 0
  private calm = false
  onStop: (() => void) | null = null

  constructor(scene: CityScene) {
    this.scene = scene
    this.veil.id = 'veil'
    scene.renderer.domElement.after(this.veil)
    scene.onFly = seconds => this.step(seconds)
  }

  get on(): boolean { return this.moves !== null }
  /** The kind of the move on the screen. */
  get kind(): Move['kind'] | null { return this.now?.kind ?? null }

  start(info: CityInfo, seed = Math.floor(Math.random() * 1e6)): void {
    const { scene } = this
    this.moves = tour(sightsOf(info), { ground: (x, y) => Math.max(scene.ground(x, y), scene.level), top: (x, y) => scene.top(x, y) }, seed)
    this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    this.now = this.next = null
    this.time = 0
    scene.fixed = true
  }

  /** The camera stays where it is, free again. */
  stop(): void {
    if (!this.moves) return
    this.moves = this.now = this.next = null
    this.veil.style.opacity = '0'
    this.scene.fixed = false
    this.onStop?.()
  }

  private step(seconds: number): void {
    if (!this.moves) return
    for (const until = performance.now() + (this.now ? BUDGET : 12); !this.next && performance.now() < until;) this.next = this.moves.next().value ?? null
    this.time += Math.min(0.1, seconds)
    const long = this.now ? (this.calm ? STAND : this.now.seconds) : 0
    // The first move begins at once; later ones come out of the dark.
    if (this.time >= long && this.next) { this.now = this.next; this.next = null; this.time = 0 }
    if (!this.now) return
    const span = this.calm ? STAND : this.now.seconds, k = this.calm ? 0.5 : Math.min(1, this.time / span), [ex, ey, ez] = along(this.now.eye, k), [x, y, z] = along(this.now.look, k), to = this.scene.controls.target
    this.veil.style.opacity = String(Math.max(0, Math.min(1, Math.max(1 - this.time / DARK, 1 - (span - this.time) / DARK))))
    this.scene.lookFrom(to.clone().set(ex, ez, -ey), to.clone().set(x, z, -y), false)
  }
}
