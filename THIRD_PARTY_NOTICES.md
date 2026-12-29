# Third-party materials and their licenses

The project's own code is distributed under the [MIT](LICENSE) license. What is listed below remains under the licenses of its authors; MIT does not apply to it.

## Libraries

The libraries the application needs to run, together with their own dependencies. Full texts: [public/THIRD_PARTY_LICENSES.txt](public/THIRD_PARTY_LICENSES.txt), on build the file goes into `dist/`.

| Package | Version | License | Source |
|---|---|---|---|
| @hono/node-server | 2.2.0 | MIT | https://github.com/honojs/node-server |
| @modelcontextprotocol/core | 2.6.0 | Apache-2.0 | https://github.com/modelcontextprotocol/typescript-sdk |
| @modelcontextprotocol/node | 2.1.3 | Apache-2.0 | https://github.com/modelcontextprotocol/typescript-sdk |
| @modelcontextprotocol/server | 2.6.0 | Apache-2.0 | https://github.com/modelcontextprotocol/typescript-sdk |
| @opentelemetry/api | 1.9.1 | Apache-2.0 | https://github.com/open-telemetry/opentelemetry-js |
| @vercel/analytics | 2.0.1 | MIT | https://github.com/vercel/analytics |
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

Only the ready styles from `tailwindcss` get into the build.

The development tools are not part of the repository or the build, `npm install` installs them. Their licenses: MIT, Apache-2.0, ISC, BSD-3-Clause, BlueOak-1.0.0 and MPL-2.0 (lightningcss), the list is in `package-lock.json`.

## OpenSpec files

The folders `.claude/skills` and `.agents/skills` contain [OpenSpec](https://github.com/Fission-AI/OpenSpec) skills, MIT license, © 2025 FISSION AI INC. The full text is in the same license file.

## City maps

The files `public/samples/*.json` and `tests/fixtures/*.json` were created in [Medieval Fantasy City Generator](https://watabou.itch.io/medieval-fantasy-city-generator) by watabou. The author's terms: "You can use maps created by the generator as you like", including "copy, modify, include in your commercial rpg adventures etc."; "Attribution is appreciated, but not required."

The generator's code is not used here. From the prototype [TownGeneratorOS](https://github.com/watabou/TownGeneratorOS) (GPL-3.0) only the ideas were taken, described in our own words. The project is not affiliated with watabou.

## Canvas of Kings

The app can open `.mommap` files that its user saved in [Canvas of Kings](https://store.steampowered.com/app/2498570/Canvas_of_Kings/). This project is independent: it is not affiliated with, sponsored or endorsed by Canvas of Kings, its developer or its publisher. No code, pictures, sounds or maps of that program are part of this repository or of the site; how the file is laid out was learned from maps drawn by the author of this project. The name “Canvas of Kings” belongs to its owner and stands here only to say which files open. Everybody opens their own maps and answers for the right to use them.

## Maps of real cities

The left parts of the pictures `docs/generator/images/town-*.jpg` are drawn from external data:

- **Water and streets:** © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, the data is available under the [Open Database License (ODbL)](https://opendatacommons.org/licenses/odbl/). The data itself is not part of the repository.
- **Heights:** Terrain Tiles (Mapzen, AWS open data). [Source attributions](https://github.com/tilezen/joerd/blob/master/docs/attribution.md) that may apply to these places:
  - United States 3DEP (formerly NED) and global GMTED2010 and SRTM terrain data courtesy of the U.S. Geological Survey;
  - Global ETOPO1 terrain data U.S. National Oceanic and Atmospheric Administration;
  - Europe terrain data produced using Copernicus data and information funded by the European Union - EU-DEM layers;
  - United Kingdom terrain data © Environment Agency copyright and/or database right 2015. All rights reserved;
  - Norway terrain data © Kartverket.
