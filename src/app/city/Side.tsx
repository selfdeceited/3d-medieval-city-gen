import { tr } from '../../core/lang.ts'
import type { ReactNode, RefObject } from 'react'
import { AiButton } from '../chat/AiButton.tsx'
import { ButtonLink, cx, Icon, Tile } from '../ui/controls.tsx'
import { ICONS } from '../ui/icons.ts'
import { usePart, useStore } from '../ui/store.ts'
import { Time } from './Dock.tsx'
import { useCity } from './host.ts'
import { Panel, useSettingsPage } from './Panel.tsx'

function Group({ id, title, className, children }: { id: string; title: string; className?: string; children: ReactNode }) {
  return <section id={id} aria-label={title} className={cx('grid min-w-0 gap-1.5 rounded-xl border border-line bg-ink/94 p-2', className)}><h2 className="px-1 text-xs text-muted max-md:hidden">{title}</h2>{children}</section>
}

/** Everything that is done with the open city stands at the right edge: the way to its plan, its look, ways to see it, and what to do with it. The assistant waits in the corner. */
export function Side({ dialog }: { dialog: RefObject<HTMLDialogElement | null> }) {
  const { page, act, photo, table, talk } = useCity(), { plan, open, exporting, built, mode } = useStore(page), named = usePart(table.state, s => s.named), asked = usePart(talk.state, s => s.shown), [at, go] = useSettingsPage()
  // A phone has room for one thing at a time.
  const aside = asked && 'max-md:hidden'
  return (
    <div id="side" hidden={mode !== 'city'} className="pointer-events-none fixed inset-y-4 right-4 flex w-96 flex-col items-end gap-2 *:pointer-events-auto max-md:inset-x-2.5 max-md:top-auto max-md:bottom-2.5 max-md:w-auto">
      <ButtonLink id="to-plan" href={plan ?? '/plan.html'} title={plan ? tr('Name, streets, walls, castle and districts of this city') : tr('New cities and drafts')} className={cx('flex min-h-10 flex-none items-center gap-2 rounded-xl!', at && 'md:w-full', aside)}><Icon d={ICONS.back} />{plan ? tr('Back to plan') : tr('City plans')}</ButtonLink>
      <Panel at={at} go={go} className={cx(aside)} />
      {/* These buttons have doubles in the lower strip of the other modes, so only one set is there at a time. */}
      {mode === 'city' && (
        <Group id="view-tools" title={tr('View')} className={cx('mt-auto w-full flex-none', (at || asked) && 'max-md:hidden')}>
          <div className="grid grid-cols-5 gap-1.5">
            <Tile id="overview" icon="frame" onClick={act.overview}>{tr('Whole city')}</Tile>
            <Tile id="walk" icon="walk" disabled={!built} title={tr('Walk the streets at eye level')} onClick={act.walk}>{tr('Walk')}</Tile>
            <Tile id="photo" icon="camera" disabled={!built} title={tr('Full screen without panels, with music. The camera can be locked. Key P')} onClick={() => photo.enter()}>{tr('Photo mode')}</Tile>
            <Tile id="table" icon="board" disabled={!built} title={tr('A view straight down with a grid, and a picture for a virtual tabletop')} onClick={() => void table.enter()}>{tr('Battle map')}</Tile>
            <Tile id="names" icon="tag" look="toggle" aria-pressed={named} title={tr('Name of the city and its districts')} onClick={() => table.name()}>{tr('Names')}</Tile>
          </div>
          <div className="flex items-center gap-2.5"><Time bare /></div>
        </Group>
      )}
      <div className="flex w-full flex-none gap-2">
        <Group id="actions" title={tr('Actions')} className="flex-1">
          <div className="grid grid-cols-3 gap-1.5">
            <Tile id="open-city" icon="town" look="primary" onClick={() => dialog.current!.showModal()}>{tr('Another city')}</Tile>
            <Tile id="save" icon="disk" disabled={!open} title={tr('Map, settings and edits in one file')} onClick={act.save}>{tr('Save')}</Tile>
            <Tile id="export" icon="load" disabled={!open || exporting} title={tr('A model of the whole city in GLB format: for Blender, game engines and other programs')} onClick={act.saveModel}>{exporting ? tr('Packing the model…') : tr('Download 3D model')}</Tile>
          </div>
        </Group>
        <AiButton talk={talk} className="w-16" />
      </div>
    </div>
  )
}
