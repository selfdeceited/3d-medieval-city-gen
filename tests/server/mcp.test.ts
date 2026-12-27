import { mkdtemp, readdir, rm } from 'node:fs/promises'
import { createServer, request, type IncomingHttpHeaders, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { Report } from '../../src/plan/report.ts'
import { assistantRoutes, shifted } from '../../src/server/mcp.ts'
import { Tabs } from '../../src/server/tab.ts'
import { Towns } from '../../src/server/towns.ts'
import type { Frame } from '../../src/server/pictures.ts'

let folder: string, server: Server, base: string, client: Client, frames: readonly Frame[] = []
beforeAll(async () => {
  folder = await mkdtemp(join(tmpdir(), 'towns-'))
  const routes = assistantRoutes({ towns: new Towns(folder), tabs: new Tabs(), picture: async f => { frames = f; return Buffer.from('jpeg') } })
  server = createServer((q, r) => { const path = Object.keys(routes).find(p => q.url!.startsWith(p)); if (path) void routes[path]!(q, r); else r.end() })
  await new Promise<void>(ok => server.listen(0, '127.0.0.1', ok))
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  client = new Client({ name: 'test', version: '1' })
  await client.connect(new StreamableHTTPClientTransport(new URL(`${base}/mcp`)))
})
afterAll(async () => { await client.close(); server.closeAllConnections(); server.close(); await rm(folder, { recursive: true, force: true }) })

async function call(name: string, args: Record<string, unknown> = {}): Promise<{ text: string; bad: boolean; pictures: number }> {
  const r = await client.callTool({ name, arguments: args }), blocks = r.content as { type: string; text?: string }[]
  return { text: blocks.filter(b => b.type === 'text').map(b => b.text).join('\n'), bad: r.isError === true, pictures: blocks.filter(b => b.type === 'image').length }
}
const send = (path: string, headers: Record<string, string>, body?: string) => new Promise<{ status: number; headers: IncomingHttpHeaders }>((ok, no) => {
  const q = request(base + path, { method: body === undefined ? 'GET' : 'POST', headers }, r => { r.destroy(); ok({ status: r.statusCode!, headers: r.headers }) })
  q.on('error', no)
  q.end(body)
})
/** A page of the editor that answers with `reply`. */
async function page(tab: string, reply: (ask: { do: string }) => unknown, kind = 'scene'): Promise<{ asked: string[]; close: () => void }> {
  const stop = new AbortController(), r = await fetch(`${base}/api/editor?tab=${tab}&page=${kind}`, { signal: stop.signal }), asked: string[] = []
  void (async () => {
    let rest = ''
    for await (const part of r.body!.pipeThrough(new TextDecoderStream())) {
      const events = (rest + part).split('\n\n')
      rest = events.pop()!
      for (const e of events) { const data = /^data: (.*)$/m.exec(e)?.[1]; if (!data) continue; const { id, ask } = JSON.parse(data) as { id: number; ask: { do: string } }; asked.push(ask.do); await fetch(`${base}/api/editor`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tab, id, answer: reply(ask) }) }) }
    }
  })().catch(() => {})
  return { asked, close: () => stop.abort() }
}

const small = { site: 'mouth', population: 1200, facing: 'w' }

