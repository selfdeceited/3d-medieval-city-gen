import { readdir, stat } from 'node:fs/promises'
import { join } from 'node:path'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { rejectSite, reply } from './guard.ts'

/** Tells one state of the generator from another by the times of its files, so that maps kept by the browser never outlive the code that made them. */
export async function codeStamp(folders: readonly string[] = ['src/plan', 'src/core']): Promise<string> {
  const times = await Promise.all(folders.map(async f => { const names = (await readdir(f, { recursive: true })).filter(n => n.endsWith('.ts')); return Promise.all(names.map(async n => (await stat(join(f, n))).mtimeMs)) }))
  const all = times.flat()
  return `${all.length}-${Math.round(all.reduce((s, t) => s + t % 1e9, 0))}`
}
export async function codeRoute(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const why = rejectSite(req.headers)
  if (why) reply(res, 403, { error: why }); else reply(res, 200, { code: await codeStamp() })
}
