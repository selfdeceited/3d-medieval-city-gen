import type { NamedStreet } from '../core/city.ts'
import { dist, dot, lineDistance, lerp, sub, unit, type Pt } from '../core/geom.ts'
import { formOf, type HallForm } from '../core/halls.ts'
import { Rng } from '../core/random.ts'
import type { Ward } from '../core/wards.ts'
import { riverGap } from './anchors.ts'
import type { Lane } from './blocks.ts'
import { NUCLEI } from './brief.ts'
import { districtAt, heartOf, type District } from './districts.ts'
import type { Plan } from './plan.ts'
import { crossings, edgeDistance, inShape, lengthOf, simplify, stretches, walkLine } from './poly.ts'
import { isMain } from './roads.ts'
import { shoreGap } from './site.ts'

/** Words that streets and quarters are called by, as they go with «улица». */
const WORDS: Record<Ward, readonly string[]> = {
  craft: ['Кожевенная', 'Гончарная', 'Кузнечная', 'Бондарная', 'Ткацкая', 'Красильная', 'Седельная', 'Медницкая', 'Плотницкая', 'Шорная', 'Токарная', 'Стекольная', 'Колёсная', 'Суконная', 'Литейная'],
  merchant: ['Соляная', 'Хлебная', 'Мясницкая', 'Ювелирная', 'Меняльная', 'Пряная', 'Винная', 'Свечная', 'Медовая', 'Шёлковая', 'Весовая', 'Гостиная', 'Купеческая', 'Аптекарская', 'Книжная'],
  rich: ['Дворянская', 'Посольская', 'Липовая', 'Серебряная', 'Господская', 'Фонтанная', 'Каштановая', 'Розовая', 'Гербовая', 'Судейская', 'Рыцарская', 'Парадная'],
  poor: ['Глиняная', 'Грязная', 'Кривая', 'Соломенная', 'Крапивная', 'Овражная', 'Козья', 'Гусиная', 'Лоскутная', 'Дровяная', 'Дымная', 'Поросячья'],
  port: ['Рыбацкая', 'Корабельная', 'Якорная', 'Канатная', 'Парусная', 'Лоцманская', 'Смоляная', 'Матросская', 'Маячная', 'Бочарная', 'Сельдяная', 'Вёсельная'],
  plain: ['Садовая', 'Вишнёвая', 'Каменная', 'Тихая', 'Колодезная', 'Старая', 'Длинная', 'Узкая', 'Косая', 'Медвежья', 'Лисья', 'Яблоневая', 'Голубиная', 'Сиреневая', 'Ореховая', 'Журавлиная', 'Ясеневая', 'Пекарская', 'Огородная', 'Заячья', 'Кленовая', 'Рябиновая', 'Калиновая', 'Дубовая', 'Полынная', 'Луговая', 'Ветреная', 'Солнечная', 'Полуденная', 'Лебединая', 'Соколиная', 'Барсучья', 'Оленья', 'Кошачья', 'Черепичная', 'Кирпичная', 'Дальняя', 'Ближняя', 'Песчаная', 'Моховая', 'Ключевая', 'Банная', 'Прачечная', 'Воробьиная'],
}
/** Words with the stress on the end. */
const STRESSED = new Set(['Мостовая', 'Речная', 'Валовая', 'Большая', 'Кривая', 'Косая', 'Крутая', 'Береговая', 'Цеховая', 'Весовая', 'Дровяная', 'Луговая', 'Моховая', 'Ключевая'])
/** They tell of a street and not of a quarter. */
const OF_STREETS = new Set(['Тихая', 'Длинная', 'Узкая', 'Косая', 'Старая', 'Кривая', 'Каменная', 'Весовая', 'Дальняя', 'Ближняя'])
/** The same word as it goes with «переулок». */
export function masculine(word: string): string {
  if (word.endsWith('яя')) return word.slice(0, -2) + 'ий'
  if (word.endsWith('ья')) return word.slice(0, -2) + 'ий'
  if (STRESSED.has(word)) return word.slice(0, -2) + 'ой'
  return word.slice(0, -2) + (/[кгхшжчщ]ая$/.test(word) ? 'ий' : 'ый')
}