describe('towns through MCP', () => {
  it('names its commands and tells how to use them', async () => {
    const { tools } = await client.listTools()
    expect(tools.map(t => t.name)).toEqual(expect.arrayContaining(['make_towns', 'look_at_towns', 'change_town', 'undo_town', 'open_in_editor', 'change_editor', 'show_in_editor', 'look_at_screen']))
    expect(tools.every(t => t.description && t.annotations)).toBe(true)
    expect(client.getInstructions()).toContain('make_towns')
  })

  it('makes variants, keeps them and gives links', async () => {
    const r = await call('make_towns', { name: 'Порт', conditions: small, variants: 2, seed: 5 })
    expect(r).toMatchObject({ bad: false, pictures: 1 })
    expect(r.text).toContain('t1 «Порт, вариант 1», seed 5')
    expect(r.text).toContain(`${base}/plan.html?town=t2`)
    expect(frames).toHaveLength(2)
    expect(await readdir(folder)).toEqual(expect.arrayContaining(['t1.json', 't2.json']))
  })

  it('names the field that does not fit and saves nothing', async () => {
    const before = await readdir(folder)
    for (const [conditions, field] of [[{ population: 5 }, 'population'], [{ colour: 'red' }, 'colour'], [{ pins: [{ what: 'castle' }] }, 'pins[0]'], [{ site: 'moon' }, 'site']] as const) {
      const r = await call('make_towns', { name: 'x', conditions })
      expect(r.bad).toBe(true)
      expect(r.text).toContain(field)
    }
    expect(await readdir(folder)).toEqual(before)
  })

  it('takes the conditions of another town and changes some', async () => {
    const r = await call('make_towns', { name: 'Без замка', like: 't1', conditions: { castle: false } })
    expect(r.text).toContain('t3 «Без замка», seed 5')
    const { wish } = await new Towns(folder).get('t3')
    expect(wish).toMatchObject({ ...small, castle: false })
    expect((await call('make_towns', { name: 'x', like: 't1', without: ['relief'] })).text).toContain('нет поля «relief»')
  })

  it('makes all edits or none, and takes them back', async () => {
    const was = (await new Towns(folder).get('t1')).brief
    const bad = await call('change_town', { town: 't1', edits: [{ do: 'town', to: { density: 1.3 } }, { do: 'remove', key: 'market' }] })
    expect(bad).toMatchObject({ bad: true })
    expect(bad.text).toContain('Правка 2')
    expect((await new Towns(folder).get('t1')).brief).toEqual(was)
    const good = await call('change_town', { town: 't1', edits: [{ do: 'set', key: 'district:1-1', to: { ward: 'rich', density: 1.2 } }] })
    expect(good.bad).toBe(false)
    expect(good.text).toMatch(/district:1-1 {2}богатый \(rich\), задан.*плотность 1,2/)
    const back = await call('undo_town', { town: 't1' })
    expect(back.text).toContain('отменено: district:1-1: ')
    expect((await new Towns(folder).get('t1')).brief).toEqual(was)
    expect((await call('undo_town', { town: 't1' })).bad).toBe(true)
  })

  it('names districts that changed on their own', () => {
    const d = (id: string, ward: Report['districts'][number]['ward'], at: [number, number], chosen = false): Report['districts'][number] => ({ id, ward, at, chosen, hectares: 4, kind: 'new', density: null })
    const before = { districts: [d('1-1', 'plain', [0, 0]), d('1-2', 'craft', [300, 0]), d('1-3', 'poor', [600, 0])] }
    expect(shifted(before, before)).toBe('')
    // The first has another key now, the second was asked for, the third is new ground.
    const told = shifted(before, { districts: [d('2-1', 'port', [20, 10]), d('1-2', 'rich', [300, 0], true), d('1-3', 'port', [900, 0])] })
    expect(told).toContain('district:2-1 обычный → портовый')
    expect(told).not.toMatch(/district:1-/)
  })

  it('understands a place given in words', async () => {
    const r = await call('change_town', { town: 't2', edits: [{ do: 'move', key: 'market', at: { from: 'market', side: 'e', metres: 20 } }] })
    expect(r.text).toContain('20 м на восток от market')
    // Points of a river are named, so that a bridge can be put on it.
    expect(r.text).toMatch(/русло river:0:\d+ \[-?\d+, -?\d+\]/)
    expect((await call('change_town', { town: 't2', edits: [{ do: 'move', key: 'market', at: { from: 'moon' } }] })).text).toContain('Места «moon» нет')
  })

  it('shows a part of a town larger', async () => {
    await call('look_at_towns', { towns: ['t1'], part: { at: { from: 'market' }, radius: 80 } })
    expect(frames[0]!.svg).toMatch(/viewBox="[-\d.]+ [-\d.]+ 160 160"/)
  })

  it('keeps to its folder and shows names as text', async () => {
    for (const id of ['../package', 't1/../../x', 't0', '']) expect((await call('look_at_towns', { towns: [id] })).bad).toBe(true)
    const r = await call('make_towns', { name: 'Имена', conditions: { ...small, nuclei: [{ kind: 'market' }, { kind: 'abbey', name: '<img src=x onerror=1>' }] } })
    expect(r.bad).toBe(false)
    expect(frames[0]!.svg).not.toContain('<img')
  })

  it('keeps a plan that comes from the page', async () => {
    const add = (body: object) => fetch(`${base}/api/towns`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }), { brief } = await new Towns(folder).get('t1')
    const r = await add({ name: 'Черновик 7', brief }), { id } = await r.json() as { id: string }
    expect(await new Towns(folder).get(id)).toMatchObject({ name: 'Черновик 7', brief, past: [] })
    expect((await add({ name: 'x', brief: { site: 'moon' } })).status).toBe(400)
    await call('remove_town', { town: id })
  })

  it('removes a town only by its number', async () => {
    expect((await call('remove_town', { town: 't3' })).text).toContain('«Без замка» удалён')
    expect((await call('look_at_towns', { towns: ['t3'] })).text).toContain('Города t3 нет')
  })
})

