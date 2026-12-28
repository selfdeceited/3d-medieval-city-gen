import { tr } from '../../core/lang.ts'
import { useEffect, useRef, useState, type RefObject } from 'react'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { Chat, quiet } from '../chat/Chat.tsx'
import { SITE } from '../home.ts'
import { Button, ButtonLink, cx } from '../ui/controls.tsx'
import { Elsewhere } from '../ui/Links.tsx'
import { Tongue } from '../ui/Tongue.tsx'
import { usePart, useStore } from '../ui/store.ts'
import { CardPanel } from './CardPanel.tsx'
import { CityDialog } from './CityDialog.tsx'
import { Dock } from './Dock.tsx'
import { HandTools } from './HandTools.tsx'
import { CityContext, useCity, type City } from './host.ts'
import { Panel } from './Panel.tsx'

function Title({ hidden, dialog }: { hidden: boolean; dialog: RefObject<HTMLDialogElement | null> }) {
  const { page, act } = useCity(), { name, facts, plan, open, exporting } = useStore(page), night = usePart(page, s => s.hour < 6.4 || s.hour > 17.8)
  return (
    <header hidden={hidden} className={cx('title fixed top-5 left-6 grid max-w-[min(46vw,560px)] justify-items-start gap-1.5 max-md:top-3 max-md:left-3.5 max-md:max-w-[calc(100vw-28px)]', night ? 'text-chalk [text-shadow:0_1px_10px_rgb(0_0_0/0.7)]' : 'text-[#1c2526] [text-shadow:0_0_12px_rgb(255_255_255/0.58)]')}>
      <h1 id="city-name" className="font-display text-[clamp(26px,3.2vw,44px)]/[1.05] wrap-anywhere">{name}</h1>
      <p id="city-facts">{facts}</p>
      <div className="mt-1 flex flex-wrap gap-2 [text-shadow:none]">
        <Button id="open-city" look="primary" onClick={() => dialog.current!.showModal()}>{tr('Another city')}</Button>
        {plan && <ButtonLink id="to-plan" href={plan} title={tr('Name, streets, walls, castle and districts of this city')}>{tr('City plan')}</ButtonLink>}
        <Button id="save" disabled={!open} title={tr('Map, settings and edits in one file')} onClick={act.save}>{tr('Save')}</Button>
        <Button id="export" disabled={!open || exporting} title={tr('A model of the whole city in GLB format: for Blender, game engines and other programs')} onClick={act.saveModel}>{exporting ? tr('Packing the model…') : tr('Download 3D model')}</Button>
        <Tongue />
      </div>
    </header>
  )
}

