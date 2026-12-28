## Why
После садов и новых пород кадр стал вдвое дольше даже на обычной графике.

## What Changes
- Издали растения рисуются лёгкими моделями, полные стоят только вблизи.
- Растения за спиной не рисуются.
- Шейдеры деревьев и земли больше не идут через медленный этап Direct3D 11.

## Impact
- Спецификации: city-environment
- Код: `src/app/{plants,scene,pavement,lamplight,export}.ts`, `src/build/environment/{leanGeometry,foliage,trees}.ts`
