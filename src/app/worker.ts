import { tr } from '../core/lang.ts'
import { buildCity, groupsOf, patchCity, type Built } from '../build/index.ts'
import { keepFloors } from '../build/environment/walls.ts'
import { barriersOf } from '../build/barriers.ts'
import { doorEdge } from '../build/buildings/house.ts'
import { tidy } from '../build/buildings/plan.ts'
import { ThingLayer, trunksOf, Ways } from '../build/things/lay.ts'
import { Guide, type Goal } from '../build/things/guide.ts'
import { pierHalf } from '../build/environment/props.ts'
import { Frame } from '../build/environment/frame.ts'
import type { City } from '../core/city.ts'
import { peakOf } from '../core/land.ts'
import { linear } from '../core/colour.ts'
import { centroid, dist, lerp, outward, pointInRing, signedArea, sub, unit, type Pt } from '../core/geom.ts'
import { flowOf } from '../core/water.ts'
import { barriersOf as wallsOf, relaid, spansOf } from '../core/relay.ts'
import { towersOf } from '../core/site.ts'
import { stairsOf } from '../core/stairs.ts'
import { prepareGround, type GroundGrid } from '../core/ground.ts'
import { interpret } from '../core/interpret.ts'
import type { MeshPart } from '../core/mesh.ts'
import { CityFormatError, parseCityText } from '../core/parse.ts'
import type { MaskBox, StreetMask } from '../core/streets.ts'
import { ruinsOf } from '../core/ruins.ts'
import type { PlacedThing } from '../core/things.ts'
import type { GroundRequest, GroundResponse } from './ground.worker.ts'
import type { CityInfo, GroundMaps, Plot, Request, Response } from './protocol.ts'

const TOWN_MASK = 2048
const WHOLE_MASK = 1024
let first: Ask, second: Ask, painter: Ask, tiles: Promise<Uint8Array>
interface Current { /** The map as it was opened. */ base: City; /** The changes of its streets and houses that `city` has. */ relaid: string; city: City; plots: Plot[]; grid: GroundGrid; last: Built | null; masks: Promise<[StreetMask, StreetMask]>; trunks: ReturnType<typeof trunksOf>; layer: ThingLayer | null; guide: Guide | null; layerKey: string; laid: string }
let current: Current | null = null
const send = (r: Response, transfer: Transferable[] = []) => self.postMessage(r, { transfer })

self.onmessage = async (e: MessageEvent<Request>) => {
  const m = e.data
  try {
    if (m.type === 'helpers') { [first, second, painter] = m.ports.map(helper) as [Ask, Ask, Ask]; tiles = second<Uint8Array>({ type: 'tiles' }) }
    else if (m.type === 'load') load(m.id, m.name, m.text)
    else if (m.type === 'groups') {
      const groups = current?.last ? groupsOf(current.city, current.last) : []
      send({ type: 'groups', id: m.id, groups }, groups.flatMap(g => ship(g.parts)))
    } else if (m.type === 'barriers') send({ type: 'barriers', id: m.id, barriers: current?.last ? barriersOf(current.city, current.last, m.frame) : null })
    else await build(m)
  } catch (error) {
    if (!(error instanceof CityFormatError)) console.error(error)
    if (m.type !== 'helpers') send({ type: 'failed', id: m.id, message: error instanceof CityFormatError ? error.message : tr('The city could not be built: {0}', (error as Error).message) })
  }
}

