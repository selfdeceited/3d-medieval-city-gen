import { readOption } from '../../core/restyle.ts'
import { Row, type Control } from '../ui/rows.tsx'
import { usePart } from '../ui/store.ts'
import { useCity } from './host.ts'

/** One setting of the whole city. */
export function Option({ c }: { c: Control }) {
  const { settings } = useCity(), value = usePart(settings.state, s => readOption(s.options, c.path))
  return <Row c={c} value={value} onSet={settings.choose} />
}
export const Options = ({ of }: { of: readonly Control[] }) => of.map(c => <Option key={`${c.path} ${c.label}`} c={c} />)
