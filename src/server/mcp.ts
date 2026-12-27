import type { IncomingMessage, ServerResponse } from 'node:http'
import { toNodeHandler } from '@modelcontextprotocol/node'
import { createMcpHandler, McpServer, type CallToolResult } from '@modelcontextprotocol/server'
import type { Plugin } from 'vite'
import * as z from 'zod'
import { WARD_TITLES } from '../core/wards.ts'
import type { LooseEdit, Where } from '../plan/batch.ts'
import { BriefError, readBrief, SIDES, type Brief } from '../plan/brief.ts'
import type { Report } from '../plan/report.ts'
import { TOWNS } from '../plan/towns.ts'
import type { EditorAsk } from '../core/remote.ts'
import { chatRoute } from './chat.ts'
import { BodyError, readJson, rejectForeign, rejectSite, reply } from './guard.ts'
import { picture, type Frame } from './pictures.ts'
import { planned } from './plans.ts'
import { buildingGroup, buildingKind, conditions, hour, lookChange, planEdit, point, spotOnPlan } from './schema.ts'
import { NoTabError, Tabs } from './tab.ts'
import { TownError, Towns, type Town } from './towns.ts'

const GUIDE = `Medieval towns from conditions, and the 3D editor that shows them. All replies are in Russian, the language of the user.
Work from conditions, not from drawings: say what the land is, why the town grew and who lives where; the generator places streets, walls and houses. Coordinates are metres [east, north] from the middle of the map.
Usual course: make_towns with a few variants, show the user the picture and the links, then change_town for the chosen one, open_in_editor for 3D, change_editor for the look.
Town commands work without an open page. Editor commands need the 3D page open in the browser of the user; if it is not, give the user the link from the reply.
Replies name every condition that could not be met. Tell the user about them.
The user can draw numbered marks over the page. When the user says "here", "this one", "1" or "as I drew", call look_at_screen: it returns what is on the screen with the marks and says in coordinates what lies under each of them. Then choose the command by the mark: a line between streets is a new street (change_editor streets lay, or change_town add street for the plan), a mark on stairs is streets level, a mark on a house is houses, site move or streets raze, a mark on a tower is site raze_tower, a ring is everything inside it, or land to put right with site land.`

class Refusal extends Error {}
const n = (v: number, digits = 0) => v.toLocaleString('ru', { maximumFractionDigits: digits })
const text = (t: string): CallToolResult => ({ content: [{ type: 'text', text: t }] })
const image = (jpeg: string) => ({ type: 'image' as const, data: jpeg, mimeType: 'image/jpeg' })

function facts({ facts: f }: Report): string {
  return `${n(f.population)} жителей, ${n(f.hectares, 1)} га, домов ${n(f.houses)}, районов ${f.districts}, ${f.wall ? `стена ${n(f.wall / 1000, 1)} км, ворот ${f.gates}` : 'без стен'}, под домами ${n(f.built * 100)}% земли кварталов`
}
const issues = (r: Report): string => (r.issues.length ? `Не выполнено: ${r.issues.map(i => i.text).join(' ')}` : 'Все условия выполнены.')
const links = (base: string, id: string) => `План: ${base}/plan.html?town=${id}\n3D: ${base}/#town=${id}`