function load(id: number, name: string, text: string): void {
  const city = interpret(parseCityText(text, name)), grid = prepareGround(city)
  // The grid is rounded up to whole cells; paint and plant right up to its edge.
  city.extent = { minX: grid.x0, minY: grid.y0, maxX: grid.x0 + (grid.nx - 1) * grid.cell, maxY: grid.y0 + (grid.ny - 1) * grid.cell }
  // Assigned only after everything succeeded, so a bad file leaves the previous city usable.
  current = { base: city, relaid: '', city, plots: plotsOf(city), grid, last: null, masks: masksOf(city, grid), trunks: [], layer: null, guide: null, layerKey: '', laid: '' }
  const reach = city.houses.map(h => dist(h.centre, city.centre)).sort((a, b) => a - b)
  const { shore: _, ...shape } = grid, flow = city.rivers.length ? flowOf(city, grid) : null
  send({
    type: 'loaded', id, grid: shape,
    info: {
      name, buildings: city.houses.length, districts: city.districts.map(d => { const c = centroid(d.ring), at = pointInRing(c, d.ring) ? c : city.houses.filter(h => pointInRing(h.centre, d.ring)).reduce<Pt>((b, h) => (dist(h.centre, c) < dist(b, c) ? h.centre : b), d.ring[0]!); return { name: d.name, ward: d.ward ?? 'plain', at, area: Math.abs(signedArea(d.ring)) } }), extent: city.extent, streets: city.given?.streets ?? [], labels: labelsOf(city),
      centre: city.centre, radius: reach[Math.floor(reach.length * 0.95)]! + 20, roadWidth: city.roadWidth, squares: city.squares.length, ...(city.given?.grounds ? { grounds: city.given.grounds } : {}), ...(city.given?.surfaces ? { surfaces: city.given.surfaces } : {}), country: outsideOf(city), ...(city.given?.drawn ? { cliffs: true as const } : {}), citadel: city.citadel !== null, planned: !!city.given?.land, peak: peakOf(city), watch: { bridges: city.bridges.some(b => b.kind === 'draw'), chains: !!city.given?.chains?.length }, lanes: !!city.given, sea: city.water.length > 0, wet: city.water.length > 0 || city.rivers.length > 0, flow,
      plots: current.plots,
      spots: spotsOf(city),
      halls: (city.given?.built ?? []).map(({ ring, form, name }) => ({ ring, form, ...(name ? { name } : {}) })),
      land: {
        houses: city.houses.map(({ ring, role }) => ({ ring, role })), towers: towersOf(city), box: city.extent,
        streets: [...city.roads, ...(city.given?.lanes ?? [])], main: city.roads.length, rivers: city.rivers, water: city.water, bridges: city.bridges.map(b => ({ pts: b.path, width: b.width })), citadel: city.citadel,
        walls: spansOf(city.circuits), fences: (city.given?.fences ?? []).map(f => f.pts), barriers: wallsOf(city),
      },
      bridges: city.bridges.map(({ path, width, kind, name }) => ({ pts: path, width, kind, ...(name ? { name } : {}) })),
      lanterns: lanternsOf(city),
    },
  })
}

/** Main roads that have no houses beside most of their way. */
function outsideOf({ roads, houses }: City): boolean[] {
  const boxes = new Set(houses.flatMap(h => { const [x, y] = [Math.floor(h.centre[0] / 20), Math.floor(h.centre[1] / 20)]; return [-1, 0, 1].flatMap(i => [-1, 0, 1].map(j => `${x + i} ${y + j}`)) }))
  return roads.map(({ pts }) => { let all = 0, town = 0; for (let i = 1; i < pts.length; i++) { const a = pts[i - 1]!, b = pts[i]!, l = dist(a, b), n = Math.max(1, Math.ceil(l / 10)); for (let k = 0; k < n; k++) { const [x, y] = lerp(a, b, (k + 0.5) / n); all += l / n; if (boxes.has(`${Math.floor(x / 20)} ${Math.floor(y / 20)}`)) town += l / n } } return town < all * 0.4 })
}

const lanternsOf = (city: City) => city.circuits.flatMap(c => c.gates).flatMap(g => { const f = new Frame(g.pos, g.dir), y = g.roadWidth / 2 + 0.9; return [y, -y].map(s => { const [a, b] = f.pt(4.6, s); return { x: a, y: b, z: 3.9 } }) })
const plotsOf = (city: City): Plot[] => city.houses.map(h => {
  const { ring, edges } = tidy(h.ring, h.edges), k = Math.max(0, doorEdge(ring, edges)), a = ring[k]!, b = ring[(k + 1) % ring.length]!
  return { ring: h.ring, centre: h.centre, door: lerp(a, b, 0.5), front: outward(a, b), district: h.district, role: h.role, ...(h.gone ? { gone: true } : {}) }
})

/** Gates, squares and parts of the land that have names of their own. */
function labelsOf({ circuits, squares, given }: City): CityInfo['labels'] {
  return [
    ...circuits.filter(c => c.role === 'city').flatMap(c => c.gates).flatMap(g => (g.name ? [{ name: g.name, at: g.pos, of: 'gate' as const }] : [])),
    ...squares.flatMap((r, i) => { const name = given?.titles?.[i]; return name ? [{ name, at: centroid(r), of: 'square' as const }] : [] }),
    ...(given?.labels ?? []).map(l => ({ ...l, of: 'land' as const })),
  ]
}

