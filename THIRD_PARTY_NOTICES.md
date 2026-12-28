# Чужие материалы и их лицензии

Собственный код проекта распространяется по лицензии [MIT](LICENSE). Перечисленное ниже остаётся под лицензиями своих авторов, MIT на него не распространяется.

## Библиотеки

Библиотеки, нужные приложению для работы, вместе с их собственными зависимостями. Полные тексты: [public/THIRD_PARTY_LICENSES.txt](public/THIRD_PARTY_LICENSES.txt), при сборке файл попадает в `dist/`.

| Пакет | Версия | Лицензия | Источник |
|---|---|---|---|
| @hono/node-server | 2.2.0 | MIT | https://github.com/honojs/node-server |
| @modelcontextprotocol/core | 2.6.0 | Apache-2.0 | https://github.com/modelcontextprotocol/typescript-sdk |
| @modelcontextprotocol/node | 2.1.3 | Apache-2.0 | https://github.com/modelcontextprotocol/typescript-sdk |
| @modelcontextprotocol/server | 2.6.0 | Apache-2.0 | https://github.com/modelcontextprotocol/typescript-sdk |
| @opentelemetry/api | 1.9.1 | Apache-2.0 | https://github.com/open-telemetry/opentelemetry-js |
| clipper2-ts | 3.0.1 | BSL-1.0 | https://github.com/countertype/clipper2-ts |
| earcut | 3.3.0 | ISC | https://github.com/mapbox/earcut |
| hono | 4.13.28 | MIT | https://github.com/honojs/hono |
| playwright-core | 1.66.1 | Apache-2.0 | https://github.com/microsoft/playwright |
| react | 19.3.1 | MIT | https://github.com/facebook/react |
| react-dom | 19.3.1 | MIT | https://github.com/facebook/react |
| scheduler | 0.28.0 | MIT | https://github.com/facebook/react |
| tailwindcss | 4.3.5 | MIT | https://github.com/tailwindlabs/tailwindcss |
| three | 0.188.0 | MIT | https://github.com/mrdoob/three.js |
| zod | 4.6.7 | MIT | https://github.com/colinhacks/zod |

От `tailwindcss` в сборку попадают только готовые стили.

Инструменты разработки в репозиторий и в сборку не входят, их ставит `npm install`. Их лицензии: MIT, Apache-2.0, ISC, BSD-3-Clause, BlueOak-1.0.0 и MPL-2.0 (lightningcss), список в `package-lock.json`.

## Файлы OpenSpec

Папки `.claude/skills` и `.agents/skills` содержат навыки [OpenSpec](https://github.com/Fission-AI/OpenSpec), лицензия MIT, © 2025 FISSION AI INC. Полный текст в том же файле с лицензиями.

## Карты городов

Файлы `public/samples/*.json` и `tests/fixtures/*.json` созданы в [Medieval Fantasy City Generator](https://watabou.itch.io/medieval-fantasy-city-generator) от watabou. Условия автора: "You can use maps created by the generator as you like", в том числе "copy, modify, include in your commercial rpg adventures etc."; "Attribution is appreciated, but not required."

Код генератора здесь не используется. Из прототипа [TownGeneratorOS](https://github.com/watabou/TownGeneratorOS) (GPL-3.0) взяты только идеи, описанные своими словами. Проект не связан с watabou.

## Карты настоящих городов

Левые части картинок `docs/generator/images/town-*.jpg` нарисованы по внешним данным:

- **Вода и улицы:** © участники [OpenStreetMap](https://www.openstreetmap.org/copyright), данные доступны по лицензии [Open Database License (ODbL)](https://opendatacommons.org/licenses/odbl/). Сами данные в репозиторий не входят.
- **Высоты:** Terrain Tiles (Mapzen, открытые данные AWS). [Указания источников](https://github.com/tilezen/joerd/blob/master/docs/attribution.md), которые могут относиться к этим местам:
  - United States 3DEP (formerly NED) and global GMTED2010 and SRTM terrain data courtesy of the U.S. Geological Survey;
  - Global ETOPO1 terrain data U.S. National Oceanic and Atmospheric Administration;
  - Europe terrain data produced using Copernicus data and information funded by the European Union - EU-DEM layers;
  - United Kingdom terrain data © Environment Agency copyright and/or database right 2015. All rights reserved;
  - Norway terrain data © Kartverket.
