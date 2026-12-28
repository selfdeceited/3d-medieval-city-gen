/** A number with its word in the right form. */
export const plural = (n: number, one: string, few: string, many: string): string => `${n.toLocaleString('ru')} ${{ one, few }[new Intl.PluralRules('ru').select(n) as string] ?? many}`
