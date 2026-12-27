import type { Pt } from '../core/geom.ts'
import { sideAngle, type Brief, type Side } from './brief.ts'
import { heartOf } from './districts.ts'
import { EditError, isSimple, placesOf, rebuilt, settle, written, type Edit } from './edit.ts'
import type { Plan } from './plan.ts'

/** A point in metres, or words: so many metres to a side of a place or a district. */
export type Where = Pt | { from: string; side?: Side; metres?: number }
type Loose<E> = E extends unknown ? { [K in keyof E]: K extends 'at' ? Where : K extends 'line' ? Where[] : E[K] } : never
export type LooseEdit = Loose<Edit>

/** An edit of a batch that failed; the batch left no trace. */
export class BatchError extends EditError {
  readonly index: number
  constructor(index: number, reason: string) { super(reason); this.index = index }
}

export function pointOf(p: Plan, w: Where): Pt {
  if (!('from' in w)) return w
  const base = w.from.startsWith('district:') ? p.districts.filter(d => `district:${d.id}` === w.from).map(d => heartOf(d.shape))[0] : placesOf(p).find(o => o.key === w.from)?.at
  if (!base) throw new EditError(`Места «${w.from}» нет.`)
  if (!w.side !== !w.metres) throw new EditError('Сторона side и расстояние metres нужны вместе.')
  const a = w.side ? sideAngle(w.side) : 0, l = w.metres ?? 0
  return [Math.round((base[0] + Math.cos(a) * l) * 10) / 10, Math.round((base[1] + Math.sin(a) * l) * 10) / 10]
}

const worded = (e: LooseEdit): boolean => { const { at, line = [] } = e as { at?: Where; line?: Where[] }; return [at, ...line].some(w => w && 'from' in w) }

/** All edits one after another, or none of them. A town takes seconds to build, so simple edits in a row are written down together and built once. */
export function applyAll(start: Plan, edits: readonly LooseEdit[]): Plan {
  let now = start
  for (let from = 0; from < edits.length;) {
    // Where the brief stands after each edit of the run.
    const p = now, first = from, briefs: Brief[] = []
    const fail = (k: number, x: unknown): never => { throw x instanceof EditError ? new BatchError(first + k, x.message) : x }
    const build = (k: number): Plan | EditError => { try { return rebuilt(p, briefs[k]!) } catch (x) { if (x instanceof EditError) return x; throw x } }
    do {
      const { at, line, ...rest } = edits[from]! as { at?: Where; line?: Where[] }
      try { briefs.push(written(p, { ...rest, ...(at ? { at: pointOf(p, at) } : {}), ...(line ? { line: line.map(w => pointOf(p, w)) } : {}) } as Edit, briefs.at(-1) ?? settle(p))) } catch (x) { fail(briefs.length, x) }
      from++
    } while (from < edits.length && isSimple(edits[from - 1]! as Edit) && isSimple(edits[from]! as Edit) && !worded(edits[from]!))
    const last = build(briefs.length - 1)
    if (!(last instanceof EditError)) { now = last; continue }
    // Halving finds the first edit that spoils the town without building it after every one.
    let good = -1, bad = briefs.length - 1, why = last
    while (bad - good > 1) { const k = (good + bad) >> 1, r = build(k); if (r instanceof EditError) { bad = k; why = r } else good = k }
    fail(bad, why)
  }
  return now
}
