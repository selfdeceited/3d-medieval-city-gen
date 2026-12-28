import { tr } from '../../core/lang.ts'
import { useEffect, useRef, type ComponentProps } from 'react'
import { flushSync } from 'react-dom'
import { CHOICES, type Weather } from '../../core/options.ts'
import { MOST_SHOTS } from '../../core/project.ts'
import { BOARD_LIMITS, shotSize, tooLarge, type BoardKey } from '../../core/table.ts'
import { Button, cx, Labelled, useSettled, WELL } from '../ui/controls.tsx'
import { usePart, useStore } from '../ui/store.ts'
import { useCity } from './host.ts'
import { LookTools } from './LookTools.tsx'

const LINE = 'flex items-center gap-1.75 whitespace-nowrap', TOOLS = 'flex min-w-0 flex-wrap items-center justify-center gap-y-2'
export const clock = (h: number): string => { const m = Math.round(h * 60); return `${Math.floor(m / 60) % 24}:${String(m % 60).padStart(2, '0')}` }

/** The hour of the day, and the days that go by themselves. */
export function Time({ wide = false, bare = false }: { wide?: boolean; /** Fills its line, without its name. */ bare?: boolean }) {
  const { page, act } = useCity(), hour = usePart(page, s => s.hour), running = usePart(page, s => s.running)
  return (
    <>
      <Labelled id="run-time" icon={running ? 'pause' : 'play'} look="toggle" className="flex-none" aria-pressed={running} title={tr('Sun, shadows and tide move on their own: a day passes in two minutes')} onClick={act.run}>{tr('Time runs')}</Labelled>
      <label className={cx('grid items-center gap-2.5', bare ? 'min-w-0 flex-1 grid-cols-[1fr_36px]' : 'grid-cols-[auto_130px_44px]', wide && 'max-md:flex-[1_0_100%] max-md:grid-cols-[auto_1fr_44px]')}>{!bare && <span>{tr('Time')}</span>}<input id="hour" aria-label={bare ? tr('Time') : undefined} type="range" min={0} max={24} step={0.05} value={hour} onInput={e => act.hour(e.currentTarget.valueAsNumber)} /><output id="hour-value" htmlFor="hour" className="tabular-nums">{clock(hour)}</output></label>
    </>
  )
}

