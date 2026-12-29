import { tr } from '../../core/lang.ts'
import { useEffect, useRef, useState } from 'react'
import type { EditorAnswer, EditorAsk } from '../../core/remote.ts'
import { AiButton } from '../chat/AiButton.tsx'
import { Chat, quiet } from '../chat/Chat.tsx'
import { talkIn } from '../chat/talk.ts'
import { SITE } from '../home.ts'
import { link } from '../link.ts'
import { Bar, Gear, Word } from '../ui/Bar.tsx'
import { Button, cx, Icon, Labelled, Note } from '../ui/controls.tsx'
import { ICONS } from '../ui/icons.ts'
import { Elsewhere } from '../ui/Links.tsx'
import { Rail, useKept } from '../ui/Rail.tsx'
import { Shield } from '../ui/Shield.tsx'
import { useStore } from '../ui/store.ts'
import { onScreen, stage, type View } from '../views.ts'
import { openPages, townPages } from './BriefForm.tsx'
import { about, alone, begin, complete, desk, enter, follow, look, marks, origins, others, present, rest, show, there, undo, VARIANTS, type Card } from './desk.ts'
import { Tools } from './Tools.tsx'
import { facts, TownView } from './TownView.tsx'

const host = { about, marks, examples: [tr('Add a second market across the river'), tr('Make the centre denser and the outskirts roomier'), tr('Move the castle onto the hill')] }, talk = talkIn(host)
/** Asks Claude for arms. The answer comes with the plan, as every change of its. */
const invent = (wish: string) => void talk.ask(tr('Make up a coat of arms for this city: choose the field, the division, the charge and the colours by its place, history and name{0}. Give it to the city and say in one sentence why it looks so. Change nothing else.', wish ? tr('. My wish: {0}', wish) : ''))

/** The same bar as on the 3D page. */
function Top() {
  const d = useStore(desk), open = alone(d), plan = d.shown?.plan, to = (mode?: string) => (plan ? { href: there(plan, mode) } : { why: tr('Open one of the cities first') })
  return (
    <Bar name={open ? present().name : tr('City plans')} mode="plan" className="sticky top-0 max-md:static" ways={{ plan: {}, city: to(), walk: to('walk'), photo: to('photo'), table: to('table') }}>
      <Labelled id="new-city" icon="town" disabled={!open && d.sheet === 'new'} title={tr('Variants of a new city to choose from')} className="min-h-9 px-2.5!" onClick={() => enter(null, null, { sheet: 'new' })}><Word>{tr('New city')}</Word></Labelled>
      <AiButton talk={talk} className="h-9" />
      <Gear keys={[tr('Wheel, + and −: zoom. 0: the whole plan'), tr('Drag a mark to move it, click it to change it. Delete removes it'), tr('Ctrl+Z: undo the last edit')]} />
    </Bar>
  )
}

/** The conditions by what they are about, one page at a time, with a strip of icons beside them. */
function Conditions() {
  const d = useStore(desk), town = alone(d), pages = town ? openPages(d.open?.brief ?? d.shown?.plan.settled ?? present().brief, invent) : townPages(d.brief, invent), [at, go] = useKept('plan-form', pages, innerWidth < 720 ? null : 'town')
  return (
    <aside aria-label={tr('Conditions')} className="flex border-line max-md:flex-col max-md:border-b md:sticky md:top-13 md:h-[calc(100vh-52px)] md:self-start md:border-r">
      <div id="plan-rail" className={cx('[scrollbar-width:none] md:overflow-y-auto md:pt-3.5', at && 'border-line md:border-r')}><Rail label={tr('Conditions')} stops={pages} open={at} onOpen={go} /></div>
      <div hidden={!at} className="grid content-start gap-4.5 overflow-y-auto px-4.5 py-5 [scrollbar-width:thin] md:w-68.5">
        <form id="brief" noValidate onSubmit={e => e.preventDefault()}>
          {/* The same words at the left mean another thing once a city is open, so it is told first. */}
          <div id="about-form" className="mb-4 grid gap-0.75 border-b border-line pb-3.5"><b className="font-semibold text-accent">{town ? tr('The open city') : tr('Conditions of new cities')}</b><Note>{town ? (d.open ? tr('What you change here changes this city.') : tr('What you change here changes this city, and it is kept among the drafts.')) : tr('Each change builds all variants anew.')}</Note></div>
          {pages.map(p => <section key={p.id} hidden={at !== p.id} className="fields grid gap-3.75"><h2 className="font-display text-2xl/[1.1]">{p.name}</h2>{p.fields}</section>)}
        </form>
      </div>
    </aside>
  )
}

