import { createRoot } from 'react-dom/client'
import { drawn, GRADES, type Grade, type Look } from './graphics.ts'
import { useStore, type Store } from './ui/store.ts'

const WELL = 'rounded-md border border-line bg-well px-1.5 py-1.25 text-chalk'

/** The filter of the picture in one line of the dock, with the strength of the pen where there is one. */
function LookTools({ look, id }: { look: Store<Look>; id: string }) {
  const { grade, lines, worn } = useStore(look)
  return (
    <>
      <label className="flex items-center gap-1.75 whitespace-nowrap"><span>Фильтр</span><select id={`${id}-grade`} className={WELL} value={grade} onChange={e => look.set({ grade: e.target.value as Grade })}>{GRADES.map(([k, title]) => <option key={k} value={k}>{title}</option>)}</select></label>
      {drawn(grade) && <>
        <label className="flex items-center gap-1.75 whitespace-nowrap" title="Насколько тёмные и густые линии по краям домов, крыш и берегов"><span>Контур</span><input id={`${id}-lines`} type="range" className="w-24" min={0} max={1.5} step={0.05} value={lines} onChange={e => look.set({ lines: e.target.valueAsNumber })} /><output className="w-10 tabular-nums">{Math.round(lines * 100)}%</output></label>
        <label className="flex items-center gap-1.75 whitespace-nowrap"><input id={`${id}-worn`} type="checkbox" checked={worn} onChange={e => look.set({ worn: e.target.checked })} />Старые края</label>
      </>}
    </>
  )
}
/** Puts the tools into a dock that is not made of components yet. */
export function lookTools(look: Store<Look>, id: string): HTMLElement {
  const root = document.createElement('span')
  root.className = 'contents'
  createRoot(root).render(<LookTools look={look} id={id} />)
  return root
}
