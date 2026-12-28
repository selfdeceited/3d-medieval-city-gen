import { tr } from '../core/lang.ts'
import { readFile } from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Plugin } from 'vite'
import { checkRequest, cityLink, RequestError, type CityRequest } from '../core/request.ts'
import { launch, NoBrowserError } from './browser.ts'
import { BodyError, readJson, rejectForeign, reply as send } from './guard.ts'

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
    try { await page.goto(`${link}&export=json`, { timeout: TIMEOUT }) } catch { throw new BridgeError(502, tr('The page of the generator did not open. Check your internet connection.')) }
    const file = await download.catch(() => { throw new BridgeError(504, tr('The generator opened but gave no city. Try again or use another seed.')) })
    return { file: file.suggestedFilename(), text: await readFile(await file.path(), 'utf8'), link }
  } finally { await browser.close() }
}

/** The bridge starts a browser, so only this app's own page may call it. */
let busy = false

async function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const reply = (status: number, body: unknown) => send(res, status, body)
  if (req.method !== 'POST') return reply(405, { error: 'POST is needed.' })
  const foreign = rejectForeign(req.headers)
  if (foreign) return reply(403, { error: foreign })
  if (busy) return reply(429, { error: tr('The generator is already building a city, please wait.') })
  busy = true
  try {
    reply(200, await fetchCity(checkRequest(await readJson(req, 4096))))
  } catch (e) {
    if (e instanceof RequestError || e instanceof BodyError) reply(400, { error: e.message })
    else if (e instanceof BridgeError) reply(e.status, { error: e.message })
    else if (e instanceof NoBrowserError) reply(501, { error: e.message })
    else { console.error(e); reply(500, { error: tr('The bridge to the generator stopped unexpectedly.') }) }
  } finally { busy = false }
}

export function bridge(): Plugin {
  const use = (s: { middlewares: { use: (path: string, h: (q: IncomingMessage, r: ServerResponse) => void) => unknown } }) => { s.middlewares.use('/api/mfcg', (q, r) => void handle(q, r)) }
  return { name: 'mfcg-bridge', configureServer: use, configurePreviewServer: use }
}
