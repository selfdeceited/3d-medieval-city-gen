import { tr } from '../../core/lang.ts'
import { Button, Labelled } from '../ui/controls.tsx'
import { usePart, useStore } from '../ui/store.ts'
import { Time } from './Dock.tsx'
import { useCity } from './host.ts'

/** How close the city is, its names and the hour, in the lower right corner as on the plan. */
export function Corner({ className }: { className?: string }) {
  const { page, act, table } = useCity(), { built } = useStore(page), named = usePart(table.state, s => s.named), step = 'min-w-9 flex-none px-0! text-xl/none', word = 'min-w-0 flex-auto justify-center px-1.5! text-sm'
  return (
    <section id="view-tools" aria-label={tr('View')} className={`grid flex-none gap-1.5 rounded-xl border border-line bg-ink/94 p-1.5 ${className ?? ''}`}>
      <div className="flex gap-1.5">
        <Button id="closer" disabled={!built} aria-label={tr('Zoom in')} title={tr('Zoom in')} onClick={() => act.zoom(1 / 1.4)} className={step}>+</Button>
        <Button id="further" disabled={!built} aria-label={tr('Zoom out')} title={tr('Zoom out')} onClick={() => act.zoom(1.4)} className={step}>−</Button>
        <Labelled id="overview" icon="frame" disabled={!built} onClick={act.overview} className={word}>{tr('Whole city')}</Labelled>
        <Labelled id="names" icon="tag" look="toggle" aria-pressed={named} title={tr('Name of the city and its districts')} onClick={() => table.name()} className={word}>{tr('Names')}</Labelled>
      </div>
      <div className="flex items-center gap-2.5"><Time bare /></div>
    </section>
  )
}
