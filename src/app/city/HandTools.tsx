import { LIFT, type LandHow } from '../../core/site.ts'
import { Button, cx } from '../ui/controls.tsx'
import { useStore } from '../ui/store.ts'
import { useCity } from './host.ts'

const HOWS: readonly (readonly [LandHow, string])[] = [['smooth', 'Разгладить'], ['level', 'Выровнять'], ['raise', 'Поднять'], ['lower', 'Опустить']]

/** What the hand is doing with a house, the land or a tower. */
export function HandTools({ hidden }: { hidden: boolean }) {
  const { hand } = useCity(), { mode, text, how, size, lift, back } = useStore(hand.state), doing = mode?.do
  const measure = (name: string, label: string, value: number, [min, max]: readonly [number, number], step: number, set: (v: number) => void) => (
    <label className="grid grid-cols-[64px_1fr_48px] items-center gap-2.5">{name}<input type="range" aria-label={label} min={min} max={max} step={step} value={value} onChange={e => set(e.target.valueAsNumber)} /><span className="tabular-nums">{value} м</span></label>
  )
  return (
    <div id="handwork" role="group" aria-label="Правка места" hidden={hidden || !mode} className="fixed top-5 left-1/2 z-3 grid max-w-[min(520px,90vw)] -translate-x-1/2 justify-items-center gap-2 rounded-lg border border-accent bg-ink px-4 py-2.5">
      <p role="status" className="text-center">{text}</p>
      {doing === 'land' && (
        <div className="brush grid w-full gap-1.5">
          <div role="group" aria-label="Что сделать с землёй" className="flex">{HOWS.map(([k, t], i) => <Button key={k} look="choice" aria-pressed={k === how} onClick={() => hand.tune({ how: k })} className={cx('grow px-1.5!', i > 0 && '-ml-px rounded-l-none', i < HOWS.length - 1 && 'rounded-r-none')}>{t}</Button>)}</div>
          {measure('Радиус', 'Радиус участка, м', size, [5, 60], 1, v => hand.tune({ size: v }))}
          {(how === 'raise' || how === 'lower') && measure('На', 'На сколько метров', lift, [LIFT[0], 15], 0.5, v => hand.tune({ lift: v }))}
        </div>
      )}
      {doing === 'move' && <div className="turns flex gap-2 text-lg"><Button size="square" className="min-w-11" title="Повернуть против часовой, клавиша Q" onClick={() => hand.turn(15)}>↺</Button><Button size="square" className="min-w-11" title="Повернуть по часовой, клавиша E" onClick={() => hand.turn(-15)}>↻</Button></div>}
      <div className="ends flex gap-2">
        <Button hidden={doing !== 'tower'} onClick={() => hand.raze()}>{mode?.do === 'tower' && mode.gone ? 'Вернуть башню' : 'Убрать башню'}</Button>
        <Button disabled={!back} onClick={() => hand.undo()}>Отменить</Button><Button onClick={() => hand.stop()}>Готово</Button>
      </div>
    </div>
  )
}