/** The browser remembers that the steps were read, or that a city was opened without them. */
const READ = 'plan-steps'
function Variant({ card: { name, answer, open } }: { card: Card }) {
  const box = useRef<HTMLButtonElement>(null), plan = answer && !('error' in answer) ? answer : null
  useEffect(() => { if (desk.now.returned === name) { box.current!.focus(); desk.set({ returned: null }) } }, [name])
  return (
    <button ref={box} type="button" aria-label={name} disabled={!!answer && !plan} onClick={() => { localStorage.setItem(READ, 'yes'); open() }} className="variant relative grid content-start gap-0.75 overflow-hidden rounded-lg border border-line bg-raised pb-3 text-left not-disabled:hover:border-muted disabled:opacity-55">
      <span className="picture mb-1.75 block aspect-square overflow-hidden bg-paper" dangerouslySetInnerHTML={{ __html: plan?.small ?? '' }} />
      <span className="name px-3.25 font-display text-lg/[1.2]">{name}</span>
      <span className="px-3.25 text-muted">{answer && 'error' in answer ? answer.error : plan ? facts(plan) : tr('Building…')}{plan?.issues[0] && <span className="issue block text-bad">{plan.issues[0].text}</span>}</span>
      {plan && <Shield arms={plan.arms} height={40} className="absolute right-3 bottom-3" />}
    </button>
  )
}
const STEPS = [[tr('Set the conditions'), tr('Size, land, walls and more, in the sections of this page. You can leave them as they are.')], [tr('Choose a variant'), tr('Each is a city of its own. “Other variants” shows more of them.')], [tr('Change it or go into 3D'), tr('Drag what stands on the plan, add streets and buildings, then press “City” at the top.')]] as const
/** The way from nothing to a city, until it has been gone once. */
function Steps() {
  const [read, setRead] = useState(localStorage.getItem(READ) !== null)
  return !read && (
    <section id="steps" aria-label={tr('How to make a city')} className="relative mb-4 rounded-lg border border-line bg-raised py-3.5 pr-11 pl-4">
      <ol className="grid grid-cols-3 gap-x-5 gap-y-3 max-lg:grid-cols-1">{STEPS.map(([name, more], i) => <li key={name} className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-2.5"><span aria-hidden="true" className="grid size-6 place-content-center rounded-full bg-accent text-sm font-semibold text-on-accent">{i + 1}</span><span><b className="font-semibold">{name}</b><Note className="max-md:hidden">{more}</Note></span></li>)}</ol>
      <button type="button" id="steps-read" aria-label={tr('Hide the steps')} title={tr('Hide the steps')} onClick={() => { localStorage.setItem(READ, 'yes'); setRead(true) }} className="absolute top-2 right-2 grid size-8 place-content-center rounded-md text-muted hover:text-chalk"><Icon d={ICONS.cross} size={14} /></button>
    </section>
  )
}

/** New towns and drafts lie on sheets of their own. */
function Sheet() {
  const d = useStore(desk), away = alone(d), chip = (id: typeof d.sheet, text: string) => <Button look="chip" size="tab" data-sheet={id} aria-pressed={d.sheet === id} onClick={() => enter(null, null, { sheet: id })}>{text}</Button>
  return (
    <>
      <div id="sheets" role="group" aria-label={tr('What the sheet shows')} hidden={away} className="mb-4 flex flex-wrap gap-1.25">{chip('new', tr('New cities'))}{chip('drafts', d.drafts.length ? tr('Drafts, {0}', d.drafts.length) : tr('Drafts'))}</div>
      {!away && d.sheet === 'new' && <Steps />}
      <section id="sheet" aria-label={tr('Plan variants')} hidden={away} className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,330px),1fr))] gap-4.5">
        {d.cards.map((c, i) => <Variant key={`${i} ${c.name}`} card={c} />)}
        {d.sheet === 'drafts' && !d.drafts.length && <Note>{tr('No drafts yet. Open any new city and change it or give it a name: it will show up here.')}</Note>}
      </section>
    </>
  )
}

