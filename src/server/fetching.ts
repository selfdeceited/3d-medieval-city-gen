import { tr } from '../core/lang.ts'
import { lookup, type LookupAddress } from 'node:dns'
import { request as http, type IncomingMessage } from 'node:http'
import { request as https } from 'node:https'
import { BlockList, isIP, type LookupFunction } from 'node:net'

export class FetchError extends Error {}
const MOST = 12_000_000, PATIENCE = 20_000, HOPS = 5

/** Addresses that are not on the open internet: this computer, the home network and everything reserved. */
const inner = new BlockList()
for (const [net, bits] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 3]] as const) inner.addSubnet(net, bits, 'ipv4')
/** Of the new addresses only the global ones count, without those that wrap an old address. */
const outer = new BlockList(), wrapped = new BlockList()
outer.addSubnet('2000::', 3, 'ipv6')
for (const [net, bits] of [['2001::', 23], ['2001:db8::', 32], ['2002::', 16], ['3fff::', 20]] as const) wrapped.addSubnet(net, bits, 'ipv6')
export const isPublic = (ip: string): boolean => (isIP(ip) === 4 ? !inner.check(ip, 'ipv4') : isIP(ip) === 6 && outer.check(ip, 'ipv6') && !wrapped.check(ip, 'ipv6'))

const closed = tr('This address leads into the internal network, such links are not read.')
/** The check happens where the connection takes its address from, so a name cannot change its mind in between. */
const guarded: LookupFunction = (host, options, done) => {
  lookup(host, { ...options, all: true }, (e, found) => {
    const all = found as LookupAddress[]
    if (e || !all.length) return done(e ?? new Error('no address'), '', 4)
    if (!all.every(a => isPublic(a.address))) return done(new FetchError(closed) as NodeJS.ErrnoException, '', 4)
    if (options.all) (done as unknown as (e: null, l: LookupAddress[]) => void)(null, all); else done(null, all[0]!.address, all[0]!.family)
  })
}

export function checkedUrl(raw: string): URL {
  let u: URL
  try { u = new URL(raw) } catch { throw new FetchError(tr('This is not a link.')) }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') throw new FetchError(tr('The link must start with https://'))
  if (u.port || u.username || u.password) throw new FetchError(tr('Links with a port or a password are not read.'))
  // A bare address never asks for a lookup.
  const bare = u.hostname.replace(/^\[|\]$/g, '')
  if (isIP(bare) && !isPublic(bare)) throw new FetchError(closed)
  return u
}

const once = (u: URL, stop: AbortSignal) => new Promise<IncomingMessage>((ok, no) => {
  const q = (u.protocol === 'https:' ? https : http)(u, { lookup: guarded, signal: stop, agent: false, headers: { 'User-Agent': 'Mozilla/5.0 (compatible; link-reader)', Accept: 'text/html,text/plain,image/*;q=0.9', 'Accept-Language': 'ru,en;q=0.8', 'Accept-Encoding': 'identity' } }, ok)
  q.on('error', no)
  q.end()
})

export interface Fetched { url: string; type: string; charset: string; body: Buffer }
/** Reads one address of the open internet. Every hop is checked like the first. */
export async function fetchPublic(raw: string): Promise<Fetched> {
  const stop = AbortSignal.timeout(PATIENCE)
  let u = checkedUrl(raw)
  try {
    for (let hop = 0; hop <= HOPS; hop++) {
      const r = await once(u, stop), code = r.statusCode ?? 0
      if (code >= 300 && code < 400 && r.headers.location) { r.destroy(); u = checkedUrl(new URL(r.headers.location, u).href); continue }
      if (code !== 200) { r.destroy(); throw new FetchError(tr('The site answered with code {0}. Save the picture or text and attach it as a file.', code)) }
      const parts: Buffer[] = []
      let size = 0
      for await (const c of r as AsyncIterable<Buffer>) { size += c.length; if (size > MOST) { r.destroy(); throw new FetchError(tr('The link holds more than 12 MB.')) } parts.push(c) }
      const [type = '', ...rest] = (r.headers['content-type'] ?? '').toLowerCase().split(';')
      return { url: u.href, type: type.trim(), charset: /charset="?([\w-]+)/.exec(rest.join(';'))?.[1] ?? 'utf-8', body: Buffer.concat(parts) }
    }
  } catch (e) {
    if (e instanceof FetchError) throw e
    throw new FetchError(stop.aborted ? tr('The site did not answer in 20 seconds.') : tr('The site did not open.'))
  }
  throw new FetchError(tr('Too many redirects.'))
}

const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', mdash: '—', ndash: '–', laquo: '«', raquo: '»', hellip: '…' }
const point = (n: number) => (n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '')
const unescape = (t: string) => t.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (all, k: string) => (k[0] === '#' ? point(k[1]!.toLowerCase() === 'x' ? parseInt(k.slice(2), 16) : Number(k.slice(1))) : NAMED[k.toLowerCase()] ?? all))
/** Words of a page, its title and the picture it is known by. */
export function readPage(html: string, base: string): { title: string; text: string; picture: string | null } {
  const title = unescape(/<title[^>]*>([^<]*)/i.exec(html)?.[1] ?? '').replace(/\s+/g, ' ').trim()
  const tag = /<meta\b[^>]*\bproperty\s*=\s*["']og:image["'][^>]*>/i.exec(html)?.[0], src = tag && /\bcontent\s*=\s*["']([^"']+)/i.exec(tag)?.[1]
  let picture: string | null = null
  try { if (src) picture = new URL(unescape(src), base).href } catch { /* a page may say anything */ }
  const main = /<(main|article)\b[\s\S]*<\/\1>/i.exec(html)?.[0] ?? html
  const text = unescape(main.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style|noscript|svg|nav|footer|header|form|iframe|template)\b[\s\S]*?<\/\1\s*>/gi, ' ')
    .replace(/<(br|\/p|\/div|\/li|\/tr|\/h[1-6]|\/section|\/blockquote)\b[^>]*>/gi, '\n').replace(/<[^>]*>/g, ' ')).replace(/[^\S\n]+/g, ' ').replace(/ ?\n[ \n]*/g, '\n').trim()
  return { title, text, picture }
}
