import { el } from './form.ts'
import { drawing, svg } from './rail.ts'

/** Icons of short choices, in a box of 16. */
export const SIGNS = {
  one: 'M8 10.500a2.500 2.500 0 1 0 0-5a2.500 2.500 0 0 0 0 5', two: 'M8 10a2 2 0 1 0 0-4a2 2 0 0 0 0 4M8 12.750a4.750 4.750 0 1 0 0-9.500a4.750 4.750 0 0 0 0 9.500', three: 'M8 9.500a1.500 1.500 0 1 0 0-3a1.500 1.500 0 0 0 0 3M8 12a4 4 0 1 0 0-8a4 4 0 0 0 0 8M8 14.500a6.500 6.500 0 1 0 0-13a6.500 6.500 0 0 0 0 13',
  crooked: 'M1.500 5c4-3 6 2 13-1M1.500 11c4 2 7-3 13 0M5.500 1.500c-2 4 2 8 0 13M11 1.500c2 5-2 7 0 13', grid: 'M1.500 5.500h13M1.500 10.500h13M5.500 1.500v13M10.500 1.500v13',
  bare: 'M2 13.500V9l2.500-2 2.500 2v4.500zM9 13.500V6l2.500-2.500L14 6v7.500z', shore: 'M9.500 2.500a5.500 5.500 0 0 0 0 11M5.500 6.500l2-1.500 2 1.500v3h-4zM12 3c1 1-1 2 0 3.300s-1 2 0 3.400-1 2 0 3.300M14.500 3c1 1-1 2 0 3.300s-1 2 0 3.400-1 2 0 3.300', ring: 'M8 14a6 6 0 1 0 0-12a6 6 0 0 0 0 12M5.500 7l2.500-2 2.500 2v3.500h-5z',
  park: 'M8 14V9M8 10.500a4.250 4.250 0 1 1 0-8.500a4.250 4.250 0 0 1 0 8.500M3.500 14h9', meadow: 'M1.500 13.500h13M4 13.500c0-3-.5-4.500-2-6M4 13.500c0-3 .5-5 2-7M10.500 13.500c0-4-.5-6-2-8M10.500 13.500c0-3 1-5 3-6.500', grave: 'M4 13.500V6a4 4 0 0 1 8 0v7.500M2 13.500h12M8 5v4.500M6.250 6.500h3.500',
  square: 'M4 2.500h8v11H4zM8 2.500v11M4 8h8', arch: 'M4 13.500V6.500a4 4 0 0 1 8 0v7zM8 2.500v11M4 8.500h8', lancet: 'M4 13.500V7.500c0-2.500 2-4 4-5.500 2 1.500 4 3 4 5.500v6zM8 2v11.500M4 8.500h8',
  braced: 'M2 2.500h12v11H2zM8 2.500v11M2 13.500l6-11M14 13.500l-6-11', posts: 'M2 2.500h12v11H2zM6 2.500v11M10 2.500v11M2 8h12', leaf: 'M3 13.500C2 6 7 2.500 13.500 2.500c0 7-3.500 11-9.500 9M3 13.500c1.500-4 4-6 7-7.500', hammer: 'M3 3h7l2.500 2v2H3zM6.500 7v7h2.500V7', spark: 'M8 1.500l1.600 4.900 4.900 1.600-4.900 1.600L8 14.500l-1.600-4.900L1.500 8l4.900-1.600z',
  flat: 'M1.500 11.500h13M4 8.500h2M9 8.500h3', peak: 'M1.500 13.500L9 3l5.500 10.500zM7 6l2 1.500L10.500 6M1.500 13.500h13', valley: 'M1 13.500L4.500 4 8 11.500 11.500 4 15 13.500zM1 13.500h14', coarse: 'M3 3h10v10H3z', middle: 'M3 3h10v10H3zM8 3v10M3 8h10', fine: 'M3 3h10v10H3zM6.300 3v10M9.700 3v10M3 6.300h10M3 9.700h10',
} as const
export type Sign = keyof typeof SIGNS
/** One of a few: its value, the word below the icon, the icon, and the whole meaning when the word is short. */
export type Segment = readonly [value: string, word: string, sign: Sign, title?: string]

let count = 0
/** Radio buttons under one name, so that the arrows of the keyboard work by themselves. */
function radios(items: readonly { value: string; title: string; face: Node[] }[], value: string, pick: (v: string) => void): { labels: HTMLLabelElement[]; set: (v: string) => void } {
  const name = `pick-${++count}`, inputs = items.map(o => { const i = el('input', { type: 'radio', name, value: o.value, checked: o.value === value, ariaLabel: o.title }); i.onchange = () => pick(o.value); return i })
  return { labels: items.map((o, i) => el('label', { title: o.title }, inputs[i]!, ...o.face)), set: v => inputs.forEach(i => { i.checked = i.value === v }) }
}
export interface Picker { root: HTMLElement; set: (v: string) => void }

/** A choice of two or three, all of them in sight. */
export function segments(label: string, id: string, items: readonly Segment[], value: string, pick: (v: string) => void): Picker {
  const { labels, set } = radios(items.map(([v, word, sign, title]) => ({ value: v, title: title ?? word, face: [el('span', {}, drawing(SIGNS[sign]), word)] })), value, pick)
  return { root: el('fieldset', { id, className: 'segments' }, el('legend', {}, label), el('div', {}, ...labels)), set }
}

const WINDS = [['n', 'С', 'Север'], ['ne', 'СВ', 'Северо-восток'], ['e', 'В', 'Восток'], ['se', 'ЮВ', 'Юго-восток'], ['s', 'Ю', 'Юг'], ['sw', 'ЮЗ', 'Юго-запад'], ['w', 'З', 'Запад'], ['nw', 'СЗ', 'Северо-запад']] as const
/** A side of the world on a compass. `free` is the choice in the middle that names no side: its value, its word and its meaning. */
export function rose(label: string, id: string, value: string, pick: (v: string) => void, free?: readonly [value: string, word: string, title: string]): Picker {
  const said = el('output'), needle = svg('svg', { viewBox: '-50 -50 100 100', class: 'needle', 'aria-hidden': 'true' }, svg('path', { d: free ? 'M0-24L4-14H-4z' : 'M0-23L5 9L0 4L-5 9z' }))
  const show = (v: string) => { const i = WINDS.findIndex(([k]) => k === v); needle.style.transform = `rotate(${Math.max(0, i) * 45}deg)`; needle.toggleAttribute('hidden', i < 0); said.textContent = i < 0 ? free?.[2] ?? '' : WINDS[i]![2] }
  const { labels, set } = radios([...WINDS.map(([v, word, title]) => ({ value: v, title, face: [el('span', {}, word)] })), ...(free ? [{ value: free[0], title: free[2], face: [el('span', {}, free[1])] }] : [])], value, v => { show(v); pick(v) })
  labels.forEach((l, i) => { if (i === WINDS.length) { l.className = 'middle'; return } const a = (i * Math.PI) / 4; l.style.left = `${50 + 38 * Math.sin(a)}%`; l.style.top = `${50 - 38 * Math.cos(a)}%` })
  show(value)
  return { root: el('fieldset', { id, className: 'rose' }, el('legend', {}, label), el('div', {}, needle, ...labels), said), set: v => { set(v); show(v) } }
}
