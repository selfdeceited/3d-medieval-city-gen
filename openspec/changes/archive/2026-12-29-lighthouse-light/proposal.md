## Why

Ночью маяк просто светится стеклом. Пользователь попросил световую анимацию.

## What Changes

- Ночью от фонаря маяка идут два вращающихся луча, по воде под ними бежит светлая дорожка.
- Огонь дрожит, а когда луч проходит через камеру, фонарь вспыхивает.
- Настройка «Огонь маяка»: лучи, мерцающий огонь или ровный свет.
- Работает для маяка на молу, маяка-здания, маяка с карты Canvas of Kings и маяка-предмета.

## Capabilities

### New Capabilities

### Modified Capabilities
- `atmosphere`: свет маяка.

## Impact

`src/app/beams.ts`, `src/app/scene.ts`, `src/build/environment/lighthouse.ts`, `src/core/mesh.ts`, `src/core/options.ts`, справочник, слова.
