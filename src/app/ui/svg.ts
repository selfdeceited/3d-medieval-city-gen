const NS = 'http://www.w3.org/2000/svg'
/** An SVG element for drawings that are not made of components. */
export const svg = (tag: string, attrs: Record<string, string | number>, ...children: Node[]): SVGElement => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v)); e.append(...children); return e }