const HALLS: Partial<Record<HallForm, string>> = { temple: 'Соборная', abbey: 'Монастырская', townhall: 'Ратушная', barracks: 'Казарменная', arsenal: 'Оружейная', guild: 'Цеховая', customs: 'Таможенная', granary: 'Амбарная', market: 'Торговая', keep: 'Башенная' }
const WINDS = ['Восточная', 'Северо-восточная', 'Северная', 'Северо-западная', 'Западная', 'Юго-западная', 'Южная', 'Юго-восточная'] as const
const windOf = (from: Pt, to: Pt): string => WINDS[(Math.round(Math.atan2(to[1] - from[1], to[0] - from[0]) / (Math.PI / 4)) + 8) % 8]!
const hallsOf = (p: Plan) => p.halls.flatMap(h => { const word = HALLS[formOf(h, h.wish)]; return word ? [{ word, ring: h.ring, at: h.at }] : [] })
/** Every place has an order of its own for the words, so that a change elsewhere moves few names. */
const shuffled = (words: readonly string[], seed: number, [x, y]: Pt): string[] => words.map((w, i) => ({ w, k: new Rng(seed, 77, Math.round(x / 40), Math.round(y / 40), i, words.length).next() })).sort((a, b) => a.k - b.k).map(o => o.w)

/** Quarters that the user named, by the point that the brief keeps for them. */
export function ownNames(districts: readonly District[], areas: Plan['brief']['areas'] = []): Map<District, string> {
  const out = new Map<District, string>()
  for (const a of areas) { const d = a.name && districtAt(districts, a.at); if (d) out.set(d, a.name!) }
  return out
}

/** Calls every quarter after what makes it different: a place in it, the river before it, its height, or the people who live there. No name comes twice. */
export function nameQuarters(p: Plan): void {
  const { site, brief: { seed }, districts } = p, own = ownNames(districts, p.brief.areas), used = new Set(own.values()), market = p.anchors.market, halls = hallsOf(p), hearts = new Map(districts.map(d => [d, heartOf(d.shape)]))
  const height = (d: District) => site.grid.read(site.height, hearts.get(d)!), rest = districts.filter(d => !own.has(d)), wish: { d: District; rank: number; name: string }[] = [], ask = (d: District, rank: number, ...names: string[]) => names.forEach((name, i) => wish.push({ d, rank: rank + i / 50, name }))
  const byHeight = districts.filter(d => d.kind !== 'suburb').sort((a, b) => height(a) - height(b)), low = byHeight[0], high = byHeight.at(-1)
  const usual = new Set<string>(NUCLEI.map(([, t]) => t)), courses = site.rivers.filter(r => !r.canal)
  for (const d of rest) {
    const at = hearts.get(d)!, n = p.nuclei[d.nucleus], side = windOf(market, at), form = d.kind === 'suburb' ? 'посад' : 'квартал'
    if (n && !usual.has(n.name) && inShape(n.at, d.shape)) ask(d, 0, n.name)
    if (d.kind === 'suburb') ask(d, 6, `${masculine(side)} посад`, 'Заставье', `${side} слобода`)
    else {
      if (edgeDistance(market, d.shape) < 45 && d.ward !== 'rich') ask(d, 1, 'Торговая сторона', 'Рыночный квартал')
      if (p.castle && edgeDistance(at, [p.castle]) < 0.35 * site.R) ask(d, 1.2, 'Подзамочье', 'Замковый квартал')
      if (courses.some(r => crossings([market, at], r.line).length % 2)) ask(d, 2, 'Заречье', 'Заречная сторона')
      if (low && high && height(high) - height(low) > 12) { if (d === high) ask(d, 2.2, 'Верхний город'); if (d === low) ask(d, 2.2, 'Нижний город') }
      if (d.kind === 'old') ask(d, 4, 'Старый город', 'Старый двор')
      if (d.kind === 'planned') ask(d, 1.5, 'Новый город')
      if (d.kind === 'harbour') ask(d, 1.5, 'Гавань')
    }
    for (const h of halls) if (inShape(h.at, d.shape) && h.word !== 'Торговая') ask(d, 3, `${masculine(h.word)} ${form}`)
    // Smiths and tanners lived in a sloboda of their own, others at an «end» of the town.
    const forms = d.ward === 'craft' || d.ward === 'port' ? ['слобода', 'квартал', 'конец'] : d.kind === 'suburb' || d.ward === 'poor' ? ['слобода', 'конец', 'квартал'] : ['квартал', 'конец', 'слобода'], words = shuffled(WORDS[d.ward].filter(w => !OF_STREETS.has(w)), seed, at)
    forms.forEach((f, k) => ask(d, 7 + k, ...words.map(w => `${f === 'слобода' ? w : masculine(w)} ${f}`)))
  }
  const named = new Set<District>(own.keys()), roots = new Set<string>()
  for (const [d, name] of own) d.name = name
  // First come quarters with the most telling reasons; the same word goes twice only when there are no others.
  for (const again of [false, true]) for (const w of wish.sort((a, b) => a.rank - b.rank)) {
    const root = w.name.slice(0, 5)
    if (named.has(w.d) || used.has(w.name) || (!again && w.rank >= 7 && roots.has(root))) continue
    named.add(w.d); used.add(w.name); roots.add(root); w.d.name = w.name
  }
  for (const d of districts) if (!named.has(d)) { let k = 2; while (used.has(`Новая слобода ${k}`)) k++; used.add(d.name = `Новая слобода ${k}`) }
}