/** Where a place is as seen from the main market. */
function bearing(from: readonly [number, number], to: readonly [number, number]): string {
  const x = to[0] - from[0], y = to[1] - from[1], d = Math.hypot(x, y)
  return d < 15 ? 'в середине' : `${n(Math.round(d / 10) * 10)} м от рынка, ${SIDES[(Math.round((Math.atan2(y, x) * 4) / Math.PI) + 8) % 8]![1]}`
}
function details(r: Report): string {
  const market = r.places[0]!.at, xy = (p: readonly [number, number]) => `[${p.map(Math.round).join(', ')}]`
  const own = (o: Report['places'][number]) => [o.stage && `эпоха ${o.stage}`, o.share !== undefined && `вес ${n(o.share, 2)}`, o.open && 'без своей стены', o.radius && `радиус ${n(o.radius)} м`, o.height && `высота ${n(o.height)} м`, o.width && `ширина ${n(o.width)} м`, o.line && `${o.kind === 'river' ? 'русло' : 'точки'} ${o.line.map((q, i) => ({ q, i })).filter(({ q }) => Math.max(Math.abs(q[0]), Math.abs(q[1])) < r.view).map(({ q, i }) => `${o.key}:${i} ${xy(q)}`).join(' ')}`].filter(Boolean).join(', ')
  return [
    'Места (ключ, название, где, свойства):', ...r.places.map(o => `  ${o.key}  ${o.name}  ${xy(o.at)} ${bearing(market, o.at)}${own(o) ? `; ${own(o)}` : ''}`),
    'Районы (ключ, характер, площадь, где):', ...r.districts.map(d => `  district:${d.id}  ${WARD_TITLES[d.ward].toLowerCase()} (${d.ward})${d.chosen ? ', задан' : ''}, ${n(d.hectares, 1)} га, ${xy(d.at)} ${bearing(market, d.at)}${d.density === null ? '' : `, плотность ${n(d.density, 2)}`}`),
  ].join('\n')
}

/** Districts that nobody asked to change and whose character is another one now: a new road or square lays the streets anew. */
export function shifted(before: Pick<Report, 'districts'>, after: Pick<Report, 'districts'>): string {
  const far = (a: readonly [number, number], b: readonly [number, number]) => Math.hypot(a[0] - b[0], a[1] - b[1])
  const all = after.districts.filter(d => !d.chosen).flatMap(d => {
    const was = [...before.districts].sort((a, b) => far(a.at, d.at) - far(b.at, d.at))[0]
    return !was || was.ward === d.ward || far(was.at, d.at) > Math.sqrt(d.hectares * 1e4) / 2 ? [] : [`district:${d.id} ${WARD_TITLES[was.ward].toLowerCase()} → ${WARD_TITLES[d.ward].toLowerCase()}`]
  })
  return all.length ? `Заодно сменили характер районы, которых правка не называла: ${all.join('; ')}. Скажите об этом пользователю; прежний характер возвращает set с ward.` : ''
}

async function plan(ask: Parameters<typeof planned>[0]): Promise<{ report: Report; svg: string }> {
  const r = await planned(ask)
  if ('error' in r) throw new Refusal(r.index === undefined ? r.error : `Правка ${r.index + 1} не прошла, город не изменён. ${r.error}`)
  return r
}
const pictured = (draw: typeof picture) => async (told: string, frames: readonly Frame[]): Promise<CallToolResult> => {
  const jpeg = await draw(frames)
  return { content: [{ type: 'text', text: jpeg ? told : `${told}\n(Картинки нет: не найден Edge или Chrome.)` }, ...(jpeg ? [image(jpeg.toString('base64'))] : [])] }
}

/** What an edit did, in a few words, for the history and the reply. */
function noted(e: LooseEdit): string {
  const at = (w: Where | undefined) => (!w ? '' : 'from' in w ? ` → ${w.metres ? `${w.metres} м на ${SIDES.find(([k]) => k === w.side)?.[1]} от ` : ''}${w.from}` : ` → [${w.join(', ')}]`)
  if (e.do === 'add') return `добавлено: ${e.kind}${at(e.at)}`
  if (e.do === 'move') return `передвинуто: ${e.key}${at(e.at)}`
  if (e.do === 'remove') return `убрано: ${e.key}`
  return `${e.do === 'set' ? e.key : 'город'}: ${Object.entries(e.to).map(([k, v]) => `${k} = ${v === null ? 'обычное' : String(v)}`).join(', ')}`
}

export interface Desk { towns: Towns; tabs: Tabs; picture: typeof picture; /** Where Claude Code is. */ claude?: () => string[] | null }

