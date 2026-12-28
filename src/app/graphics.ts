export const GRADES = [['natural', 'Естественный'], ['warm', 'Тёплый'], ['cold', 'Холодный'], ['film', 'Киношный'], ['ink', 'Старая гравюра'], ['paper', 'Бумага']] as const
export type Grade = (typeof GRADES)[number][0]

/** The filter over the whole picture. */
export interface Look {
  grade: Grade
  /** How strong the pen is where the city is drawn by hand, 0..1.5. */
  lines: number
  /** The sheet is old: its rim is brown. */
  worn: boolean
}
export const PLAIN: Look = { grade: 'natural', lines: 1, worn: true }
/** Filters that draw the city with a pen. */
export const drawn = (g: Grade): boolean => g === 'paper' || g === 'ink'
/** The look among anything that was kept in the browser. */
export const lookOf = (kept: Record<string, unknown>): Look => ({
  grade: GRADES.find(([g]) => g === kept.grade)?.[0] ?? PLAIN.grade,
  lines: typeof kept.lines === 'number' && kept.lines >= 0 && kept.lines <= 1.5 ? kept.lines : PLAIN.lines,
  worn: typeof kept.worn === 'boolean' ? kept.worn : PLAIN.worn,
})

/** How much the computer may do. Belongs to the browser, not to the project. */
export interface Graphics extends Look {
  /** Water, trees, flags, rain and clouds move. */
  motion: boolean
  clouds: boolean
  /** Shade in corners and narrow streets. */
  corners: boolean
  /** Bright things shine, sunbeams. */
  glow: boolean
  /** The city is mirrored in the water. */
  mirror: boolean
  /** Pixels of the shadow map per side. */
  shadows: '2048' | '4096' | '8192'
  /** Full sharpness of dense screens. */
  sharp: boolean
}
export const LEVELS = [
  { id: 'simple', title: 'Простая', hint: 'Без движения, для слабых компьютеров', graphics: { motion: false, clouds: false, corners: false, glow: false, mirror: false, shadows: '2048', sharp: false } },
  { id: 'normal', title: 'Обычная', hint: 'Движение воды, ветер, облака', graphics: { motion: true, clouds: true, corners: false, glow: false, mirror: false, shadows: '4096', sharp: true } },
  { id: 'high', title: 'Повышенная', hint: 'Ещё тени в углах, сияние, отражения и чёткие тени. Нужна хорошая видеокарта', graphics: { motion: true, clouds: true, corners: true, glow: true, mirror: true, shadows: '8192', sharp: true } },
] as const satisfies readonly { id: string; title: string; hint: string; graphics: Omit<Graphics, keyof Look> }[]

const KEY = 'city-upscale-3d graphics'
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** Level asked for in the address, what this browser remembers, or the usual one. */
export function firstGraphics(asked: string | null): Graphics {
  const level = LEVELS.find(l => l.id === asked)
  if (level) return { ...PLAIN, ...level.graphics }
  const base: Graphics = { ...PLAIN, ...LEVELS[1].graphics, motion: !calm() }
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, unknown>
    for (const [k, v] of Object.entries(base)) if (typeof kept[k] === typeof v) (base as unknown as Record<string, unknown>)[k] = kept[k]
    Object.assign(base, lookOf(kept))
    if (!['2048', '4096', '8192'].includes(base.shadows)) base.shadows = '4096'
  } catch { /* nothing remembered, or storage is closed */ }
  return base
}
export function keepGraphics(g: Graphics): void { try { localStorage.setItem(KEY, JSON.stringify(g)) } catch { /* storage is closed */ } }
export const levelOf = (g: Graphics) => LEVELS.find(l => Object.entries(l.graphics).every(([k, v]) => g[k as keyof Graphics] === v))
