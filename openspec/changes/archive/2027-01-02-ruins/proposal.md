## Why
Руины умеют только карты из Canvas of Kings. Брошенный или сожжённый город нужен в любой кампании.

## What Changes
- Ползунок «Дома в руинах» для города и для района, выбор состояния для одного здания.
- Два состояния: заброшенные и сгоревшие. Церкви и замок тоже могут стоять в руинах.
- Ползунок «Обрушенные стены города»: проломы и обломанные башни.

## Capabilities
### Modified Capabilities
- `building-models`: вид руин.
- `model-customization`: настройки руин.
- `city-environment`: обрушенные стены.
- `scene-export`: руины в Foundry.

## Impact
`src/core/ruins.ts`, `src/core/options.ts`, `src/core/edits.ts`, `src/build/buildings/ruin.ts`, `src/build/environment/walls.ts`, панель, карточка, схема для Claude.
