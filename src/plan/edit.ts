import { dist, type Pt } from '../core/geom.ts'
import { describeIssue } from './anchors.ts'
import { BriefError, hectares, MOST, NUCLEI, readBrief, type Brief, type Hill, type NucleusKind, type Pin, type Pinned, type Stream, type Walls } from './brief.ts'
import { buildPlan, type Plan } from './plan.ts'
import { simplify, walkLine } from './poly.ts'

/** Everything that can be added to a draft. */
export const KINDS = [...NUCLEI.map(([k]) => k), 'quay', 'keep', 'entry', 'hill', 'river'] as const
export type PlaceKind = (typeof KINDS)[number]

/** Something on a draft that can be moved, changed or removed. */
export interface Place {
  /** Names the place in edits: `market`, `castle`, `harbour:0`, `entry:2`, `nucleus:3`, `hill:0`, `river:0`. */
  key: string
  kind: PlaceKind
  name: string
  at: Pt
  removable: boolean
  stage?: number
  share?: number
  open?: boolean
  radius?: number
  height?: number
  width?: number
  /** Points a river goes through; each of them moves by itself as `river:0:4`, and `river:0:4.5` puts a new one after it. */
  line?: Pt[]
}

export interface Change { name?: string; stage?: number; share?: number; open?: boolean; radius?: number; height?: number; width?: number }
export type Edit =
  | { do: 'move'; key: string; at: Pt }
  | { do: 'add'; kind: PlaceKind; at?: Pt; /** For a river. */ line?: Pt[] }
  | { do: 'remove'; key: string }
  | { do: 'set'; key: string; to: Change }
  /** The town itself, on the same land. */
  | { do: 'town'; to: { population?: number; epochs?: number; walls?: Walls; core?: Brief['core']; density?: number; houses?: number; lanes?: number } }

/** An edit that makes no sense or leaves something without a place. */
export class EditError extends Error {}

const must = (what: Pinned, at: Pt): Pin => ({ what, at, strength: 'must' })
const usual = (kind: NucleusKind) => NUCLEI.find(([k]) => k === kind)![1]

/** Writes down everything the generator chose. The new brief gives exactly the same plan, and one place can then change without the others. */
export function settle({ brief, site, anchors, axis, harbours }: Plan): Brief {
  const { site: preset, facing, population, epochs, walls, seed, sea, river, relief, springs, widths, hills, rivers, core, density, houses, lanes } = brief, { market, castle, nuclei, entries } = anchors
  return readBrief({
    site: preset, facing, population, epochs, walls, seed, sea, river, relief, springs, widths, hills, rivers, core, density, houses, lanes, castle: !!castle, harbour: anchors.harbours.length > 0, hand: site.hand, ground: site.ground, axis, roomy: site.roomy || undefined, entries: Math.max(1, Math.min(6, entries.length)),
    nuclei: nuclei.map((n, i) => ({ kind: n.kind, id: n.id, stage: n.stage, share: n.share, ...(i ? { at: n.at } : {}), ...(n.open ? { open: true } : {}), ...(n.name === usual(n.kind) ? {} : { name: n.name }) })),
    // A harbour without landing stages still draws the town to the shore, but nobody asked for it.
    pins: [must('market', market), ...(castle ? [must('castle', castle.at)] : []), ...anchors.harbours.map((h): Pin => ({ ...must('harbour', h.at), strength: harbours.some(o => o.at === h.at) ? 'must' : 'should' })), ...entries.map(p => must('entry', p))],
  })
}

/** A river as few points that keep its course. */
const handles = (p: Plan): Stream[] => p.brief.rivers ?? p.site.rivers.map(({ line, width }) => {
  const far = p.site.grid.half * 1.15, inside = line.map(q => Math.max(Math.abs(q[0]), Math.abs(q[1])) < far), a = inside.indexOf(true), b = inside.lastIndexOf(true), l = line.slice(Math.max(0, a - 1), b + 2)
  let by = 6 + width * 0.12, s = simplify(l, by)
  while (s.length > 40) s = simplify(l, by *= 1.4)
  return { line: s, width }
})