function PhotoTools() {
  const { photo, look, settings } = useCity(), { shots, current, fixed, playing, taking } = useStore(photo.state), weather = usePart(settings.state, s => s.options.weather.kind), list = useRef<HTMLSpanElement>(null), hold = useRef<HTMLButtonElement>(null), full = shots.length >= MOST_SHOTS
  const keep = () => { flushSync(() => photo.keep()); (list.current!.lastElementChild as HTMLElement).focus() }
  return (
    <div id="photo-tools" className={cx(TOOLS, 'gap-x-2')}>
      <label className={cx('sky', LINE)}><span>{tr('Weather')}</span><select className={WELL} value={weather} onChange={e => settings.set('weather.kind', e.target.value as Weather)}>{CHOICES.weather.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
      <LookTools look={look} id="photo" />
      <Button id="photo-shot" look="primary" disabled={taking} title={tr('A PNG picture without the buttons, at least 3840 pixels on the long side')} onClick={() => void photo.picture()}>{tr('Save picture')}</Button>
      <Button ref={hold} id="fix-camera" onClick={() => photo.fix(!fixed)}>{fixed ? tr('Release camera') : tr('Lock camera')}</Button>
      <Button id="keep-shot" disabled={current >= 0 || full} title={full ? tr('No more than {0} shots can be saved, delete one first', MOST_SHOTS) : tr('Remember this view and lock the camera')} onClick={keep}>{tr('Save shot')}</Button>
      <span ref={list} id="shots" role="group" aria-label={tr('Saved shots')} className="flex flex-wrap justify-center gap-1 empty:hidden">{shots.map((_, i) => <Button key={i} look="choice" className="min-w-8.5 px-2! tabular-nums" aria-pressed={i === current} aria-label={tr('Shot {0}', i + 1)} title={tr('Go back to this shot')} onClick={() => photo.go(i)}>{i + 1}</Button>)}</span>
      {current >= 0 && <Button id="drop-shot" onClick={() => { photo.drop(); hold.current!.focus() }}>{tr('Delete shot')}</Button>}
      <Button id="music" look="toggle" aria-pressed={playing} title={tr('Calm music, composed as it plays')} onClick={() => photo.sound()}>{tr('Music')}</Button>
      <Button id="leave-photo" title={tr('Esc key')} onClick={() => photo.leave()}>{tr('Exit')}</Button>
    </div>
  )
}

const FIELDS: readonly (readonly [BoardKey, string, number])[] = [['cell', tr('Cell, m'), 0.5], ['pixels', tr('Pixels per cell'), 1], ['cols', tr('Cells across'), 1], ['rows', tr('Cells down'), 1], ['turn', tr('Rotation, °'), 1]]
/** A number that is taken when the field is left or Enter is pressed. One that does not fit gives way to the old one. */
function Measure({ id, label, step }: { id: BoardKey; label: string; step: number }) {
  const { table } = useCity(), value = usePart(table.state, s => s.board[id]), [min, max] = BOARD_LIMITS[id], ref = useSettled<HTMLInputElement>(e => { table.measure(id, e.valueAsNumber); e.value = String(table.state.now.board[id]) })
  useEffect(() => { ref.current!.value = String(value) }, [ref, value])
  return <label className={LINE}><span>{label}</span><input ref={ref} type="number" id={`table-${id}`} min={min} max={max} step={step} defaultValue={value} className={cx('w-16.5', WELL)} /></label>
}
const Mark = ({ label, ...rest }: ComponentProps<'input'> & { label: string }) => <label className={LINE}><input type="checkbox" {...rest} />{label}</label>
const PARTS = [['doors', tr('Doors')], ['lamps', tr('Lamps')], ['places', tr('Labels')]] as const

function TableTools() {
  const { table } = useCity(), { board, grid, units, told, busy, ...now } = useStore(table.state), [w, h] = shotSize(board), much = tooLarge(board), off = much || !!busy
  return (
    <div id="table-tools" className={cx(TOOLS, 'gap-x-3.5')}>
      {FIELDS.map(([id, label, step]) => <Measure key={id} id={id} label={label} step={step} />)}
      <Mark id="table-grid" label={tr('Grid')} checked={grid} onChange={e => table.state.set({ grid: e.target.checked })} />
      <LookTools look={table.look} id="table" />
      <Button id="table-shot" look="primary" disabled={off} onClick={() => void table.picture()}>{busy === 'shot' ? tr('Drawing…') : tr('Save picture')}</Button>
      <output id="table-size" className={cx('tabular-nums', much ? 'text-bad' : 'text-muted')}>{much ? tr('{0}×{1}: too many, make the board or the cell smaller', w, h) : tr('{0}×{1} pixels', w, h)}</output>
      <Button id="leave-table" title={tr('Esc key')} onClick={() => table.leave()}>{tr('Exit')}</Button>
      <div className={cx(TOOLS, 'basis-full gap-x-3.5 border-t border-line pt-2')}>
        <b>Foundry</b>
        {PARTS.map(([id, label]) => <Mark key={id} id={`table-${id}`} label={label} checked={now[id]} onChange={e => table.state.set({ [id]: e.target.checked })} />)}
        <select id="table-units" title={tr('Scene units: 5 feet count as 1.5 m')} className={WELL} value={units} onChange={e => table.state.set({ units: e.target.value as 'ft' | 'm' })}><option value="ft">{tr('feet')}</option><option value="m">{tr('metres')}</option></select>
        <Button id="table-foundry" disabled={off} title={tr('An archive with the map, walls, doors and lights for Foundry VTT')} onClick={() => void table.foundry()}>{busy === 'pack' ? tr('Packing…') : tr('Foundry scene')}</Button>
        <output id="table-told" className="text-muted empty:hidden">{told}</output>
      </div>
    </div>
  )
}

/** The lower strip for a walk, the photo mode and the map, where the panels at the right edge are away. */
export function Dock() {
  const { page, photo, table, marks, act } = useCity(), { compass } = useStore(page), mode = usePart(page, s => s.mode), still = usePart(photo.state, s => s.still), named = usePart(table.state, s => s.named), street = mode === 'walk'
  return (
    <div id="dock" hidden={mode === 'city'} className={cx('dock fixed flex items-center rounded-xl border border-line bg-ink/94 max-md:bottom-2.5', street ? 'bottom-5 left-6 gap-2 py-2 pr-3.5 pl-2 max-md:inset-x-2.5 max-md:flex-wrap max-md:p-2' : 'bottom-5 left-1/2 w-max max-w-[calc(100vw-20px)] -translate-x-1/2 flex-wrap justify-center gap-x-3.5 gap-y-2 px-3 py-2 transition-opacity duration-500 motion-reduce:transition-none', still && 'pointer-events-none opacity-0')}>
      {street && <>
        <Labelled id="walk" icon="back" onClick={act.walk}>{tr('End walk')}</Labelled>
        <Labelled id="mark" icon="pencil" title={tr('Stop and draw marks for Claude. Key M')} onClick={() => marks.toggle()}>{tr('Mark')}</Labelled>
        <Labelled id="photo" icon="camera" title={tr('Full screen without panels, with music. The camera can be locked. Key P')} onClick={() => photo.enter()}>{tr('Photo mode')}</Labelled>
        <Labelled id="table" icon="board" title={tr('A view straight down with a grid, and a picture for a virtual tabletop')} onClick={() => void table.enter()}>{tr('Battle map')}</Labelled>
        <Labelled id="toggle-compass" icon="compass" look="toggle" aria-pressed={compass} title={tr('Compass directions and places around (key C)')} onClick={act.compass}>{tr('Compass')}</Labelled>
      </>}
      {mode === 'table' && <Labelled id="names" icon="tag" look="toggle" aria-pressed={named} title={tr('Name of the city and its districts')} onClick={() => table.name()}>{tr('Names')}</Labelled>}
      {mode !== 'city' && <Time wide={street} />}
      {mode === 'photo' && <PhotoTools />}
      {mode === 'table' && <TableTools />}
    </div>
  )
}
