import { el } from './form.ts'
import { drawing, svg } from './rail.ts'
import { SIGNS, type Sign } from './ui/icons.ts'

export { SIGNS, type Sign }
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
