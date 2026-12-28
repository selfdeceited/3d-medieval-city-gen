import { tr } from '../../core/lang.ts'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Button, cx, Icon, Note } from '../ui/controls.tsx'
import { useStore } from '../ui/store.ts'
import { collection, pictureUrl, type Attachments, type CollectionCard, type FindingCard, type SourceCard } from './sources.ts'

const CLIP = 'M13.500 7.200l-5.700 5.700a3.300 3.300 0 0 1-4.700-4.700l6-6a2.200 2.200 0 0 1 3.100 3.100l-5.900 5.900a1.100 1.100 0 0 1-1.500-1.500l5.200-5.300'
const LIST = 'source-list flex max-h-52.5 flex-wrap gap-2 overflow-auto [scrollbar-width:thin]', SOURCE = 'source relative grid w-29 content-start gap-1 text-xs leading-[1.3] text-muted', LOOK = 'h-19.5 w-29 rounded-md border border-line bg-well'

/** What a source looks like, with its number and title. */
const Look = ({ id, s }: { id: string; s: SourceCard }) => (
  <>
    {s.kind === 'picture' ? <img src={pictureUrl(id, s.n)} alt="" loading="lazy" className={cx(LOOK, 'object-cover')} /> : <span className={cx(LOOK, 'overflow-hidden px-1.75 py-1.25 text-[10px]')}>{s.text}</span>}
    <span className="line-clamp-2 wrap-anywhere">{s.n}. {s.title}</span>
  </>
)

export function AttachButton({ sources }: { sources: Attachments }) {
  const { all, open } = useStore(sources.state), count = all.sources.length || ''
  return (
    <Button id="attach" size="square" title={tr('Sources: pictures, maps, texts, links')} aria-label={tr('Attach sources')} aria-expanded={open} data-count={count} className="relative self-stretch" onClick={() => sources.toggle()}>
      <Icon d={CLIP} size={17} />
      {count && <span className="absolute -top-1.5 -right-1.5 min-w-4.25 rounded-full bg-accent px-1 text-center text-2xs leading-4.25 text-on-accent">{count}</span>}
    </Button>
  )
}

export function AttachBar({ sources }: { sources: Attachments }) {
  const { all, waiting, note, open } = useStore(sources.state), file = useRef<HTMLInputElement>(null), link = useRef<HTMLInputElement>(null)
  const add = () => { if (sources.links(link.current!.value)) link.current!.value = '' }
  return (
    <div className="chat-sources grid gap-2.5 rounded-xl border border-line bg-ink/96 p-3" hidden={!open}>
      <div className={LIST}>
        {all.sources.map(s => (
          <div key={s.n} className={SOURCE} title={s.from ?? s.text ?? s.title}>
            <Look id={all.id!} s={s} />
            <button type="button" aria-label={tr('Remove source {0}', s.n)} onClick={() => void sources.drop(s.n)} className="absolute top-1 right-1 size-5.5 rounded-md border border-line bg-well/88 leading-none text-chalk hover:border-muted">×</button>
          </div>
        ))}
        {waiting > 0 ? <div className="source wait grid h-19.5 w-29 place-content-center text-xs text-muted">{tr('Reading…')}</div>
          : all.sources.length === 0 && <Note>{tr('Attach several sources at once: maps, drawings, descriptions, articles. You can drop them on the page or paste them.')}</Note>}
      </div>
      <div className="source-add flex flex-wrap gap-2">
        <Button onClick={() => file.current!.click()}>{tr('Choose files')}</Button>
        <input ref={link} type="url" placeholder={tr('https:// link to an article or a picture')} aria-label={tr('Link to a source')} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add() } }} className="min-w-40 flex-1 rounded-md border border-line bg-well px-2.5 py-1.5 text-chalk" />
        <Button onClick={add}>{tr('Add link')}</Button>
        <input ref={file} type="file" multiple accept="image/*,.txt,.md" hidden onChange={e => { void sources.files([...e.target.files ?? []]); e.target.value = '' }} />
      </div>
      <Note role="status" hidden={!note}>{note}</Note>
    </div>
  )
}

const SURE = { source: '', guess: tr('a guess'), conflict: tr('sources disagree') }, EDGE: Record<FindingCard['sure'], string> = { source: 'border-accent', guess: 'border-line', conflict: 'border-doubt' }
/** What a town was made from, for the plan page. `news` changes when there may be something new. */
export function Origin({ id, idea, news }: { id: string; idea?: string; news: unknown }) {
  const [all, setAll] = useState<CollectionCard | null>(null)
  useEffect(() => { let here = true; collection(id).then(c => { if (here) setAll(c) }, () => { if (here) setAll(null) }); return () => { here = false } }, [id, news])
  if (!all) return null
  const leaf = (s: SourceCard, inside: ReactNode) => { const to = s.from && /^https?:/.test(s.from) ? s.from : s.kind === 'picture' ? pictureUrl(id, s.n) : null; return to ? <a key={s.n} className={SOURCE} href={to} target="_blank" rel="noreferrer" title={s.title}>{inside}</a> : <div key={s.n} className={SOURCE} title={s.text ?? s.title}>{inside}</div> }
  return (
    <details className="origin w-full border-t border-line pb-4" open>
      <summary className="py-2.5 font-semibold">{tr('Where things come from')}</summary>
      {idea && <p>{tr('In this version:')} {idea}</p>}
      <ul className="mt-2 mb-3 grid gap-2.25">
        {all.findings.map((f, i) => <li key={i} className={cx('border-l-2 pl-2.5 wrap-anywhere', EDGE[f.sure])}><b>{f.topic}. </b>{f.text}<small className="block text-xs text-muted">{f.from.length ? `${SURE[f.sure] || tr('source')}: ${f.from.join(', ')}` : SURE[f.sure]}</small></li>)}
      </ul>
      <div className={LIST}>{all.sources.map(s => leaf(s, <Look id={id} s={s} />))}</div>
    </details>
  )
}
