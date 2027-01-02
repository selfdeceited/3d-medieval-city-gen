import * as THREE from 'three'
import { centroid, pointInRing, type Pt } from '../core/geom.ts'
import { describeMarks, whatIsAt, type Under } from '../core/marks.ts'
import { CHOICES, PRESETS } from '../core/options.ts'
import type { EditorAnswer, EditorAsk, Spot } from '../core/remote.ts'
import { optionTable, restyle, wallTitle, RestyleError, withPreset, type Look, type Restyle, type Scope } from '../core/restyle.ts'
import { squareLooks } from '../core/paving.ts'
import { bridgeKinds } from '../core/bridges.ts'
import { wayOf } from '../core/ways.ts'
import { standing } from '../core/relay.ts'
import { allUnits, lengthOf, type Unit } from '../core/walling.ts'
import { houseOf, ownKind, thing, type Thing } from '../core/things.ts'
import { KINDS, type Kind } from '../core/trades.ts'
import { WARD_TITLES } from '../core/wards.ts'
import type { Source } from './cities.ts'
import type { Engine } from './engine.ts'
import { link, type Line } from './link.ts'
import type { Marks } from './marks.ts'
import type { CityScene } from './scene.ts'

export interface RemoteHost {
  engine: Engine
  scene: CityScene
  marks: Marks
  open: (ask: Extract<EditorAsk, { do: 'open' }>) => Promise<Source>
  unsaved: () => boolean
  hour: { get: () => number; set: (h: number) => void }
  /** Shows a new look on the panel and in the city. */
  look: (l: Look) => void
  /** Ends a walk, the photo mode and a wait for a click. */
  free: () => void
  blocked: (kind: string, at: Pt) => string | null
  /** The library of own models changed. */
  library: () => void
  /** Tells the user what was done from outside. */
  tell: (text: string) => void
}

class Refusal extends Error {}
const round = (p: Pt) => `[${p.map(Math.round).join(', ')}]`
const word = (list: readonly (readonly [string, string])[], k: string) => list.find(([v]) => v === k)?.[1].toLowerCase() ?? k

/** Does what the assistant asks, on the page that the user sees. */
export class Remote {
  private readonly host: RemoteHost
  /** Looks before each change from outside. */
  private past: (Look & { hour: number })[] = []
  private line: Promise<void> = Promise.resolve()
  private readonly server: Line

  constructor(host: RemoteHost) {
    this.host = host
    this.server = link('scene', { ask: ({ id, ask }: { id: number; ask: EditorAsk }) => { this.line = this.line.then(async () => this.server.say({ id, answer: await this.answer(ask) })) }, models: () => host.library() })
  }

  /** The city is on the screen, or it is not. */
  listen(on: boolean): void { this.server.listen(on) }

  /** Another city is open; its looks have nothing to do with the old ones. */
  forget(): void { this.past = [] }

  private async answer(ask: EditorAsk): Promise<EditorAnswer> {
    try {
      if (ask.do === 'open') return await this.open(ask)
      const { engine } = this.host
      if (!engine.info) throw new Refusal('No city is open yet.')
      await engine.idle()
      if (ask.do === 'state') return { text: this.state(ask.options, ask.walls, ask.near && [ask.near[0], ask.near[1]]) }
      if (ask.do === 'find') return { text: this.find(ask) }
      if (ask.do === 'change') return await this.change(ask)
      if (ask.do === 'undo') return await this.undo()
      if (ask.do === 'look') return this.look()
      return this.show(ask)
    } catch (e) {
      if (!(e instanceof Refusal || e instanceof RestyleError)) console.error(e)
      return { error: (e as Error).message }
    }
  }

  private picture(): { image: string } { return { image: this.host.scene.snapshot() } }

  private async open(ask: Extract<EditorAsk, { do: 'open' }>): Promise<EditorAnswer> {
    if (this.host.unsaved() && !ask.discard) throw new Refusal(`The tab shows “${this.host.engine.info?.name}” with unsaved edits. The city was not opened. Ask the user whether to save the edits with the “Save” button or to drop them (discard: true).`)
    this.host.free()
    await this.host.open(ask)
    await this.host.engine.idle()
    this.host.scene.overview(false)
    this.host.tell(`opened “${ask.name}”`)
    return { text: `Opened.\n${this.state(false)}`, ...this.picture() }
  }

