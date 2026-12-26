import type { Brief } from './brief.ts'
import type { Measure } from './measure.ts'

/** A brief after a real town: only what is known about its land and its growth, no outlines and no coordinates. */
export interface Town { id: string; name: string; when: string; why: string; brief: Omit<Brief, 'seed'>; /** The same numbers measured on the map of the town, see docs/generator/references.md. */ real: Measure }

export const TOWNS: readonly Town[] = [
  { id: 'budapest', name: 'Будапешт', when: 'около 1480', why: 'Крепость на узкой высоте, торговый город на плоском берегу, старая Обуда поодаль',
    brief: { site: 'twin', facing: 's', population: 20000, epochs: 2, walls: 'land', castle: true, harbour: true, pins: [{ what: 'castle', side: 'w', strength: 'must' }], nuclei: [{ kind: 'market', name: 'Пешт', share: 0.6 }, { kind: 'castle', name: 'Буда', share: 0.7 }, { kind: 'colony', name: 'Обуда', across: true, apart: true, side: 'nw', share: 0.25 }] },
    real: { parts: 3, main: 0.56, core: 0.33, long: 2.66, full: 0.27, water: 0.19, nuclei: 3, spread: 4.04 } },
  { id: 'tbilisi', name: 'Тбилиси', when: 'около 1735', why: 'Горячие источники под крепостью, мост и утёс напротив',
    brief: { site: 'gorge', facing: 'se', population: 19000, epochs: 2, walls: 'land', castle: true, harbour: false, pins: [{ what: 'castle', side: 's', strength: 'should' }], nuclei: [{ kind: 'market', name: 'Мейдан' }, { kind: 'springs', name: 'Абанотубани' }, { kind: 'colony', name: 'Метехи', across: true, share: 0.3 }] },
    real: { parts: 2, main: 0.77, core: 0.18, long: 1.67, full: 0.72, water: 0.06, nuclei: 3, spread: 0.42 } },
  { id: 'istanbul', name: 'Стамбул', when: 'около 1550', why: 'Полуостров между заливом и морем, генуэзская Галата и Ускюдар за водой',
    brief: { site: 'straits', facing: 'e', population: 200000, epochs: 3, walls: 'full', castle: true, harbour: true, pins: [], nuclei: [{ kind: 'market', name: 'Стамбул' }, { kind: 'colony', name: 'Галата', across: true, side: 'n', stage: 2, share: 0.1 }, { kind: 'colony', name: 'Ускюдар', across: true, side: 'e', stage: 3, share: 0.06, open: true }] },
    real: { parts: 3, main: 0.9, core: 0.11, long: 1.91, full: 0.59, water: 0.34, nuclei: 3, spread: 1.23 } },
  { id: 'prague', name: 'Прага', when: 'около 1400', why: 'Замок на высоте, малый город под ним, большой за единственным мостом, снаружи новый город по плану',
    brief: { site: 'ford', relief: 'heights', facing: 'n', population: 40000, epochs: 2, walls: 'land', castle: true, harbour: false, pins: [{ what: 'castle', side: 'w', strength: 'must' }], nuclei: [{ kind: 'market', name: 'Старе Место' }, { kind: 'castle', name: 'Мала Страна', share: 0.6 }, { kind: 'planned', name: 'Нове Место', side: 'se', share: 1.1 }, { kind: 'abbey', name: 'Вышеград', side: 's', share: 0.12 }] },
    real: { parts: 2, main: 0.72, core: 0.3, long: 1.25, full: 0.72, water: 0.08, nuclei: 4, spread: 1.22 } },
  { id: 'luebeck', name: 'Любек', when: 'около 1300', why: 'Холм, почти окружённый водой, замок на сухом перешейке, рынок посередине',
    brief: { site: 'loop', facing: 's', population: 20000, epochs: 2, walls: 'full', castle: true, harbour: true, pins: [{ what: 'castle', side: 'n', strength: 'must' }, { what: 'harbour', side: 'w', strength: 'must' }], nuclei: [{ kind: 'market', name: 'Рынок' }, { kind: 'castle', name: 'Замок', share: 0.15 }, { kind: 'abbey', name: 'Собор', side: 's', share: 0.25 }] },
    real: { parts: 1, main: 1, core: 0.4, long: 1.8, full: 0.97, water: 0.14, nuclei: 3, spread: 1.22 } },
  { id: 'siena', name: 'Сиена', when: 'около 1300', why: 'Три гребня сходятся у рынка, дома идут по гребням',
    brief: { site: 'ridges', population: 30000, epochs: 3, walls: 'land', castle: false, harbour: false, pins: [], nuclei: [{ kind: 'market', name: 'Кампо' }, { kind: 'abbey', name: 'Собор', share: 0.3 }, { kind: 'market', name: 'Камоллия', stage: 2, share: 0.4 }, { kind: 'market', name: 'Сан-Мартино', stage: 3, share: 0.4 }] },
    real: { parts: 1, main: 1, core: 0.06, long: 1.43, full: 0.88, water: 0, nuclei: 4, spread: 0.72 } },
  { id: 'fez', name: 'Фес', when: 'около 1400', why: 'Два города по берегам ручья в котловине, выше отдельный царский город',
    brief: { site: 'bowl', springs: false, facing: 'ne', population: 45000, epochs: 2, walls: 'land', castle: false, harbour: false, pins: [], nuclei: [{ kind: 'market', name: 'Карауин' }, { kind: 'market', name: 'Андалусский берег', across: true, share: 0.8 }, { kind: 'planned', name: 'Фес-эль-Джедид', side: 'sw', apart: true, share: 0.45 }] },
    real: { parts: 2, main: 0.78, core: 0.3, long: 2.8, full: 0.74, water: 0, nuclei: 3, spread: 1.32 } },
  { id: 'kanazawa', name: 'Канадзава', when: 'около 1700', why: 'Замок на краю террасы между двумя реками, храмовые слободы за ними, стены нет',
    brief: { site: 'fork', facing: 'nw', population: 120000, epochs: 2, walls: 'none', castle: true, harbour: false, pins: [], nuclei: [{ kind: 'market', name: 'Овари-тё' }, { kind: 'castle', name: 'Замок', share: 0.6 }, { kind: 'abbey', name: 'Тэрамати', across: true, side: 'sw', stage: 2, share: 0.15 }, { kind: 'abbey', name: 'Хигасияма', across: true, side: 'ne', stage: 2, share: 0.12 }] },
    real: { parts: 3, main: 0.86, core: 0.15, long: 1.37, full: 0.85, water: 0.01, nuclei: 4, spread: 0.79 } },
  { id: 'bukhara', name: 'Бухара', when: 'около 1600', why: 'Цитадель рядом с малым внутренним городом, вокруг большой пригород за одной стеной, канал насквозь',
    brief: { site: 'plain', river: 'stream', facing: 'w', population: 60000, epochs: 3, walls: 'land', castle: true, harbour: false, pins: [{ what: 'castle', side: 'w', strength: 'must' }], nuclei: [{ kind: 'market', name: 'Токи Заргарон' }, { kind: 'castle', name: 'Арк', share: 0.1 }, { kind: 'market', name: 'Рабад', side: 's', stage: 2, share: 0.4 }] },
    real: { parts: 1, main: 1, core: 0.08, long: 1.7, full: 1, water: 0, nuclei: 3, spread: 0.51 } },
]
