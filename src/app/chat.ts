import type { ChatEvent, ChatMessage } from '../core/remote.ts'
import { el } from './form.ts'
import { TAB, uuid } from './link.ts'
import { Attachments } from './sources.ts'

interface Call { id: string; name: string; title: string; brief: string; args: string; /** Without it the command still runs or was stopped. */ ok?: boolean; result: string }
type Said = { who: 'me' | 'claude' | 'fault'; text: string } | { who: 'call'; call: Call }
interface Kept { chat: string; said: Said[]; /** The sources of the talk and which of them Claude knows. */ sources?: { id: string | null; told: number[] } }
const STORE = 'claude-chat', KEEP = 80

export interface ChatHost {
  /** What is open and selected, in words for Claude. */
  about: () => string | Promise<string>
  placeholder: string
  /** Marks over the page: their buttons, how many Claude has not seen yet, and what to do when it has. */
  pencil?: { button: HTMLElement; bar: HTMLElement; fresh: () => number; sent: () => void }
}
export interface Chat { readonly busy: boolean; /** Files that become sources of the talk. */ attach: (files: readonly File[]) => void }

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

const TOOL = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M13.600 4.300l-2.200 2.200-1.900-.400-.400-1.900 2.200-2.200a3.700 3.700 0 0 0-4.800 4.700L2.200 11a1.700 1.700 0 0 0 2.600 2.600l4.200-4.400a3.700 3.700 0 0 0 4.600-4.900z"/></svg>'
/** One command of Claude: a line that opens to what was sent and what came back. */
function callLine(): { root: HTMLElement; show: (c: Call, live: boolean) => void } {
  const icon = el('span', { className: 'icon' }), name = el('code'), title = el('span', { className: 'what' }), state = el('span', { className: 'state' }), more = el('div', { className: 'more' }), root = el('details', { className: 'call' }, el('summary', {}, icon, name, title, state), more)
  icon.innerHTML = TOOL
  return { root, show: ({ name: n, title: t, brief, args, ok, result }, live) => {
    name.textContent = n
    title.textContent = brief ? `${t}: ${brief}` : t
    title.title = title.textContent
    const now = ok === undefined ? (live ? 'run' : 'cut') : ok ? 'ok' : 'bad'
    root.dataset.state = now
    state.textContent = { run: '', ok: '✓', bad: '✕', cut: '–' }[now]
    state.ariaLabel = { run: 'выполняется', ok: 'готово', bad: 'не вышло', cut: 'остановлено' }[now]
    state.role = 'img'
    more.replaceChildren(...(args && args !== '{}' ? [el('b', {}, 'Запрос'), el('pre', {}, args)] : []), ...(result ? [el('b', {}, 'Ответ'), el('pre', {}, result)] : []))
  } }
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
  const head = el('div', { className: 'chat-head' }, el('span', {}, 'Claude, по вашей подписке'), renew, fold), box = el('div', { className: 'chat-box', hidden: true }, head, log), sources = new Attachments(now.sources ?? { id: null, told: [] }, () => keep()), form = el('form', { className: 'chat-line' }, ...(host.pencil ? [host.pencil.button] : []), sources.button, field, send)
  log.setAttribute('aria-live', 'polite')
  root.append(box, ...(host.pencil ? [host.pencil.bar] : []), sources.bar, form)

  function keep(): void { now.sources = sources.kept; now.said = now.said.slice(-KEEP); try { sessionStorage.setItem(STORE, JSON.stringify(now)) } catch { /* the talk lives until the page is closed */ } }
  const low = () => { log.scrollTop = log.scrollHeight }
  const entry = (who: Exclude<Said['who'], 'call'>, text: string) => { const e = el('div', { className: `said ${who}` }, ...paragraphs(text)); log.append(e); low(); return e }
  const open = (on: boolean) => { box.hidden = !on || !log.childElementCount; if (on) low() }
  const grow = () => { field.style.height = 'auto'; field.style.height = `${Math.min(field.scrollHeight + 2, 140)}px` }
  const state = () => { send.textContent = work ? 'Стоп' : 'Изменить'; send.classList.toggle('primary', !work); root.toggleAttribute('data-busy', !!work); renew.disabled = !!work }

  async function ask(text: string): Promise<void> {
    const mine = (work = new AbortController()), fresh = !now.said.length, marks = host.pencil?.fresh() ?? 0, said = marks ? `${text}\n(пометок на экране: ${marks})` : text
    state()
    now.said.push({ who: 'me', text: said })
    keep()
    entry('me', said)
    const step = el('p', { className: 'step' }, 'Думаю…'), lines = new Map<string, { call: Call; line: ReturnType<typeof callLine> }>()
    log.append(step)
    // Words and commands stand in the order in which they came.
    let part: { root: HTMLElement; said: { who: 'claude'; text: string } } | null = null
    const words = (t: string) => {
      if (!part) { if (!t.trim()) return; part = { root: el('div', { className: 'said claude' }), said: { who: 'claude', text: '' } }; step.before(part.root); now.said.push(part.said) }
      part.said.text += t
      part.root.replaceChildren(...paragraphs(part.said.text))
    }
    const about = (id: string, news: Partial<Call>) => { const l = lines.get(id); if (!l) return; Object.assign(l.call, news); l.line.show(l.call, true); step.hidden = [...lines.values()].some(o => o.call.ok === undefined) }
    open(true)
    low()
    let fault = '', ended = false
    try {
      const body: ChatMessage = { chat: now.chat, tab: TAB, text, about: [await host.about(), await sources.about(text)].filter(Boolean).join('\n'), fresh }
      host.pencil?.sent()
      const r = await fetch('/api/claude', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: mine.signal })
      if (!r.ok) throw new Error(((await r.json().catch(() => ({}))) as { error?: string }).error ?? 'Сервер приложения не принял сообщение.')
      let rest = ''
      const stream = r.body!.pipeThrough(new TextDecoderStream()).getReader()
      for (let p = await stream.read(); !p.done; p = await stream.read()) {
        const all = (rest + p.value).split('\n')
        rest = all.pop()!
        for (const l of all) {
          const e = JSON.parse(l) as ChatEvent
          if ('text' in e) words(e.text)
          else if ('call' in e) {
            const call: Call = { ...e.call, brief: '', args: '', result: '' }, line = callLine()
            part = null
            step.before(line.root)
            now.said.push({ who: 'call', call })
            lines.set(call.id, { call, line })
            about(call.id, {})
          } else if ('input' in e) about(e.input.id, { brief: e.input.brief, args: e.input.args })
          else if ('result' in e) about(e.result.id, { ok: e.result.ok, result: e.result.text })
          else if ('picture' in e) step.before(el('div', { className: 'said claude' }, el('img', { src: `data:image/${e.picture.startsWith('iVBOR') ? 'png' : 'jpeg'};base64,${e.picture}`, alt: 'Картинка от Claude' })))
          else if ('error' in e) { fault = e.error; ended = true } else ended = true
        }
        low()
      }
      if (!ended) throw new Error('Связь с сервером приложения прервалась.')
    } catch (e) {
      fault = mine.signal.aborted ? 'Остановлено. Сделанное осталось, его можно отменить словом «отмени».' : e instanceof TypeError ? 'Сервер приложения не отвечает. Запустите его командой npm start.' : (e as Error).message
    }
    step.remove()
    for (const { call, line } of lines.values()) line.show(call, false)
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
  field.addEventListener('paste', e => { if (sources.paste(e)) e.preventDefault() })
  field.oninput = grow
  field.onfocus = () => open(true)
  // Letters typed here are not commands of the page.
  root.addEventListener('keydown', e => {
    e.stopPropagation()
    if (e.key === 'Escape') { open(false); field.blur() }
    if (e.target === field && e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); if (!work) form.requestSubmit() }
  })
  fold.onclick = () => open(false)
  renew.onclick = () => { now = { chat: uuid(), said: [] }; sources.clear(); keep(); log.replaceChildren(); open(false); field.focus() }

  for (const s of now.said) if (s.who === 'call') { const l = callLine(); l.show(s.call, false); log.append(l.root) } else entry(s.who, s.text)
  open(now.said.length > 0)
  return { get busy() { return !!work }, attach: files => void sources.files(files) }
}
