## Why
Списки настроек и кнопок выросли, их приходилось долго прокручивать.

## What Changes
- Вид города, условия плана и список «Добавить» разложены по разделам на полосе иконок.
- Открыт один раздел, повторный клик его прячет.
- Монастырь ставится своей кнопкой, стили города показаны плитками с домиком.

## Capabilities
### New Capabilities
### Modified Capabilities
- `plan-editing`: инструменты у карты
- `plan-preview`: условия по разделам
- `model-customization`: настройки по разделам

## Impact
`src/app/rail.ts`, `src/app/panel.ts`, `src/app/plans.ts`, `src/app/draft.ts`, стили страниц.
