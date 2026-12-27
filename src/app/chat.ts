import type { ChatEvent, ChatMessage } from '../core/remote.ts'
import { el } from './form.ts'
import { TAB, uuid } from './link.ts'

interface Said { who: 'me' | 'claude' | 'fault'; text: string }
interface Kept { chat: string; said: Said[] }
const STORE = 'claude-chat', KEEP = 40

export interface ChatHost {
  /** What is open and selected, in words for Claude. */
  about: () => string | Promise<string>
  placeholder: string
  /** Marks over the page: their buttons, how many Claude has not seen yet, and what to do when it has. */
  pencil?: { button: HTMLElement; bar: HTMLElement; fresh: () => number; sent: () => void }
}
export interface Chat { readonly busy: boolean }

/** `**bold**` and links. Everything becomes nodes and never markup; a link leads only to pages of this app. */
export function inline(text: string): Node[] {
  return text.split(/(\*\*[^*]+\*\*|\[[^\]]+\]\([^)\s]+\)|https?:\/\/[^\s)»]+)/).filter(Boolean).map(part => {
    const bold = /^\*\*(.+)\*\*$/.exec(part), link = /^\[(.+)\]\((.+)\)$/.exec(part) ?? (/^https?:/.test(part) ? [part, part, part] : null)
    if (bold) return el('b', {}, bold[1]!)
    if (!link) return document.createTextNode(part)
    let to: URL | null = null
    try { to = new URL(link[2]!, location.origin) } catch { /* not an address */ }
    return to?.origin === location.origin ? el('a', { href: to.href }, link[1]!) : document.createTextNode(link[1]!)
  })
}
function paragraphs(text: string): HTMLElement[] {
  return text.split(/\n{2,}/).filter(t => t.trim()).map(t => {
    const lines = t.trim().split('\n')
    if (lines.every(l => /^\s*[-*] /.test(l))) return el('ul', {}, ...lines.map(l => el('li', {}, ...inline(l.replace(/^\s*[-*] /, '')))))
    return el('p', {}, ...lines.flatMap((l, i) => [...(i ? [el('br')] : []), ...inline(l)]))
  })
}

function kept(): Kept {
  try {
    const k = JSON.parse(sessionStorage.getItem(STORE) ?? '') as Kept
    if (typeof k.chat === 'string' && Array.isArray(k.said)) return k
  } catch { /* nothing kept, or not ours */ }
  return { chat: uuid(), said: [] }
}

/** The field where the user writes what to change, with the answers above it. */
export function chat(root: HTMLElement, host: ChatHost): Chat {
  let now = kept(), work: AbortController | null = null
  const log = el('div', { className: 'chat-log' }), field = el('textarea', { rows: 1, maxLength: 4000, placeholder: host.placeholder, ariaLabel: 'Что изменить в городе' })
  const send = el('button', { type: 'submit', className: 'primary' }, 'Изменить')
  const fold = el('button', { type: 'button' }, 'Скрыть'), renew = el('button', { type: 'button' }, 'Новый разговор')
  const head = el('div', { className: 'chat-head' }, el('span', {}, 'Claude, по вашей подписке'), renew, fold), box = el('div', { className: 'chat-box', hidden: true }, head, log), form = el('form', { className: 'chat-line' }, ...(host.pencil ? [host.pencil.button] : []), field, send)
  log.setAttribute('aria-live', 'polite')
  root.append(box, ...(host.pencil ? [host.pencil.bar] : []), form)

  const keep = () => { now.said = now.said.slice(-KEEP); try { sessionStorage.setItem(STORE, JSON.stringify(now)) } catch { /* the talk lives until the page is closed */ } }
  const low = () => { log.scrollTop = log.scrollHeight }
  const entry = (who: Said['who'], text: string) => { const e = el('div', { className: `said ${who}` }, ...paragraphs(text)); log.append(e); low(); return e }
  const open = (on: boolean) => { box.hidden = !on || !log.childElementCount; if (on) low() }
  const grow = () => { field.style.height = 'auto'; field.style.height = `${Math.min(field.scrollHeight + 2, 140)}px` }
  const state = () => { send.textContent = work ? 'Стоп' : 'Изменить'; send.classList.toggle('primary', !work); root.toggleAttribute('data-busy', !!work); renew.disabled = !!work }

  async function ask(text: string): Promise<void> {
    const mine = (work = new AbortController()), fresh = !now.said.length, marks = host.pencil?.fresh() ?? 0, said = marks ? `${text}\n(пометок на экране: ${marks})` : text
    state()
    now.said.push({ who: 'me', text: said })
    keep()
    entry('me', said)
    const answer = el('div', { className: 'said claude' }), step = el('p', { className: 'step' }, 'Думаю…')
    log.append(answer, step)
    open(true)
    low()
    let told = '', fault = '', ended = false
    try {
      const body: ChatMessage = { chat: now.chat, tab: TAB, text, about: await host.about(), fresh }
      host.pencil?.sent()
      const r = await fetch('/api/claude', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: mine.signal })
      if (!r.ok) throw new Error(((await r.json().catch(() => ({}))) as { error?: string }).error ?? 'Сервер приложения не принял сообщение.')
      let rest = ''
      const lines = r.body!.pipeThrough(new TextDecoderStream()).getReader()
      for (let p = await lines.read(); !p.done; p = await lines.read()) {
        const all = (rest + p.value).split('\n')
        rest = all.pop()!
        for (const l of all) {
          const e = JSON.parse(l) as ChatEvent
          if ('text' in e) { told += e.text; answer.replaceChildren(...answer.querySelectorAll('img'), ...paragraphs(told)) }
          else if ('step' in e) step.textContent = `${e.step}…`
          else if ('picture' in e) answer.prepend(el('img', { src: `data:image/jpeg;base64,${e.picture}`, alt: 'Планы новых вариантов' }))
          else if ('error' in e) { fault = e.error; ended = true } else ended = true
        }
        low()
      }
      if (!ended) throw new Error('Связь с сервером приложения прервалась.')
    } catch (e) {
      fault = mine.signal.aborted ? 'Остановлено. Сделанное осталось, его можно отменить словом «отмени».' : e instanceof TypeError ? 'Сервер приложения не отвечает. Запустите его командой npm start.' : (e as Error).message
    }
    step.remove()
    if (told.trim()) now.said.push({ who: 'claude', text: told.trim() }); else if (!answer.childElementCount) answer.remove()
    if (fault) { now.said.push({ who: 'fault', text: fault }); entry('fault', fault) }
    keep()
    work = null
    state()
    low()
  }

  form.onsubmit = e => {
    e.preventDefault()
    if (work) { work.abort(); return }
    const text = field.value.trim()
    if (!text) { field.focus(); return }
    field.value = ''
    grow()
    void ask(text)
  }
  field.oninput = grow
  field.onfocus = () => open(true)
  // Letters typed here are not commands of the page.
  root.addEventListener('keydown', e => {
    e.stopPropagation()
    if (e.key === 'Escape') { open(false); field.blur() }
    if (e.target === field && e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); if (!work) form.requestSubmit() }
  })
  fold.onclick = () => open(false)
  renew.onclick = () => { now = { chat: uuid(), said: [] }; keep(); log.replaceChildren(); open(false); field.focus() }

  for (const { who, text } of now.said) entry(who, text)
  open(now.said.length > 0)
  return { get busy() { return !!work } }
}
