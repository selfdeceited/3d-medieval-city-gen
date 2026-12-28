import { useEffect, useRef, type ComponentProps } from 'react'
import { flushSync } from 'react-dom'
import { CHOICES, type Weather } from '../../core/options.ts'
import { MOST_SHOTS } from '../../core/project.ts'
import { BOARD_LIMITS, shotSize, tooLarge, type BoardKey } from '../../core/table.ts'
import { Button, cx, useSettled, WELL } from '../ui/controls.tsx'
import { usePart, useStore } from '../ui/store.ts'
import { useCity } from './host.ts'
import { LookTools } from './LookTools.tsx'

const LINE = 'flex items-center gap-1.75 whitespace-nowrap', TOOLS = 'flex min-w-0 flex-wrap items-center justify-center gap-y-2'
export const clock = (h: number): string => { const m = Math.round(h * 60); return `${Math.floor(m / 60) % 24}:${String(m % 60).padStart(2, '0')}` }

/** The hour of the day, and the days that go by themselves. */
function Time({ wide }: { wide: boolean }) {
  const { page, act } = useCity(), hour = usePart(page, s => s.hour), running = usePart(page, s => s.running)
  return (
    <>
      <Button id="run-time" look="toggle" aria-pressed={running} title="Солнце, тени и прилив меняются сами: сутки за две минуты" onClick={act.run}>Время идёт</Button>
      <label className={cx('grid grid-cols-[auto_130px_44px] items-center gap-2.5', wide && 'max-md:flex-[1_0_100%] max-md:grid-cols-[auto_1fr_44px]')}><span>Время</span><input id="hour" type="range" min={0} max={24} step={0.05} value={hour} onInput={e => act.hour(e.currentTarget.valueAsNumber)} /><output id="hour-value" htmlFor="hour" className="tabular-nums">{clock(hour)}</output></label>
    </>
  )
}

