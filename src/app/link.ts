/** The line from the local server to this page. Without the server the page works as before. */
export function link(page: 'scene' | 'plan', on: { [event: string]: (data: never) => void }): (body: object) => Promise<void> {
  const tab = crypto.randomUUID(), source = new EventSource(`/api/editor?tab=${tab}&page=${page}`)
  const say = async (body: object): Promise<void> => {
    try { await fetch('/api/editor', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tab, ...body }) }) } catch { /* the server is gone, nobody waits for this */ }
  }
  for (const [event, go] of Object.entries(on)) source.addEventListener(event, e => go(JSON.parse((e as MessageEvent<string>).data) as never))
  // Of several open pages the one used last gets the commands.
  window.addEventListener('focus', () => void say({ focus: true }))
  source.addEventListener('open', () => { if (document.hasFocus()) void say({ focus: true }) })
  return say
}

export interface SavedTown { id: string; name: string; brief: unknown }
export async function savedTown(id: string): Promise<SavedTown> {
  let r: Response, body: Partial<SavedTown> & { error?: string }
  try { r = await fetch(`/api/towns?id=${encodeURIComponent(id)}`); body = await r.json() as typeof body } catch { throw new Error('Сервер приложения не отвечает. Запустите его командой npm start.') }
  if (!r.ok || !body.brief) throw new Error(body.error ?? 'Город не найден.')
  return body as SavedTown
}
