import { tr } from '../../core/lang.ts'
import { useEffect, useRef, useState, type ComponentProps, type ReactNode, type Ref, type SubmitEvent } from 'react'
import { checkRequest, parseLink, randomSeed } from '../../core/request.ts'
import { townName } from '../../core/townNames.ts'
import { FIRST_SITES, SITES } from '../../plan/brief.ts'
import { FAMOUS, famous, fromFile, fromGenerator, newTown, sample, SAMPLES, type Source } from '../cities.ts'
import { Button, ButtonLink, cx, WELL } from '../ui/controls.tsx'
import { KINGS, SITE, WATABOU } from '../home.ts'
import { Links, MapsFrom } from '../ui/Links.tsx'
import { useCity } from './host.ts'

const HEAD = 'text-md font-semibold', OTHER = 'grid content-start justify-items-start gap-2.25'
/** A line of a form that is read only when the form is sent. */
const Line = ({ label, ...rest }: ComponentProps<'input'> & { label: string }) => <label className="grid w-full gap-1.25 text-muted">{label}<input type="text" autoComplete="off" {...rest} className={cx('w-full', WELL)} /></label>
/** A size of the town, one of three. */
const Sizes = ({ items, first }: { items: readonly (readonly [value: string | number, text: string])[]; first: string | number }) => (
  <fieldset className="sizes">
    <legend className="mb-1.5 text-muted">{tr('Size')}</legend>
    <div className="flex">{items.map(([v, text], i) => <label key={v} className="relative cursor-pointer"><input type="radio" name="size" value={v} defaultChecked={v === first} className="peer absolute opacity-0" /><span className={cx('block border border-line px-4.5 py-1.75 peer-checked:border-accent peer-checked:bg-accent peer-checked:text-on-accent peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent', i === 0 ? 'rounded-l-md' : '-ml-px', i === items.length - 1 && 'rounded-r-md')}>{text}</span></label>)}</div>
  </fieldset>
)
const Features = ({ items, className }: { items: readonly { value: string; text: string; off?: boolean; title?: string }[]; className: string }) => (
  <fieldset className={cx('features grid gap-x-5.5 gap-y-2.25', className)}>
    <legend className="mb-1.5 text-muted">{tr('What it has')}</legend>
    {items.map(({ value, text, off, title }) => <label key={value} title={title} className="flex items-center gap-2"><input type="checkbox" name="feature" value={value} defaultChecked={!off} />{text}</label>)}
  </fieldset>
)
const Row = ({ children }: { children: ReactNode }) => <div className="grid w-full grid-cols-[1.4fr_1fr] gap-3">{children}</div>
const text = (f: FormData, name: string) => String(f.get(name) ?? '').trim()

/** What the form of a new town asks for, as conditions of a plan. */
function wanted(f: FormData): { site?: string } & Record<string, unknown> {
  const has = f.getAll('feature'), site = text(f, 'site')
  return { ...(site ? { site } : {}), population: Number(f.get('size')), walls: has.includes('walls') ? 'land' : 'none', castle: has.includes('castle'), harbour: has.includes('harbour'), ...(has.includes('churches') ? {} : { churches: false }), ...(has.includes('works') ? { works: true } : {}), compact: true }
}
/** The same conditions for the page of plans. */
const plansOf = (f: FormData) => `/plan.html?${new URLSearchParams(Object.entries(wanted(f)).map(([k, v]) => [k, String(v)]))}`
async function invented(f: FormData): Promise<Source> {
  const typed = text(f, 'seed')
  if (typed && !/^\d{1,9}$/.test(typed)) throw new Error(tr('A seed is a whole number of up to nine digits.'))
  const seed = typed ? Number(typed) : 1 + Math.floor(Math.random() * 999_999), site = wanted(f).site ?? (typed ? SITES.slice(0, FIRST_SITES) : SITES)[seed % (typed ? FIRST_SITES : SITES.length)]![0]
  return newTown({ ...wanted(f), site, seed }, text(f, 'name') || townName(site, seed))
}
const generated = async (f: FormData) => { const seed = text(f, 'seed'); return fromGenerator(checkRequest({ seed: seed ? Number(seed) : randomSeed(), size: f.get('size'), features: f.getAll('feature'), name: f.get('name') })) }

