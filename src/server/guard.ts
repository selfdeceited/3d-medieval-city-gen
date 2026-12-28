import { tr } from '../core/lang.ts'
import type { IncomingMessage, ServerResponse } from 'node:http'

/** The host check stops DNS rebinding, the others stop pages of other sites, also those that send no Origin. */
export function rejectSite(headers: IncomingMessage['headers']): string | null {
  const host = headers.host ?? '', from = headers['sec-fetch-site']
  if (!/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host)) return tr('Access only from this computer.')
  if ((headers.origin && headers.origin !== `http://${host}`) || (from && from !== 'same-origin' && from !== 'none')) return tr('Access only from the app.')
  return null
}

/** For requests that do something: the JSON content type also forces a CORS preflight for other sites. */
export const rejectForeign = (headers: IncomingMessage['headers']): string | null => rejectSite(headers) ?? (headers['content-type']?.startsWith('application/json') ? null : 'JSON is expected.')

export function reply(res: ServerResponse, status: number, body: unknown): void {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.end(JSON.stringify(body))
}

export class BodyError extends Error {}
/** The body of a request, or an error with a reason. */
export async function readJson(req: IncomingMessage, most: number): Promise<unknown> {
  const parts: Buffer[] = []
  let size = 0
  for await (const chunk of req as AsyncIterable<Buffer>) { size += chunk.length; if (size > most) throw new BodyError(tr('The request is too large.')); parts.push(chunk) }
  try { return JSON.parse(Buffer.concat(parts).toString('utf8')) } catch { throw new BodyError('The request is not JSON.') }
}
