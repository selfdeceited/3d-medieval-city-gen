import { tr } from '../../core/lang.ts'
import { useEffect, useRef, useState, type RefObject } from 'react'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { AiButton } from '../chat/AiButton.tsx'
import { Chat, quiet } from '../chat/Chat.tsx'
import { SITE } from '../home.ts'
import { Bar, Gear, Menu, MenuLine, Word } from '../ui/Bar.tsx'
import { Button, cx, Icon, Labelled } from '../ui/controls.tsx'
import { ICONS } from '../ui/icons.ts'
import { Elsewhere } from '../ui/Links.tsx'
import { usePart, useStore } from '../ui/store.ts'
import { CardPanel } from './CardPanel.tsx'
import { CityDialog } from './CityDialog.tsx'
import { Corner } from './Corner.tsx'
import { Dock } from './Dock.tsx'
import { HandTools } from './HandTools.tsx'
import { CityContext, useCity, type City } from './host.ts'
import { GraphicsPart, Panel, useSettingsPage } from './Panel.tsx'

/** The keys and the mouse, for the hints and for the help. */
const LOOKING = tr('Left button moves, right button turns, wheel zooms. Click a building or an object to open its settings'), WALKING = tr('WASD or arrows: walk, Shift: run, mouse: look, C: compass, P: photo mode. Esc frees the mouse, Esc again: exit')

/** The same bar as on the plan page. A clean picture goes without it. */
function Top({ dialog }: { dialog: RefObject<HTMLDialogElement | null> }) {
  const { page, act, talk } = useCity(), { name, facts, plan, open, exporting, built, mode } = useStore(page), wait = tr('The city is still being built'), to = (m: typeof mode) => (built ? { act: () => act.go(m) } : { why: wait })
  return (
    <div hidden={mode === 'photo'}>
      <Bar name={name} facts={facts} mode={mode} className="fixed inset-x-0 top-0" ways={{ plan: plan ? { href: plan } : { why: tr('This city came without a plan. New cities have one') }, city: to('city'), walk: to('walk'), photo: to('photo'), table: to('table') }}>
        <Labelled id="open-city" icon="town" title={tr('New city, a file or an example')} className="min-h-9 px-2.5!" onClick={() => dialog.current!.showModal()}><Word>{tr('New city')}</Word></Labelled>
        <Menu id="keep" title={tr('Save')} face={<><Icon d={ICONS.disk} size={17} /><Word>{tr('Save')}</Word><Icon d={ICONS.down} size={14} className="max-lg:hidden" /></>}>
          {close => { const line = (act: () => void) => () => { close(); act() }; return <>
            <MenuLine id="save" icon="disk" name={tr('City file')} more={tr('Map, settings and edits in one file')} disabled={!open} onClick={line(act.save)} />
            <MenuLine id="export" icon="load" name={exporting ? tr('Packing the model…') : tr('3D model')} more={tr('A model of the whole city in GLB format: for Blender, game engines and other programs')} disabled={!open || exporting} onClick={line(act.saveModel)} />
            <MenuLine id="to-picture" icon="camera" name={tr('Picture')} more={tr('Opens the photo mode')} disabled={!built} onClick={line(() => act.go('photo'))} />
            <MenuLine id="to-board" icon="board" name={tr('Map for a virtual tabletop')} more={tr('Opens the battle map, also for Foundry')} disabled={!built} onClick={line(() => act.go('table'))} />
          </> }}
        </Menu>
        <AiButton talk={talk} className="h-9" />
        <Gear keys={[LOOKING, WALKING]}><section id="graphics" className="grid gap-3"><h2 className="font-semibold">{tr('Graphics')}</h2><GraphicsPart /></section></Gear>
      </Bar>
    </div>
  )
}

/** How to move about. The words go away once they have served. */
function Hints() {
  const { page, marks, talk } = useCity(), asked = usePart(talk.state, s => s.shown), mode = usePart(page, s => s.mode), moved = usePart(page, s => s.moved), drawing = usePart(marks.state, s => s.on || s.count > 0), [read, setRead] = useState(false), street = mode === 'walk'
  useEffect(() => { setRead(false); if (!street) return; const t = setTimeout(() => setRead(true), 9000); return () => clearTimeout(t) }, [street])
  const look = (gone: boolean, at: string) => cx('pointer-events-none fixed w-max -translate-x-1/2 rounded-md text-center bg-ink/80 px-2.5 py-1 transition-opacity duration-600 max-md:hidden motion-reduce:transition-none', at, gone && 'opacity-0')
  return (
    <>
      <p id="hint" hidden={mode !== 'city' || drawing || asked} className={look(moved, 'bottom-5 left-[calc(50%+42px)] max-w-[calc(100vw-760px)]')}>{LOOKING}</p>
      <p id="walk-hint" hidden={!street} className={look(read, 'bottom-21 left-1/2 max-w-[90vw]')}>{WALKING}</p>
    </>
  )
}
/** Walks for those who have no keys. */
function Forward() {
  const { act } = useCity(), [held, setHeld] = useState(false), hold = (on: boolean) => { setHeld(on); act.forward(on) }
  return <button id="forward" type="button" onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); hold(true) }} onPointerUp={() => hold(false)} onPointerCancel={() => hold(false)} className={cx('fixed right-5.5 bottom-24 size-23 touch-none rounded-full border border-line select-none', held ? 'bg-accent text-on-accent' : 'bg-raised')}>{tr('Forward')}</button>
}