/** Where a city comes from. It closes only when the chosen city was really loaded; otherwise it shows the reason. */
export function CityDialog({ ref }: { ref: Ref<HTMLDialogElement> }) {
  const { act } = useCity(), box = useRef<HTMLDivElement>(null), make = useRef<HTMLFormElement>(null), [plans, setPlans] = useState('/plan.html'), [fault, setFault] = useState(''), [doing, setDoing] = useState('')
  useEffect(() => setPlans(plansOf(new FormData(make.current!))), [])
  const run = async (what: string, source: () => Promise<Source>) => {
    if (doing) return
    setDoing(what)
    setFault('')
    try { await act.open(source()); box.current!.closest('dialog')!.close() } catch (e) { setFault((e as Error).message) } finally { setDoing('') }
  }
  const sent = (what: string, source: (f: FormData) => Promise<Source>) => (e: SubmitEvent<HTMLFormElement>) => { e.preventDefault(); const f = new FormData(e.currentTarget); void run(what, () => source(f)) }
  return (
    <dialog ref={ref} id="city-dialog" aria-labelledby="city-dialog-title" onClose={() => setFault('')} className="m-auto max-h-[calc(100vh-32px)] w-[min(860px,calc(100vw-32px))] max-w-none overflow-auto rounded-xl border border-line bg-ink px-6.5 pt-5.5 pb-6 text-chalk backdrop:bg-[rgb(12_17_18/0.62)]">
      <div ref={box} className="grid grid-cols-[minmax(0,1fr)] gap-x-9 gap-y-5 md:grid-cols-[1.15fr_1fr]">
        <div className="col-span-full flex items-center justify-between gap-4"><h2 id="city-dialog-title" className="font-display text-3xl/[1.2]">{tr('Which city shall we build?')}</h2><Button id="close-city" onClick={() => box.current!.closest('dialog')!.close()}>{tr('Close')}</Button></div>
        <section aria-labelledby="famous-title" className="col-span-full grid gap-2.25 border-b border-line pb-5">
          <h3 id="famous-title" className={HEAD}>{tr('Famous cities')}</h3>
          <div id="famous" className="grid gap-3 md:grid-cols-3">{FAMOUS.map(c => (
            <button key={c.file} type="button" disabled={doing !== ''} onClick={() => void run(c.file, () => famous(c.file))} className="grid cursor-pointer grid-cols-[8rem_1fr] content-start overflow-hidden md:grid-cols-1 rounded-lg border border-line bg-raised text-left hover:border-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-default disabled:opacity-60">
              <img src={`/cities/${c.file}.jpg`} alt="" width={480} height={300} className="aspect-[8/5] size-full object-cover md:h-auto" />
              <span className="grid content-start gap-0.75 px-3 pt-2 pb-2.5"><span className="font-semibold">{doing === c.file ? tr('Opening…') : c.title}</span><span className="text-sm text-muted">{c.hint}</span></span>
            </button>
          ))}</div>
          <p className="text-sm text-muted">{tr('Laid out anew from what the books and games tell. This app is not connected with their authors or publishers.')}</p>
        </section>
        <form ref={make} id="make" noValidate onSubmit={sent('make', invented)} onChange={e => setPlans(plansOf(new FormData(e.currentTarget)))} className="grid content-start justify-items-start gap-3.5">
          <h3 className={HEAD}>{tr('New city')}</h3>
          <Sizes items={[[2500, tr('Small')], [6000, tr('Medium')], [12000, tr('Large')]]} first={6000} />
          <label className="grid w-full gap-1.25 text-muted">{tr('Site')}<select name="site" className={cx('w-full', WELL)}><option value="">{tr('Any')}</option>{SITES.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
          <Features className="grid-cols-[repeat(2,auto)]" items={[{ value: 'walls', text: tr('Walls') }, { value: 'castle', text: tr('Castle') }, { value: 'harbour', text: tr('Harbour by the water') }, { value: 'churches', text: tr('Churches') }, { value: 'works', text: tr('Great buildings'), title: tr('A monastery, barracks, a covered market, mills and more, if the town is big enough for them') }]} />
          <Row><Line label={tr('Name')} name="name" maxLength={60} placeholder={tr('We will make one up')} /><Line label="Seed" name="seed" inputMode="numeric" placeholder={tr('Random')} /></Row>
          <div className="flex flex-wrap items-center gap-3"><Button look="primary" type="submit" disabled={doing === 'make'}>{doing === 'make' ? tr('Building the city…') : tr('Create city')}</Button><ButtonLink id="see-plans" href={plans}>{tr('Choose from plans')}</ButtonLink></div>
        </form>
        <div className="grid content-start gap-6.5">
          <section className={OTHER}>
            <h3 className={HEAD}>{tr('Drafts and detailed settings')}</h3>
            <p className="text-muted">{tr('Your drafts live on the plan page. There you can compare variants, move the castle, roads and walls, and name the city.')}</p>
            <ButtonLink href="/plan.html">{tr('Open plans')}</ButtonLink>
          </section>
          <section className={OTHER}>
            <h3 className={HEAD}>{tr('From a file')}</h3>
            <p className="text-muted">{tr('A city saved here, a JSON export from watabou’s generator or a .mommap map from Canvas of Kings. You can also drop the file right on the window.')}</p>
            <p id="sources" className="flex flex-wrap gap-x-4 gap-y-1"><MapsFrom to={WATABOU}>{tr('watabou’s generator')}</MapsFrom><MapsFrom to={KINGS}>{tr('Canvas of Kings on Steam')}</MapsFrom></p>
            <p className="text-sm text-muted">{tr('This app is not connected with either of them or their authors.')}</p>
            <label className="relative cursor-pointer rounded-md border border-line bg-raised px-3 py-1.75 hover:border-muted focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent">{tr('Choose file')}<input id="file" type="file" accept=".json,.mommap,application/json" className="absolute size-px opacity-0" onChange={e => { const file = e.target.files?.[0]; e.target.value = ''; if (file) void run('file', () => fromFile(file)) }} /></label>
          </section>
          <details id="watabou" className="border-t border-line">
            <summary className={cx('py-2.5', HEAD)}>{tr('City from watabou’s generator')}</summary>
            <div className="grid gap-5.5 pt-2">
              <p><MapsFrom to={WATABOU}>{tr('Open the generator’s page')}</MapsFrom></p>
              {SITE ? <p className="text-muted">{tr('Cities by number come from the generator in the app on your own computer. Here, export the city from the generator’s page as JSON and open the file.')}</p> : <><form id="generate" noValidate onSubmit={sent('generate', generated)} className={OTHER}>
                <h3 className={HEAD}>{tr('By features')}</h3>
                <Sizes items={[['small', tr('Small')], ['medium', tr('Medium')], ['large', tr('Large')]]} first="medium" />
                <Features className="grid-cols-[repeat(3,auto)]" items={[{ value: 'walls', text: tr('Walls') }, { value: 'citadel', text: tr('Citadel') }, { value: 'plaza', text: tr('Plaza') }, { value: 'temple', text: tr('Temple') }, { value: 'river', text: tr('River'), off: true }, { value: 'coast', text: tr('Sea'), off: true }, { value: 'greens', text: tr('Greens'), off: true }]} />
                <Row><Line label={tr('Name')} name="name" maxLength={40} placeholder={tr('The generator will make one up')} /><Line label="Seed" name="seed" inputMode="numeric" placeholder={tr('Random')} /></Row>
                <Button type="submit" disabled={doing === 'generate'}>{doing === 'generate' ? tr('The generator is drawing the map…') : tr('Create watabou city')}</Button>
              </form>
              <form id="by-link" noValidate onSubmit={sent('link', async f => fromGenerator(parseLink(text(f, 'link'))))} className={OTHER}>
                <h3 className={HEAD}>{tr('By link')}</h3>
                <Line label={tr('Permanent link')} name="link" type="url" placeholder="https://watabou.github.io/city-generator/?seed=…" />
                <Button type="submit" disabled={doing === 'link'}>{doing === 'link' ? tr('Opening…') : tr('Open link')}</Button>
              </form></>}
              <section className={OTHER}>
                <h3 className={HEAD}>{tr('Examples')}</h3>
                <div id="samples" className="flex flex-wrap gap-2">{SAMPLES.map(s => <Button key={s.file} disabled={doing === s.file} onClick={() => void run(s.file, () => sample(s.file))}>{s.title}</Button>)}</div>
              </section>
            </div>
          </details>
        </div>
        <div className="col-span-full flex flex-wrap items-center gap-2 border-t border-line pt-4">{SITE && <p className="mr-auto text-muted">{tr('Drafts and your own models are kept in this browser, on this device only.')}</p>}<Links /></div>
        <p id="dialog-error" role="alert" className="col-span-full text-bad empty:hidden">{fault}</p>
      </div>
    </dialog>
  )
}
