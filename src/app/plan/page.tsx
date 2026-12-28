import { useEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import type { EditorAnswer, EditorAsk } from '../../core/remote.ts'
import { Chat, quiet } from '../chat/Chat.tsx'
import { Talk } from '../chat/talk.ts'
import { link } from '../link.ts'
import { Button, cx, Icon, Note } from '../ui/controls.tsx'
import { ICONS } from '../ui/icons.ts'
import { Rail, useKept } from '../ui/Rail.tsx'
import { Shield } from '../ui/Shield.tsx'
import { useStore } from '../ui/store.ts'
import { draftPages, townPages } from './BriefForm.tsx'
import { about, alone, begin, complete, desk, enter, follow, look, marks, origins, others, show, undo, VARIANTS, type Card } from './desk.ts'
import { Tools } from './Tools.tsx'
import { facts, TownView } from './TownView.tsx'
import '../ui/theme.css'

const talk = new Talk({ about, marks, examples: ['Добавь второй рынок за рекой', 'Сделай центр плотнее, а окраину просторнее', 'Перенеси замок на холм'] })
/** Asks Claude for arms. The answer comes with the plan, as every change of its. */
const invent = (wish: string) => void talk.ask(`Придумай герб для этого города: выбери поле, деление, фигуру и цвета по его месту, истории и названию${wish ? `. Пожелание: ${wish}` : ''}. Поставь его городу и одной фразой скажи, почему он такой. Больше ничего не меняй.`)

/** The conditions by what they are about, one page at a time, with a strip of icons beside them. */
function Conditions() {
  const { brief, open } = useStore(desk), pages = open ? draftPages(open, invent) : townPages(brief, invent), [at, go] = useKept('plan-form', pages, 'town')
  return (
    <aside aria-label="Условия" className="flex border-line max-md:flex-col max-md:border-b md:sticky md:top-0 md:h-screen md:self-start md:border-r">
      <div id="plan-rail" className={cx('[scrollbar-width:none] md:overflow-y-auto md:pt-3.5', at && 'border-line md:border-r')}><Rail label="Условия" stops={pages} open={at} onOpen={go} /></div>
      <div hidden={!at} className="grid content-start gap-4.5 overflow-y-auto px-4.5 py-5 [scrollbar-width:thin] md:w-68.5">
        <h1 className="font-display text-3xl/[1.1]">Планы городов</h1>
        <form id="brief" noValidate onSubmit={e => e.preventDefault()}>
          {pages.map(p => <section key={p.id} hidden={at !== p.id} className="fields grid gap-3.75"><h2 className="font-display text-2xl/[1.1]">{p.name}</h2>{p.fields}</section>)}
        </form>
      </div>
    </aside>
  )
}

function Variant({ card: { name, answer, open } }: { card: Card }) {
  const box = useRef<HTMLButtonElement>(null), plan = answer && !('error' in answer) ? answer : null
  useEffect(() => { if (desk.now.returned === name) { box.current!.focus(); desk.set({ returned: null }) } }, [name])
  return (
    <button ref={box} type="button" aria-label={name} disabled={!!answer && !plan} onClick={open} className="variant relative grid content-start gap-0.75 overflow-hidden rounded-lg border border-line bg-raised pb-3 text-left not-disabled:hover:border-muted disabled:opacity-55">
      <span className="picture mb-1.75 block aspect-square overflow-hidden bg-paper" dangerouslySetInnerHTML={{ __html: plan?.small ?? '' }} />
      <span className="name px-3.25 font-display text-lg/[1.2]">{name}</span>
      <span className="px-3.25 text-muted">{answer && 'error' in answer ? answer.error : plan ? facts(plan) : 'Строится…'}{plan?.issues[0] && <span className="issue block text-bad">{plan.issues[0].text}</span>}</span>
      {plan && <Shield arms={plan.arms} height={40} className="absolute right-3 bottom-3" />}
    </button>
  )
}
/** New towns and drafts lie on sheets of their own. */
function Sheet() {
  const d = useStore(desk), away = alone(d), chip = (id: typeof d.sheet, text: string) => <Button look="chip" size="tab" data-sheet={id} aria-pressed={d.sheet === id} onClick={() => enter(null, null, { sheet: id })}>{text}</Button>
  return (
    <>
      <div id="sheets" role="group" aria-label="Что на листе" hidden={away} className="mb-4 flex flex-wrap gap-1.25">{chip('new', 'Новые города')}{chip('drafts', d.drafts.length ? `Черновики, ${d.drafts.length}` : 'Черновики')}</div>
      <section id="sheet" aria-label="Варианты плана" hidden={away} className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,330px),1fr))] gap-4.5">
        {d.cards.map((c, i) => <Variant key={`${i} ${c.name}`} card={c} />)}
        {d.sheet === 'drafts' && !d.drafts.length && <Note>Черновиков пока нет. Откройте любой новый город и поправьте его или дайте ему название: он попадёт сюда.</Note>}
      </section>
    </>
  )
}