/** Places of a plan in the order of the settled brief. */
export function placesOf(p: Plan): Place[] {
  const { nuclei, castle, harbours, entries, market } = p.anchors
  return [
    { key: 'market', kind: 'market', name: nuclei[0]!.name === usual('market') ? 'Рынок' : nuclei[0]!.name, at: market, removable: false },
    ...nuclei.slice(1).map((n): Place => ({ key: `nucleus:${n.id}`, kind: n.kind, name: n.name, at: n.at, removable: true, stage: n.stage, share: n.share, open: n.open })),
    ...(castle ? [{ key: 'castle', kind: 'keep', name: 'Замок', at: castle.at, removable: true } as Place] : []),
    ...harbours.map((h, i): Place => ({ key: `harbour:${i}`, kind: 'quay', name: harbours.length > 1 ? `Гавань ${i + 1}` : 'Гавань', at: h.at, removable: true })),
    ...entries.map((at, i): Place => ({ key: `entry:${i}`, kind: 'entry', name: `Въезд ${i + 1}`, at, removable: entries.length > 1 })),
    ...(p.brief.hills ?? []).map((h, i): Place => ({ key: `hill:${i}`, kind: 'hill', name: 'Холм', at: h.at, removable: true, radius: h.radius, height: h.height })),
    ...handles(p).map((r, i): Place => ({ key: `river:${i}`, kind: 'river', name: 'Река', at: walkLine(r.line, 20).sort((a, b) => dist(a, market) - dist(b, market))[0]!, removable: true, width: r.width, line: r.line })),
  ]
}

