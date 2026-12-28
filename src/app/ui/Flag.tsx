import type { Lang } from '../../core/lang.ts'

type Piece = readonly [d: string, fill: string, stroke?: string, width?: number]
const bars = (...colours: string[]): Piece[] => colours.map((c, i) => [`M0 ${(20 / colours.length) * i}h30v${20 / colours.length}H0z`, c]), all = (c: string): Piece => ['M0 0h30v20H0z', c]
const X = 'M0 0l30 20M30 0L0 20', PLUS = 'M15 0v20M0 10h30', round = (r: number) => `M15 ${10 - r}a${r} ${r} 0 1 0 0 ${2 * r}a${r} ${r} 0 1 0 0 ${-2 * r}z`
/** Windows has no flags among its letters, so they are drawn, in a box of 30 by 20. */
const FLAGS: Record<Lang, readonly Piece[]> = {
  en: [all('#012169'), [X, 'none', '#fff', 4], [X, 'none', '#c8102e', 1.6], [PLUS, 'none', '#fff', 6.6], [PLUS, 'none', '#c8102e', 4]],
  ru: bars('#fff', '#0039a6', '#d52b1e'), de: bars('#000', '#d00', '#ffce00'), pl: bars('#fff', '#dc143c'),
  fr: [['M0 0h10v20H0z', '#0055a4'], ['M10 0h10v20H10z', '#fff'], ['M20 0h10v20H20z', '#ef4135']],
  es: [all('#aa151b'), ['M0 5h30v10H0z', '#f1bf00']],
  'pt-BR': [all('#009739'), ['M15 2l12 8-12 8-12-8z', '#fedd00'], [round(4), '#012169']],
  'zh-CN': [all('#de2910'), ['M6 2.500l1.030 3.080 3.250.03-2.610 1.930.98 3.100L6 8.760l-2.650 1.880.98-3.100L1.720 5.610l3.250-.03z', '#ffde00'], ['M12 2h1.500v1.500H12zM14 5h1.500v1.500H14zM14 8.500h1.500V10H14zM12 11.500h1.500V13H12z', '#ffde00']],
  ja: [all('#fff'), [round(6), '#bc002d']],
}
export const Flag = ({ lang }: { lang: Lang }) => (
  <svg viewBox="0 0 30 20" width={21} height={14} aria-hidden="true" className="flex-none rounded-[2px]">{FLAGS[lang].map(([d, fill, stroke, width], i) => <path key={i} d={d} fill={fill} stroke={stroke} strokeWidth={width} />)}</svg>
)