function spotsOf(city: City): CityInfo['spots'] {
  const box = (f: Frame, x0: number, x1: number, half: number) => [f.pt(x0, -half), f.pt(x1, -half), f.pt(x1, half), f.pt(x0, half)]
  return [
    ...city.piers.map((p, i) => { const a = p.pts[0]!, b = p.pts.at(-1)!; return { key: `p${i}`, ring: box(new Frame(a, unit(sub(b, a))), 0, dist(a, b), pierHalf(p) + 0.3) } }),
    ...city.circuits.filter(c => c.role === 'city').flatMap(c => c.gates).map((g, i) => ({ key: `g${g.no ?? i}`, ring: box(new Frame(g.pos, g.dir), -9, 9, g.roadWidth / 2 + 6) })),
    ...city.squares.map((ring, i) => ({ key: `s${i}`, ring })), ...city.greens.map((ring, i) => ({ key: `k${i}`, ring })),
  ]
}

/** Colours for the scene, and the buffers to hand over. */
function ship(parts: MeshPart[]): Transferable[] {
  for (const p of parts) if (p.colours instanceof Uint8Array) p.colours = linear(p.colours)
  return parts.flatMap(p => [p.positions.buffer, p.normals.buffer, p.uvs.buffer, p.colours.buffer, p.indices.buffer])
}

async function build(m: Extract<Request, { type: 'build' }>): Promise<void> {
  if (!current) throw new Error(tr('the city is not loaded yet'))
  // Another city may be loaded while this one waits for its masks.
  const start = performance.now(), mine = current
  await buildModels(m, mine)
  send({ type: 'things', id: m.id, things: await layThings(m, mine), ms: performance.now() - start })
}

async function buildModels({ id, options, edits, paint, fresh, tiled }: Extract<Request, { type: 'build' }>, mine: Current): Promise<void> {
  const start = performance.now(), key = edits.streets || edits.site || edits.halls ? JSON.stringify([edits.streets, edits.site, edits.halls]) : ''
  if (key !== mine.relaid) {
    const { ways } = mine.city.given?.lanes ? { ways: mine.city.given.lanes } : { ways: mine.city.own }, built = mine.city.buildings, walls = mine.city.circuits, city = relaid(mine.base, edits.streets, edits.site, edits.halls)
    Object.assign(mine, { city, plots: plotsOf(city), relaid: key, last: null, layer: null, guide: null, layerKey: '', laid: '' })
    // Stairs alone change nothing in the masks.
    const rewalled = JSON.stringify(spansOf(walls)) !== JSON.stringify(spansOf(city.circuits))
    if (rewalled || JSON.stringify(ways) !== JSON.stringify(city.given?.lanes ?? city.own) || built.length !== city.buildings.length || built.some((r, i) => r !== city.buildings[i])) mine.masks = masksOf(city, mine.grid)
  }
  const { city, grid, last, masks } = mine
  const patch = last && !paint && !fresh ? patchCity(city, last, options, edits) : null
  if (patch) {
    mine.last = patch.built
    const transfer = ship(patch.houses)
    send({ type: 'patched', id, cells: patch.cells, houses: patch.houses, facts: patch.facts, ms: performance.now() - start }, transfer)
    return
  }
  // The ground is painted beside the building of houses.
  const { shore: _, ...frame } = grid, painted = paint ? painter<GroundMaps>({ type: 'paint', city, grid: frame, options }) : null
  const { houses, parts, trees, wheels, piers, beacons, facts, built } = buildCity(city, grid, options, edits), maps = await painted
  mine.last = built
  mine.trunks = [...trunksOf(trees), ...[...facts.values()].flatMap(f => f.steps ?? [])]
  // The ground stays here for later edits, so the scene gets a copy.
  const heights = built.ground.heights.slice(), transfer: Transferable[] = [heights.buffer, ...trees.map(t => t.data.buffer), ...ship(houses), ...ship(parts), ...wheels.flatMap(w => ship(w.parts))]
  if (maps) transfer.push(maps.town, maps.all)
  const pair = fresh ? await masks : null
  const roads = pair && { tiles: tiled ? null : await tiles, town: pair[0], all: pair[1] }
  const flights = stairsOf(city, (x, y) => built.ground.height(x, y), options.roads.stairs)
  send({ type: 'built', id, meshes: { houses, parts, trees, wheels, piers, beacons }, heights, pools: built.ground.pools, reaches: built.ground.cuts?.reaches ?? [], quarries: built.ground.cuts?.quarries ?? [], maps, roads, facts, plots: mine.plots, gates: { labels: labelsOf(city), spots: spotsOf(city), lanterns: lanternsOf(city) }, flights, floors: keepFloors(city, built.ground, options), ms: performance.now() - start }, transfer)
}

