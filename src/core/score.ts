import { Rng } from './random.ts'

export type Voice = 'pad' | 'keys' | 'bass' | 'bell'
/** `at` and `hold` are seconds from the start of the bar, `pitch` a MIDI number, `force` 0..1. */
export interface Note { voice: Voice; at: number; pitch: number; hold: number; force: number }

/** Seconds in a bar of eight steps. */
export const BAR = 5.6
const STEP = BAR / 8

interface Chord { bass: number; tones: readonly number[] }
/** Soft chords of D major. */
const CHORDS = {
  D: { bass: 38, tones: [54, 57, 61, 64] }, Bm: { bass: 35, tones: [50, 54, 57, 61] }, G: { bass: 43, tones: [54, 57, 59, 62] },
  A: { bass: 45, tones: [52, 55, 59, 62] }, Em: { bass: 40, tones: [50, 55, 59, 66] }, Fm: { bass: 42, tones: [52, 57, 61, 64] },
} satisfies Record<string, Chord>
type Name = keyof typeof CHORDS
const PHRASES: readonly (readonly Name[])[] = [['D', 'Bm', 'G', 'A'], ['G', 'Fm', 'Em', 'A'], ['D', 'G', 'Bm', 'G'], ['Em', 'G', 'D', 'D'], ['Bm', 'G', 'D', 'A']]
/** The five notes that sound well over every chord here. */
const LADDER = [66, 69, 71, 74, 76, 78, 81, 83, 86] as const

export function chordAt(seed: number, bar: number): Name {
  const phrase = Math.floor(bar / 4)
  // Always starts at home; after that phrases follow freely, but never the same one twice in a row.
  let k = 0
  for (let i = 1; i <= phrase % 64; i++) { const next = new Rng(seed, 1, Math.floor(phrase / 64), i).int(0, PHRASES.length - 2); k = next >= k ? next + 1 : next }
  return PHRASES[k]![bar % 4]!
}

/** Rhythm and shape of a short melody; two bars share it, so that it can be recognised. */
function motif(seed: number, pair: number): { step: number; up: number }[] {
  const r = new Rng(seed, 2, pair), out: { step: number; up: number }[] = []
  for (let step = r.int(0, 2); step < 8; step += r.pick([1, 1, 2, 2, 3])) out.push({ step, up: r.pick([-2, -1, -1, 1, 1, 2]) })
  return out.slice(0, 5)
}

/** All notes of one bar. The same seed gives the same endless piece. */
export function compose(seed: number, bar: number): Note[] {
  const chord: Chord = CHORDS[chordAt(seed, bar)], r = new Rng(seed, 3, bar), out: Note[] = []
  for (const pitch of chord.tones) out.push({ voice: 'pad', at: 0, pitch, hold: BAR, force: 0.5 })
  out.push({ voice: 'bass', at: 0, pitch: chord.bass, hold: BAR * 0.8, force: 0.8 })
  if (r.chance(0.45)) out.push({ voice: 'bass', at: STEP * 5, pitch: chord.bass + (chord.bass < 40 ? 12 : 7), hold: STEP * 2.4, force: 0.45 })
  // The chord is played as a slow roll, sometimes answered later in the bar.
  const roll = r.range(0.05, 0.16)
  chord.tones.forEach((pitch, i) => out.push({ voice: 'keys', at: 0.02 + i * roll, pitch, hold: 3.2, force: r.range(0.45, 0.6) }))
  if (r.chance(0.6)) for (const [i, pitch] of [chord.tones[1]!, chord.tones[3]!].entries()) out.push({ voice: 'keys', at: STEP * (4 + i) + r.range(0, 0.03), pitch, hold: 2.4, force: r.range(0.28, 0.4) })
  // Bells enter after the first phrase and leave room every fourth pair of bars.
  const pair = bar >> 1
  if (bar < 4 || pair % 4 === 3) return out
  let rung = new Rng(seed, 4, pair).int(2, 5)
  for (const { step, up } of motif(seed, pair - (pair % 2))) {
    rung = Math.max(0, Math.min(LADDER.length - 1, rung + up))
    if (bar % 2 && r.chance(0.25)) continue
    out.push({ voice: 'bell', at: step * STEP + r.range(0, 0.04), pitch: LADDER[rung]!, hold: 2.6, force: r.range(0.35, 0.65) })
  }
  return out
}