function PlanPage() {
  const d = useStore(desk), { busy, shown } = useStore(talk.state), bottom = useRef<HTMLDivElement>(null), keys = quiet(talk)
  // The plan gives way to the answers, so that they never hide what has just changed.
  useEffect(() => { const size = new ResizeObserver(([e]) => document.body.style.setProperty('--chat', `${Math.ceil(e!.contentRect.height)}px`)); size.observe(bottom.current!); return () => size.disconnect() }, [])
  useEffect(() => { if (complete(d.ready)) document.body.dataset.ready = 'yes' }, [d.ready])
  return (
    <><Top />
    <div className="grid min-h-[calc(100vh-52px)] grid-cols-[auto_minmax(0,1fr)] max-md:block">
      <Conditions />
      <main className="flex min-h-[calc(100vh-52px)] min-w-0 flex-col px-5.5 pt-5.5 max-md:px-4 max-md:pt-4">
        <Sheet />
        <TownView />
        <p id="fault" role="alert" className="text-bad not-empty:mt-3.5">{d.fault}</p>
        {/* One strip under the plan: what to add, what to ask for, and other towns. */}
        <div ref={bottom} className="bottom sticky bottom-0 z-2 mt-auto flex flex-wrap items-end gap-2.5 bg-linear-to-b from-transparent to-ink to-[12px] py-3.5">
          {d.shown && <div id="tools" className="max-md:w-full"><Tools editor={d.shown.editor} /></div>}
          <section id="chat" hidden={!shown} aria-label={tr('Change the city with words')} data-busy={busy ? '' : undefined} onKeyDown={keys} className="relative grid max-w-190 min-w-0 flex-[1_1_min(320px,100%)] grid-cols-[minmax(0,1fr)] gap-2">{SITE ? <Elsewhere /> : <Chat talk={talk} above />}</section>
          <div className="ml-auto flex gap-2.5">
            <Button id="more" look="primary" size="big" hidden={alone(d) || d.sheet === 'drafts'} title={tr('Other cities for the same conditions, {0} at once', VARIANTS)} onClick={others} className="flex items-center gap-2.25"><Icon d={ICONS.dice} size={21} weight={1.5} />{tr('Other variants')}</Button>
          </div>
        </div>
      </main>
    </div></>
  )
}

document.addEventListener('keydown', e => { if (onScreen('plan') && (e.ctrlKey || e.metaKey) && !e.shiftKey && e.code === 'KeyZ' && desk.now.open && !(e.target instanceof HTMLInputElement && e.target.type === 'text')) { e.preventDefault(); undo() } })
addEventListener('scroll', () => marks.draw(), { passive: true })
addEventListener('resize', () => marks.draw())
window.addEventListener('dragover', e => { if (onScreen('plan') && e.dataTransfer?.types.includes('Files')) e.preventDefault() })
window.addEventListener('drop', e => { if (!onScreen('plan') || !e.dataTransfer?.files.length) return; e.preventDefault(); if (!SITE) talk.attach([...e.dataTransfer.files]) })
const server = link('plan', {
  sources: ({ id }: { id: string }) => { const { open } = desk.now; if (open?.town && origins.get(open.town)?.sources === id) void show() },
  ask: ({ id, ask: a }: { id: number; ask: EditorAsk }) => { void (a.do === 'look' ? look() : Promise.resolve({ error: 'That is done by the 3D page, but a plan is open.' })).catch((e: Error): EditorAnswer => ({ error: e.message })).then(answer => server.say({ id, answer })) },
  town: ({ id }: { id: string }) => { if (desk.now.open?.town === id) void follow(id).then(show) },
})

/** How far the page was scrolled when it was left. */
let down = 0
export const view: View = {
  enter(url) {
    talk.host = host
    document.title = tr('City plans')
    stage(<PlanPage />)
    scrollTo(0, down)
    server.listen(true)
    void begin(url)
  },
  leave() {
    down = scrollY
    rest()
    server.listen(false)
    document.body.dataset.ready = ''
  },
}
