import { useEffect, useRef, useState, type ComponentProps, type ReactNode, type Ref, type SubmitEvent } from 'react'
import { checkRequest, parseLink, randomSeed } from '../../core/request.ts'
import { townName } from '../../core/townNames.ts'
import { SITES } from '../../plan/brief.ts'
import { fromFile, fromGenerator, newTown, sample, SAMPLES, type Source } from '../cities.ts'
import { Button, ButtonLink, cx, WELL } from '../ui/controls.tsx'
import { useCity } from './host.ts'

const HEAD = 'text-md font-semibold', OTHER = 'grid content-start justify-items-start gap-2.25'
/** A line of a form that is read only when the form is sent. */
const Line = ({ label, ...rest }: ComponentProps<'input'> & { label: string }) => <label className="grid w-full gap-1.25 text-muted">{label}<input type="text" autoComplete="off" {...rest} className={cx('w-full', WELL)} /></label>
/** A size of the town, one of three. */
const Sizes = ({ items, first }: { items: readonly (readonly [value: string | number, text: string])[]; first: string | number }) => (
  <fieldset className="sizes">
    <legend className="mb-1.5 text-muted">Размер</legend>
    <div className="flex">{items.map(([v, text], i) => <label key={v} className="relative cursor-pointer"><input type="radio" name="size" value={v} defaultChecked={v === first} className="peer absolute opacity-0" /><span className={cx('block border border-line px-4.5 py-1.75 peer-checked:border-accent peer-checked:bg-accent peer-checked:text-on-accent peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent', i === 0 ? 'rounded-l-md' : '-ml-px', i === items.length - 1 && 'rounded-r-md')}>{text}</span></label>)}</div>
  </fieldset>
)
const Features = ({ items, className }: { items: readonly { value: string; text: string; off?: boolean; title?: string }[]; className: string }) => (
  <fieldset className={cx('features grid gap-x-5.5 gap-y-2.25', className)}>
    <legend className="mb-1.5 text-muted">Что в нём есть</legend>
    {items.map(({ value, text, off, title }) => <label key={value} title={title} className="flex items-center gap-2"><input type="checkbox" name="feature" value={value} defaultChecked={!off} />{text}</label>)}
  </fieldset>
)
const Row = ({ children }: { children: ReactNode }) => <div className="grid w-full grid-cols-[1.4fr_1fr] gap-3">{children}</div>
const text = (f: FormData, name: string) => String(f.get(name) ?? '').trim()