/** What the page has to tell. A warning is seen in all modes, the rest does not get into a picture. */
function Notices({ calm }: { calm: boolean }) {
  const { page, act } = useCity(), { busy, warning, told, prompt, dropping } = useStore(page), box = 'fixed left-1/2 -translate-x-1/2 rounded-lg border bg-ink px-4 py-2.25', row = 'top-16 max-md:top-28 z-3 flex max-w-[min(560px,90vw)] items-center gap-3.5'
  return (
    <>
      <div id="busy" role="status" hidden={calm || !busy} className={cx(box, 'top-16 border-line max-md:top-28')}>{tr('Building the city…')}</div>
      <p id="told" role="status" hidden={calm || !told} className={cx(box, 'bottom-24 z-3 max-w-[min(560px,90vw)] border-line')}>{told}</p>
      <div id="notice" role="alert" hidden={!warning} className={cx(box, row, 'border-bad')}><p>{warning}</p><Button onClick={() => page.set({ warning: '' })}>{tr('Close')}</Button></div>
      <div id="placing" role="status" hidden={calm || !prompt} className={cx(box, row, 'border-accent')}><p>{prompt}</p><Button onClick={act.cancel}>{tr('Cancel')}</Button></div>
      <div id="drop" hidden={calm || !dropping} className="pointer-events-none fixed inset-3.5 z-4 grid place-items-center rounded-[14px] border-2 border-dashed border-accent bg-ink/80 text-center font-display text-3xl/[1.3]">{tr('Drop a JSON file to open the city')}</div>
    </>
  )
}

/** The field for words opens below, between the settings and the card. On foot it is there while marks are drawn or Claude works. */
function Words() {
  const { talk, card, marks, page } = useCity(), { busy, shown } = useStore(talk.state), drawing = usePart(marks.state, s => s.on), mode = usePart(page, s => s.mode), picked = usePart(card.state, s => s.id !== null || s.spot !== null || s.hall !== null), city = mode === 'city'
  return (
    <section id="chat" aria-label={tr('Change the city with words')} data-busy={busy ? '' : undefined} hidden={city ? !shown : mode !== 'walk' || (!drawing && !busy)} onKeyDown={quiet(talk)}
      className={cx('pointer-events-none fixed z-2 grid grid-cols-[minmax(0,1fr)] gap-2 *:pointer-events-auto max-md:inset-x-2.5 max-md:w-auto', picked && city && 'max-md:hidden',
        // The settings and the corner keep their places, the answers take what is between them.
        city ? 'bottom-4 left-103 w-[max(300px,min(560px,calc(100vw-748px)))] max-md:bottom-21' : 'bottom-21 left-1/2 w-[min(620px,calc(100vw-48px))] -translate-x-1/2 max-md:bottom-38 max-md:translate-x-0')}>
      {SITE ? <Elsewhere /> : <Chat talk={talk} />}
    </section>
  )
}

function CityPage() {
  const { page, talk } = useCity(), mode = usePart(page, s => s.mode), asked = usePart(talk.state, s => s.shown), calm = mode === 'photo' || mode === 'table', dialog = useRef<HTMLDialogElement>(null), [at, go] = useSettingsPage()
  return (
    <>
      <Top dialog={dialog} />
      {/* Settings at the left, what is chosen in the city at the right, as on the plan. A phone has room for one thing at a time. */}
      <div id="side" hidden={mode !== 'city'} className="pointer-events-none fixed top-17 bottom-4 left-4 flex w-96 items-start *:pointer-events-auto max-md:inset-x-2.5 max-md:top-auto max-md:bottom-2.5 max-md:w-auto"><Panel at={at} go={go} className={cx('max-h-full', at && asked && 'max-md:hidden')} /></div>
      <div hidden={mode !== 'city'} className="pointer-events-none fixed top-17 right-4 bottom-4 flex w-75 flex-col gap-2 *:pointer-events-auto max-md:inset-x-2.5 max-md:top-auto max-md:bottom-21 max-md:w-auto">
        <CardPanel />
        {mode === 'city' && <Corner className={cx('mt-auto', (at || asked) && 'max-md:hidden')} />}
      </div>
      <Words />
      <Dock />
      <Hints />
      {mode === 'walk' && matchMedia('(pointer: coarse)').matches && <Forward />}
      <Notices calm={calm} />
      <HandTools hidden={calm} />
      <CityDialog ref={dialog} />
    </>
  )
}

/** Puts everything around the city onto the page, at once, so that the code after it finds it there. */
export function mountPage(root: HTMLElement, city: City): void { flushSync(() => createRoot(root).render(<CityContext value={city}><CityPage /></CityContext>)) }
