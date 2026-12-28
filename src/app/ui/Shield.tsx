import { tr } from '../../core/lang.ts'
import { armsInWords, INKS, piecesOf, SHIELD, type Arms } from '../../core/arms.ts'

const S = 100, path = (pts: readonly (readonly [number, number])[]) => `M${pts.map(([x, y]) => `${(x * S).toFixed(1)} ${(-y * S).toFixed(1)}`).join('L')}z`
/** The arms of a town on a shield. */
export function Shield({ arms, height, className }: { arms: Arms; height: number; className?: string }) {
  const text = tr('Coat of arms: {0}', armsInWords(arms))
  return (
    <svg viewBox="-54 -60 108 126" height={height} width={Math.round((height * 108) / 126)} role="img" aria-label={text} className={className}>
      <title>{text}</title>
      {piecesOf(arms, SHIELD).map((p, i) => <path key={i} d={path(p.pts)} fill={`rgb(${INKS[p.colour].join()})`} />)}
      <path d={path(SHIELD)} fill="none" stroke="currentColor" strokeWidth="4" strokeLinejoin="round" />
    </svg>
  )
}
