import { tr } from '../../core/lang.ts'
import { useLayoutEffect, useRef } from 'react'
import { Icon, Note } from '../ui/controls.tsx'
import { Rail } from '../ui/Rail.tsx'
import { useStore } from '../ui/store.ts'
import type { Editor } from './editor.ts'
import { ADD, ICON } from './tools.ts'

const STOPS = ADD.map(([id, name, title, icon]) => ({ id, name, title, icon }))
/** What can be added to the plan. A group opens above its icon and goes away when a tool is taken, so that the map is free. */
export function Tools({ editor }: { editor: Editor }) {
  const { group } = useStore(editor.state), { settled } = editor.shown, root = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (!group) return
    const page = root.current!.querySelector<HTMLElement>('.flyout:not([hidden])')!, room = root.current!.closest('main')!.clientWidth
    page.style.left = `${Math.max(0, Math.min(root.current!.querySelector<HTMLElement>(`[data-stop=${group}]`)!.offsetLeft, room - 350))}px`
  }, [group])
  const hint = (id: string) => (id === 'parts' ? tr('The area of the city depends on its population, so a new part takes ground from the others.') : id === 'ways' && settled.outline ? tr('The city fills the land inside its border. The “Border” button adds one more outline.') : '')
  return (
    <div ref={root} className="add relative">
      <Rail label={tr('Add')} across stops={STOPS} open={group} onOpen={id => editor.open(id)} head={<b className="px-2 text-sm font-semibold max-md:hidden">{tr('Add')}</b>} />
      {ADD.map(([id, , title, , list]) => (
        <section key={id} hidden={group !== id} aria-label={title} className="flyout absolute bottom-[calc(100%+10px)] grid w-[min(306px,calc(100vw-32px))] gap-2.5 rounded-xl border border-line bg-ink px-3.5 pt-3.25 pb-3.5 shadow-float max-md:left-0!">
          <h3 className="font-display text-lg/[1.1]">{title}</h3>
          <div className="grid grid-cols-2 gap-1.5">
            {list.filter(t => (t.kind !== 'keep' || !settled.castle) && (t.kind !== 'bailey' || !!settled.castles)).map(t => (
              <button key={t.key} type="button" title={t.title} data-add={t.key} onClick={() => editor.start(t)} className="flex items-center gap-1.75 rounded-md border border-line bg-raised px-2 py-1.25 text-left hover:border-muted"><Icon d={t.icon ?? ICON[t.kind]} />{t.name}</button>
            ))}
          </div>
          {hint(id) && <Note>{hint(id)}</Note>}
        </section>
      ))}
    </div>
  )
}