/** Things for the current look of the city; null when they stay as they are. */
async function layThings({ options, edits, fresh }: Extract<Request, { type: 'build' }>, mine: Current): Promise<{ list: PlacedThing[]; goals: Goal[] } | null> {
  const { city, grid, masks } = mine, { ground, kinds } = mine.last!, { seed, land, fantasy, environment: { relief, trees, orchards, flora, goods } } = options
  const layerKey = JSON.stringify([seed, relief, land, orchards, options.roads.width, options.buildings.undercroft, city.given?.things ? options.walls : 0]), districts = Object.entries(edits.districts).map(([k, e]) => [k, e.things ?? 1, e.fantasy, e.ward]).filter(([, n, f, w]) => n !== 1 || f !== undefined || w), tales = Object.entries(edits.houses).flatMap(([k, e]) => (e.fantasy === undefined ? [] : [[k, e.fantasy]]))
  const laid = JSON.stringify([layerKey, trees, flora, goods, fantasy, tales, options.things, options.trades.fronts, options.buildings.wards, options.buildings.stairs, edits.places, edits.models, edits.swaps, districts, kinds, [...ruinsOf(city, options, edits).keys()]])
  if (laid === mine.laid && !fresh) return null
  if (!mine.layer || mine.layerKey !== layerKey) {
    const ways = new Ways((await masks)[0], townBox(grid))
    mine.layer = new ThingLayer(city, ground, ways, options)
    // Streets run the same on any land.
    mine.guide ??= new Guide(city, ground, ways)
    mine.layerKey = layerKey
  }
  mine.laid = laid
  const list = mine.layer.lay(kinds, options, edits, mine.trunks), guide = mine.guide!
  guide.aim(kinds)
  guide.label(list)
  return { list, goals: guide.goals }
}

type Ask = <T extends GroundResponse>(m: GroundRequest) => Promise<T>
/** A helper thread that answers one request after another. */
function helper(port: MessagePort): Ask {
  const waiting: { resolve: (r: never) => void; reject: (e: Error) => void }[] = []
  port.onmessage = (e: MessageEvent<GroundResponse>) => { const w = waiting.shift(); if ('error' in e.data) w?.reject(new Error(e.data.error)); else w?.resolve(e.data as never) }
  return m => {
    const answer = new Promise<never>((resolve, reject) => { waiting.push({ resolve, reject }) })
    // Whoever needs the answer handles the error; a city dropped meanwhile does not.
    answer.catch(() => {})
    port.postMessage(m)
    return answer
  }
}

const townBox = ({ x0, y0, cell, town: [i0, j0, i1, j1] }: GroundGrid): MaskBox => ({ x0: x0 + i0 * cell, y0: y0 + j0 * cell, w: (i1 - i0) * cell, h: (j1 - j0) * cell })

function masksOf(city: City, grid: GroundGrid): Promise<[StreetMask, StreetMask]> {
  const { x0, y0, cell, nx, ny } = grid, { roads, buildings, circuits, walls, greens, squares } = city, source = { roads, buildings, circuits, walls, greens, squares, extent: city.extent, ...(city.given ? { lanes: city.given.lanes, ...(city.given.moats ? { moats: city.given.moats } : {}) } : {}), ...(city.own ? { own: city.own } : {}) }
  const both = Promise.all([
    first<StreetMask>({ type: 'mask', city: source, box: townBox(grid), most: TOWN_MASK }),
    second<StreetMask>({ type: 'mask', city: source, box: { x0, y0, w: (nx - 1) * cell, h: (ny - 1) * cell }, most: WHOLE_MASK }),
  ])
  both.catch(() => {})
  return both
}
