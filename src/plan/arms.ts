import { armsFor, type Arms } from '../core/arms.ts'
import { landOf } from './brief.ts'
import type { Plan } from './plan.ts'

/** The arms of the town: what the brief says, and the rest follows from its number and its land. */
export const townArms = ({ brief, site, anchors }: Pick<Plan, 'brief' | 'site' | 'anchors'>): Arms =>
  armsFor(brief.seed, { sea: landOf(brief).sea !== 'none', river: site.rivers.some(r => !r.canal), castle: !!anchors.castle, hills: landOf(brief).relief !== 'flat' }, brief.arms)