/** How to move about. The words go away once they have served. */
function Hints({ high }: { high: boolean }) {
  const { page, marks } = useCity(), mode = usePart(page, s => s.mode), moved = usePart(page, s => s.moved), drawing = usePart(marks.state, s => s.on || s.count > 0), [read, setRead] = useState(false), street = mode === 'walk'
  useEffect(() => { setRead(false); if (!street) return; const t = setTimeout(() => setRead(true), 9000); return () => clearTimeout(t) }, [street])
  const look = (gone: boolean) => cx('pointer-events-none fixed left-6 rounded-md bg-ink/80 px-2.5 py-1 transition-opacity duration-600 max-md:hidden motion-reduce:transition-none', high ? 'bottom-37' : 'bottom-21', gone && 'opacity-0')
  return (
    <>
      <p id="hint" hidden={mode !== 'city' || drawing} className={look(moved)}>{tr('Left button moves, right button turns, wheel zooms. Click a building or an object to open its settings')}</p>
      <p id="walk-hint" hidden={!street} className={look(read)}>{tr('WASD or arrows: walk, Shift: run, mouse: look, C: compass, P: photo mode. Esc frees the mouse, Esc again: exit')}</p>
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
  const { page, act } = useCity(), { busy, warning, told, prompt, dropping } = useStore(page), box = 'fixed left-1/2 -translate-x-1/2 rounded-lg border bg-ink px-4 py-2.25', row = 'top-5 z-3 flex max-w-[min(560px,90vw)] items-center gap-3.5'
  return (
    <>
      <div id="busy" role="status" hidden={calm || !busy} className={cx(box, 'top-5 border-line')}>{tr('Building the city…')}</div>
      <p id="told" role="status" hidden={calm || !told} className={cx(box, 'bottom-37.5 z-3 max-w-[min(560px,90vw)] border-line')}>{told}</p>
      <div id="notice" role="alert" hidden={!warning} className={cx(box, row, 'border-bad')}><p>{warning}</p><Button onClick={() => page.set({ warning: '' })}>{tr('Close')}</Button></div>
      <div id="placing" role="status" hidden={calm || !prompt} className={cx(box, row, 'border-accent')}><p>{prompt}</p><Button onClick={act.cancel}>{tr('Cancel')}</Button></div>
      <div id="drop" hidden={calm || !dropping} className="pointer-events-none fixed inset-3.5 z-4 grid place-items-center rounded-[14px] border-2 border-dashed border-accent bg-ink/80 text-center font-display text-3xl/[1.3]">{tr('Drop a JSON file to open the city')}</div>
    </>
  )
}

/** The field for words stands beside the lower strip while there is room for both, and above it otherwise. */
function Words({ hidden, above }: { hidden: boolean; above: boolean }) {
  const { talk, card, marks, page } = useCity(), { busy } = useStore(talk.state), drawing = usePart(marks.state, s => s.on), street = usePart(page, s => s.mode === 'walk'), picked = usePart(card.state, s => s.spot !== null || s.hall !== null)
  return (
    <section id="chat" aria-label={tr('Change the city with words')} data-busy={busy ? '' : undefined} hidden={hidden || (street && !drawing && !busy)} onKeyDown={quiet(talk)}
      className={cx(SITE && 'max-md:hidden', 'pointer-events-none fixed z-2 grid grid-cols-[minmax(0,1fr)] gap-2 *:pointer-events-auto max-md:inset-x-2.5 max-md:bottom-38 max-md:w-auto', picked && !street && 'max-md:hidden',
        above ? 'bottom-21 left-6 w-[min(758px,calc(100vw-440px))]' : 'right-4 bottom-5 left-[calc(var(--dock)+36px)] max-w-190',
        // The answers open beside the settings, not over them. The card of a house keeps its place, they move aside.
        above ? picked && !street && 'md:[&>:is(.chat-box,.chat-help)]:ml-78' : 'md:[&>:not(.chat-line,#elsewhere)]:mr-[calc(var(--panel)+12px)] md:[&>:not(.chat-line,#elsewhere)]:w-[min(560px,calc(100vw-var(--panel)-60px))] md:[&>:not(.chat-line,#elsewhere)]:justify-self-end')}>
      {SITE ? <Elsewhere /> : <Chat talk={talk} />}
    </section>
  )
}

function CityPage() {
  const mode = usePart(useCity().page, s => s.mode), calm = mode === 'photo' || mode === 'table', dialog = useRef<HTMLDialogElement>(null), root = useRef<HTMLDivElement>(null), [above, setAbove] = useState(false)
  useEffect(() => {
    const [dock, panel] = ['#dock', '#panel'].map(s => root.current!.querySelector<HTMLElement>(s)!) as [HTMLElement, HTMLElement]
    const arrange = () => {
      root.current!.style.setProperty('--dock', `${dock.offsetWidth}px`)
      root.current!.style.setProperty('--panel', `${panel.offsetWidth}px`)
      setAbove(innerWidth - dock.offsetWidth - 52 < 370)
    }
    const size = new ResizeObserver(arrange)
    size.observe(dock)
    size.observe(panel)
    addEventListener('resize', arrange)
    return () => { size.disconnect(); removeEventListener('resize', arrange) }
  }, [])
  return (
    <div ref={root}>
      <Title hidden={mode !== 'city'} dialog={dialog} />
      <CardPanel hidden={mode !== 'city'} />
      <Panel low={!above} />
      <Words hidden={calm} above={above} />
      <Dock />
      <Hints high={above} />
      {mode === 'walk' && matchMedia('(pointer: coarse)').matches && <Forward />}
      <Notices calm={calm} />
      <HandTools hidden={calm} />
      <CityDialog ref={dialog} />
    </div>
  )
}

/** Puts everything around the city onto the page, at once, so that the code after it finds it there. */
export function mountPage(root: HTMLElement, city: City): void { flushSync(() => createRoot(root).render(<CityContext value={city}><CityPage /></CityContext>)) }