interface Way { pts: Pt[]; kind: 'main' | 'ring' | 'street' | 'lane'; castle?: true; harbour?: true }
/** Shorter ones have no name of their own. */
const LEAST = { main: 40, ring: 40, street: 45, lane: 45 } as const, COUNTED = 90

/** Names of the streets inside the town, the main ones first. Pieces that go on straight into each other are one street. */
export function nameStreets(p: Plan, lanes: readonly Lane[]): NamedStreet[] {
  const { site, brief: { seed } } = p, town = [...(p.stages.at(-1) ?? []), ...p.districts.filter(d => d.kind === 'suburb').flatMap(d => d.shape)], market = p.anchors.market, halls = hallsOf(p)
  const inside = (line: readonly Pt[]) => stretches(line, q => town.some(r => inShape(q, [r])) && !inShape(q, [p.market]))
  const ways: Way[] = [
    ...p.roads.flatMap(r => inside(r.line).map((pts): Way => ({ pts, kind: isMain(r) ? 'main' : r.kind === 'ring' ? 'ring' : r.kind === 'lane' ? 'lane' : 'street', ...(r.kind === 'castle' ? { castle: true } : {}), ...(r.kind === 'harbour' ? { harbour: true } : {}) }))),
    ...lanes.filter(l => !l.apron).map((l): Way => ({ pts: l.line, kind: l.width >= 5 ? 'street' : 'lane' })),
  ].filter(w => w.pts.length > 1)
  const order = { main: 0, ring: 1, street: 2, lane: 3 }, streets = joined(ways).map(w => ({ ...w, long: lengthOf(w.pts) })).filter(w => w.long >= LEAST[w.kind]).sort((a, b) => order[a.kind] - order[b.kind] || b.long - a.long), used = new Set<string>()
  return streets.flatMap((w): NamedStreet[] => {
    const steps = walkLine(w.pts, 6), mid = steps[steps.length >> 1]!, d = districtAt(p.districts, mid), z = steps.map(q => site.grid.read(site.height, q)), slope = Math.abs(z.at(-1)! - z[0]!) / w.long, words: string[] = []
    const beside = (gap: (q: Pt) => number, room: number) => steps.filter(q => { const g = gap(q); return g > 0 && g < room }).length > 0.7 * steps.length
    if (w.kind === 'ring') words.push('Валовая')
    if (w.castle) words.push('Замковая')
    if (w.harbour) words.push('Портовая')
    for (const h of halls) if (Math.min(...steps.map(q => edgeDistance(q, [h.ring]))) < 14) words.push(h.word)
    if (beside(q => shoreGap(site, q), 26)) words.push('Набережная', beside(q => riverGap(site, q), 26) ? 'Речная' : 'Береговая')
    if (w.kind !== 'lane' && p.bridges.some(b => lineDistance(lerp(b.line[0], b.line[1], 0.5), w.pts) < 5)) words.push('Мостовая')
    if (w.kind === 'main') { if (edgeDistance(w.pts.at(-1)!, [p.market]) < 6 || edgeDistance(w.pts[0]!, [p.market]) < 6) words.push('Большая', 'Рыночная'); if (p.gates.some(g => lineDistance(g.at, w.pts) < 6)) words.push(windOf(market, mid), 'Воротная') }
    if (slope > 0.09 && !(w.kind === 'lane' && slope > 0.12)) words.push('Горная', 'Крутая')
    // The quarter gives its word to one of its own streets.
    const root = d && WORDS[d.ward].find(x => d.name.startsWith(x.slice(0, -2)))
    if (root) words.push(root)
    const own = shuffled(WORDS[d?.ward ?? 'plain'], seed, mid), form = w.kind === 'lane' ? (slope > 0.12 ? 'спуск' : 'переулок') : 'улица', call = (word: string) => (form === 'улица' ? `${word} улица` : `${masculine(word)} ${form}`)
    const all = [...words, ...own, ...(d?.ward === 'plain' ? [] : shuffled(WORDS.plain, seed, mid)), ...shuffled([...WORDS.craft, ...WORDS.merchant, ...WORDS.rich, ...WORDS.poor], seed, mid)].map(call)
    let name = all.find(x => !used.has(x))
    // Where the words have run out a short lane stays without a name; a longer one is counted: 2-й Садовый переулок.
    if (!name && w.long < COUNTED) return []
    for (let k = 2; !name; k++) name = [...own, ...WORDS.plain].map(x => `${k}-${form === 'улица' ? 'я' : 'й'} ${call(x)}`).find(x => !used.has(x))
    used.add(name)
    return [{ name, main: w.kind === 'main' || w.kind === 'ring', pts: simplify(w.pts, 0.5) }]
  })
}

