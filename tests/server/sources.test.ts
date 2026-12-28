import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { checkedUrl, FetchError, fetchPublic, isPublic, readPage, type Fetched } from '../../src/server/fetching.ts'
import { compared, gridded, reach } from '../../src/server/overlay.ts'
import { pictureOf, Sources } from '../../src/server/sources.ts'

/** A picture as far as its size is concerned. */
export const png = (w: number, h: number): Buffer => { const b = Buffer.alloc(40); b.writeUInt32BE(0x89504e47); b.writeUInt32BE(w, 16); b.writeUInt32BE(h, 20); return b }

describe('links', () => {
  it.each(['127.0.0.1', '10.1.2.3', '100.64.0.1', '169.254.169.254', '172.20.0.1', '192.168.1.1', '0.0.0.0', '224.0.0.1', '::1', '::', 'fe80::1', 'fd00::1', '::ffff:127.0.0.1', '64:ff9b::7f00:1', '2002:7f00:1::', '2001:db8::1'])('%s is inside', ip => { expect(isPublic(ip)).toBe(false) })
  it.each(['8.8.8.8', '172.15.0.1', '2a00:1450:4001::5'])('%s is outside', ip => { expect(isPublic(ip)).toBe(true) })
  it.each(['file:///c:/x', 'http://127.0.0.1/', 'http://[::1]/', 'http://2130706433/', 'http://0x7f.1/', 'https://example.com:8443/', 'https://a:b@example.com/', 'nonsense'])('refuses %s', u => { expect(() => checkedUrl(u)).toThrow(FetchError) })
  it('refuses a name that leads inside', async () => { await expect(fetchPublic('http://localhost/')).rejects.toThrow('the internal network') })
  it('reads the words and the picture of a page', () => {
    const p = readPage('<title>Порт &amp; город</title><meta content="/map.png" property="og:image"><nav>меню</nav><article><script>bad()</script><h1>Гавань</h1><p>Две&nbsp;башни &#8212; у входа</p></article>', 'https://x.org/a/b')
    expect(p).toEqual({ title: 'Порт & город', text: 'Гавань\nДве башни — у входа', picture: 'https://x.org/map.png' })
  })
})

describe('a collection', () => {
  let folder: string, s: Sources
  const pages: Record<string, Partial<Fetched>> = {
    'https://x.org/page': { type: 'text/html', body: Buffer.from(`<title>Статья</title><meta property="og:image" content="https://x.org/p.png"><p>${'слово '.repeat(30)}</p>`) },
    'https://x.org/p.png': { type: 'image/png', body: png(300, 200) }, 'https://x.org/doc.pdf': { type: 'application/pdf', body: Buffer.from('%PDF') },
  }
  beforeAll(async () => { folder = await mkdtemp(join(tmpdir(), 'sources-')); s = new Sources(join(folder, 'in'), async url => { if (!pages[url]) throw new FetchError('The site did not open.'); return { url, charset: 'utf-8', type: '', body: Buffer.alloc(0), ...pages[url] } }) })
  afterAll(() => rm(folder, { recursive: true, force: true }))

  it('takes many things at once, and what cannot be read does not spoil the rest', async () => {
    const r = await s.add(null, 'City', [{ kind: 'text', text: 'Стоит на мысу' }, { kind: 'picture', title: 'карта.png', data: png(800, 600) }, { kind: 'link', url: 'https://x.org/page' }, { kind: 'link', url: 'https://x.org/doc.pdf' }, { kind: 'link', url: 'https://gone.org/' }, { kind: 'picture', title: 'x.png', data: Buffer.from('<svg onload=alert(1)>'.repeat(4)) }])
    expect(r.collection!.sources.map(o => [o.n, o.kind, o.title])).toEqual([[1, 'text', 'Стоит на мысу'], [2, 'picture', 'карта.png'], [3, 'text', 'Статья'], [4, 'picture', 'Picture: Статья']])
    expect(r.faults).toHaveLength(3)
    expect(r.faults.join()).toContain('PDF')
  })
  it('never gives a number twice', async () => {
    await s.remove('s1', 4)
    expect((await s.add('s1', '', [{ kind: 'text', text: 'ещё' }])).added).toEqual([5])
    expect((await s.add(null, '', [{ kind: 'text', text: 'a' }])).collection!.id).toBe('s2')
  })
  it('stays in its folder', async () => { await expect(s.read('../s1')).rejects.toThrow('does not fit'); await expect(s.read('s77')).rejects.toThrow('was not found') })
  it('begins nothing when there is nothing to keep', async () => { expect((await s.add(null, '', [{ kind: 'link', url: 'https://gone.org/' }])).collection).toBeNull(); expect(await s.ids()).toEqual(['s1', 's2']) })
})

it('knows pictures by their bytes', () => {
  expect(pictureOf(png(7, 9))!.size).toEqual([7, 9])
  const jpg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc2, 0, 17, 8, 0x01, 0x02, 0x03, 0x04]), Buffer.alloc(20)])
  expect(pictureOf(jpg)).toMatchObject({ ext: 'jpg', size: [0x304, 0x102] })
  expect(pictureOf(Buffer.alloc(100))).toBeNull()
})

it('lays a map by its middle, width and north', () => {
  const shot = { type: 'image/png', data: png(200, 100), size: [200, 100] as [number, number] }
  expect(reach(shot, { middle: [0.5, 0.5], across: 1000, north: 0 })).toBeCloseTo(500)
  expect(reach(shot, { middle: [0, 0], across: 1000, north: 90 })).toBeCloseTo(1000)
  expect(gridded(shot, { middle: [0.25, 0.5], across: 1000, north: 90 })).toContain('x="-250" y="-250" width="1000" height="500" transform="rotate(-90)"')
  const all = compared(shot, { middle: [0.5, 0.5], across: 1000, north: 0 }, '<svg xmlns="x" viewBox="-300 -300 600 600"><path d="M0 0"/></svg>')
  expect(all.map(f => /viewBox="([^"]+)"/.exec(f)![1])).toEqual(Array(3).fill('-300 -300 600 600'))
  expect(all[1]).toContain('<path d="M0 0"/>')
})
