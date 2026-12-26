import { readFile } from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { chromium, type Browser } from 'playwright-core'
import type { Plugin } from 'vite'
import { checkRequest, cityLink, RequestError, type CityRequest } from '../core/request.ts'

export interface FetchedCity { file: string; text: string; link: string }

class BridgeError extends Error {
  readonly status: number
  constructor(status: number, message: string) { super(message); this.status = status }
}

const TIMEOUT = 45_000

/** Opens the public generator in the user's own browser engine, hidden, and catches the exported file. */
export async function fetchCity(request: CityRequest): Promise<FetchedCity> {
  const link = cityLink(request), browser = await launch()
  try {
    const page = await browser.newPage()
    const download = page.waitForEvent('download', { timeout: TIMEOUT })
    download.catch(() => {})
    try { await page.goto(`${link}&export=json`, { timeout: TIMEOUT }) } catch { throw new BridgeError(502, 'Страница генератора не открылась. Проверьте подключение к интернету.') }
    const file = await download.catch(() => { throw new BridgeError(504, 'Генератор открылся, но не отдал город. Попробуйте ещё раз или другой seed.') })
    return { file: file.suggestedFilename(), text: await readFile(await file.path(), 'utf8'), link }
  } finally { await browser.close() }
}

async function launch(): Promise<Browser> {
  for (const channel of ['msedge', 'chrome'])
    try { return await chromium.launch({ channel, headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }) } catch { /* try the next browser */ }
  throw new BridgeError(501, 'Не найден Microsoft Edge или Google Chrome: без них нельзя получить город из генератора.')
}

/**
 * The bridge starts a browser, so only this app's own page may call it: the JSON content type forces
 * a CORS preflight for other sites, and the host check stops DNS rebinding.
 */
export function rejectForeign(headers: IncomingMessage['headers']): string | null {
  const host = headers.host ?? ''
  if (!/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host)) return 'Мост доступен только с этого компьютера.'
  if (headers.origin && headers.origin !== `http://${host}`) return 'Мост доступен только из приложения.'
  if (!headers['content-type']?.startsWith('application/json')) return 'Ожидается JSON.'
  return null
}

let busy = false

async function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const reply = (status: number, body: unknown) => {
    res.statusCode = status
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.end(JSON.stringify(body))
  }
  if (req.method !== 'POST') return reply(405, { error: 'Нужен POST.' })
  const foreign = rejectForeign(req.headers)
  if (foreign) return reply(403, { error: foreign })
  if (busy) return reply(429, { error: 'Генератор уже строит город, подождите.' })
  busy = true
  try {
    let body = ''
    for await (const chunk of req) { body += chunk; if (body.length > 4096) throw new RequestError('Слишком большой запрос.') }
    let json: unknown
    try { json = JSON.parse(body) } catch { throw new RequestError('Запрос не является JSON.') }
    reply(200, await fetchCity(checkRequest(json)))
  } catch (e) {
    if (e instanceof RequestError) reply(400, { error: e.message })
    else if (e instanceof BridgeError) reply(e.status, { error: e.message })
    else { console.error(e); reply(500, { error: 'Мост к генератору неожиданно остановился.' }) }
  } finally { busy = false }
}

export function bridge(): Plugin {
  const use = (s: { middlewares: { use: (path: string, h: (q: IncomingMessage, r: ServerResponse) => void) => unknown } }) => { s.middlewares.use('/api/mfcg', (q, r) => void handle(q, r)) }
  return { name: 'mfcg-bridge', configureServer: use, configurePreviewServer: use }
}
