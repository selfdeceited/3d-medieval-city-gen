import { Fragment, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import type { Marks } from '../marks.ts'
import { Button, cx, Icon } from '../ui/controls.tsx'
import { ICONS } from '../ui/icons.ts'
import { useStore } from '../ui/store.ts'
import { AttachBar, AttachButton } from './Sources.tsx'
import { Talk, type Call, type ChatHost, type Said } from './talk.ts'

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

const STATES = { run: ['', 'выполняется', 'size-2.75 animate-spin rounded-full border-2 border-line border-t-accent motion-reduce:animate-none'], ok: ['✓', 'готово', 'text-accent'], bad: ['✕', 'не вышло', 'text-bad'], cut: ['–', 'остановлено', ''] } as const
/** One command of Claude: a line that opens to what was sent and what came back. */
function CallLine({ call: { name, title, brief, args, ok, result }, live }: { call: Call; live: boolean }) {
  const now = ok === undefined ? (live ? 'run' : 'cut') : ok ? 'ok' : 'bad', [sign, words, look] = STATES[now], what = brief ? `${title}: ${brief}` : title
  const part = (head: string, text: string) => <><b>{head}</b><pre className="max-h-40 overflow-auto rounded-md bg-well px-2 py-1.5 text-xs wrap-anywhere whitespace-pre-wrap [scrollbar-width:thin]">{text}</pre></>
  return (
    <details className="call min-w-0 text-sm text-muted" data-state={now}>
      <summary className="flex items-center gap-1.75 rounded-md hover:text-chalk">
        <Icon d={WRENCH} size={14} /><code className="flex-none rounded-sm bg-raised px-1.5 py-px text-xs text-chalk">{name}</code><span className="what min-w-0 truncate" title={what}>{what}</span><span role="img" aria-label={words} className={cx('state flex-none', look)}>{sign}</span>
      </summary>
      <div className="more mt-1.5 mb-0.5 ml-5.25 grid gap-1">{args && args !== '{}' && part('Запрос', args)}{result && part('Ответ', result)}</div>
    </details>
  )
}
function Line({ s }: { s: Said }) {
  if (s.who === 'call') return <CallLine call={s.call} live={!!s.live} />
  if (s.who === 'picture') return <div className="said claude"><img src={s.src} alt="Картинка от Claude" className="w-[min(100%,560px)] rounded-md" /></div>
  return <div className={cx('said grid gap-1.5 wrap-anywhere', s.who, s.who === 'me' && 'max-w-[85%] justify-self-end rounded-xl bg-raised px-3 py-1.5', s.who === 'fault' && 'text-bad')}><Words text={s.text} /></div>
}

/** What stands behind the strip, for those who have never used it. */
function Help({ talk, above, onTake, onClose }: { talk: Talk; above: boolean; onTake: (text: string) => void; onClose: () => void }) {
  const { help } = useStore(talk.state), grey = 'text-muted', facts = [['Карандаш', 'Рисуйте прямо поверх города. Каждая пометка получает номер, на него можно сослаться: «1 - убери эту лестницу».'], ['Скрепка', 'Картинки, тексты и ссылки, по которым нужно сделать или поправить город.'], ['Отмена', 'Напишите «отмени».']]
  return (
    <section id="chat-help" aria-label="Что такое AI-помощник" hidden={!help} className={cx('chat-help grid max-h-[min(70vh,560px)] gap-2.75 overflow-auto bg-ink px-4 pt-3.5 pb-1.5 [scrollbar-width:thin]', FLOAT, above && 'absolute inset-x-0 bottom-[calc(100%+8px)] shadow-float')}>
      <header className="flex items-center gap-2"><Icon d={ICONS.spark} solid weight={0.6} className="text-accent" /><h3 className="flex-1 font-display text-[19px]/[1.2]">AI-помощник</h3><Button size="small" onClick={onClose}>Закрыть</Button></header>
      <p>Напишите обычными словами, что изменить в городе. Claude сделает это теми же командами, что и кнопки на странице, и ответит, что получилось.</p>
      <div className="examples flex flex-wrap gap-1.5">{talk.host.examples.map(t => <Button key={t} size="pill" onClick={() => onTake(t)}>{t}</Button>)}</div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3.5 gap-y-1.5">{facts.map(([name, text]) => <Fragment key={name}><dt className="font-semibold">{name}</dt><dd className={grey}>{text}</dd></Fragment>)}</dl>
      <details className="border-t border-line">
        <summary className="py-2.5 font-semibold">Как это работает</summary>
        <div className={cx('grid gap-3 pt-0.5 pb-4', grey)}>
          <p>Сообщение уходит в Anthropic через Claude Code на этом компьютере, по вашей подписке. Вместе с ним идут сведения об открытом городе, выбранном месте и ваши пометки.</p>
          <p>Город он меняет через MCP: это набор команд, который даёт само приложение. Каждая команда видна строкой в разговоре. К файлам на диске и другим программам доступа у него здесь нет.</p>
          <p>Нужен установленный Claude Code. Если он ещё не вошёл в учётную запись, запустите claude в терминале и выполните /login.</p>
        </div>
      </details>
    </section>
  )
}

function PencilButton({ marks }: { marks: Marks }) {
  const { on, offered } = useStore(marks.state)
  return <button type="button" hidden={!offered} aria-pressed={on} aria-label="Пометить на экране" title="Нарисовать пометки поверх города. Claude увидит их вместе с картинкой" onClick={() => marks.toggle()} className={cx('pencil flex-none self-stretch rounded-md border px-2.25 py-1.5', on ? 'border-pencil bg-pencil text-white' : 'border-line bg-raised text-chalk hover:border-muted')}><Icon d={PENCIL} size={19} weight={1.4} /></button>
}
function MarksBar({ marks }: { marks: Marks }) {
  const { on, count, sent } = useStore(marks.state)
  return (
    <div className={cx('marks-bar flex flex-wrap items-center gap-x-2 gap-y-1.5 bg-ink/94 py-1.5 pr-2 pl-3.5', FLOAT)} hidden={!on && !count}>
      <span className="min-w-50 flex-1 text-muted">{on ? (count && !sent ? `Пометок: ${count}. Напишите ниже, что с ними сделать` : marks.hint) : `Пометок: ${count}${sent ? ', Claude их видел' : ''}`}</span>
      <Button size="small" onClick={() => marks.dropLast()}>Убрать последнюю</Button><Button size="small" onClick={() => { marks.clear(); marks.toggle(false) }}>Стереть всё</Button>{on && <Button size="small" onClick={() => marks.toggle(false)}>Готово</Button>}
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
        <div className="flex items-center gap-2 border-b border-line py-1.5 pr-2 pl-3.5 text-muted"><span className="flex-1">Claude, по вашей подписке</span><Button size="small" disabled={busy} onClick={() => { talk.renew(); field.current!.focus() }}>Новый разговор</Button><Button size="small" onClick={() => talk.open(false)}>Скрыть</Button></div>
        <div ref={log} aria-live="polite" className="chat-log grid max-h-[min(38vh,340px)] gap-2.5 overflow-auto px-3.5 py-3 [scrollbar-width:thin]">
          {said.map((s, i) => <Line key={i} s={s} />)}
          {thinking && <p className="step text-muted">Думаю…</p>}
        </div>
      </div>
      <MarksBar marks={marks} />
      <AttachBar sources={talk.sources} />
      <form className={cx('chat-line flex items-end gap-2 bg-ink/94 p-2', FLOAT)} onSubmit={e => { e.preventDefault(); if (busy) talk.stop(); else send() }}>
        <Button ref={badge} look="spark" size="square" aria-expanded={help} aria-controls="chat-help" title="AI-помощник: что это и как работает" className="ai flex items-center gap-1.25 self-stretch font-semibold" onClick={() => talk.explain(!help)}><Icon d={ICONS.spark} solid weight={0.6} />AI</Button>
        <PencilButton marks={marks} />
        <AttachButton sources={talk.sources} />
        <textarea ref={field} rows={1} maxLength={4000} placeholder="Что изменить?" aria-label="Что изменить в городе" value={text} onChange={e => setText(e.target.value)}
          onPaste={e => { if (talk.sources.paste(e.clipboardData)) e.preventDefault() }} onFocus={() => { talk.explain(false); talk.open(true) }}
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); if (!busy) send() } }}
          className="max-h-35 min-w-0 flex-1 resize-none rounded-md border border-line bg-well px-2.5 py-1.75 text-chalk [scrollbar-width:thin]" />
        <Button type="submit" look={busy ? 'plain' : 'primary'} size="square" title={busy ? 'Остановить Claude' : 'Отправить'} aria-label={busy ? undefined : 'Отправить'} className="self-stretch">{busy ? 'Стоп' : <Icon d={ICONS.send} size={17} weight={1.8} />}</Button>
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
/** Puts the strip into a page that is not made of components yet. */
export function mountChat(root: HTMLElement, host: ChatHost): Talk {
  const talk = new Talk(host)
  createRoot(root).render(<Chat talk={talk} />)
  root.addEventListener('keydown', quiet(talk))
  talk.state.watch(() => root.toggleAttribute('data-busy', talk.busy))
  return talk
}