/** Joins ways of one sort that go on in the same direction. */
function joined(ways: readonly Way[]): Way[] {
  const out = ways.map(w => ({ ...w, pts: [...w.pts] })), towards = (pts: readonly Pt[]) => unit(sub(pts.at(-1)!, walkBack(pts)))
  const group = (w: Way) => (w.kind === 'main' ? `main${w.castle ? 1 : 0}${w.harbour ? 1 : 0}` : w.kind)
  for (let i = 0; i < out.length; i++) for (let more = true; more;) {
    more = false
    const a = out[i]!
    for (const back of [false, true]) {
      const line = back ? [...a.pts].reverse() : a.pts, end = line.at(-1)!, way = towards(line)
      let best = -1, turn = 0.8, flip = false
      for (let j = i + 1; j < out.length; j++) {
        const b = out[j]!
        if (group(b) !== group(a)) continue
        for (const rev of [false, true]) { const other = rev ? [...b.pts].reverse() : b.pts; if (dist(other[0]!, end) > 2.5) continue; const c = -dot(way, towards([...other].reverse())); if (c > turn) { turn = c; best = j; flip = rev } }
      }
      if (best < 0) continue
      const [b] = out.splice(best, 1)
      a.pts = [...line, ...(flip ? [...b!.pts].reverse() : b!.pts).slice(1)]
      more = true
    }
  }
  return out
}
/** A point of a line some twelve metres before its end. */
function walkBack(pts: readonly Pt[]): Pt {
  let left = 12
  for (let i = pts.length - 1; i > 0; i--) { const l = dist(pts[i]!, pts[i - 1]!); if (l >= left) return lerp(pts[i]!, pts[i - 1]!, left / l); left -= l }
  return pts[0]!
}
