import { CHOICES } from '../../core/options.ts'
import { degreeTitle } from '../../core/fantasy.ts'
import { GROUP_TITLES, KINDS, type Kind, type KindGroup } from '../../core/trades.ts'
import { WARDS } from '../../core/wards.ts'
import { GRADES } from '../graphics.ts'
import { factor, metres, percent, share, type Control } from '../ui/rows.tsx'

const degree = (v: number): string => (v > 0 ? `${percent(v)}, ${degreeTitle(v)}` : degreeTitle(v))
/** Settings of the whole city by the name of their tab. */
export const GROUPS: Readonly<Record<string, readonly Control[]>> = {
  'Фэнтези': [
    { kind: 'few', path: 'fantasy.kind', label: 'Характер', items: [['elven', 'Эльфы', 'leaf', 'Эльфийский'], ['dwarven', 'Дварфы', 'hammer', 'Дварфийский'], ['arcane', 'Маги', 'spark', 'Город магов']] },
    { kind: 'slider', path: 'fantasy.degree', label: 'Степень', step: 0.05, show: degree },
  ],
  'Стены': [
    share('buildings.wards', 'Различие районов'),
    factor('buildings.heightScale', 'Высота этажа'),
    { kind: 'slider', path: 'buildings.minFloors', label: 'Этажей на окраине', step: 1 },
    { kind: 'slider', path: 'buildings.maxFloors', label: 'Этажей у площади', step: 1 },
    share('buildings.centreBias', 'Рост к центру'),
    share('buildings.stone', 'Каменные дома'), share('buildings.brick', 'Кирпичные дома'),
    share('buildings.logs', 'Срубы'), share('buildings.planks', 'Дощатые дома'), share('buildings.base', 'Каменный первый этаж'),
    { kind: 'colours', path: 'buildings.wallColours', label: 'Стены' }, { kind: 'colours', path: 'buildings.brickColours', label: 'Кирпич' },
    share('buildings.colourVariation', 'Разброс цвета'),
  ],
  'Заведения': [share('trades.workshops', 'Мастерские'), share('trades.shops', 'Лавки'), factor('trades.civic', 'Общественные здания')],
  'Крыши': [
    { kind: 'slider', path: 'buildings.roofPitch', label: 'Уклон', step: 1, show: v => `${v}°` },
    { kind: 'choice', path: 'buildings.roofCover', label: 'Покрытие', items: CHOICES.cover },
    share('buildings.roofs.gable', 'Двускатные'), share('buildings.roofs.hip', 'Вальмовые'),
    share('buildings.roofs.pyramid', 'Шатровые'), share('buildings.roofs.flat', 'Плоские'),
    { kind: 'choice', path: 'buildings.gables', label: 'Фронтоны', items: CHOICES.gables },
    { kind: 'slider', path: 'buildings.eaves', label: 'Вынос крыши', step: 0.05, show: metres },
    share('buildings.roofCurve', 'Изгиб скатов'), share('buildings.corners', 'Загнутые углы'), share('buildings.roofStones', 'Камни на пологих крышах'), share('buildings.domes', 'Купола на плоских крышах'), share('buildings.terraces', 'Навесы на плоских крышах'),
    { kind: 'colours', path: 'buildings.roofColours', label: 'Цвета' },
  ],
  'Фасады': [
    { kind: 'few', path: 'buildings.openings', label: 'Окна и двери', items: [['square', 'Прямые', 'square', 'Прямоугольные'], ['round', 'Арочные', 'arch'], ['pointed', 'Стрельчатые', 'lancet']] },
    share('buildings.carving', 'Резные наличники'), share('buildings.balconies', 'Балконы'),
    share('buildings.lattice', 'Резные решётки'), share('buildings.turrets', 'Угловые башенки'), share('buildings.finials', 'Кованые шпили'),
    share('buildings.timber', 'Дома с фахверком'),
    { kind: 'colours', path: 'buildings.timberColour', label: 'Балки' }, { kind: 'few', path: 'buildings.framing', label: 'Рисунок балок', items: [['braced', 'С раскосами', 'braced'], ['posts', 'Только стойки', 'posts']] },
    { kind: 'slider', path: 'buildings.jetty', label: 'Нависание этажей', step: 0.02, show: metres },
    { kind: 'check', path: 'buildings.windows', label: 'Окна' },
    { kind: 'check', path: 'buildings.chimneys', label: 'Трубы' },
  ],
  'Замок и храмы': [
    { kind: 'choice', path: 'landmarks.temple', label: 'Храмы', items: CHOICES.temple }, { kind: 'choice', path: 'landmarks.masonry', label: 'Кладка', items: CHOICES.masonry },
    { kind: 'choice', path: 'landmarks.cathedral', label: 'Собор', items: CHOICES.cathedral }, { kind: 'choice', path: 'landmarks.castle', label: 'Замок', items: CHOICES.castle },
    factor('landmarks.heightScale', 'Высота'),
    { kind: 'colours', path: 'landmarks.stoneColour', label: 'Камень' }, { kind: 'colours', path: 'landmarks.roofColour', label: 'Крыши' },
  ],
  'Стены и башни': [
    { kind: 'slider', path: 'walls.height', label: 'Высота стен', step: 0.5, show: metres },
    { kind: 'slider', path: 'walls.towerHeight', label: 'Высота башен', step: 0.5, show: metres },
    { kind: 'choice', path: 'walls.towerRoof', label: 'Верх башен', items: CHOICES.towerRoof },
    { kind: 'check', path: 'walls.battlements', label: 'Зубцы' }, { kind: 'choice', path: 'walls.material', label: 'Материал стен', items: CHOICES.rampart },
    { kind: 'colours', path: 'walls.stoneColour', label: 'Камень' }, { kind: 'colours', path: 'walls.roofColour', label: 'Шатры' },
  ],
  'Дороги': [
    { kind: 'choice', path: 'roads.main', label: 'Главные дороги', items: CHOICES.paving }, { kind: 'colours', path: 'roads.mainColour', label: 'Цвет главных дорог' },
    { kind: 'slider', path: 'roads.width', label: 'Ширина главных дорог', step: 0.05, show: percent },
    { kind: 'choice', path: 'roads.street', label: 'Улицы', items: CHOICES.paving }, { kind: 'colours', path: 'roads.streetColour', label: 'Цвет улиц' },
    { kind: 'choice', path: 'roads.square', label: 'Площадь', items: CHOICES.paving }, { kind: 'colours', path: 'roads.squareColour', label: 'Цвет площади' },
    { kind: 'choice', path: 'roads.country', label: 'За городом', items: CHOICES.paving }, { kind: 'colours', path: 'roads.countryColour', label: 'Цвет за городом' },
    share('roads.wear', 'Износ и грязь'), { kind: 'check', path: 'roads.kerb', label: 'Бордюр' },
  ],
  'Погода': [
    { kind: 'choice', path: 'weather.kind', label: 'Погода', items: CHOICES.weather }, share('weather.power', 'Сила непогоды и облачность'),
    share('weather.wind', 'Ветер'), { kind: 'side', path: 'weather.from', label: 'Откуда дует' },
  ],
  'Ночь': [factor('night.lamps', 'Свет фонарей и огня'), share('night.dark', 'Темнота')],
  'Зелень': [
    share('environment.trees', 'Деревья'), { kind: 'choice', path: 'environment.flora', label: 'Какие деревья', items: CHOICES.flora },
    { kind: 'colours', path: 'environment.grassColour', label: 'Трава' }, { kind: 'colours', path: 'environment.fieldColours', label: 'Поля' },
    { kind: 'colours', path: 'environment.roadColour', label: 'Голая земля' }, { kind: 'colours', path: 'environment.waterColour', label: 'Вода' },
  ],
}
/** Of the picture; they belong to this computer. */
export const GRAPHICS: readonly Control[] = [
  { kind: 'check', path: 'motion', label: 'Движение: вода, ветер, осадки' }, { kind: 'check', path: 'clouds', label: 'Облака и их тени' },
  { kind: 'check', path: 'corners', label: 'Мягкие тени в углах' }, { kind: 'check', path: 'glow', label: 'Сияние и лучи солнца' }, { kind: 'check', path: 'mirror', label: 'Город отражается в воде' },
  { kind: 'few', path: 'shadows', label: 'Чёткость теней', items: [['2048', 'Низкая', 'coarse'], ['4096', 'Средняя', 'middle'], ['8192', 'Высокая', 'fine']] }, { kind: 'check', path: 'sharp', label: 'Полная чёткость экрана' },
  { kind: 'choice', path: 'grade', label: 'Фильтр картинки', items: GRADES },
]
/** Of the filters that draw with a pen. */
export const PEN: readonly Control[] = [{ kind: 'slider', path: 'lines', label: 'Контур', step: 0.05, range: [0, 1.5], show: percent }, { kind: 'check', path: 'worn', label: 'Старые края листа' }]
const kindsIn = (g: KindGroup) => (Object.keys(KINDS) as Kind[]).filter(k => KINDS[k].group === g).map(k => [k, KINDS[k].title] as const)
/** Of one house. */
export const HOUSE: readonly Control[] = [
  { kind: 'choice', path: 'kind', label: 'Назначение', items: kindsIn('home'), groups: (['workshop', 'shop', 'civic', 'landmark'] as const).map(g => ({ title: GROUP_TITLES[g], items: kindsIn(g) })) },
  { kind: 'slider', path: 'floors', label: 'Этажи', range: [1, 8], step: 1 },
  { kind: 'choice', path: 'walls', label: 'Материал стен', items: CHOICES.walls },
  { kind: 'choice', path: 'roof', label: 'Форма крыши', items: CHOICES.roof },
  { kind: 'choice', path: 'cover', label: 'Покрытие крыши', items: CHOICES.cover },
  { kind: 'choice', path: 'openings', label: 'Окна и двери', items: CHOICES.openings }, { kind: 'choice', path: 'gables', label: 'Фронтоны', items: CHOICES.gables },
  { kind: 'choice', path: 'temple', label: 'Форма храма', items: CHOICES.cathedral.slice(1) }, { kind: 'choice', path: 'castle', label: 'Форма замка', items: CHOICES.castle.slice(1) },
  { kind: 'slider', path: 'fantasy', label: 'Степень фэнтези', range: [0, 1], step: 0.05, show: degree },
  { kind: 'colours', path: 'wallColour', label: 'Цвет стен' }, { kind: 'colours', path: 'roofColour', label: 'Цвет крыши' },
]
/** The only fields that a church, a cathedral or a castle obeys. */
export const GRAND = new Set(['kind', 'fantasy', 'wallColour', 'roofColour'])
/** Of a district. */
export const DISTRICT: readonly Control[] = [
  { kind: 'choice', path: 'ward', label: 'Характер', items: WARDS },
  { kind: 'slider', path: 'minFloors', label: 'Этажей на окраине', range: [1, 6], step: 1 }, { kind: 'slider', path: 'maxFloors', label: 'Этажей у площади', range: [1, 8], step: 1 },
  share('stone', 'Каменные дома', [0, 1]), share('timber', 'Дома с фахверком', [0, 1]),
  share('brick', 'Кирпичные дома', [0, 1]), share('logs', 'Срубы', [0, 1]), share('planks', 'Дощатые дома', [0, 1]), { kind: 'choice', path: 'openings', label: 'Окна и двери', items: CHOICES.openings },
  { kind: 'slider', path: 'fantasy', label: 'Степень фэнтези', range: [0, 1], step: 0.05, show: degree },
  share('workshops', 'Мастерские', [0, 0.6]), share('shops', 'Лавки', [0, 0.6]),
  factor('things', 'Предметы у зданий', [0, 2]),
  { kind: 'choice', path: 'roof', label: 'Форма крыш', items: [['', 'Как в городе'], ...CHOICES.roof] },
  { kind: 'choice', path: 'roofCover', label: 'Покрытие крыш', items: CHOICES.cover },
  { kind: 'colours', path: 'wallColours', label: 'Стены' }, { kind: 'colours', path: 'roofColours', label: 'Крыши' },
]