/** One server for one request: everything that lasts is on the desk. */
export function assistantServer({ towns, tabs, picture: draw }: Desk, base: string, tab: string | null = null): McpServer {
  const shown = pictured(draw)
  const server = new McpServer({ name: 'city-upscale-3d', version: '1.0.0' }, { instructions: GUIDE })
  /** Reasons that the model can act on go back as they are; anything else is our own fault. */
  const guarded = <A>(work: (a: A) => Promise<CallToolResult>) => async (a: A): Promise<CallToolResult> => {
    try { return await work(a) } catch (e) {
      const known = e instanceof Refusal || e instanceof TownError || e instanceof BriefError || e instanceof NoTabError
      if (!known) console.error(e)
      return { ...text(known ? e.message : 'Команда неожиданно остановилась. Подробности в окне сервера.'), isError: true }
    }
  }
  const reading = { readOnlyHint: true, openWorldHint: false }, writing = { readOnlyHint: false, destructiveHint: false, openWorldHint: false }, town = z.string().describe('Number of a town, such as t3')

  server.registerTool('make_towns', {
    title: 'Построить города', annotations: writing,
    description: 'Makes one or more towns from conditions and saves them. Leave out what the user did not say: the land and the seed decide it. Returns a picture of all variants, facts, unmet conditions and links.',
    inputSchema: z.strictObject({
      name: z.string().min(1).max(80), conditions: conditions.default({}), variants: z.int().min(1).max(6).default(1).describe('Different towns under the same conditions'),
      like: z.string().optional().describe('Start from the conditions of a town (t3) or of a real one (names in list_towns); conditions then change only what they name'),
      without: z.array(z.string()).max(20).optional().describe('Fields of the borrowed conditions to drop'), seed: z.int().min(0).max(2 ** 31 - 10).optional().describe('First seed. The same conditions and seed always give the same town'),
    }),
  }, guarded(async ({ name, conditions: given, variants, like, without, seed }) => {
    let start: Partial<Brief> = {}
    if (like) {
      const real = TOWNS.find(t => t.id === like)
      start = real ? { ...real.brief } : (await towns.get(like)).wish
      for (const k of without ?? []) { if (!(k in start)) throw new Refusal(`В условиях города ${like} нет поля «${k}». Есть: ${Object.keys(start).join(', ')}.`); start = Object.fromEntries(Object.entries(start).filter(([f]) => f !== k)) }
    }
    const first = seed ?? (like && start.seed !== undefined && variants === 1 ? start.seed : 1 + Math.floor(Math.random() * 99_000))
    const briefs = Array.from({ length: variants }, (_, i) => readBrief({ ...start, ...given, seed: first + i })), made: { town: Town; report: Report; svg: string }[] = []
    // Counted before anything is saved: conditions that cannot be built leave no towns behind.
    const plans = await Promise.all(briefs.map(brief => plan({ brief, plain: variants > 1 })))
    for (const [i, p] of plans.entries()) made.push({ town: await towns.add(variants > 1 ? `${name}, вариант ${i + 1}` : name, briefs[i]!), ...p })
    return shown(made.map(({ town: t, report: r }) => `${t.id} «${t.name}», seed ${t.brief.seed}\n${facts(r)}\n${issues(r)}\n${links(base, t.id)}`).join('\n\n') + (variants === 1 ? `\n\n${details(made[0]!.report)}` : '\n\nКлючи мест и районов даёт look_at_towns.'), made.map(m => ({ svg: m.svg, title: variants > 1 ? `${m.town.id}, seed ${m.town.brief.seed}` : '' })))
  }))

  server.registerTool('look_at_towns', {
    title: 'Посмотреть города', annotations: reading,
    description: 'Picture and facts. One town: also its conditions and the keys of places and districts for change_town, and it can show only a part, larger. Several towns: side by side.',
    inputSchema: z.strictObject({ towns: z.array(town).min(1).max(6), part: z.strictObject({ at: spotOnPlan, radius: z.number().min(40).max(5000).describe('Metres') }).optional().describe('Only for one town') }),
  }, guarded(async ({ towns: ids, part }) => {
    const all = await Promise.all(ids.map(id => towns.get(id)))
    if (all.length > 1) {
      const plans = await Promise.all(all.map(t => plan({ brief: t.brief, plain: true })))
      return shown(all.map((t, i) => `${t.id} «${t.name}», seed ${t.brief.seed}\n${facts(plans[i]!.report)}\n${issues(plans[i]!.report)}`).join('\n\n'), all.map((t, i) => ({ svg: plans[i]!.svg, title: `${t.id} ${t.name}` })))
    }
    const t = all[0]!, p = await plan({ brief: t.brief, ...(part ? { part: part as { at: Where; radius: number } } : {}) })
    return shown(`${t.id} «${t.name}», seed ${t.brief.seed}\n${facts(p.report)}\n${issues(p.report)}\n${links(base, t.id)}\nУсловия: ${JSON.stringify(t.wish)}\nПравки: ${t.past.map(o => o.note).join(' | ') || 'не было'}\n\n${details(p.report)}`, [{ svg: p.svg, title: '' }])
  }))

  server.registerTool('change_town', {
    title: 'Изменить город', annotations: writing,
    description: 'Moves, adds, removes or changes places and districts of a town, or the town itself, on the same land. The edits go one after another, each on the result of the one before (keys such as harbour:1 may shift), and either all of them happen or none. To change the land itself use make_towns with like.',
    inputSchema: z.strictObject({ town, edits: z.array(planEdit).min(1).max(20) }),
  }, guarded(async ({ town: id, edits }) => {
    let before: Report | undefined, after: { report: Report; svg: string } | undefined
    const list = edits as LooseEdit[], note = list.map(noted).join('; ')
    const t = await towns.change(id, note, async now => { before = (await plan({ brief: now.brief, plain: true })).report; after = await plan({ brief: now.brief, edits: list }); return after.report.settled })
    tabs.changed(id)
    const old = new Set(before!.issues.map(i => i.text)), fresh = after!.report.issues.filter(i => !old.has(i.text))
    return shown(`${t.id} «${t.name}»: ${note}\nБыло: ${facts(before!)}\nСтало: ${facts(after!.report)}\n${fresh.length ? `Новые замечания: ${fresh.map(i => i.text).join(' ')}` : 'Новых замечаний нет.'}\n${[shifted(before!, after!.report), links(base, id)].filter(Boolean).join('\n')}\n\n${details(after!.report)}`, [{ svg: after!.svg, title: '' }])
  }))

  server.registerTool('undo_town', {
    title: 'Отменить правки города', annotations: writing, description: 'Takes back the last calls of change_town and edits made by hand.',
    inputSchema: z.strictObject({ town, steps: z.int().min(1).max(40).default(1) }),
  }, guarded(async ({ town: id, steps }) => {
    const { town: t, undone } = await towns.undo(id, steps), p = await plan({ brief: t.brief })
    tabs.changed(id)
    return shown(`${id} «${t.name}», отменено: ${undone.join(' | ')}\n${facts(p.report)}\n${issues(p.report)}`, [{ svg: p.svg, title: '' }])
  }))

  server.registerTool('list_towns', { title: 'Список городов', annotations: reading, description: 'Saved towns, and real towns whose conditions can be borrowed with like.', inputSchema: z.strictObject({}) }, guarded(async () => {
    const all = await Promise.all((await towns.ids()).map(id => towns.get(id).catch((e: Error) => `${id}: ${e.message}`)))
    return text(`Сохранённые города:\n${all.map(t => (typeof t === 'string' ? t : `${t.id} «${t.name}», ${t.brief.site}, ${n(t.brief.population)} жителей, правок ${t.past.length}`)).join('\n') || 'пока нет'}\n\nНастоящие города для like:\n${TOWNS.map(t => `${t.id}: ${t.name}, ${t.when}. ${t.why}`).join('\n')}`)
  }))

  server.registerTool('remove_town', { title: 'Удалить город', annotations: { ...writing, destructiveHint: true }, description: 'Deletes a saved town for good. Only when the user asks for it.', inputSchema: z.strictObject({ town }) }, guarded(async ({ town: id }) => text(`Город ${id} «${(await towns.remove(id)).name}» удалён.`)))

  const editor = async (ask: EditorAsk): Promise<CallToolResult> => {
    let a
    try { a = await tabs.ask(ask, tab) } catch (e) { if (e instanceof NoTabError) throw new Refusal(`${e.message} Попросите пользователя открыть в браузере ${base}/${ask.do === 'open' ? `#town=${ask.town}` : ''} и повторите.`); throw e }
    if ('error' in a) throw new Refusal(a.error)
    return { content: [{ type: 'text', text: a.text }, ...(a.image ? [image(a.image)] : [])] }
  }
  const pictureToo = z.boolean().default(true).describe('Return a picture of what is seen now')

  server.registerTool('open_in_editor', {
    title: 'Открыть город в 3D', annotations: writing, description: 'Opens a saved town in the 3D page of the user. If that page has unsaved edits it refuses, unless discard is true; ask the user first.',
    inputSchema: z.strictObject({ town, discard: z.boolean().default(false) }),
  }, guarded(async ({ town: id, discard }) => { const t = await towns.get(id); return editor({ do: 'open', town: id, name: t.name, brief: t.brief, discard }) }))

  server.registerTool('editor_state', {
    title: 'Что открыто в 3D', annotations: reading, description: 'The city in the 3D page: districts with their numbers, buildings by kind, style, edits, hour.',
    inputSchema: z.strictObject({ options: z.boolean().default(false).describe('Also every setting with its value and limits') }),
  }, guarded(({ options }) => editor({ do: 'state', options })))

  server.registerTool('find_buildings', {
    title: 'Найти здания', annotations: reading, description: 'Buildings of the open city with number, kind, floors, material, district and place, the nearest first.',
    inputSchema: z.strictObject({ kind: buildingKind.optional(), group: buildingGroup.optional(), district: z.int().min(-1).optional(), near: point.optional().describe('Metres [east, north]; without it the main square'), limit: z.int().min(1).max(100).default(15) }),
  }, guarded(a => editor({ do: 'find', ...a })))

  server.registerTool('change_editor', {
    title: 'Изменить вид в 3D', annotations: writing, description: 'Changes how the open city looks: the style, any setting, districts, single houses, things in the streets, single streets and flights of stairs, the hour. All of it happens or nothing. The user sees it at once and can save it.',
    inputSchema: z.strictObject({ ...lookChange, hour: hour.optional(), picture: pictureToo }),
  }, guarded(({ hour: at, picture: shot, ...change }) => editor({ do: 'change', change: change as Extract<EditorAsk, { do: 'change' }>['change'], ...(at === undefined ? {} : { hour: at }), picture: shot })))

  server.registerTool('show_in_editor', {
    title: 'Показать место в 3D', annotations: writing, description: 'Points the camera of the 3D page at a building, a district, a place or the whole town and returns what is seen. Without a spot the view stays.',
    inputSchema: z.strictObject({
      spot: z.union([z.strictObject({ building: z.int().min(0) }), z.strictObject({ district: z.int().min(0) }), z.strictObject({ place: z.string().describe('Place of things in 3D such as h12 or p0. For places of the plan (castle, harbour:0) give their coordinates in at') }), z.strictObject({ at: point })]).optional(), overview: z.boolean().optional().describe('The whole town'),
      from: z.number().optional().describe('Side the camera stands on, degrees from east to north: 0 east, 90 north, 270 south'), distance: z.number().min(5).max(6000).optional().describe('Metres'), height: z.number().min(1.5).max(3000).optional().describe('Metres above the spot; about 2 is the eye of a walker'),
      hour: hour.optional(), picture: pictureToo,
    }),
  }, guarded(({ spot, ...a }) => editor({ do: 'show', ...(spot ? { spot: spot as Extract<EditorAsk, { do: 'show' }>['spot'] & object } : {}), ...a })))

  server.registerTool('look_at_screen', {
    title: 'Посмотреть на экран', annotations: reading, description: 'What the user sees now, 3D or plan, as a picture with the marks drawn over it, and for each mark its course in map metres and what lies under it: streets, dead ends, stairs, houses with numbers, fences, things.',
    inputSchema: z.strictObject({}),
  }, guarded(() => editor({ do: 'look' })))

  server.registerTool('undo_in_editor', { title: 'Отменить в 3D', annotations: writing, description: 'Takes back the last change_editor.', inputSchema: z.strictObject({}) }, guarded(() => editor({ do: 'undo' })))
  return server
}

type Handler = (req: IncomingMessage, res: ServerResponse) => Promise<void>
/** The addresses of the assistant: `/mcp` for the model, `/api/towns`, `/api/editor` and `/api/claude` for the pages. */
export function assistantRoutes(desk: Desk): Record<string, Handler> {
  const mcp = toNodeHandler(createMcpHandler(({ requestInfo }) => assistantServer(desk, `http://${requestInfo?.headers.get('host') ?? '127.0.0.1:4173'}`, requestInfo ? new URL(requestInfo.url).searchParams.get('tab') : null)))
  return {
    '/mcp': async (req, res) => {
      const foreign = req.method === 'POST' ? rejectForeign(req.headers) : rejectSite(req.headers)
      if (foreign) return reply(res, 403, { error: foreign })
      await mcp(req, res)
    },
    '/api/towns': async (req, res) => {
      const foreign = req.method === 'POST' ? rejectForeign(req.headers) : rejectSite(req.headers)
      if (foreign) return reply(res, 403, { error: foreign })
      try {
        if (req.method === 'GET') { const { id, name, brief } = await desk.towns.get(new URL(req.url ?? '/', 'http://localhost').searchParams.get('id') ?? ''); return reply(res, 200, { id, name, brief }) }
        if (req.method !== 'POST') return reply(res, 405, { error: 'Нужен GET или POST.' })
        const { id, name, brief } = await readJson(req, 200_000) as { id?: unknown; name?: unknown; brief?: unknown }, next = readBrief(brief)
        // Without a number it is a draft of the page that Claude is about to work on.
        if (id === undefined) return reply(res, 200, { id: (await desk.towns.add(String(name ?? '').trim().slice(0, 80) || 'Черновик', next)).id })
        await desk.towns.change(String(id), 'правка мышью', async () => next)
        reply(res, 200, {})
      } catch (e) { if (e instanceof TownError || e instanceof BriefError || e instanceof BodyError) reply(res, 400, { error: e.message }); else throw e }
    },
    '/api/editor': desk.tabs.handle,
    '/api/claude': chatRoute(desk.claude),
  }
}

export function assistant(folder = 'drafts'): Plugin {
  const use = (s: { middlewares: { use: (path: string, h: (q: IncomingMessage, r: ServerResponse) => void) => unknown } }) => {
    for (const [path, handle] of Object.entries(assistantRoutes({ towns: new Towns(folder), tabs: new Tabs(), picture }))) s.middlewares.use(path, (q, r) => { handle(q, r).catch((e: unknown) => { console.error(e); if (!r.headersSent) reply(r, 500, { error: 'Сервер неожиданно остановился.' }) }) })
  }
  return { name: 'city-assistant', configureServer: use, configurePreviewServer: use }
}
