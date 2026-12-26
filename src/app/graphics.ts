export const GRADES = [['natural', 'Естественный'], ['warm', 'Тёплый'], ['cold', 'Холодный'], ['film', 'Киношный'], ['ink', 'Старая гравюра']] as const
export type Grade = (typeof GRADES)[number][0]

/** How much the computer may do. Belongs to the browser, not to the project. */
export interface Graphics {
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
  grade: Grade
}
export const LEVELS = [
  { id: 'simple', title: 'Простая', hint: 'Без движения, для слабых компьютеров', graphics: { motion: false, clouds: false, corners: false, glow: false, mirror: false, shadows: '2048', sharp: false, grade: 'natural' } },
  { id: 'normal', title: 'Обычная', hint: 'Движение воды, ветер, облака', graphics: { motion: true, clouds: true, corners: false, glow: false, mirror: false, shadows: '4096', sharp: true, grade: 'natural' } },
  { id: 'high', title: 'Повышенная', hint: 'Ещё тени в углах, сияние, отражения и чёткие тени. Нужна хорошая видеокарта', graphics: { motion: true, clouds: true, corners: true, glow: true, mirror: true, shadows: '8192', sharp: true, grade: 'natural' } },
] as const satisfies readonly { id: string; title: string; hint: string; graphics: Graphics }[]

const KEY = 'city-upscale-3d graphics'
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** Level asked for in the address, what this browser remembers, or the usual one. */
export function firstGraphics(asked: string | null): Graphics {
  const level = LEVELS.find(l => l.id === asked)
  if (level) return { ...level.graphics }
  const base: Graphics = { ...LEVELS[1].graphics, motion: !calm() }
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, unknown>
    for (const [k, v] of Object.entries(base)) if (typeof kept[k] === typeof v) (base as unknown as Record<string, unknown>)[k] = kept[k]
    if (!GRADES.some(([g]) => g === base.grade)) base.grade = 'natural'
    if (!['2048', '4096', '8192'].includes(base.shadows)) base.shadows = '4096'
  } catch { /* nothing remembered, or storage is closed */ }
  return base
}
export function keepGraphics(g: Graphics): void { try { localStorage.setItem(KEY, JSON.stringify(g)) } catch { /* storage is closed */ } }
export const levelOf = (g: Graphics) => LEVELS.find(l => (Object.keys(g) as (keyof Graphics)[]).every(k => k === 'grade' || l.graphics[k] === g[k]))
