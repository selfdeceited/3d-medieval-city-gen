import { tr } from '../../core/lang.ts'
import { CODE, START, SUPPORT } from '../home.ts'
import { ButtonLink, Icon } from './controls.tsx'
import { ICONS } from './icons.ts'

const Away = ({ to, text }: { to: string; text: string }) => <ButtonLink href={to} target="_blank" rel="noopener">{text}</ButtonLink>
/** A quiet link to the program a map comes from. */
export const MapsFrom = ({ to, children }: { to: string; children: string }) => <a href={to} target="_blank" rel="noopener" className="text-accent underline underline-offset-2 hover:no-underline">{children}</a>
export const Links = () => <>{<Away to={CODE} text={tr('Source code')} />}{SUPPORT && <Away to={SUPPORT} text={tr('Support the project')} />}</>

/** Stands on the site where the app at home has the field for Claude. */
export function Elsewhere() {
  return (
    <div id="elsewhere" className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-line bg-ink/94 py-2 pr-2 pl-3.5">
      <p className="flex min-w-50 flex-1 items-center gap-2.5"><Icon d={ICONS.spark} solid weight={0.6} className="flex-none text-accent" />{tr('Claude can change the city by your words too, in the app on your own computer.')}</p>
      <div className="flex gap-2"><Away to={START} text={tr('How to start it')} /><Links /></div>
    </div>
  )
}