  /** What the open city is made of, for a change by command or by hand. */
  scope(): Scope {
    const { engine, scene } = this.host, info = engine.info!
    return {
      trees: () => scene.woods, radius: info.radius, houses: info.plots.length, districts: info.districts.length, halls: info.halls, bridges: info.bridges, squares: info.squares, blocked: this.host.blocked, terrain: () => info.land, flights: () => engine.flights, halfRoad: scene.halfRoad, height: (x, y) => scene.ground(x, y),
      thingsOf: (p): Thing[] => scene.things.of(p).map(({ kind, x, y, turn, v, up }) => ({ kind, x, y, turn, v, ...(up === undefined ? {} : { up }) })),
    }
  }
  /** A change made by the hand of the user, by the same rules. Throws when it cannot be done. */
  byHand(c: Restyle): string[] {
    const { options, edits } = this.host.engine, done = restyle({ options, edits }, c, this.scope())
    this.host.look(done)
    return done.said
  }

  /** What marks can point at, as it stands now. */
  private under(): Under {
    const { engine, scene } = this.host, { info, facts, edits, flights } = engine, { land, plots } = info!, now = standing(land, edits.streets, edits.site)
    return {
      streets: now.streets, towers: now.towers ?? [], main: land.main, houses: plots, flights, height: (x, y) => scene.ground(x, y),
      name: id => { const f = facts.get(id); return `${f ? KINDS[f.kind].title.toLowerCase() : 'house'} #${id}` }, things: scene.things.all.map(t => ({ title: thing(t.kind).title.toLowerCase(), x: t.x, y: t.y })), fences: land.fences, rivers: land.rivers, water: land.water,
    }
  }
  /** The marks on the screen in words, or nothing. */
  marked(): string { const { list, sent } = this.host.marks; return list.length ? `${sent ? 'Marks of the previous message, still on the screen' : 'The user drew marks over the city'}:\n${describeMarks(list, this.under())}` : '' }
  private look(): EditorAnswer {
    const { scene, marks, hour, engine } = this.host, { x, y, z } = scene.camera.position, t = scene.controls.target, eye: Pt = [x, -z], at: Pt = [t.x, -t.z], up = y - scene.ground(...eye)
    const image = scene.snapshot(1280, (ctx, place, k) => marks.paint(ctx, place, k))
    return { text: `The 3D page, “${engine.info!.name}”, ${hour.get()} h. The eye is at ${round(eye)}, ${Math.round(up)} m above the ground, it looks at ${round(at)}: ${whatIsAt(at, this.under())}.\n${this.marked() || 'There are no marks on the screen.'}`, image }
  }

  private house(id: number): string {
    const { info, facts, edits } = this.host.engine, f = facts.get(id), p = info!.plots[id]!
    if (!f) return `#${id}  razed`
    if (f.model) return `#${id}  own model “${f.model.title}” (${f.model.id}), size ${Math.round(f.model.scale * 100)}%${f.model.tight ? ', the plot is too small for it, it sticks out over the edges' : ''}, district ${p.district}, ${round(p.centre)}`
    return `#${id}  ${KINDS[f.kind].title.toLowerCase()} (${f.kind}), floors ${f.floors}, walls ${word(CHOICES.walls, f.walls)}, roof ${word(CHOICES.roof, f.roof)} ${word(CHOICES.cover, f.cover)}, district ${p.district}, ${round(p.centre)}${edits.houses[id] ? ', edited' : ''}${edits.site?.moved[id] ? ', moved' : ''}`
  }

