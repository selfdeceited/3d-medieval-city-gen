import { tr } from './lang.ts'
import { GREENS, type Bridge, type BuildingRole, type Given, type GreenKind, type Line, type RawCity, type WallCircuit } from './city.ts'
import { armsFor, cleanArms } from './arms.ts'
import { signedArea, type Pt, type Ring } from './geom.ts'
import { HALL_FORMS, type HallShape } from './halls.ts'
import { isCrown, type Turret } from './crowns.ts'
import { isMake, type Make } from './makes.ts'
import { isUsualThing, MOST_THINGS, type Thing } from './things.ts'
import { CHOICES, PAVINGS, type FenceKind, type Paving } from './options.ts'
import type { Ground } from './paving.ts'
import { PITCH, TOWER_HEIGHT, TOWER_SIZE, type TowerLook } from './site.ts'
import { isWard } from './wards.ts'

/** Our own maps. They hold what an MFCG export leaves to guesswork: roles, street walls, gates, heights. */
export const MAP_FORMAT = 'city-upscale-3d-map', MAP_VERSION = 1
export type OwnMap = RawCity & { given: Given }

type Json = Record<string, unknown>
const isObject = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v)
const ROLES: readonly BuildingRole[] = ['house', 'castle', 'cathedral', 'church']
const TOO_FAR = 1e5

export const isOwnMap = (v: unknown): boolean => isObject(v) && v.format === MAP_FORMAT
const fine = (v: number) => Math.round(v * 100) / 100
/** Centimetres are enough, and the file is half as long. */
export const writeMap = (m: OwnMap): string => JSON.stringify({ ...m, format: MAP_FORMAT, version: MAP_VERSION }, (_, v: unknown) => (typeof v === 'number' ? fine(v) : v instanceof Float32Array ? Array.from(v, h => Math.round(h * 10) / 10) : v))