/** Changes a settled brief. Knows nothing about the land: whether the result can stand is seen when it is built. */
function change(p: Plan, e: Edit): unknown {
  const b = settle(p), pins = [...b.pins], nuclei = [...b.nuclei!], hills = [...(b.hills ?? [])], rivers = handles(p).map(r => ({ ...r, line: [...r.line] }))
  const [what, ...rest] = 'key' in e ? e.key.split(':') : [], [i = 0, k] = rest.map(Number)
  const lost = (): never => { throw new EditError(`Места «${'key' in e ? e.key : ''}» в черновике нет.`) }
  const pinAt = (): number => pins.map((o, n) => ({ o, n })).filter(({ o }) => o.what === what)[i]?.n ?? lost(), nucleusAt = (): number => { const n = nuclei.findIndex((o, j) => j > 0 && o.id === i); return n < 0 ? lost() : n }
  const pinned = what === 'market' || what === 'castle' || what === 'harbour' || what === 'entry', limit = (n: number, most: number, of: string) => { if (n >= most) throw new EditError(`Больше ${most} ${of} в одном черновике не поместится.`) }
  /** The point where a road from the market through this place leaves the map. */
  const border = (at: Pt): Pt => { const m = pins[0]!.at!, d: Pt = [at[0] - m[0], at[1] - m[1]], h = p.site.grid.half - p.site.grid.cell, t = Math.min(...[0, 1].map(j => (d[j]! > 0 ? (h - m[j]!) / d[j]! : d[j]! < 0 ? (-h - m[j]!) / d[j]! : Infinity))); if (!Number.isFinite(t)) throw new EditError('Въезд не может стоять на самом рынке.'); return [m[0] + d[0] * t, m[1] + d[1] * t] }

  if (e.do === 'town') return { ...b, ...e.to, ...(e.to.epochs ? { nuclei: nuclei.map(n => ({ ...n, stage: Math.min(n.stage!, e.to.epochs!) })) } : {}) }
  if (e.do === 'move') {
    if (what === 'entry') pins[pinAt()] = must('entry', border(e.at))
    else if (pinned) pins[pinAt()] = must(what as Pinned, e.at)
    else if (what === 'nucleus') { const n = nucleusAt(); nuclei[n] = { ...nuclei[n]!, at: e.at } }
    else if (what === 'hill') hills[i] = { ...(hills[i] ?? lost()), at: e.at }
    else if (what === 'river') {
      const r = rivers[i] ?? lost()
      if (k !== undefined && k % 1 === 0.5 && r.line[k + 0.5]) { r.line.splice(k + 0.5, 0, e.at); return { ...b, rivers } }
      const old = k === undefined ? undefined : r.line[k]
      if (!old) lost()
      // Where two rivers meet they move together.
      for (const o of rivers) o.line = o.line.map((q, n) => (o === r ? n === k : (n === 0 || n === o.line.length - 1) && dist(q, old!) < 0.6 * Math.max(o.width, r.width) + 5) ? e.at : q)
      return { ...b, rivers }
    } else lost()
  }
  if (e.do === 'remove') {
    if (what === 'market') throw new EditError('Без главного рынка города нет. Его можно передвинуть.')
    if (what === 'entry' && pins.filter(o => o.what === 'entry').length < 2) throw new EditError('Хотя бы один въезд нужен.')
    if (pinned) pins.splice(pinAt(), 1)
    else if (what === 'nucleus') nuclei.splice(nucleusAt(), 1)
    else if (what === 'hill') hills.splice(hills[i] ? i : lost(), 1)
    else if (what === 'river') { rivers.splice(rivers[i] ? i : lost(), 1); return { ...b, rivers } }
    else lost()
  }
  if (e.do === 'set') {
    const { name, stage, share, open, radius, height, width } = e.to
    const only = (allowed: readonly string[]) => { const odd = Object.keys(e.to).find(o => !allowed.includes(o)); if (odd) throw new EditError(`У места «${e.key}» нет свойства ${odd}. Есть: ${allowed.join(', ') || 'никаких'}.`) }
    if (what === 'market') { only(['name']); nuclei[0] = { ...nuclei[0]!, name } }
    else if (what === 'nucleus') { only(['name', 'stage', 'share', 'open']); const n = nucleusAt(), old = nuclei[n]!; nuclei[n] = { ...old, name: name ?? old.name, stage: stage ?? old.stage, share: share ?? old.share, open: open ?? old.open } }
    else if (what === 'hill') { only(['radius', 'height']); const h = hills[i] ?? lost(); hills[i] = { ...h, radius: radius ?? h.radius, height: height ?? h.height } }
    else if (what === 'river') { only(['width']); const r = rivers[i] ?? lost(); rivers[i] = { ...r, width: width ?? r.width }; return { ...b, rivers } }
    else { if (pinned) only([]); lost() }
  }
  if (e.do === 'add') {
    const { kind } = e, at = (): Pt => { if (!e.at) throw new EditError('Нужно место: at.'); return e.at }
    if (kind === 'river') {
      if (!e.line || e.line.length < 2) throw new EditError('Реке нужны хотя бы две точки: line.')
      limit(rivers.length, MOST.rivers, 'рек')
      return { ...b, rivers: [...rivers, { line: e.line, width: rivers[0]?.width ?? Math.round(Math.max(18, Math.min(90, 0.09 * p.site.ground))) }] }
    }
    if (kind === 'hill') { limit(hills.length, MOST.hills, 'холмов'); hills.push({ at: at(), radius: Math.round(0.4 * p.site.ground), height: Math.round(Math.max(8, Math.min(50, 0.08 * p.site.ground))) } satisfies Hill) }
    else if (kind === 'quay') pins.push(must('harbour', at()))
    else if (kind === 'keep') { if (b.castle) throw new EditError('Замок в городе уже есть. Его можно передвинуть.'); pins.push(must('castle', at())) }
    else if (kind === 'entry') { limit(pins.filter(o => o.what === 'entry').length, 6, 'въездов'); pins.push(must('entry', border(at()))) }
    else if (NUCLEI.some(([o]) => o === kind)) { limit(nuclei.length, MOST.nuclei, 'точек роста'); nuclei.push({ kind, id: 1 + Math.max(...nuclei.map(n => n.id!)), at: at(), stage: kind === 'planned' ? b.epochs : Math.min(2, b.epochs), share: kind === 'abbey' ? 0.2 : 0.35 }) }
    else throw new EditError(`Вида «${String(kind)}» нет. Есть: ${KINDS.join(', ')}.`)
  }
  const has = (w: Pinned) => pins.some(o => o.what === w)
  return { ...b, pins, nuclei, castle: has('castle'), harbour: has('harbour'), entries: Math.max(1, Math.min(6, pins.filter(o => o.what === 'entry').length)), ...(hills.length || b.hills ? { hills } : {}) }
}

/** Makes one edit. Either everything has its place afterwards, or an error says what does not, and the draft stays as it was. */
export function applyEdit(p: Plan, e: Edit): Plan {
  let brief: Brief
  // Checked like a brief from outside; empty fields are as good as none.
  try { brief = readBrief(JSON.parse(JSON.stringify(change(p, e)))) } catch (x) { throw x instanceof BriefError ? new EditError(x.message) : x }
  const wide = Math.sqrt((hectares(brief.population) * 1e4) / Math.PI) / p.site.ground
  if (wide > 1.45) throw new EditError('Столько жителей на этой земле не поместится. Для большого города нужен новый вариант.')
  const before = new Set(p.issues.map(describeIssue)), next = buildPlan(brief), bad = [...new Set(next.issues.filter(i => i.hard).map(describeIssue))].filter(t => !before.has(t))
  if (bad.length) throw new EditError(bad.join(' '))
  return next
}