  /** All walls and the nearest fences, as the user has made them. */
  private walls(near?: Pt): string[] {
    const { info, edits } = this.host.engine, w = info!.land.barriers, t = this.host.scene.controls.target, p: Pt = near ?? [t.x, -t.z], was = edits.site?.walls
    if (!w) return []
    const tell = (u: Unit) => { const { line: _l, closed: _c, towers: _t, sort: _s, ...e } = was?.[u.key] ?? {}; return `  ${u.key}  ${wallTitle(u).slice(0, -u.key.length - 1)}${u.kind ? ` (${u.kind})` : ''}, ${Math.round(lengthOf(u))} m${u.closed ? ', closed' : ''}${u.sort === 'wall' && !u.solid ? `, towers at ${u.towers.join(' ') || 'none'}` : ''}${Object.keys(e).length ? `, changed ${JSON.stringify(e)}` : was?.[u.key] ? ', moved' : ''}: ${u.line.map(round).join(' ')}` }
    const all = allUnits(w, was), far = (u: Unit) => Math.min(...u.line.map(q => Math.hypot(q[0] - p[0], q[1] - p[1]))), fences = all.filter(u => u.sort === 'fence')
    return ['Walls (key, kind, corners from 0):', ...all.filter(u => u.sort === 'wall').map(tell), `Fences ${fences.length}, the nearest to ${round(p)} and the changed ones:`, ...[...new Set([...[...fences].sort((a, b) => far(a) - far(b)).slice(0, 25), ...fences.filter(u => was?.[u.key]).slice(0, 60)])].map(tell)]
  }

  /** Roads and streets that look otherwise than the city says: those changed by hand, and how many the map has. */
  private paved(): string[] {
    const { engine, scene } = this.host, { info, edits, options } = engine, net = { ...info!.land, own: edits.streets?.ways ?? [], half: scene.halfRoad }, drawn = options.roads.drawn ? info!.surfaces?.filter(Boolean).length ?? 0 : 0
    const mine = Object.entries(edits.ways ?? {}).flatMap(([key, e]) => { const w = wayOf(key, net); return w ? [`${key} ${round(w.pts[w.pts.length >> 1]!)} ${JSON.stringify(e)}`] : [] })
    return drawn || mine.length ? [`Roads with a surface of their own: ${drawn ? `${drawn} as on the map; ` : ''}changed by hand ${mine.slice(0, 60).join('; ') || 'none'}`] : []
  }