/** Reads a map file. `fail` gets the reason in plain words and has to throw. */
export function readMap(v: unknown, name: string, fail: (reason: string) => never): OwnMap {
  const need = (ok: boolean, what: string): void => { if (!ok) fail(tr('The city map is damaged: {0}.', what)) }
  if (!isObject(v)) return fail(tr('The city map is damaged.'))
  if (typeof v.version !== 'number' || v.version > MAP_VERSION) fail(tr('The map was saved by a newer version of the app.'))
  const own = isObject(v.given) ? v.given : fail(tr('The city map is damaged: the section given is missing.'))
  const list = (o: Json, k: string): unknown[] => { need(Array.isArray(o[k]), `no list ${k}`); return o[k] as unknown[] }
  const num = (x: unknown, what: string, min = -TOO_FAR, max = TOO_FAR): number => { need(typeof x === 'number' && x >= min && x <= max, `a wrong number in ${what}`); return x as number }
  const at = (p: unknown, what: string): Pt => { need(Array.isArray(p) && p.length === 2, `a wrong point in ${what}`); const q = p as unknown[]; return [num(q[0], what), num(q[1], what)] }
  const points = (l: unknown, what: string, least: number): Pt[] => { need(Array.isArray(l) && l.length >= least, `too few points in ${what}`); return (l as unknown[]).map(p => at(p, what)) }
  const named = (o: Json) => (typeof o.name === 'string' && o.name.trim() ? { name: o.name.trim().slice(0, 60) } : {})
  // Outlines are used as they are, or the numbers of their walls would move.
  const ring = (l: unknown, what: string): Ring => { const r = points(l, what, 3); need(signedArea(r) > 0, `an inside-out outline in ${what}`); return r }
  const rings = (o: Json, k: string): Ring[] => list(o, k).map(r => ring(r, k))
  const lines = (o: Json, k: string): Line[] => list(o, k).map(l => (isObject(l) ? { pts: points(l.pts, k, 2), width: num(l.width, k, 0, 1000) } : fail(tr('The city map is damaged: {0}.', k))))
  const groundOf = (g: unknown): Ground | null => { if (g === null) return null; need(isObject(g) && PAVINGS.some(p => p === g.paving), 'an unknown paving'); const o = g as Json; return { paving: o.paving as Paving, blend: num(o.blend, 'grounds', 0, 1), ...(o.roads === true ? { roads: true as const } : {}) } }
  const thingOf = (t: unknown): Thing => { need(isObject(t) && isUsualThing(t.kind), 'an unknown thing'); const o = t as Json; return { kind: o.kind as Thing['kind'], x: num(o.x, 'things'), y: num(o.y, 'things'), turn: num(o.turn, 'things', -100, 100), v: Math.round(num(o.v, 'things', 0, 999)), ...(o.up === undefined ? {} : { up: num(o.up, 'things', 0, 60) }) } }
  const whole = (o: Json, k: string, n: number, min: number, max: (i: number) => number): number[] => { const l = list(o, k); need(l.length === n, `${k} has not as many records as there are buildings`); return l.map((x, i) => { need(Number.isInteger(x), k); return num(x, k, min, max(i)) }) }
  const buildings = rings(v, 'buildings'), n = buildings.length
  need(n > 0, 'it has no buildings')
  const districts = list(v, 'districts').map(d => (isObject(d) ? { name: String(d.name ?? '').slice(0, 80), ring: ring(d.ring, 'districts'), ...(isWard(d.ward) ? { ward: d.ward } : {}) } : fail(tr('The city map is damaged: districts.'))))
  const roles = list(own, 'roles').map(r => { need(ROLES.includes(r as BuildingRole), 'an unknown role of a building'); return r as BuildingRole })
  need(roles.length === n, 'not as many roles as buildings')
  const land = isObject(own.land) ? own.land : fail(tr('The city map is damaged: no heights.')), nx = num(land.nx, 'land', 2, 4000), ny = num(land.ny, 'land', 2, 4000), heights = list(land, 'heights')
  need(Number.isInteger(nx) && Number.isInteger(ny) && heights.length === nx * ny, 'not as many heights as grid points')
  const circuits = list(own, 'circuits').map((c): WallCircuit => {
    if (!isObject(c)) return fail(tr('The city map is damaged: circuits.'))
    const waters = c.waters === undefined ? [] : list(c, 'waters').map(w => (isObject(w) ? { a: at(w.a, 'waters'), b: at(w.b, 'waters'), width: num(w.width, 'waters', 1, 1000), arches: w.arches === true } : fail(tr('The city map is damaged: waters.'))))
    return {
      ...(waters.length ? { waters } : {}), ...(c.wood === true ? { wood: true as const } : {}), ...(c.inner === true ? { inner: true as const } : {}), ...(c.slim === undefined ? {} : { slim: num(c.slim, 'circuits', 1, 20) }), ...(c.crown === 'cone' || c.crown === 'peak' || c.crown === 'square' ? { crown: c.crown } : {}), ...(c.turn === undefined ? {} : { turn: num(c.turn, 'circuits', -100, 100) }), ...(c.solid === undefined ? {} : { solid: ring(c.solid, 'circuits') }), ...(c.looks === undefined ? {} : { looks: list(c, 'looks').map((l): TowerLook => { need(isObject(l), 'an unknown tower'); const o = l as Json, roof = CHOICES.towerRoof.find(([k]) => k === o.roof)?.[0]; return { at: at(o.at, 'looks'), ...(roof ? { roof } : {}), ...(o.height === undefined ? {} : { height: num(o.height, 'looks', ...TOWER_HEIGHT) }), ...(o.size === undefined ? {} : { size: num(o.size, 'looks', ...TOWER_SIZE) }), ...(o.pitch === undefined ? {} : { pitch: num(o.pitch, 'looks', ...PITCH) }) } }) }), ...(c.bastions === undefined ? {} : { bastions: rings(c, 'bastions') }),
      role: c.role === 'citadel' ? 'citadel' : 'city', width: num(c.width, 'circuits', 0.5, 50), towers: list(c, 'towers').map(p => at(p, 'towers')), spans: list(c, 'spans').map(s => { const [a, b] = points(s, 'spans', 2); return [a!, b!] as const }),
      gates: list(c, 'gates').map(g => { if (!isObject(g)) return fail(tr('The city map is damaged: gates.')); const [a, b] = points(g.jambs, 'gates', 2); return { pos: at(g.pos, 'gates'), dir: at(g.dir, 'gates'), jambs: [a!, b!] as const, roadWidth: num(g.roadWidth, 'gates', 1, 40), ...named(g) } }),
    }
  })
  const bridges = list(own, 'bridges').map((b): Bridge => (isObject(b) ? { path: points(b.path, 'bridges', 2), width: num(b.width, 'bridges', 1, 60), kind: b.kind === 'foot' || b.kind === 'draw' ? b.kind : 'road', ...named(b) } : fail(tr('The city map is damaged: bridges.'))))
  const lanes = lines(own, 'lanes'), squares = rings(v, 'squares')
  const size = (k: string, d: number) => (v[k] === undefined ? d : num(v[k], k, 0.5, 1000))
  return {
    name, version: String(v.version), roadWidth: size('roadWidth', 8), riverWidth: size('riverWidth', 30), wallThickness: size('wallThickness', 8.8), towerRadius: size('towerRadius', 8),
    roads: lines(v, 'roads'), rivers: lines(v, 'rivers').map((l, i) => { const r = (v.rivers as unknown[])[i]; return isObject(r) && r.canal === true ? { ...l, canal: true } : isObject(r) && r.still === true ? { ...l, still: true as const } : l }), planks: lines(v, 'planks'), buildings, prisms: rings(v, 'prisms'), squares, greens: rings(v, 'greens'), fields: rings(v, 'fields'), trees: list(v, 'trees').map(p => at(p, 'trees')), districts, water: list(v, 'water').map(r => points(r, 'water', 3)),
    walls: list(v, 'walls').map(w => (isObject(w) ? { ring: ring(w.ring, 'walls'), width: num(w.width, 'walls', 0.5, 50) } : fail(tr('The city map is damaged: walls.')))),
    given: {
      ...(own.seed === undefined ? {} : { seed: Math.round(num(own.seed, 'seed', 0, 2 ** 31)) }), ...(own.arms === undefined ? {} : { arms: armsFor(typeof own.seed === 'number' ? own.seed : 0, {}, cleanArms(own.arms)) }),
      roles, fronts: whole(own, 'fronts', n, -1, i => buildings[i]!.length - 1), homes: whole(own, 'homes', n, -1, () => districts.length - 1), ...(own.makes === undefined ? {} : { makes: list(own, 'makes').map(m => { need(isMake(m), 'an unknown make of a building'); return m as Make }) }), ...(own.turrets === undefined ? {} : { turrets: list(own, 'turrets').map((t): Turret => { need(isObject(t) && isCrown(t.form) && Number.isInteger(t.house), 'an unknown turret'); const o = t as Json; return { house: num(o.house, 'turrets', 0, n - 1), at: at(o.at, 'turrets'), r: num(o.r, 'turrets', 0.3, 40), turn: num(o.turn, 'turrets', -100, 100), form: o.form as Turret['form'], ...(o.tone === 'mid' || o.tone === 'pale' ? { tone: o.tone } : {}), ...(o.whole === true ? { whole: true as const } : {}) } }) }), ...(own.grounds === undefined ? {} : { grounds: list(own, 'grounds').slice(0, squares.length).map(groundOf) }), ...(own.surfaces === undefined ? {} : { surfaces: list(own, 'surfaces').slice(0, list(v, 'roads').length + lanes.length).map(groundOf) }), ...(own.garlands === undefined ? {} : { garlands: list(own, 'garlands').slice(0, 2000).map(l => { const [a, b] = points(l, 'garlands', 2); return [a!, b!] as const }) }), ...(own.drawn === undefined ? {} : { drawn: ring(own.drawn, 'drawn') }), ...(own.things === undefined ? {} : { things: list(own, 'things').slice(0, 20000).map(l => (Array.isArray(l) ? l.slice(0, MOST_THINGS).map(thingOf) : fail(tr('The city map is damaged: {0}.', 'things')))) }), ...(own.bushes === undefined ? {} : { bushes: points(own.bushes, 'bushes', 0) }), ...(own.snags === undefined ? {} : { snags: points(own.snags, 'snags', 0) }), lanes: list(own, 'lanes').map((l, i) => { const foot = isObject(l) ? l.foot : undefined; return { ...lanes[i]!, ...(typeof foot === 'boolean' ? { foot } : {}) } }), ...(own.streets === undefined ? {} : { streets: list(own, 'streets').map(s => (isObject(s) ? { name: String(s.name ?? '').trim().slice(0, 60), pts: points(s.pts, 'streets', 2), main: s.main === true, ...(s.own === true ? { own: true as const } : {}) } : fail(tr('The city map is damaged: streets.')))).filter(s => s.name) }), ...(own.titles === undefined ? {} : { titles: list(own, 'titles').map(t => String(t ?? '').trim().slice(0, 60)) }), ...(own.labels === undefined ? {} : { labels: list(own, 'labels').flatMap(l => { need(isObject(l), 'labels'); const o = l as Json, { name } = named(o); return name ? [{ at: at(o.at, 'labels'), name }] : [] }) }), yards: rings(own, 'yards'), closes: rings(own, 'closes'),
      fences: list(own, 'fences').map(f => (isObject(f) ? { pts: points(f.pts, 'fences', 2), stone: f.stone === true, ...(CHOICES.fence.some(([k]) => k === f.kind) ? { kind: f.kind as FenceKind } : {}) } : fail(tr('The city map is damaged: fences.')))),
      ...(own.sights === undefined ? {} : { sights: points(own.sights, 'sights', 2).slice(0, 2) as [Pt, Pt] }),
      circuits, bridges, piers: lines(own, 'piers').map((l, i) => ((list(own, 'piers')[i] as Json).over === true ? { ...l, over: true as const } : l)), ...(own.quays === undefined ? {} : { quays: list(own, 'quays').map(l => points(l, 'quays', 2)) }), ...(own.stands === undefined ? {} : { stands: rings(own, 'stands').filter(r => r.length === 4) }), ...(own.built === undefined ? {} : { built: list(own, 'built').map(h => { need(isObject(h) && h.form !== 'none' && HALL_FORMS.some(([k]) => k === h.form), 'an unknown building'); const o = h as Json, r = ring(o.ring, 'built'); return r.length === 4 ? { ring: r, form: o.form as HallShape['form'], seed: num(o.seed, 'built', 0, 1e6), ...named(o) } : fail(tr('The city map is damaged: built.')) }) }), ...(own.greens === undefined ? {} : { greens: list(own, 'greens').map(g => { need(isObject(g) && GREENS.some(([k]) => k === g.kind), 'unknown greenery'); return { kind: (g as Json).kind as GreenKind, name: String((g as Json).name ?? '').slice(0, 60), ...((g as Json).gate === undefined ? {} : { gate: at((g as Json).gate, 'greens') }) } }) }), ...(own.ponds === undefined ? {} : { ponds: rings(own, 'ponds') }), ...(own.marshes === undefined ? {} : { marshes: rings(own, 'marshes') }), ...(own.dykes === undefined ? {} : { dykes: lines(own, 'dykes') }), ...(own.moles === undefined ? {} : { moles: lines(own, 'moles') }),
      ...(own.moats === undefined ? {} : { moats: lines(own, 'moats') }), ...(own.oxbows === undefined ? {} : { oxbows: Math.round(num(own.oxbows, 'oxbows', 0, 1000)) }), ...(own.ravines === undefined ? {} : { ravines: lines(own, 'ravines') }), ...(own.banks === undefined ? {} : { banks: lines(own, 'banks') }), ...(own.docks === undefined ? {} : { docks: list(own, 'docks').map(d => (isObject(d) ? { at: at(d.at, 'docks'), out: at(d.out, 'docks') } : fail(tr('The city map is damaged: docks.')))) }), ...(own.forts === undefined ? {} : { forts: list(own, 'forts').map(d => (isObject(d) ? { at: at(d.at, 'forts'), out: at(d.out, 'forts'), radius: num(d.radius, 'forts', 5, 100) } : fail(tr('The city map is damaged: forts.')))) }),
      ...(own.mills === undefined ? {} : { mills: list(own, 'mills').map(d => (isObject(d) ? { at: at(d.at, 'mills'), out: at(d.out, 'mills') } : fail(tr('The city map is damaged: mills.')))) }),
      ...(own.quarries === undefined ? {} : { quarries: list(own, 'quarries').map(d => (isObject(d) ? { at: at(d.at, 'quarries'), out: at(d.out, 'quarries') } : fail(tr('The city map is damaged: quarries.')))) }), ...(own.huts === undefined ? {} : { huts: Math.round(num(own.huts, 'huts', 0, n)) }), ...(own.trails === undefined ? {} : { trails: lines(own, 'trails') }),
      ...(own.chains === undefined ? {} : { chains: list(own, 'chains').map(c => (isObject(c) ? { line: points(c.line, 'chains', 2), towers: list(c, 'towers').map(t => t === true) } : fail(tr('The city map is damaged: chains.')))) }), citadel: own.citadel === null ? null : ring(own.citadel, 'citadel'), centre: at(own.centre, 'centre'),
      land: { x0: num(land.x0, 'land'), y0: num(land.y0, 'land'), cell: num(land.cell, 'land', 0.5, 200), nx, ny, heights: Float32Array.from(heights, h => num(h, 'heights', -500, 5000)) },
    },
  }
}
