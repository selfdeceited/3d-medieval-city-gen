import { count, tr } from '../../core/lang.ts'
import { LIMITS } from '../../core/options.ts'
import { Button, cx, Rose, Segments, Select, Slider, Tick, type Segment } from './controls.tsx'

type Pair = readonly [value: string, text: string]
interface Named { path: string; label: string }
/** A setting described by data: where its value lies and how it is asked for. */
export type Control = Named & (
  | { kind: 'slider'; step: number; range?: readonly [number, number]; show?: (v: number) => string }
  | { kind: 'check' }
  | { kind: 'choice'; items: readonly Pair[]; groups?: readonly { title: string; items: readonly Pair[] }[] }
  /** Two or three choices side by side. */
  | { kind: 'few'; items: readonly Segment[] }
  /** A side of the world; `free` is the choice of no side. */
  | { kind: 'side'; free?: readonly [string, string, string] }
  | { kind: 'colours' })

export const percent = (v: number): string => `${Math.round(v * 100)}%`
export const metres = (v: number): string => tr('{0} m', count(v))
export const share = (path: string, label: string, range?: readonly [number, number]): Control => ({ kind: 'slider', path, label, step: 0.01, show: percent, range })
export const factor = (path: string, label: string, range?: readonly [number, number]): Control => ({ kind: 'slider', path, label, step: 0.05, show: percent, range })

/** One colour, or several of which the city takes now one and now another. */
function Colours({ label, value, onPick }: { label: string; value: string | readonly string[]; onPick: (v: string | string[]) => void }) {
  const list = typeof value === 'string' ? [value] : value
  return (
    <div className="flex items-center justify-between gap-2.5">
      <span className="text-muted in-[.changed]:text-accent">{label}</span>
      <span className="flex gap-1">{list.map((colour, i) => (
        <input key={i} type="color" aria-label={list.length > 1 ? tr('{0}, colour {1}', label, i + 1) : label} value={colour} onInput={e => { const v = e.currentTarget.value; onPick(typeof value === 'string' ? v : list.map((c, k) => (k === i ? v : c))) }}
          className="h-6 w-7 cursor-pointer rounded-[5px] border border-line [&::-webkit-color-swatch]:rounded-[3px] [&::-webkit-color-swatch]:border-0 [&::-webkit-color-swatch-wrapper]:p-0.5" />
      ))}</span>
    </div>
  )
}

function Input({ c, value, onSet }: { c: Control; value: unknown; onSet: (path: string, value: unknown) => void }) {
  const { path, label } = c, set = (v: unknown) => onSet(path, v), id = path.replaceAll('.', '-')
  switch (c.kind) {
    case 'slider': return <Slider label={label} range={c.range ?? LIMITS[path]!} step={c.step} value={value as number} say={v => c.show?.(v) ?? String(v)} onMove={set} />
    case 'check': return <Tick label={label} value={value as boolean} onPick={set} />
    case 'choice': return <Select label={label} value={(value as string | undefined) ?? ''} items={c.items} groups={c.groups} onPick={set} />
    case 'few': return <Segments label={label} id={id} items={c.items} value={value as string} onPick={set} />
    case 'side': return <Rose label={label} id={id} free={c.free} value={value as string} onPick={set} />
    case 'colours': return <Colours label={label} value={value as string | string[]} onPick={set} />
  }
}

interface RowProps { c: Control; value: unknown; onSet: (path: string, value: unknown) => void
  /** The value was changed on this level. */ changed?: boolean
  /** Returns it to the level above. */ onClear?: (path: string) => void }
export function Row({ c, value, onSet, changed = false, onClear }: RowProps) {
  const input = <Input c={c} value={value} onSet={onSet} />
  if (!onClear) return input
  return (
    <div className={cx('grid items-end gap-x-2', changed ? 'changed grid-cols-[minmax(0,1fr)_auto]' : 'grid-cols-[minmax(0,1fr)]')}>
      {input}
      {changed && <Button size="small" className="undo text-accent!" title={tr('Back to the general value')} aria-label={tr('{0}: back to the general value', c.label)} onClick={() => onClear(c.path)}>{tr('Reset##one setting')}</Button>}
    </div>
  )
}