function PlanPage() {
  const d = useStore(desk), { busy } = useStore(talk.state), bottom = useRef<HTMLDivElement>(null), keys = quiet(talk)
  // The plan gives way to the answers, so that they never hide what has just changed.
  useEffect(() => { const size = new ResizeObserver(([e]) => document.body.style.setProperty('--chat', `${Math.ceil(e!.contentRect.height)}px`)); size.observe(bottom.current!); return () => size.disconnect() }, [])
  useEffect(() => { if (complete(d.ready)) document.body.dataset.ready = 'yes' }, [d.ready])
  return (
    <div className="grid min-h-screen grid-cols-[auto_minmax(0,1fr)] max-md:block">
      <Conditions />
      <main className="flex min-h-screen min-w-0 flex-col px-5.5 pt-5.5 max-md:px-4 max-md:pt-4">
        <Sheet />
        <TownView />
        <p id="fault" role="alert" className="text-bad not-empty:mt-3.5">{d.fault}</p>
        {/* One strip under the plan: what to add, what to ask for, and other towns. */}
        <div ref={bottom} className="bottom sticky bottom-0 z-2 mt-auto flex flex-wrap items-end gap-2.5 bg-linear-to-b from-transparent to-ink to-[12px] py-3.5">
          {d.shown && <div id="tools" className="max-md:w-full"><Tools editor={d.shown.editor} /></div>}
          <section id="chat" aria-label="Изменить город словами" data-busy={busy ? '' : undefined} onKeyDown={keys} className="relative grid max-w-190 min-w-0 flex-[1_1_min(320px,100%)] grid-cols-[minmax(0,1fr)] gap-2"><Chat talk={talk} above /></section>
          <Button id="more" look="primary" size="big" hidden={alone(d) || d.sheet === 'drafts'} title={`Другие города по тем же условиям, сразу ${VARIANTS}`} onClick={others} className="ml-auto flex items-center gap-2.25"><Icon d={ICONS.dice} size={21} weight={1.5} />Другие варианты</Button>
        </div>
      </main>
    </div>
  )
}

createRoot(document.querySelector('#page')!).render(<PlanPage />)

document.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.code === 'KeyZ' && desk.now.open && !(e.target instanceof HTMLInputElement && e.target.type === 'text')) { e.preventDefault(); undo() } })
addEventListener('scroll', () => marks.draw(), { passive: true })
addEventListener('resize', () => marks.draw())
window.addEventListener('dragover', e => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault() })
window.addEventListener('drop', e => { if (!e.dataTransfer?.files.length) return; e.preventDefault(); talk.attach([...e.dataTransfer.files]) })
const say = link('plan', {
  sources: ({ id }: { id: string }) => { const { open } = desk.now; if (open?.town && origins.get(open.town)?.sources === id) void show() },
  ask: ({ id, ask: a }: { id: number; ask: EditorAsk }) => { void (a.do === 'look' ? look() : Promise.resolve({ error: 'Это делает страница 3D, а открыт план.' })).catch((e: Error): EditorAnswer => ({ error: e.message })).then(answer => say({ id, answer })) },
  town: ({ id }: { id: string }) => { if (desk.now.open?.town === id) void follow(id).then(show) },
})
await begin()
