import { tr } from '../../core/lang.ts'
import { Fragment, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import type { Marks } from '../marks.ts'
import { Button, cx, Icon } from '../ui/controls.tsx'
import { ICONS } from '../ui/icons.ts'
import { useStore } from '../ui/store.ts'
import { AttachBar, AttachButton } from './Sources.tsx'
import type { Call, Said, Talk } from './talk.ts'

const PENCIL = 'M2.5 13.5l.8-3.300L11 2.500l2.500 2.500-7.700 7.700zM9.500 4l2.500 2.500', WRENCH = 'M13.600 4.300l-2.200 2.200-1.900-.400-.400-1.900 2.200-2.200a3.700 3.700 0 0 0-4.800 4.700L2.200 11a1.700 1.700 0 0 0 2.600 2.600l4.200-4.400a3.700 3.700 0 0 0 4.600-4.900z'
const FLOAT = 'rounded-xl border border-line'

/** `**bold**` and links. Everything becomes text and never markup; a link leads only to pages of this app. */
function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|\[[^\]]+\]\([^)\s]+\)|https?:\/\/[^\s)»]+)/).filter(Boolean).map((part, i) => {
    const bold = /^\*\*(.+)\*\*$/.exec(part), link = /^\[(.+)\]\((.+)\)$/.exec(part) ?? (/^https?:/.test(part) ? [part, part, part] : null)
    if (bold) return <b key={i}>{bold[1]}</b>
    if (!link) return part
    let to: URL | null = null
    try { to = new URL(link[2]!, location.origin) } catch { /* not an address */ }
    return to?.origin === location.origin ? <a key={i} href={to.href} className="text-accent underline">{link[1]}</a> : link[1]
  })
}
const Words = ({ text }: { text: string }) => text.split(/\n{2,}/).filter(t => t.trim()).map((t, i) => {
  const lines = t.trim().split('\n')
  if (lines.every(l => /^\s*[-*] /.test(l))) return <ul key={i} className="list-disc pl-5">{lines.map((l, k) => <li key={k}>{inline(l.replace(/^\s*[-*] /, ''))}</li>)}</ul>
  return <p key={i}>{lines.map((l, k) => <Fragment key={k}>{k > 0 && <br />}{inline(l)}</Fragment>)}</p>
})

const STATES = { run: ['', tr('running'), 'size-2.75 animate-spin rounded-full border-2 border-line border-t-accent motion-reduce:animate-none'], ok: ['✓', tr('done'), 'text-accent'], bad: ['✕', tr('failed'), 'text-bad'], cut: ['–', tr('stopped'), ''] } as const
/** One command of Claude: a line that opens to what was sent and what came back. */
function CallLine({ call: { name, title, brief, args, ok, result }, live }: { call: Call; live: boolean }) {
  const now = ok === undefined ? (live ? 'run' : 'cut') : ok ? 'ok' : 'bad', [sign, words, look] = STATES[now], what = brief ? `${title}: ${brief}` : title
  const part = (head: string, text: string) => <><b>{head}</b><pre className="max-h-40 overflow-auto rounded-md bg-well px-2 py-1.5 text-xs wrap-anywhere whitespace-pre-wrap [scrollbar-width:thin]">{text}</pre></>
  return (
    <details className="call min-w-0 text-sm text-muted" data-state={now}>
      <summary className="flex items-center gap-1.75 rounded-md hover:text-chalk">
        <Icon d={WRENCH} size={14} /><code className="flex-none rounded-sm bg-raised px-1.5 py-px text-xs text-chalk">{name}</code><span className="what min-w-0 truncate" title={what}>{what}</span><span role="img" aria-label={words} className={cx('state flex-none', look)}>{sign}</span>
      </summary>
      <div className="more mt-1.5 mb-0.5 ml-5.25 grid gap-1">{args && args !== '{}' && part(tr('Request'), args)}{result && part(tr('Answer'), result)}</div>
    </details>
  )
}
function Line({ s }: { s: Said }) {
  if (s.who === 'call') return <CallLine call={s.call} live={!!s.live} />
  if (s.who === 'picture') return <div className="said claude"><img src={s.src} alt={tr('Picture from Claude')} className="w-[min(100%,560px)] rounded-md" /></div>
  return <div className={cx('said grid gap-1.5 wrap-anywhere', s.who, s.who === 'me' && 'max-w-[85%] justify-self-end rounded-xl bg-raised px-3 py-1.5', s.who === 'fault' && 'text-bad')}><Words text={s.text} /></div>
}