  private state(options: boolean, walls = false, near?: Pt): string {
    const { engine, scene, hour, unsaved } = this.host, info = engine.info!, { edits } = engine, now = JSON.stringify(engine.options), kinds = new Map<Kind, number>(), homes = new Map<number, number>()
    for (const f of engine.facts.values()) kinds.set(f.kind, (kinds.get(f.kind) ?? 0) + 1)
    for (const p of info.plots) if (!p.gone) homes.set(p.district, (homes.get(p.district) ?? 0) + 1)
    const style = PRESETS.find(p => JSON.stringify(withPreset(p.options, engine.options)) === now), places = Object.keys(edits.places)
    return [
      `“${info.name}”, buildings ${engine.facts.size}, time ${hour.get()} h, weather ${word(CHOICES.weather, engine.options.weather.kind)}, style ${style ? `${style.id} (${style.title})` : 'custom'}. Unsaved edits: ${unsaved() ? 'yes' : 'no'}.`,
      `Buildings: ${[...kinds].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', ')}`,
      'Districts (number, name, character, buildings):', ...info.districts.map((d, i) => `  ${i}  ${d.name}, ${WARD_TITLES[edits.districts[i]?.ward ?? d.ward].toLowerCase()}, ${homes.get(i) ?? 0}${edits.districts[i] ? `, edits ${JSON.stringify(edits.districts[i])}` : ''}`),
      ...(edits.streets ? [`Own streets: ${edits.streets.ways.map(w => `${round(w.line[0]!)}…${round(w.line.at(-1)!)}, ${w.width} m wide`).join('; ') || 'none'}. Razed houses: ${edits.streets.razed.join(', ') || 'none'}. Removed stairs: ${edits.streets.plain.length}.`] : []),
      ...(edits.site ? [`Moved houses: ${Object.keys(edits.site.moved).join(', ') || 'none'}. Removed towers: ${edits.site.towers.map(round).join(', ') || 'none'}.${edits.site.looks?.length ? ` Changed towers: ${edits.site.looks.map(({ at, ...l }) => `${round(at)} ${JSON.stringify(l)}`).join('; ')}.` : ''} ${edits.site.walls ? ` Changed walls and fences: ${Object.entries(edits.site.walls).slice(0, 40).map(([k, e]) => `${k}${e.gone ? ' removed' : ''}`).join(', ')}.` : ''} Ground edits: ${edits.site.land.map(p => `${p.how}${p.by ? ` ${p.by} m` : ''} at ${round(centroid(p.ring))}`).join('; ') || 'none'}.`] : []),
      ...(edits.models ? [`Own models in the city: ${Object.values(edits.models).map(m => { const at = scene.things.all.filter(t => t.kind === ownKind(m.id)); return `${m.id} “${m.title}”, on houses ${Object.entries(edits.houses).filter(([, h]) => h.model === m.id).map(([k]) => `#${k}`).join(' ') || 'none'}, standing alone ${at.length}${at.length ? ` (${at.slice(0, 5).map(t => `${t.place} ${round([t.x, t.y])}`).join('; ')})` : ''}` }).join('. ')}.`] : []),
      ...(info.labels.length ? [`Names of the user: ${info.labels.map(l => `${l.of} “${l.name}” ${round(l.at)}`).join('; ')}`] : []),
      ...(info.squares ? [`Squares: ${squareLooks(engine.options, Math.min(info.squares, 60), info.grounds, edits.squares).map((l, i) => { const s = info.spots.find(o => o.key === `s${i}`); return `${i} ${info.labels.find(n => n.of === 'square' && s && pointInRing(n.at, s.ring))?.name ?? ''}${s ? ` ${round(centroid(s.ring))}` : ''} ${l.paving} ${l.colour} blend ${l.blend}${l.roads ? ', roads over it' : ''}${edits.squares?.[i] ? ', changed by hand' : ''}` }).join('; ')}`] : []),
      ...this.paved(),
      ...(info.bridges.length ? [`Bridges: ${bridgeKinds({ bridges: info.bridges.map(b => ({ ...b, path: b.pts })), centre: info.centre }, engine.options, edits.bridges).map((k, i) => { const b = info.bridges[i]!; return `${i} ${b.name ? `“${b.name}” ` : ''}${b.kind === 'draw' ? 'drawbridge' : `${b.kind === 'foot' ? 'footbridge, ' : ''}${k}`} ${round(b.pts[b.pts.length >> 1]!)}` }).slice(0, 80).join('; ')}`] : []),
      ...(info.halls.length ? [`Great buildings (halls): ${info.halls.map((h, i) => `${i} ${h.name ? `“${h.name}” ` : ''}${edits.halls?.[i] ?? h.form} ${round(centroid(h.ring))}`).join('; ')}`] : []),
      ...(edits.felled ? [`Trees removed by hand: ${edits.felled.length}, at ${edits.felled.slice(0, 20).map(p => p.join(', ')).join('; ')}${edits.felled.length > 20 ? '…' : ''}`] : []),
      ...(edits.swaps ? [`Replaced things: ${JSON.stringify(edits.swaps)}`] : []),
      `Edited houses: ${JSON.stringify(edits.houses).slice(0, 3000)}`, ...(places.length ? [`Places with changed things: ${places.slice(0, 60).join(', ')}`] : []),
      ...(walls ? this.walls(near) : []), ...(options ? ['Settings (path = value, limits):', ...optionTable(engine.options).map(o => `  ${o.path} = ${JSON.stringify(o.value)}  ${o.allowed}`)] : []),
    ].join('\n')
  }

  private find({ kind, group, district, near, limit }: Extract<EditorAsk, { do: 'find' }>): string {
    const { info, facts } = this.host.engine, [x, y] = near ?? info!.centre, far = (id: number) => Math.hypot(info!.plots[id]!.centre[0] - x, info!.plots[id]!.centre[1] - y)
    const all = [...facts].filter(([id, f]) => (!kind || f.kind === kind) && (!group || KINDS[f.kind].group === group) && (district === undefined || info!.plots[id]!.district === district)).map(([id]) => id).sort((a, b) => far(a) - far(b))
    return all.length ? `Found ${all.length}, the nearest:\n${all.slice(0, limit).map(id => this.house(id)).join('\n')}` : 'There are no such buildings.'
  }

