import { tr } from '../../core/lang.ts'
import { drawn, GRADES, type Grade, type Look } from '../graphics.ts'
import { WELL } from '../ui/controls.tsx'
import { useStore, type Store } from '../ui/store.ts'

/** The filter of the picture in one line of the dock, with the strength of the pen where there is one. */
export function LookTools({ look, id }: { look: Store<Look>; id: string }) {
  const { grade, lines, worn } = useStore(look), line = 'flex items-center gap-1.75 whitespace-nowrap'
  return (
    <>
      <label className={line}><span>{tr('Filter')}</span><select id={`${id}-grade`} className={WELL} value={grade} onChange={e => look.set({ grade: e.target.value as Grade })}>{GRADES.map(([k, title]) => <option key={k} value={k}>{title}</option>)}</select></label>
      {drawn(grade) && <>
        <label className={line} title={tr('How dark and thick the lines are along houses, roofs and shores')}><span>{tr('Outline')}</span><input id={`${id}-lines`} type="range" className="w-24" min={0} max={1.5} step={0.05} value={lines} onChange={e => look.set({ lines: e.target.valueAsNumber })} /><output className="w-10 tabular-nums">{Math.round(lines * 100)}%</output></label>
        <label className={line}><input id={`${id}-worn`} type="checkbox" checked={worn} onChange={e => look.set({ worn: e.target.checked })} />{tr('Old edges')}</label>
      </>}
    </>
  )
}