/** What stands behind the strip, for those who have never used it. */
function Help({ talk, above, onTake, onClose }: { talk: Talk; above: boolean; onTake: (text: string) => void; onClose: () => void }) {
  const { help } = useStore(talk.state), grey = 'text-muted', facts = [[tr('Pencil'), tr('Draw right over the city. Every mark gets a number you can refer to: “1 - remove these stairs”.')], [tr('Paperclip'), tr('Pictures, texts and links that the city should be made or changed from.')], [tr('Undo'), tr('Write “undo”.')]]
  return (
    <section id="chat-help" aria-label={tr('What the AI assistant is')} hidden={!help} className={cx('chat-help grid max-h-[min(70vh,560px)] gap-2.75 overflow-auto bg-ink px-4 pt-3.5 pb-1.5 [scrollbar-width:thin]', FLOAT, above && 'absolute inset-x-0 bottom-[calc(100%+8px)] shadow-float')}>
      <header className="flex items-center gap-2"><Icon d={ICONS.spark} solid weight={0.6} className="text-accent" /><h3 className="flex-1 font-display text-[19px]/[1.2]">{tr('AI assistant')}</h3><Button size="small" onClick={onClose}>{tr('Close')}</Button></header>
      <p>{tr('Say in plain words what to change in the city. Claude does it with the same commands as the buttons on this page and tells you what came out.')}</p>
      <div className="examples flex flex-wrap gap-1.5">{talk.host.examples.map(t => <Button key={t} size="pill" onClick={() => onTake(t)}>{t}</Button>)}</div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3.5 gap-y-1.5">{facts.map(([name, text]) => <Fragment key={name}><dt className="font-semibold">{name}</dt><dd className={grey}>{text}</dd></Fragment>)}</dl>
      <details className="border-t border-line">
        <summary className="py-2.5 font-semibold">{tr('How it works')}</summary>
        <div className={cx('grid gap-3 pt-0.5 pb-4', grey)}>
          <p>{tr('The message goes to Anthropic through Claude Code on this computer, on your own subscription. It carries details of the open city, the selected place and your marks.')}</p>
          <p>{tr('Claude changes the city through MCP, a set of commands that this app offers. Every command shows as a line in the conversation. It has no access to your files or other programs here.')}</p>
          <p>{tr('Claude Code has to be installed. If it is not signed in yet, run claude in a terminal and type /login.')}</p>
        </div>
      </details>
    </section>
  )
}

function PencilButton({ marks }: { marks: Marks }) {
  const { on, offered } = useStore(marks.state)
  return <button type="button" hidden={!offered} aria-pressed={on} aria-label={tr('Mark on screen')} title={tr('Draw marks over the city. Claude sees them together with the picture')} onClick={() => marks.toggle()} className={cx('pencil flex-none self-stretch rounded-md border px-2.25 py-1.5', on ? 'border-pencil bg-pencil text-white' : 'border-line bg-raised text-chalk hover:border-muted')}><Icon d={PENCIL} size={19} weight={1.4} /></button>
}
function MarksBar({ marks }: { marks: Marks }) {
  const { on, count, sent } = useStore(marks.state)
  return (
    <div className={cx('marks-bar flex flex-wrap items-center gap-x-2 gap-y-1.5 bg-ink/94 py-1.5 pr-2 pl-3.5', FLOAT)} hidden={!on && !count}>
      <span className="min-w-50 flex-1 text-muted">{on ? (count && !sent ? tr('Marks: {0}. Write below what to do with them', count) : marks.hint) : tr('Marks: {0}{1}', count, sent ? tr(', seen by Claude') : '')}</span>
      <Button size="small" onClick={() => marks.dropLast()}>{tr('Remove last')}</Button><Button size="small" onClick={() => { marks.clear(); marks.toggle(false) }}>{tr('Clear all')}</Button>{on && <Button size="small" onClick={() => marks.toggle(false)}>{tr('Done')}</Button>}
    </div>
  )
}

