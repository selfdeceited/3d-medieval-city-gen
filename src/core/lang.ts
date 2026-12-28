/** The languages of the app. The words in the code are English, a dictionary turns them into the others. */
export const LANGS = { en: 'English', ru: 'Русский', de: 'Deutsch', fr: 'Français', es: 'Español', 'pt-BR': 'Português', pl: 'Polski', 'zh-CN': '简体中文', ja: '日本語' } as const
export type Lang = keyof typeof LANGS
export type Words = Readonly<Record<string, string>>
export const isLang = (v: unknown): v is Lang => typeof v === 'string' && Object.hasOwn(LANGS, v)

/** Which forms a counted word has, in the order of the dictionary; the last one serves the rest. */
const FORMS: Partial<Record<Lang, readonly string[]>> = { ru: ['one', 'few', 'many'], pl: ['one', 'few', 'many'], 'zh-CN': ['other'], ja: ['other'] }
const USUAL = ['one', 'other']

let lang: Lang = 'en', words: Words = {}, rules = new Intl.PluralRules('en'), shapes: { shape: RegExp; order: number[]; key: string }[] | null = null
/** Set once, before the modules with words are loaded: many of them read their words at once. */
export function useWords(next: Lang, dictionary: Words = {}): void { lang = next; words = dictionary; rules = new Intl.PluralRules(next); shapes = null }
export const language = (): Lang => lang

const fill = (text: string, with_: readonly unknown[]): string => (with_.length ? text.replace(/\{(\d)\}/g, (_, i: string) => String(with_[Number(i)])) : text)
/** Text in the language of the page. What follows `##` tells equal English words apart and is never shown. */
export const tr = (key: string, ...with_: readonly unknown[]): string => fill(words[key] ?? key.replace(/##.*$/s, ''), with_)
/** A number with its word: `many(3, '{0} house|{0} houses')`. */
export function many(n: number, key: string): string {
  const all = tr(key).split('|'), at = (FORMS[lang] ?? USUAL).indexOf(rules.select(n))
  return fill(all[at] ?? all.at(-1)!, [count(n)])
}
/** A number the way the language writes it. */
export const count = (n: number, digits?: number): string => n.toLocaleString(lang, digits === undefined ? undefined : { maximumFractionDigits: digits })
/** A title inside a sentence: German keeps the capital of its nouns. */
export const low = (title: string): string => (lang === 'de' ? title : title.toLocaleLowerCase(lang))

/** Text of the server, which speaks English, in the language of the page. */
export function fromServer(text: string): string {
  if (lang === 'en') return text
  const exact = words[text]
  if (exact !== undefined) return exact
  shapes ??= Object.keys(words).filter(k => /\{\d\}/.test(k) && k.replace(/\{\d\}/g, '').length > 8).map(key => ({
    key, order: [...key.matchAll(/\{(\d)\}/g)].map(m => Number(m[1])), shape: new RegExp(`^${key.replace(/##.*$/s, '').split(/\{\d\}/).map(s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('(.*)')}$`, 's'),
  }))
  for (const { shape, order, key } of shapes) { const m = shape.exec(text); if (m) { const parts: string[] = []; order.forEach((o, i) => { parts[o] = fromServer(m[i + 1]!) }); return tr(key, ...parts) } }
  return text
}