function PhotoTools() {
  const { photo, look, settings } = useCity(), { shots, current, fixed, playing, taking } = useStore(photo.state), weather = usePart(settings.state, s => s.options.weather.kind), list = useRef<HTMLSpanElement>(null), hold = useRef<HTMLButtonElement>(null), full = shots.length >= MOST_SHOTS
  const keep = () => { flushSync(() => photo.keep()); (list.current!.lastElementChild as HTMLElement).focus() }
  return (
    <div id="photo-tools" className={cx(TOOLS, 'gap-x-2')}>
      <label className={cx('sky', LINE)}><span>Погода</span><select className={WELL} value={weather} onChange={e => settings.set('weather.kind', e.target.value as Weather)}>{CHOICES.weather.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
      <LookTools look={look} id="photo" />
      <Button id="photo-shot" look="primary" disabled={taking} title="Картинка PNG без кнопок, не меньше 3840 пикселей по длинной стороне" onClick={() => void photo.picture()}>Сохранить снимок</Button>
      <Button ref={hold} id="fix-camera" onClick={() => photo.fix(!fixed)}>{fixed ? 'Отпустить камеру' : 'Закрепить камеру'}</Button>
      <Button id="keep-shot" disabled={current >= 0 || full} title={full ? `Больше ${MOST_SHOTS} точек сохранить нельзя, удалите лишнюю` : 'Запомнить этот ракурс и закрепить камеру'} onClick={keep}>Сохранить точку</Button>
      <span ref={list} id="shots" role="group" aria-label="Точки съёмки" className="flex flex-wrap justify-center gap-1 empty:hidden">{shots.map((_, i) => <Button key={i} look="choice" className="min-w-8.5 px-2! tabular-nums" aria-pressed={i === current} aria-label={`Точка съёмки ${i + 1}`} title="Вернуться к этой точке" onClick={() => photo.go(i)}>{i + 1}</Button>)}</span>
      {current >= 0 && <Button id="drop-shot" onClick={() => { photo.drop(); hold.current!.focus() }}>Удалить точку</Button>}
      <Button id="music" look="toggle" aria-pressed={playing} title="Спокойная музыка, она сочиняется на ходу" onClick={() => photo.sound()}>Музыка</Button>
      <Button id="leave-photo" title="Клавиша Esc" onClick={() => photo.leave()}>Выйти</Button>
    </div>
  )
}

const FIELDS: readonly (readonly [BoardKey, string, number])[] = [['cell', 'Клетка, м', 0.5], ['pixels', 'Пикселей на клетку', 1], ['cols', 'Клеток вширь', 1], ['rows', 'Клеток в высоту', 1], ['turn', 'Поворот, °', 1]]
/** A number that is taken when the field is left or Enter is pressed. One that does not fit gives way to the old one. */
function Measure({ id, label, step }: { id: BoardKey; label: string; step: number }) {
  const { table } = useCity(), value = usePart(table.state, s => s.board[id]), [min, max] = BOARD_LIMITS[id], ref = useSettled<HTMLInputElement>(e => { table.measure(id, e.valueAsNumber); e.value = String(table.state.now.board[id]) })
  useEffect(() => { ref.current!.value = String(value) }, [ref, value])
  return <label className={LINE}><span>{label}</span><input ref={ref} type="number" id={`table-${id}`} min={min} max={max} step={step} defaultValue={value} className={cx('w-16.5', WELL)} /></label>
}
const Mark = ({ label, ...rest }: ComponentProps<'input'> & { label: string }) => <label className={LINE}><input type="checkbox" {...rest} />{label}</label>
const PARTS = [['doors', 'Двери'], ['lamps', 'Фонари'], ['places', 'Метки']] as const

function TableTools() {
  const { table } = useCity(), { board, grid, units, told, busy, ...now } = useStore(table.state), [w, h] = shotSize(board), much = tooLarge(board), off = much || !!busy
  return (
    <div id="table-tools" className={cx(TOOLS, 'gap-x-3.5')}>
      {FIELDS.map(([id, label, step]) => <Measure key={id} id={id} label={label} step={step} />)}
      <Mark id="table-grid" label="Сетка" checked={grid} onChange={e => table.state.set({ grid: e.target.checked })} />
      <LookTools look={table.look} id="table" />
      <Button id="table-shot" look="primary" disabled={off} onClick={() => void table.picture()}>{busy === 'shot' ? 'Рисую…' : 'Сохранить снимок'}</Button>
      <output id="table-size" className={cx('tabular-nums', much ? 'text-bad' : 'text-muted')}>{much ? `${w}×${h}: слишком много, уменьшите поле или клетку` : `${w}×${h} пикселей`}</output>
      <Button id="leave-table" title="Клавиша Esc" onClick={() => table.leave()}>Выйти</Button>
      <div className={cx(TOOLS, 'basis-full gap-x-3.5 border-t border-line pt-2')}>
        <b>Foundry</b>
        {PARTS.map(([id, label]) => <Mark key={id} id={`table-${id}`} label={label} checked={now[id]} onChange={e => table.state.set({ [id]: e.target.checked })} />)}
        <select id="table-units" title="Единицы сцены: 5 футов считаются за 1,5 м" className={WELL} value={units} onChange={e => table.state.set({ units: e.target.value as 'ft' | 'm' })}><option value="ft">футы</option><option value="m">метры</option></select>
        <Button id="table-foundry" disabled={off} title="Архив: карта, стены, двери и свет для Foundry VTT" onClick={() => void table.foundry()}>{busy === 'pack' ? 'Собираю…' : 'Сцена для Foundry'}</Button>
        <output id="table-told" className="text-muted empty:hidden">{told}</output>
      </div>
    </div>
  )
}

/** The lower strip: ways to look at the city. In the photo mode and over the map it holds their tools. */
export function Dock() {
  const { page, photo, table, marks, act } = useCity(), { built, compass } = useStore(page), mode = usePart(page, s => s.mode), still = usePart(photo.state, s => s.still), named = usePart(table.state, s => s.named)
  const out = mode === 'city' || mode === 'walk', street = mode === 'walk'
  return (
    <div id="dock" className={cx('dock fixed flex items-center rounded-xl border border-line bg-ink/94 max-md:bottom-2.5', out ? 'bottom-5 left-6 gap-3.5 py-2 pr-3.5 pl-2 max-md:inset-x-2.5 max-md:flex-wrap max-md:gap-2 max-md:p-2' : 'bottom-5 left-1/2 w-max max-w-[calc(100vw-20px)] -translate-x-1/2 flex-wrap justify-center gap-x-3.5 gap-y-2 px-3 py-2 transition-opacity duration-500 motion-reduce:transition-none', still && 'pointer-events-none opacity-0')}>
      <Button id="overview" hidden={mode !== 'city'} onClick={act.overview}>Весь город</Button>
      <Button id="walk" hidden={!out} disabled={!built} title="Пройти по улицам на уровне глаз" onClick={act.walk}>{street ? 'Закончить прогулку' : 'Прогулка'}</Button>
      <Button id="mark" hidden={!street} title="Остановиться и нарисовать пометки для Claude. Клавиша M" onClick={() => marks.toggle()}>Пометить</Button>
      <Button id="photo" hidden={!out} disabled={!built} title="Весь экран без панелей, с музыкой. Камеру можно закрепить. Клавиша P" onClick={() => photo.enter()}>Фоторежим</Button>
      <Button id="table" hidden={!out} disabled={!built} title="Вид строго сверху с сеткой и снимок для виртуального стола" onClick={() => void table.enter()}>Карта с сеткой</Button>
      <Button id="names" hidden={street || mode === 'photo'} look="toggle" aria-pressed={named} title="Название города и кварталов" onClick={() => table.name()}>Подписи</Button>
      <Button id="toggle-compass" hidden={!street} look="toggle" aria-pressed={compass} title="Стороны света и места вокруг (клавиша C)" onClick={act.compass}>Компас</Button>
      <Time wide={out} />
      {mode === 'photo' && <PhotoTools />}
      {mode === 'table' && <TableTools />}
    </div>
  )
}