/** The field where the user writes what to change, with the answers above it. `above` lets the explanation float over the page. */
export function Chat({ talk, above = false }: { talk: Talk; above?: boolean }) {
  const { said, busy, open, help } = useStore(talk.state), { marks } = talk.host, [text, setText] = useState(''), field = useRef<HTMLTextAreaElement>(null), log = useRef<HTMLDivElement>(null), badge = useRef<HTMLButtonElement>(null)
  useLayoutEffect(() => { const f = field.current!; f.style.height = 'auto'; f.style.height = `${Math.min(f.scrollHeight + 2, 140)}px` }, [text])
  useEffect(() => { if (open) log.current!.scrollTop = log.current!.scrollHeight }, [open, said, busy])
  const send = () => { const t = text.trim(); if (!t) { field.current!.focus(); return } setText(''); void talk.ask(t) }
  const thinking = busy && !said.some(s => s.who === 'call' && s.live && s.call.ok === undefined)
  return (
    <>
      <Help talk={talk} above={above} onTake={t => { talk.explain(false); setText(t); field.current!.focus() }} onClose={() => { talk.explain(false); badge.current!.focus() }} />
      <div className={cx('chat-box overflow-hidden bg-ink/96', FLOAT)} hidden={!open || !said.length}>
        <div className="flex items-center gap-2 border-b border-line py-1.5 pr-2 pl-3.5 text-muted"><span className="flex-1">{tr('Claude, on your subscription')}</span><Button size="small" disabled={busy} onClick={() => { talk.renew(); field.current!.focus() }}>{tr('New conversation')}</Button><Button size="small" onClick={() => talk.open(false)}>{tr('Hide')}</Button></div>
        <div ref={log} aria-live="polite" className="chat-log grid max-h-[min(38vh,340px)] gap-2.5 overflow-auto px-3.5 py-3 [scrollbar-width:thin]">
          {said.map((s, i) => <Line key={i} s={s} />)}
          {thinking && <p className="step text-muted">{tr('Thinking…')}</p>}
        </div>
      </div>
      <MarksBar marks={marks} />
      <AttachBar sources={talk.sources} />
      <form className={cx('chat-line flex items-end gap-2 bg-ink/94 p-2', FLOAT)} onSubmit={e => { e.preventDefault(); if (busy) talk.stop(); else send() }}>
        <Button ref={badge} look="spark" size="square" aria-expanded={help} aria-controls="chat-help" title={tr('AI assistant: what it is and how it works')} className="ai flex items-center gap-1.25 self-stretch font-semibold" onClick={() => talk.explain(!help)}><Icon d={ICONS.spark} solid weight={0.6} />AI</Button>
        <PencilButton marks={marks} />
        <AttachButton sources={talk.sources} />
        <textarea ref={field} rows={1} maxLength={4000} placeholder={tr('What to change?')} aria-label={tr('What to change in the city')} value={text} onChange={e => setText(e.target.value)}
          onPaste={e => { if (talk.sources.paste(e.clipboardData)) e.preventDefault() }} onFocus={() => { talk.explain(false); talk.open(true) }}
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); if (!busy) send() } }}
          className="max-h-35 min-w-0 flex-1 resize-none rounded-md border border-line bg-well px-2.5 py-1.75 text-chalk [scrollbar-width:thin]" />
        <Button type="submit" look={busy ? 'plain' : 'primary'} size="square" title={busy ? tr('Stop Claude') : tr('Send')} aria-label={busy ? undefined : tr('Send')} className="self-stretch">{busy ? tr('Stop') : <Icon d={ICONS.send} size={17} weight={1.8} />}</Button>
      </form>
    </>
  )
}

/** Letters typed in the strip are not commands of the page, and Esc folds what is open. */
export function quiet(talk: Talk): (e: { key: string; stopPropagation: () => void }) => void {
  return e => {
    e.stopPropagation()
    if (e.key !== 'Escape') return
    if (talk.state.now.help) { talk.explain(false); document.querySelector<HTMLElement>('#chat .ai')?.focus() } else { talk.open(false); (document.activeElement as HTMLElement | null)?.blur() }
  }
}
