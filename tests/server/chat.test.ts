import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { ChatEvent, ChatMessage } from '../../src/core/remote.ts'
import { briefOf } from '../../src/server/calls.ts'
import { chatRoute, findClaude } from '../../src/server/chat.ts'

/** Stands for Claude Code: writes down how it was called and answers by the first word of the message. */
const FAKE = `
import { appendFileSync } from 'node:fs'
const args = process.argv.slice(3)
let text = ''
for await (const d of process.stdin) text += d
appendFileSync(process.argv[2], JSON.stringify({ args, text, cwd: process.cwd(), ours: process.env.CLAUDECODE ?? null }) + '\\n')
const say = o => console.log(JSON.stringify(o)), ev = event => say({ type: 'stream_event', event }), words = t => ev({ type: 'content_block_delta', delta: { type: 'text_delta', text: t } })
const what = text.split('\\n\\n').at(-1)
if (what === 'login') { say({ type: 'result', is_error: true, result: 'Not logged in · Please run /login' }); process.exit(1) }
if (what === 'lost' && args.includes('--resume')) { console.error('No conversation found with session ID: x'); process.exit(1) }
if (what === 'twice' && args.includes('--session-id')) { console.error('Error: Session ID x is already in use.'); process.exit(1) }
ev({ type: 'content_block_start', content_block: { type: 'text' } })
words('Строю. ')
if (what === 'wait') await new Promise(ok => setTimeout(ok, 20000))
ev({ type: 'content_block_start', content_block: { type: 'tool_use', id: 'a', name: 'mcp__city__make_towns' } })
say({ type: 'assistant', message: { content: [{ type: 'tool_use', id: 'a', name: 'mcp__city__make_towns', input: { name: 'Порт', variants: 2 } }] } })
say({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 'a', content: [{ type: 'text', text: 't1' }, { type: 'image', source: { data: 'QUJD' } }] }] } })
ev({ type: 'content_block_start', content_block: { type: 'text' } })
words('Готово.')
say({ type: 'result', is_error: false, result: 'Готово.' })
`
const CHAT = '0b0c7c52-6f3a-4d0e-9d55-0123456789ab'
let folder: string, server: Server, base: string, found = true
beforeAll(async () => {
  folder = await mkdtemp(join(tmpdir(), 'chat-'))
  await writeFile(join(folder, 'fake.mjs'), FAKE)
  const route = chatRoute(() => (found ? [process.execPath, join(folder, 'fake.mjs'), join(folder, 'calls')] : null), join(folder, 'work'))
  server = createServer((q, r) => void route(q, r))
  await new Promise<void>(ok => server.listen(0, '127.0.0.1', ok))
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})
beforeEach(async () => { found = true; await writeFile(join(folder, 'calls'), '') })
afterAll(async () => { server.closeAllConnections(); server.close(); await rm(folder, { recursive: true, force: true, maxRetries: 5 }) })

const post = (m: Partial<ChatMessage>, headers: Record<string, string> = {}, signal?: AbortSignal) => fetch(base, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify({ chat: CHAT, tab: 'tab-12345', about: 'Открыт t1', fresh: true, ...m }), ...(signal ? { signal } : {}) })
const events = async (r: Response) => (await r.text()).trim().split('\n').map(l => JSON.parse(l) as ChatEvent)
const calls = async () => (await readFile(join(folder, 'calls'), 'utf8')).trim().split('\n').filter(Boolean).map(l => JSON.parse(l) as { args: string[]; text: string; cwd: string; ours: string | null })