/** What the form of a new town asks for, as conditions of a plan. */
function wanted(f: FormData): { site?: string } & Record<string, unknown> {
  const has = f.getAll('feature'), site = text(f, 'site')
  return { ...(site ? { site } : {}), population: Number(f.get('size')), walls: has.includes('walls') ? 'land' : 'none', castle: has.includes('castle'), harbour: has.includes('harbour'), ...(has.includes('works') ? { works: true } : {}) }
}
/** The same conditions for the page of plans. */
const plansOf = (f: FormData) => `/plan.html?${new URLSearchParams(Object.entries(wanted(f)).map(([k, v]) => [k, String(v)]))}`
async function invented(f: FormData): Promise<Source> {
  const typed = text(f, 'seed')
  if (typed && !/^\d{1,9}$/.test(typed)) throw new Error('Seed это целое число, до девяти цифр.')
  const seed = typed ? Number(typed) : 1 + Math.floor(Math.random() * 999_999), site = wanted(f).site ?? SITES[seed % SITES.length]![0]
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
        <div className="col-span-full flex items-center justify-between gap-4"><h2 id="city-dialog-title" className="font-display text-3xl/[1.2]">Какой город построить?</h2><Button id="close-city" onClick={() => box.current!.closest('dialog')!.close()}>Закрыть</Button></div>
        <form ref={make} id="make" noValidate onSubmit={sent('make', invented)} onChange={e => setPlans(plansOf(new FormData(e.currentTarget)))} className="grid content-start justify-items-start gap-3.5">
          <h3 className={HEAD}>Новый город</h3>
          <Sizes items={[[2500, 'Малый'], [6000, 'Средний'], [12000, 'Большой']]} first={6000} />
          <label className="grid w-full gap-1.25 text-muted">Место<select name="site" className={cx('w-full', WELL)}><option value="">Любое</option>{SITES.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
          <Features className="grid-cols-[repeat(2,auto)]" items={[{ value: 'walls', text: 'Стены' }, { value: 'castle', text: 'Замок' }, { value: 'harbour', text: 'Гавань у воды' }, { value: 'works', text: 'Большие постройки', title: 'Монастырь, казармы, крытый рынок, мельницы и другие, если город до них дорос' }]} />
          <Row><Line label="Название" name="name" maxLength={60} placeholder="Придумаем сами" /><Line label="Seed" name="seed" inputMode="numeric" placeholder="Случайный" /></Row>
          <div className="flex flex-wrap items-center gap-3"><Button look="primary" type="submit" disabled={doing === 'make'}>{doing === 'make' ? 'Строю город…' : 'Создать город'}</Button><ButtonLink id="see-plans" href={plans}>Выбрать из планов</ButtonLink></div>
        </form>
        <div className="grid content-start gap-6.5">
          <section className={OTHER}>
            <h3 className={HEAD}>Черновики и подробные настройки</h3>
            <p className="text-muted">На странице планов лежат ваши черновики. Там можно сравнить варианты, подвинуть замок, дороги и стены и назвать город.</p>
            <ButtonLink href="/plan.html">Открыть планы</ButtonLink>
          </section>
          <section className={OTHER}>
            <h3 className={HEAD}>Из файла</h3>
            <p className="text-muted">Сохранённый здесь город или экспорт JSON из генератора watabou. Файл можно перетащить прямо в окно.</p>
            <label className="relative cursor-pointer rounded-md border border-line bg-raised px-3 py-1.75 hover:border-muted focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent">Выбрать файл<input id="file" type="file" accept=".json,application/json" className="absolute size-px opacity-0" onChange={e => { const file = e.target.files?.[0]; e.target.value = ''; if (file) void run('file', () => fromFile(file)) }} /></label>
          </section>
          <details id="watabou" className="border-t border-line">
            <summary className={cx('py-2.5', HEAD)}>Город из генератора watabou</summary>
            <div className="grid gap-5.5 pt-2">
              <form id="generate" noValidate onSubmit={sent('generate', generated)} className={OTHER}>
                <h3 className={HEAD}>По признакам</h3>
                <Sizes items={[['small', 'Малый'], ['medium', 'Средний'], ['large', 'Большой']]} first="medium" />
                <Features className="grid-cols-[repeat(3,auto)]" items={[{ value: 'walls', text: 'Стены' }, { value: 'citadel', text: 'Цитадель' }, { value: 'plaza', text: 'Площадь' }, { value: 'temple', text: 'Храм' }, { value: 'river', text: 'Река', off: true }, { value: 'coast', text: 'Море', off: true }, { value: 'greens', text: 'Парки', off: true }]} />
                <Row><Line label="Название" name="name" maxLength={40} placeholder="Придумает генератор" /><Line label="Seed" name="seed" inputMode="numeric" placeholder="Случайный" /></Row>
                <Button type="submit" disabled={doing === 'generate'}>{doing === 'generate' ? 'Генератор рисует карту…' : 'Создать город watabou'}</Button>
              </form>
              <form id="by-link" noValidate onSubmit={sent('link', async f => fromGenerator(parseLink(text(f, 'link'))))} className={OTHER}>
                <h3 className={HEAD}>По ссылке</h3>
                <Line label="Постоянная ссылка" name="link" type="url" placeholder="https://watabou.github.io/city-generator/?seed=…" />
                <Button type="submit" disabled={doing === 'link'}>{doing === 'link' ? 'Открываю…' : 'Открыть ссылку'}</Button>
              </form>
              <section className={OTHER}>
                <h3 className={HEAD}>Примеры</h3>
                <div id="samples" className="flex flex-wrap gap-2">{SAMPLES.map(s => <Button key={s.file} disabled={doing === s.file} onClick={() => void run(s.file, () => sample(s.file))}>{s.title}</Button>)}</div>
              </section>
            </div>
          </details>
        </div>
        <p id="dialog-error" role="alert" className="col-span-full text-bad empty:hidden">{fault}</p>
      </div>
    </dialog>
  )
}
