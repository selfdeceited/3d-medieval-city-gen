import { tr } from '../../core/lang.ts'
import { useEffect, useEffectEvent, useId, useRef, useState, type ComponentProps, type ReactNode, type RefObject } from 'react'
import { ICONS, SIGNS, type Sign } from './icons.ts'

export const cx = (...all: (string | false | null | undefined)[]): string => all.filter(Boolean).join(' ')
type Pair = readonly [value: string, text: string]

/** A drawing in a box of 16. A `solid` one is filled, its line only rounds it off. */
export function Icon({ d, size = 16, weight = 1.3, solid = false, className }: { d: string; size?: number; weight?: number; solid?: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 16 16" width={size} height={size} aria-hidden="true" className={cx('flex-none', className)}
      fill={solid ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={weight} strokeLinejoin="round" strokeLinecap="round"><path d={d} /></svg>
  )
}

const LOOKS = {
  plain: 'border-line bg-raised text-chalk hover:border-muted',
  primary: 'border-accent bg-accent font-semibold text-on-accent hover:border-accent-high hover:bg-accent-high',
  /** Something of the assistant. */
  spark: 'border-accent text-accent hover:bg-raised aria-expanded:bg-accent aria-expanded:text-on-accent',
  /** One of several, the pressed one is the present one. */
  chip: 'border-line text-muted hover:border-muted aria-pressed:border-accent aria-pressed:bg-raised aria-pressed:text-chalk',
  /** The same where the pressed one has to stand out. */
  choice: 'border-line bg-raised text-chalk hover:border-muted aria-pressed:border-accent aria-pressed:bg-accent aria-pressed:font-semibold aria-pressed:text-on-accent',
  /** On or off. */
  toggle: 'border-line bg-raised text-chalk hover:border-muted aria-pressed:border-accent aria-pressed:text-accent',
}
const SIZES = { small: 'rounded-md px-2.25 py-0.75', medium: 'rounded-md px-3 py-1.75', pill: 'rounded-full px-2.75 py-1', tab: 'rounded-full px-3.75 py-1.5', square: 'rounded-md px-2.25 py-1.75', tile: 'rounded-md px-0.5 py-1.25', big: 'min-h-12.5 rounded-xl px-4.5' }
interface Face { look?: keyof typeof LOOKS; size?: keyof typeof SIZES }
const face = (look: keyof typeof LOOKS, size: keyof typeof SIZES, more?: string) => cx('border', LOOKS[look], SIZES[size], more)

export const Button = ({ look = 'plain', size = 'medium', className, ...rest }: ComponentProps<'button'> & Face) =>
  <button type="button" {...rest} className={face(look, size, cx('disabled:cursor-default disabled:opacity-50', className))} />
export const ButtonLink = ({ look = 'plain', size = 'medium', className, ...rest }: ComponentProps<'a'> & Face) => <a {...rest} className={face(look, size, className)} />

/** A button with a picture before its word. */
export const Labelled = ({ icon, className, children, ...rest }: ComponentProps<'button'> & Face & { icon: keyof typeof ICONS }) => <Button {...rest} className={cx('flex items-center gap-1.75', className)}><Icon d={ICONS[icon]} size={17} />{children}</Button>
/** A button with a picture over its word, for rows of equal ones. */
export const Tile = ({ icon, className, children, ...rest }: ComponentProps<'button'> & Face & { icon: keyof typeof ICONS }) =>
  <Button size="tile" {...rest} className={cx('grid min-h-13 min-w-0 content-center justify-items-center gap-1 text-center text-[11.5px]/[1.15] hyphens-auto', className)}><Icon d={ICONS[icon]} size={20} />{children}</Button>

export const Note = ({ className, ...rest }: ComponentProps<'p'>) => <p {...rest} className={cx('note text-muted', className)} />

/** React calls every step of a slider and every letter a change. Plans are built for seconds, so they wait for the change of the browser: the slider is let go, the field is left. */
export function useSettled<E extends HTMLElement>(done: (e: E) => void): RefObject<E | null> {
  const ref = useRef<E>(null), tell = useEffectEvent(() => done(ref.current!))
  useEffect(() => { const e = ref.current!, go = () => tell(); e.addEventListener('change', go); return () => e.removeEventListener('change', go) }, [])
  return ref
}
/** What has just been chosen stays in sight while the page works on it. Then the value of the page counts again, also when it refused. */
function useHeld<T>(value: T, send: (v: T) => unknown): { shown: T; own: boolean; hold: (v: T) => void; give: (v: T) => void } {
  const [held, setHeld] = useState<{ v: T; of: T } | null>(null), own = held !== null && Object.is(held.of, value)
  const hold = (v: T) => { const next = { v, of: value }; setHeld(next); return next }
  return { shown: own ? held.v : value, own, hold, give: v => { const mine = hold(v); void Promise.resolve(send(v)).finally(() => setHeld(h => (h === mine ? null : h))) } }
}

/** A name with its control below and, for sliders, the value beside it. */
export function Field({ label, value, note, children }: { label: string; value?: string; note?: string; children: ReactNode }) {
  return (
    <label className="field grid w-full grid-cols-[1fr_auto] gap-x-2 gap-y-1.25 text-muted in-[.changed]:text-accent">
      <span>{label}</span>
      {value !== undefined && <output className="col-start-2 row-start-1 tabular-nums">{value}</output>}
      <span className="col-span-full grid gap-1.25">{children}{note && <small className="text-xs">{note}</small>}</span>
    </label>
  )
}
export const WELL = 'min-w-0 rounded-md border border-line bg-well px-2 py-1.5 text-chalk'

interface SelectProps extends Omit<ComponentProps<'select'>, 'value' | 'onChange'> { label: string; value: string; items: readonly Pair[]; groups?: readonly { title: string; items: readonly Pair[] }[]; note?: string; onPick: (v: string) => unknown }
export function Select({ label, value, items, groups, note, onPick, ...rest }: SelectProps) {
  const { shown, give } = useHeld(value, onPick), options = (l: readonly Pair[]) => l.map(([k, t]) => <option key={k} value={k}>{t}</option>)
  return <Field label={label} note={note}><select {...rest} className={cx('w-full', WELL)} value={shown} onChange={e => give(e.target.value)}>{options(items)}{groups?.map(g => <optgroup key={g.title} label={g.title}>{options(g.items)}</optgroup>)}</select></Field>
}

interface SliderProps { label: string; id?: string; range: readonly [number, number]; step: number; value: number
  /** The value in words. `moved` tells that it is the user's and not yet the page's. */
  say: (v: number, moved: boolean) => string
  /** At every step. */ onMove?: (v: number) => void
  /** When the slider is let go. */ onSettle?: (v: number) => unknown }
export function Slider({ label, id, range: [min, max], step, value, say, onMove, onSettle }: SliderProps) {
  const { shown, own, hold, give } = useHeld(value, v => onSettle?.(v)), ref = useSettled<HTMLInputElement>(e => give(e.valueAsNumber))
  return <Field label={label} value={say(shown, own)}><input ref={ref} type="range" id={id} min={min} max={max} step={step} value={shown} onInput={e => { hold(e.currentTarget.valueAsNumber); onMove?.(e.currentTarget.valueAsNumber) }} /></Field>
}

/** A line of text that is taken when the user leaves it or presses Enter. A `needed` one cannot be left empty. */
export function TextField({ label, value, needed = false, onSettle, ...rest }: Omit<ComponentProps<'input'>, 'value'> & { label: string; value: string; needed?: boolean; onSettle: (v: string) => unknown }) {
  const ref = useSettled<HTMLInputElement>(e => { const v = e.value.trim(); if (v || !needed) void onSettle(v); else e.value = value })
  useEffect(() => { ref.current!.value = value }, [ref, value])
  return <Field label={label}><input {...rest} ref={ref} type="text" defaultValue={value} className={cx('w-full', WELL)} /></Field>
}

export function Tick({ label, value, onPick }: { label: string; value: boolean; onPick: (v: boolean) => unknown }) {
  const { shown, give } = useHeld(value, onPick)
  return <label className="tick flex items-center gap-1.75"><input type="checkbox" checked={shown} onChange={e => give(e.target.checked)} />{label}</label>
}

/** One of a few: its value, the word below the icon, the icon, and the whole meaning when the word is short. */
export type Segment = readonly [value: string, word: string, sign: Sign, title?: string]
interface PickProps { label: string; id: string; value: string; onPick: (v: string) => unknown }
const HIDDEN = 'peer pointer-events-none absolute opacity-0', PICKED = 'peer-checked:bg-accent peer-checked:text-on-accent peer-focus-visible:outline-2 peer-focus-visible:outline-offset-1 peer-focus-visible:outline-chalk'

/** A choice of two or three, all of them in sight. Radio buttons, so that the arrows of the keyboard work by themselves. */
export function Segments({ label, id, value, items, onPick }: PickProps & { /** More than five stand in rows of three. */ items: readonly Segment[] }) {
  const name = useId(), { shown, give } = useHeld(value, onPick)
  return (
    <fieldset id={id} className="min-w-0">
      <legend className="mb-1.25 text-muted">{label}</legend>
      <div className={cx('grid gap-0.75 rounded-lg border border-line bg-well p-0.75', items.length > 5 ? 'grid-cols-3' : 'auto-cols-fr grid-flow-col')}>
        {items.map(([v, word, sign, title = word]) => (
          <label key={v} title={title} className="relative cursor-pointer">
            <input type="radio" name={name} value={v} checked={v === shown} aria-label={title} onChange={() => give(v)} className={HIDDEN} />
            <span className={cx('grid h-full content-start justify-items-center gap-1 rounded-md px-0.75 pt-1.75 pb-1.5 text-center text-xs leading-[1.15] text-muted not-peer-checked:hover:bg-raised not-peer-checked:hover:text-chalk', PICKED)}><Icon d={SIGNS[sign]} size={20} />{word}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

const WINDS = [['n', tr('N'), tr('North')], ['ne', tr('NE'), tr('North-east')], ['e', tr('E'), tr('East')], ['se', tr('SE'), tr('South-east')], ['s', tr('S'), tr('South')], ['sw', tr('SW'), tr('South-west')], ['w', tr('W'), tr('West')], ['nw', tr('NW'), tr('North-west')]] as const
/** A side of the world on a compass. `free` is the choice in the middle that names no side: its value, its word and its meaning. */
export function Rose({ label, id, value, free, onPick }: PickProps & { free?: readonly [value: string, word: string, title: string] }) {
  const name = useId(), { shown, give } = useHeld(value, onPick), at = WINDS.findIndex(([k]) => k === shown)
  const radio = (v: string, title: string) => <input type="radio" name={name} value={v} checked={v === shown} aria-label={title} onChange={() => give(v)} className={HIDDEN} />
  return (
    <fieldset id={id} className="grid min-w-0 grid-cols-[132px_1fr] items-center gap-x-3.5">
      <legend className="mb-1.25 text-muted">{label}</legend>
      <div className="relative size-33 rounded-full border border-line bg-well">
        {at >= 0 && <svg viewBox="-50 -50 100 100" aria-hidden="true" className="pointer-events-none absolute inset-0 fill-accent transition-transform duration-250" style={{ transform: `rotate(${at * 45}deg)` }}><path d={free ? 'M0-24L4-14H-4z' : 'M0-23L5 9L0 4L-5 9z'} /></svg>}
        {WINDS.map(([v, word, title], i) => (
          <label key={v} title={title} className="absolute -translate-1/2 cursor-pointer" style={{ left: `${50 + 38 * Math.sin((i * Math.PI) / 4)}%`, top: `${50 - 38 * Math.cos((i * Math.PI) / 4)}%` }}>
            {radio(v, title)}<span className={cx('grid size-7.75 place-items-center rounded-full not-peer-checked:hover:bg-raised', i % 2 ? 'text-xs text-muted' : 'font-display text-md/none font-semibold', PICKED)}>{word}</span>
          </label>
        ))}
        {free && <label title={free[2]} className="absolute top-1/2 left-1/2 -translate-1/2 cursor-pointer">{radio(free[0], free[2])}<span className={cx('grid h-6.5 w-11 place-items-center rounded-full text-2xs text-muted not-peer-checked:hover:bg-raised', PICKED)}>{free[1]}</span></label>}
      </div>
      <output>{at < 0 ? free?.[2] : WINDS[at]![2]}</output>
    </fieldset>
  )
}
