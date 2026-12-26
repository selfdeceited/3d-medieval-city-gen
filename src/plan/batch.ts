import type { Pt } from '../core/geom.ts'
import { sideAngle, type Side } from './brief.ts'
import { heartOf } from './districts.ts'
import { applyEdit, EditError, placesOf, type Edit } from './edit.ts'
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

/** All edits one after another, each on the result of the one before, or none of them. */
export function applyAll(p: Plan, edits: readonly LooseEdit[]): Plan {
  return edits.reduce((now, e, i) => {
    try {
      const { at, line, ...rest } = e as { at?: Where; line?: Where[] }
      return applyEdit(now, { ...rest, ...(at ? { at: pointOf(now, at) } : {}), ...(line ? { line: line.map(w => pointOf(now, w)) } : {}) } as Edit)
    } catch (x) { throw x instanceof EditError ? new BatchError(i, x.message) : x }
  }, p)
}