describe('messages from the editor', () => {
  it('streams words, commands and pictures', async () => {
    expect(await events(await post({ text: 'строй' }))).toEqual([{ text: 'Строю. ' }, { call: { id: 'a', name: 'make_towns', title: 'Строю варианты' } }, { input: { id: 'a', brief: '«Порт»; вариантов: 2', args: '{\n "name": "Порт",\n "variants": 2\n}' } }, { result: { id: 'a', ok: true, text: 't1' } }, { picture: 'QUJD' }, { text: '\n\n' }, { text: 'Готово.' }, { done: true }])
  })

  it('says what exactly a command was asked for', () => {
    expect(briefOf('change_editor', { streets: [{ do: 'lay', line: [[0, 0], [9, 9]] }, { do: 'level', at: [1, 2] }], hour: 18 })).toBe('новая улица; убрать лестницу; 18 ч')
    expect(briefOf('change_editor', { houses: [{ house: 12, set: { floors: 3, roofColour: null } }] })).toBe('дом #12: floors = 3, roofColour = обычное')
    expect(briefOf('change_town', { town: 't1', edits: [{ do: 'add', kind: 'street' }, { do: 'set', key: 'river:0', to: { width: 20 } }] })).toBe('добавить: улица; river:0: width = 20')
    expect(briefOf('change_town', { edits: [{ do: 'add', kind: 'square' }, { do: 'add', kind: 'hall' }] })).toBe('добавить: площадь; добавить: здание')
    expect(briefOf('change_town', { edits: [{ do: 'add', kind: 'green' }, { do: 'add', kind: 'pond' }] })).toBe('добавить: зелень; добавить: пруд')
    expect(briefOf('change_town', { edits: [{ do: 'add', kind: 'marsh' }] })).toBe('добавить: болото')
    expect(briefOf('change_town', { edits: [{ do: 'add', kind: 'wharf' }, { do: 'add', kind: 'mole' }, { do: 'add', kind: 'ferry' }] })).toBe('добавить: причалы; добавить: волнолом; добавить: паром')
    expect(briefOf('change_town', { edits: Array.from({ length: 6 }, (_, i) => ({ do: 'remove', key: `hill:${i}` })) })).toBe('убрать: hill:0; убрать: hill:1; убрать: hill:2 и ещё 3')
    expect(briefOf('change_editor', { site: [{ do: 'move', house: 7, by: [5, 0] }, { do: 'land', how: 'raise', at: [0, 0], by: 4 }, { do: 'raze_tower', at: [1, 1] }] })).toBe('передвинуть дом #7; поднять землю на 4 м; убрать башню')
    expect(briefOf('look_at_screen', {})).toBe('')
    // The model may send anything.
    for (const odd of [null, 5, 'x', [], { edits: 7 }, { edits: [null, { to: 3 }] }, { houses: [{}], things: [1], options: [] }]) for (const n of ['change_town', 'change_editor', 'show_in_editor', 'find_buildings', 'make_towns']) expect(typeof briefOf(n, odd)).toBe('string')
    expect(briefOf('open_in_editor', { town: 'x'.repeat(900) }).length).toBeLessThanOrEqual(160)
  })

  it('gives the town commands and nothing else', async () => {
    process.env.CLAUDECODE = '1'
    try { await events(await post({ text: 'смотри @C:/secret.txt' })) } finally { delete process.env.CLAUDECODE }
    const [{ args, text, cwd, ours }] = await calls() as [Awaited<ReturnType<typeof calls>>[number]], after = (k: string) => args[args.indexOf(k) + 1]
    expect(args).toEqual(expect.arrayContaining(['--restricted', '--strict-mcp-config', '--disable-slash-commands']))
    expect([after('--tools'), after('--allowedTools'), after('--disallowedTools'), after('--permission-mode')]).toEqual(['', 'mcp__city', 'mcp__city__remove_town,mcp__city__remove_model,mcp__city__add_sources', 'dontAsk'])
    // The commands of this conversation go to the page where it was written.
    expect(JSON.parse(after('--mcp-config')!)).toEqual({ mcpServers: { city: { type: 'http', url: `${base}/mcp?tab=tab-12345`, timeout: 150_000 } } })
    expect(text).toContain('Открыт t1')
    expect(text).not.toContain('@C:')
    expect(args.join(' ')).not.toContain('смотри')
    expect(cwd).toContain('work')
    expect(ours).toBeNull()
  })

  it('goes on with the same conversation', async () => {
    await events(await post({ text: 'раз' }))
    await events(await post({ text: 'два', fresh: false }))
    expect((await calls()).map(c => c.args.slice(-2))).toEqual([['--session-id', CHAT], ['--resume', CHAT]])
  })

  it('finds its way when the page and the program disagree on the beginning', async () => {
    expect((await events(await post({ text: 'lost', fresh: false }))).at(-1)).toEqual({ done: true })
    expect((await events(await post({ text: 'twice' }))).at(-1)).toEqual({ done: true })
    expect((await calls()).map(c => c.args.at(-2))).toEqual(['--resume', '--session-id', '--session-id', '--resume'])
  })

  it('stops when the page goes away', async () => {
    const stop = new AbortController(), r = await post({ text: 'wait' }, {}, stop.signal), body = r.body!.getReader()
    await body.read()
    expect((await post({ text: 'ещё' })).status).toBe(409)
    stop.abort()
    await body.read().catch(() => {})
    await expect.poll(async () => { const q = await post({ text: 'снова' }); await q.text(); return q.status }, { timeout: 5000 }).toBe(200)
  })

  it('explains what is missing', async () => {
    const fault = (await events(await post({ text: 'login' }))).at(-1) as { error: string }
    expect(fault.error).toContain('/login')
    found = false
    const r = await post({ text: 'раз' })
    expect([r.status, ((await r.json()) as { error: string }).error]).toEqual([503, expect.stringContaining('Claude Code не найден')])
  })

  it('refuses other sites and bad messages', async () => {
    expect((await post({ text: 'раз' }, { Origin: 'https://example.com' })).status).toBe(403)
    expect((await post({ text: 'раз' }, { 'Content-Type': 'text/plain' })).status).toBe(403)
    for (const bad of [{ text: '' }, { text: 'x'.repeat(4001) }, { text: 'раз', chat: '--resume' }, { text: 'раз', tab: 'a&b=c' }]) expect((await post(bad)).status).toBe(400)
    expect(await calls()).toEqual([])
  })

  it('passes by the shim of npm on Windows', async () => {
    const real = join(folder, 'node_modules', '@anthropic-ai', 'claude-code', 'bin')
    await import('node:fs/promises').then(f => f.mkdir(real, { recursive: true }))
    await writeFile(join(folder, 'claude.cmd'), '')
    await writeFile(join(real, 'claude.exe'), '')
    expect(findClaude({ PATH: folder }, true)).toEqual([join(real, 'claude.exe')])
  })
})
