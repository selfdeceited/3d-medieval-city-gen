# 3D Medieval City Generator

[![CI](https://github.com/selfdeceited/3d-medieval-city-gen/actions/workflows/ci.yml/badge.svg)](https://github.com/selfdeceited/3d-medieval-city-gen/actions/workflows/ci.yml) [![License: MIT](https://img.shields.io/badge/license-MIT-7ac7b0.svg)](LICENSE) [![Support on Boosty](https://img.shields.io/badge/support-Boosty-f15f2c.svg)](https://boosty.to/selfdeceited)

A web app that makes up medieval towns and shows them in 3D. Draw the plan, choose the style, walk the streets, take photos, or print a battle map for your next session.

**[Open it in the browser](https://3d-medieval-city-gen.vercel.app/)**, nothing to install.

![A harbour town from morning to night](docs/images/day.gif)

## What it does

**Plans that make sense.** Towns grow from a reason: a ford, a harbour, a castle, a market. Pick a site and a size, compare variants, then drag the market, the castle, streets and walls. The town grows again around every change.

![From a sheet of variants to a changed plan and the same city in 3D](docs/images/plan.gif)

**Fifteen styles.** From half-timbered houses to white islands, the Balkans, China and Japan, with a slider for fantasy. Every house, district and object can also be changed on its own.

![One town in sixteen styles](docs/images/styles.gif)

**Streets to walk.** Shops, workshops, signs, stairs, lamps, weather and any hour of the day. Photo mode saves large pictures.

![A walk along the main street](docs/images/walk.gif)

**Maps for the table.** A view from right above with a grid, and a scene for Foundry VTT with walls, doors and lights.

![A battle map of the market square](docs/images/battle-map.jpg)

And also:

- maps from watabou's [Medieval Fantasy City Generator](https://watabou.itch.io/medieval-fantasy-city-generator) and `.mommap` files from [Canvas of Kings](https://store.steampowered.com/app/2498570/Canvas_of_Kings/) open in 3D;
- a model of the whole city in GLB for Blender and game engines;
- Claude changes the city by your words, right on the page or through MCP;
- nine languages: English, Русский, Deutsch, Français, Español, Português, Polski, 简体中文, 日本語.

The [user guide](docs/guide.md) describes everything.

## Run it at home

You need [Node.js](https://nodejs.org) 22.20 or newer and Microsoft Edge or Google Chrome.

```
git clone https://github.com/selfdeceited/3d-medieval-city-gen.git
cd 3d-medieval-city-gen
npm install
npm start
```

Open http://127.0.0.1:4173.

The app at home can do more than the pages on a web host:

| | At home | On a web host |
|---|---|---|
| Generator, plan editing, 3D, photos, battle maps, export | yes | yes |
| Cities from a watabou JSON file | yes | yes |
| Cities from watabou's generator by number or link | yes | no |
| Changing the city by words, MCP, own models from Claude | yes | no |
| Drafts | browser, `drafts/` for Claude | browser |

### With Claude

Install [Claude Code](https://claude.com/claude-code) and sign in once. The field “What to change?” on the page then works on your own subscription, without an API key. Claude Code started in the project folder finds the MCP server of the running app by itself. More in [Claude and MCP](docs/claude-and-mcp.md).

## Put it on a web host

`npm run site` makes a folder of plain files, `dist-site`. It needs no server.

The pages count visits with [Vercel Web Analytics](https://vercel.com/docs/analytics), without cookies. Of the address only the page itself is sent, never the plan or the names in it. Switch it on in the project, tab Analytics. The app at home counts nothing.

For Vercel, import the repository at [vercel.com/new](https://vercel.com/new): `vercel.json` has all the settings. Every push to `main` is then published, and every pull request gets a page of its own.

## Development

| Command | What it does |
|---|---|
| `npm run dev` | the app at http://127.0.0.1:5173, changes show at once |
| `npm run check` | types |
| `npm test` | unit tests; `ALL=1` adds the largest example, about a minute more |
| `node tools/e2e.mjs` | scenarios in real Edge against `npm run dev`; `ONLY=plans,land` runs some of them, `--live` also asks watabou's generator |
| `npm run site`, then `node tools/site-check.mjs` | the pages for a web host |
| `node tools/gifs.mjs docs/images` | films the pictures of this page from `npm start` |
| `node tools/fps.mjs ashhill`, `node tools/restyle.mjs ashhill` | frame rate, speed of rebuilding |

- `src/core`: reading of maps, roles of buildings, terrain. `src/plan`: the generator of plans. `src/build`: models. `src/app`: scene and pages. `src/server`: MCP and the bridge to watabou's generator. `src/words`: translations.
- `openspec/specs` says what the app must do, [DECISIONS.md](DECISIONS.md) why it is made this way. Archived changes before December 28, 2026 are in Russian.

[CONTRIBUTING.md](CONTRIBUTING.md) tells how to help, also with a translation. If you like the app, you can support it on [Boosty](https://boosty.to/selfdeceited).

## Thanks and rights

The code is under the [MIT license](LICENSE), © 2026 selfdeceited.

The idea began with [watabou](https://watabou.itch.io) and their city generator. Its code (GPL-3.0) is not used here; its author lets everybody use the maps freely, also commercially. The project is not affiliated with watabou, nor with Canvas of Kings or its developer; it only opens the maps that people made there. Edoras, Illian and Baldur’s Gate are laid out anew from what the books and games tell (`tools/cities`), without maps or pictures of others; the names belong to their owners, and the project is not connected with them. Libraries, those maps, and the OpenStreetMap and elevation data stay under the terms of their authors: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
