import { noEdits, type Edits } from '../../core/edits.ts'
import { defaultOptions, PRESETS, type Preset, type StyleOptions } from '../../core/options.ts'
import { chooseOption, withPreset, writeOption } from '../../core/restyle.ts'
import type { ThingKind } from '../../core/things.ts'
import type { Kind } from '../../core/trades.ts'
import type { Graphics, Look } from '../graphics.ts'
import type { CityInfo } from '../protocol.ts'
import { Store } from '../ui/store.ts'

/** What the settings have to know about the open city. */
type City = Pick<CityInfo, 'citadel' | 'planned' | 'peak' | 'lanes' | 'watch' | 'bridges' | 'radius' | 'sea' | 'wet' | 'flow' | 'squares' | 'grounds' | 'surfaces'>
export interface Shown {
  options: StyleOptions
  preset: Preset
  graphics: Graphics
  city: City
  /** Number of buildings and of things of each kind in the city now. */
  kinds: ReadonlyMap<Kind, number>
  placed: ReadonlyMap<ThingKind, number>
  edits: Edits
  /** How a famous city came. */
  base: { options: StyleOptions; edits: Edits } | null
}
export interface SettingsHost {
  changed: (o: StyleOptions) => void
  graphics: (g: Graphics) => void
  /** Return every place changed by hand to the settings; false when the user refused. */
  dropPlaces: () => boolean
}

/** What a preset decides; the rest belongs to the user. */
const styled = (o: StyleOptions) => JSON.stringify({ ...o, seed: 0, things: 0, land: 0, night: 0, weather: 0, water: 0, fantasy: 0, ruins: 0 }), presetOf = (o: StyleOptions) => PRESETS.find(p => styled(p.options) === styled(o)) ?? nearest(o)
const parts = (o: StyleOptions) => [o.buildings, o.landmarks, o.walls, o.roads, o.environment].flatMap(g => Object.values(g).map(v => JSON.stringify(v)))
/** The style that a changed look, or one saved before the styles were improved, has most in common with. */
export function nearest(o: StyleOptions): Preset {
  const mine = parts(o), alike = (p: Preset) => parts(p.options).filter((v, i) => v === mine[i]).length
  return PRESETS.reduce((a, p) => (alike(p) > alike(a) ? p : a))
}

/** The settings of the whole city and of its picture. Every change makes a fresh copy of the options. */
export class Settings {
  readonly state: Store<Shown>
  private readonly host: SettingsHost
  constructor(first: StyleOptions, graphics: Graphics, host: SettingsHost) {
    this.host = host
    this.state = new Store<Shown>({
      options: structuredClone(first), preset: presetOf(first), graphics, kinds: new Map(), placed: new Map(), edits: noEdits(), base: null,
      city: { citadel: true, planned: false, peak: 0, lanes: false, watch: { bridges: false, chains: false }, radius: 300, bridges: [], sea: true, wet: true, flow: null, squares: 0 },
    })
  }

  private change(how: (o: StyleOptions) => void): void { const options = structuredClone(this.state.now.options); how(options); this.state.set({ options }); this.host.changed(options) }
  /** Sets an option together with what usually comes with it. */
  readonly choose = (path: string, value: unknown): void => this.change(o => chooseOption(o, path, value, this.state.now.city.radius))
  /** Sets this one option and nothing else. */
  set(path: string, value: unknown): void { this.change(o => writeOption(o, path, value)) }
  /** Shows options that came from a file. */
  show(o: StyleOptions): void { this.state.set({ options: structuredClone(o), preset: presetOf(o) }) }

  private use(options: StyleOptions): void { this.state.set({ options }); this.host.changed(options) }
  preset(preset: Preset): void { this.state.set({ preset }); this.use(structuredClone(withPreset(preset.options, this.state.now.options))) }
  reset(): void { this.use({ ...structuredClone(this.state.now.preset.options), seed: defaultOptions().seed }) }
  /** The same streets with other houses. */
  shuffle(): void { this.set('seed', 1 + Math.floor(Math.random() * 1e6)) }

  /** How many things of these kinds there are, 1 for the usual number. */
  amount(kinds: readonly string[], v: number): void { this.change(o => { for (const k of kinds) writeOption(o, `things.kinds.${k}`, v) }) }
  noThings(): void { if (this.host.dropPlaces()) this.set('things.amount', 0) }
  usualThings(): void { this.change(o => { Object.assign(o.things, defaultOptions().things) }) }

  /** The picture belongs to this computer and is not reset with the city. */
  draw(part: Partial<Graphics>): void { const graphics = { ...this.state.now.graphics, ...part }; this.state.set({ graphics }); this.host.graphics(graphics) }
  /** Another filter was chosen in the photo mode. */
  look(l: Look): void { const { graphics } = this.state.now; if ((Object.keys(l) as (keyof Look)[]).some(k => graphics[k] !== l[k])) this.draw(l) }
}
