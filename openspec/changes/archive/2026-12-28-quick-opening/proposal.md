## Why
Большой город открывался больше 20 секунд, и страница на пару секунд замирала.

## What Changes
- Счёт плана, земли и предметов ускорен, результат тот же до байта.
- Карты последних городов хранятся в браузере, страница плана готовит карту для 3D заранее.
- Программы видеокарты готовятся, пока город ещё считается; земля красится рядом с постройкой домов.
- Вид города из источников накладывается за один раз.

## Capabilities
### New Capabilities
### Modified Capabilities
- `plan-to-scene`: быстрое открытие своего города

## Impact
`src/core/geom.ts`, `src/core/ground.ts`, `src/plan/poly.ts`, `src/plan/map.ts`, `src/app/ready.ts`, `src/app/scene.ts`, `src/app/worker.ts`, `src/app/ground.worker.ts`, `src/server/code.ts`, `vite.config.ts`.
