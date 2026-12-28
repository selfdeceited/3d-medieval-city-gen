import { armsFor, armsInWords, CHARGES, DIVISIONS, INKS, piecesOf, SHIELD, TINCTURES, type Arms } from '../core/arms.ts'
import { el } from './form.ts'
import { drawing, ICONS, svg } from './rail.ts'

/** The arms of a town on a shield, for the page. */
export function shield(arms: Arms, height: number): SVGElement {
  const S = 100, d = (pts: readonly (readonly [number, number])[]) => `M${pts.map(([x, y]) => `${(x * S).toFixed(1)} ${(-y * S).toFixed(1)}`).join('L')}z`, text = `Герб: ${armsInWords(arms)}`
  const s = svg('svg', { viewBox: '-54 -60 108 126', height: String(height), width: String(Math.round((height * 108) / 126)), role: 'img', 'aria-label': text, class: 'shield' }, ...piecesOf(arms, SHIELD).map(p => svg('path', { d: d(p.pts), fill: `rgb(${INKS[p.colour].join()})` })), svg('path', { d: d(SHIELD), fill: 'none', stroke: 'currentColor', 'stroke-width': '4', 'stroke-linejoin': 'round' }))
  const title = document.createElementNS('http://www.w3.org/2000/svg', 'title')
  title.textContent = text
  s.prepend(title)
  return s
}

/** Fields for the arms of a brief. A part that nobody chose follows from the number of the town. */
export function armsFields(own: Partial<Arms>, change: (to: Partial<Arms>) => void, invent: (wish: string) => void): HTMLElement[] {
  const wish = el('input', { type: 'text', id: 'arms-wish', maxLength: 200, placeholder: 'Например: рыбаки и старая башня', ariaLabel: 'Каким должен быть герб' }), think = el('button', { type: 'button', id: 'arms-ai', onclick: () => invent(wish.value.trim()) }, drawing(ICONS.spark), 'Придумать с AI')
  wish.onkeydown = e => { if (e.key === 'Enter' && !think.disabled) { e.preventDefault(); think.click() } }
  const pick = <K extends keyof Arms>(k: K, label: string, items: readonly (readonly [Arms[K], string])[]) => {
    const s = el('select', { id: `arms-${k}` }, el('option', { value: '' }, 'По номеру города'), ...items.map(([v, t]) => el('option', { value: v }, t)))
    s.value = own[k] ?? ''
    s.onchange = () => { const { [k]: _, ...rest } = own; own = (s.value ? { ...rest, [k]: s.value } : rest) as Partial<Arms>; change(own) }
    return el('label', { className: 'field' }, el('span', {}, label), s)
  }
  return [
    el('div', { id: 'arms-preview' }),
    el('div', { className: 'invent' }, wish, think, el('p', { className: 'note', id: 'arms-when' }, 'Откройте один из вариантов: AI рисует герб для открытого города.')),
    pick('charge', 'Фигура', CHARGES), pick('ink', 'Цвет фигуры', TINCTURES), pick('field', 'Поле', TINCTURES), pick('division', 'Деление щита', DIVISIONS), pick('second', 'Второй цвет', TINCTURES),
    el('div', { className: 'pair' },
      el('button', { type: 'button', id: 'arms-other', onclick: () => change(armsFor(Math.floor(Math.random() * 1e6), { sea: Math.random() < 0.3, river: Math.random() < 0.3, castle: Math.random() < 0.3, hills: Math.random() < 0.5 })) }, 'Другой герб'),
      el('button', { type: 'button', id: 'arms-own', onclick: () => change({}) }, 'По номеру города')),
    el('p', { className: 'note' }, 'Герб висит на воротах, замке, ратуше и таможне. Его цвета носят флаги на башнях.'),
  ]
}