  private async change({ change, hour, picture }: Extract<EditorAsk, { do: 'change' }>): Promise<EditorAnswer> {
    const { engine } = this.host, before = { options: engine.options, edits: engine.edits, hour: this.host.hour.get() }
    let said: string[] = [], look: Look = before
    if (hour === undefined || Object.keys(change).length) {
      const done = restyle(before, change, this.scope())
      said = done.said
      look = { options: done.options, edits: done.edits }
    }
    this.past = [...this.past, before].slice(-30)
    if (look !== before) this.host.look(look)
    if (hour !== undefined) { this.host.hour.set(hour); said.push(`time: ${hour} h`) }
    await engine.idle()
    this.host.tell(said.length > 2 ? `changes: ${said.length}` : said.join('; '))
    // What became of a model on a plot is known only now.
    for (const h of change.houses ?? []) if (h.set?.model) said.push(this.house(h.house))
    return { text: `Done:\n${said.map(s => `  ${s}`).join('\n')}`, ...(picture ? this.picture() : {}) }
  }

  private async undo(): Promise<EditorAnswer> {
    const before = this.past.pop()
    if (!before) throw new Refusal('Nothing to undo: this city was not changed through MCP yet.')
    this.host.look({ options: before.options, edits: before.edits })
    this.host.hour.set(before.hour)
    await this.host.engine.idle()
    this.host.tell('the last change is undone')
    return { text: 'The last change is undone.', ...this.picture() }
  }

  /** Middle of a spot and how far to stand from it. */
  private middle(s: Spot): { at: Pt; far: number; house?: number } {
    const { engine, scene } = this.host, info = engine.info!
    const house = (id: number) => { const p = info.plots[id]; if (!p || p.gone) throw new Refusal(`There is no building ${id}.`); return { at: p.centre, far: 34, house: id } }
    if ('at' in s) return { at: s.at, far: 70 }
    if ('building' in s) return house(s.building)
    if ('district' in s) {
      const all = info.plots.filter(p => p.district === s.district).map(p => p.centre)
      if (!all.length) throw new Refusal(`There is no district ${s.district}, or it has no houses.`)
      const at: Pt = [all.reduce((a, p) => a + p[0], 0) / all.length, all.reduce((a, p) => a + p[1], 0) / all.length]
      return { at, far: 60 + 1.7 * Math.max(...all.map(p => Math.hypot(p[0] - at[0], p[1] - at[1]))) }
    }
    const id = houseOf(s.place), ring = info.spots.find(o => o.key === s.place)?.ring, first = scene.things.of(s.place)[0]
    if (id !== null) return house(id)
    if (!ring && !first) throw new Refusal(`There is no place “${s.place}” in 3D. ${s.place.includes(':') || !/\d/.test(s.place) ? 'That is a key of the plan: take its coordinates from look_at_towns and show the point with at, the plan and 3D share them.' : `There are, for example: ${info.spots.slice(0, 12).map(o => o.key).join(', ')}.`}`)
    return { at: ring ? centroid(ring) : [first!.x, first!.y], far: 45 }
  }

  private show({ spot, overview, from, distance, height, hour, picture }: Extract<EditorAsk, { do: 'show' }>): EditorAnswer {
    const { scene, engine } = this.host
    if (hour !== undefined) this.host.hour.set(hour)
    let told = 'The view is as before.'
    if (spot || overview) {
      this.host.free()
      const m = spot && this.middle(spot)
      if (m?.house !== undefined && from === undefined && distance === undefined && height === undefined) { const p = engine.info!.plots[m.house]!; scene.visit(p.door, p.front, false) }
      else if (!m && from === undefined && distance === undefined) scene.overview(false)
      else {
        const { at, far } = m ?? { at: engine.info!.centre, far: engine.info!.radius * 2.2 }, d = distance ?? far, up = height ?? d * 0.55, a = ((from ?? 235) * Math.PI) / 180, eye: Pt = [at[0] + Math.cos(a) * d, at[1] + Math.sin(a) * d]
        // A low eye stands on its own ground, a high one hangs above the spot.
        const foot = scene.ground(...at), z = up < 6 ? scene.ground(...eye) + up : Math.max(foot + up, scene.ground(...eye) + 2)
        scene.lookFrom(new THREE.Vector3(eye[0], z, -eye[1]), new THREE.Vector3(at[0], foot + Math.min(up * 0.8, 4), -at[1]), false)
      }
      told = m?.house !== undefined ? this.house(m.house) : m ? `The place ${round(m.at)}.` : 'The whole city.'
    }
    return { text: `${told} The time is ${this.host.hour.get()} h.`, ...(picture ? this.picture() : {}) }
  }
}