describe('the open 3D page', () => {
  it('is asked for when it is not there', async () => {
    const r = await call('open_in_editor', { town: 't1' })
    expect(r.bad).toBe(true)
    expect(r.text).toContain(`${base}/#town=t1`)
  })

  it('gets the commands when it was used last, and answers with a picture', async () => {
    const a = await page('page-aaaa', () => ({ text: 'первая' })), b = await page('page-bbbb', () => ({ text: 'вторая', image: 'AAAA' }))
    expect(await call('show_in_editor', { overview: true })).toMatchObject({ text: 'вторая', pictures: 1 })
    await fetch(`${base}/api/editor`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tab: 'page-aaaa', focus: true }) })
    expect((await call('editor_state')).text).toBe('первая')
    expect(a.asked).toEqual(['state'])
    // A conversation that belongs to a page keeps to it, whichever page was used last.
    const own = new Client({ name: 'own', version: '1' })
    await own.connect(new StreamableHTTPClientTransport(new URL(`${base}/mcp?tab=page-bbbb`)))
    expect(JSON.stringify((await own.callTool({ name: 'editor_state', arguments: {} })).content)).toContain('вторая')
    await own.close()
    // An answer from a page that was not asked is not taken.
    a.close(); b.close()
  })

  it('looks at the plan page too, but gives it no other command', async () => {
    const p = await page('page-pppp', () => ({ text: 'план', image: 'AAAA' }), 'plan')
    expect(await call('look_at_screen')).toMatchObject({ text: 'план', pictures: 1 })
    await call('editor_state')
    expect(p.asked).toEqual(['look'])
    p.close()
  })

  it('does not leave a command waiting when it closes', async () => {
    const stop = new AbortController()
    await fetch(`${base}/api/editor?tab=page-cccc&page=scene`, { signal: stop.signal })
    const r = call('editor_state')
    setTimeout(() => stop.abort(), 100)
    expect((await r).text).toContain('закрылась')
  })
})

describe('access', () => {
  const json = { 'Content-Type': 'application/json' }
  it.each(['/mcp', '/api/towns?id=t1', '/api/editor?tab=page-dddd&page=scene'])('%s is closed to other sites and names', async path => {
    for (const method of [undefined, '{}']) {
      expect((await send(path, { ...json, Origin: 'https://example.com' }, method)).status).toBe(403)
      expect((await send(path, { ...json, Host: 'evil.example' }, method)).status).toBe(403)
      expect((await send(path, { ...json, 'Sec-Fetch-Site': 'cross-site' }, method)).status).toBe(403)
    }
    expect((await send(path, { 'Content-Type': 'text/plain' }, '{}')).status).toBe(403)
  })
})
