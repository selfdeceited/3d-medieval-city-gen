import { tr } from '../../core/lang.ts'
import { LIFT, type LandHow } from '../../core/site.ts'
import { Button, cx } from '../ui/controls.tsx'
import { useStore } from '../ui/store.ts'
import { Row } from '../ui/rows.tsx'
import { TOWER } from './controls.ts'
import { useCity } from './host.ts'

const HOWS: readonly (readonly [LandHow, string])[] = [['smooth', tr('Smooth')], ['level', tr('Level')], ['raise', tr('Raise')], ['lower', tr('Lower')]]

/** What the hand is doing with a house, the land or a tower. */
export function HandTools({ hidden }: { hidden: boolean }) {
  const { hand } = useCity(), { mode, text, how, size, lift, back } = useStore(hand.state), doing = mode?.do, tower = hand.tower
  const measure = (name: string, label: string, value: number, [min, max]: readonly [number, number], step: number, set: (v: number) => void) => (
    <label className="grid grid-cols-[64px_1fr_48px] items-center gap-2.5">{name}<input type="range" aria-label={label} min={min} max={max} step={step} value={value} onChange={e => set(e.target.valueAsNumber)} /><span className="tabular-nums">{value} {tr('m')}</span></label>
  )
  return (
    <div id="handwork" role="group" aria-label={tr('Edit place')} hidden={hidden || !mode} className="fixed top-5 left-1/2 z-3 grid max-w-[min(520px,90vw)] -translate-x-1/2 justify-items-center gap-2 rounded-lg border border-accent bg-ink px-4 py-2.5">
      <p role="status" className="text-center">{text}</p>
      {doing === 'land' && (
        <div className="brush grid w-full gap-1.5">
          <div role="group" aria-label={tr('What to do with the ground')} className="flex">{HOWS.map(([k, t], i) => <Button key={k} look="choice" aria-pressed={k === how} onClick={() => hand.tune({ how: k })} className={cx('grow px-1.5!', i > 0 && '-ml-px rounded-l-none', i < HOWS.length - 1 && 'rounded-r-none')}>{t}</Button>)}</div>
          {measure(tr('Radius'), tr('Radius of the area, m'), size, [5, 60], 1, v => hand.tune({ size: v }))}
          {(how === 'raise' || how === 'lower') && measure(tr('By'), tr('By how many metres'), lift, [LIFT[0], 15], 0.5, v => hand.tune({ lift: v }))}
        </div>
      )}
      {doing === 'move' && <div className="turns flex gap-2 text-lg"><Button size="square" className="min-w-11" title={tr('Turn anticlockwise, key Q')} onClick={() => hand.turn(15)}>↺</Button><Button size="square" className="min-w-11" title={tr('Turn clockwise, key E')} onClick={() => hand.turn(-15)}>↻</Button></div>}
      {tower && !(mode?.do === 'tower' && mode.gone) && (
        <div id="tower-look" className="grid w-120 max-w-full grid-cols-2 gap-x-4 gap-y-1.5 max-md:grid-cols-1">
          {TOWER.filter(({ path: p }) => (p === 'size' ? tower.now.of !== 'gate' : p !== 'pitch' || (tower.now.roof !== 'open' && tower.now.roof !== 'dome'))).map(c => <Row key={c.path} c={c} value={tower.now[c.path as 'height']} changed={c.path in tower.own} onSet={(k, v) => hand.shape(k as 'height', v)} onClear={k => hand.shape(k as 'height', undefined)} />)}
        </div>
      )}
      <div className="ends flex gap-2">
        <Button hidden={doing !== 'tower'} onClick={() => hand.raze()}>{mode?.do === 'tower' && mode.gone ? tr('Bring tower back') : tr('Remove tower')}</Button>
        {mode?.do === 'house' && <Button id="house-back" onClick={() => hand.razeHouse(mode.id)}>{mode.gone ? tr('Bring the house back') : tr('Remove the house')}</Button>}
        <Button disabled={!back} onClick={() => hand.undo()}>{tr('Undo##last step')}</Button><Button onClick={() => hand.stop()}>{tr('Done')}</Button>
      </div>
    </div>
  )
}
