# Plan: our own generator, MCP and assets

Basis: [the research](research.md). Each stage ends with a showing, and the next one starts after your comments.

## The main idea

Three layers, each of which can be changed on its own:

1. **Brief.** Conditions in words and numbers: place, population, age, plan type, districts, what stands where and why. Each condition has a strength (hard, soft, free) and a source. You or the AI write it.
2. **Plan.** Land, water, roads, walls, districts, streets, plots, houses. A program builds it from the brief and a seed. Each element has a permanent number and its own seed.
3. **3D.** Our current builder. It receives ready streets, entrances, heights and the purpose of houses instead of guessing them.

The order inside the plan is as in life: land and water, the reason for the city (ford, harbour, castle, market), roads to it, nucleus and wall, suburbs, new wall, districts, streets, plots, houses.

## Stages

| | What we do | What you will see | What we will ask about |
|---|---|---|---|
| 1 | **Frame.** Terrain, river, sea, roads, walls, gates, castle, market, districts | A sheet of several variants at five sites, including a headland with a cliff | Whether the silhouettes look like real cities |
| 2 | **Fabric.** Streets, blocks, plots, houses with yards. Handover to 3D | Your own city in the current scene and in “Walk” mode | Density, house size, look of the streets |
| 3 | **Life.** Purpose of districts and buildings, plan types, traces of growth, comparison with real cities | Six types of cities side by side | Which types are missing |
| 4 | **Editing.** Lock, move, reroll one district, save | Editing with the mouse on the plan and in 3D | Convenience |
| 5 | **MCP.** Brief, variants, edits, snapshots; control of the editor | A city from a description from Claude | Which commands are missing |
| 6 | **Assets through MCP.** New buildings and objects, a library, reuse | A new asset from a description in the city | Quality of the models |
| 7 | **A city from source material.** Both the layout and the visual style are taken from drafts, descriptions and pictures. Several versions, edits from comments. We check on several examples, one of them [Dol Amroth](examples/dol-amroth.md) | Versions next to the sources, then the chosen one in 3D | Everything |

Stage 1 is done: the page `/plan.html`. After comments, combinable landmarks, several growth points and a [comparison with eighteen real cities](references.md) were added to it. Dol Amroth is only an example, nothing is fitted to it. A draft can be edited one spot at a time (`src/plan/edit.ts`): MCP will later get the same actions. This is the start of stage 4, done earlier on request.

Stage 2 is done: lanes, blocks, plots, houses with yards and fences, churches, fields, a straight grid in the old centre. The city opens in 3D and in “Walk” mode. Then, on request, islands and stairs on steep lanes.

From stage 3 the character of districts is done (`src/core/wards.ts`, `src/plan/wards.ts`): it affects both the plan and the 3D. The comparison with real cities was done earlier. Plan types and traces of growth remain.

Stages 6 and 7 are done: your own models from a description (`src/core/models.ts`) and a city from several sources (`src/server/sources.ts`).

Stage 5 is done: an MCP server in `src/server/mcp.ts`, the commands are described in the [README](../../README.md). On request it was made before the rest of stage 3. The city can also be changed with words right on the page.

## Decisions common to all stages

- **One repository.** The generator is a separate module `src/plan` without a browser and without 3D: it works on the page, in tests and on the MCP server. Import from MFCG stays.
- **An edit does not spread.** The border of a district is fixed, and inside it is its own seed. A test compares everything outside before and after an edit.
- **The AI does not draw coordinates.** It changes the brief and receives changes, violations and a picture. There are no API keys in the application: your Claude works through MCP.
- **MCP lives in the application's local server.** The generator answers even without an open tab, and commands for 3D go to the open one. Access only from this computer, with Host and Origin checks: similar bridges have had vulnerabilities here ([Playwright MCP](https://advisories.gitlab.com/pkg/npm/@playwright/mcp/)). The official SDK can return pictures and do such checks.
- **An asset is a description, not a program.** A recipe made of parts (wall, roof, arch, column, dome, stairs, repeat) with parameters, limits and a preview, or a ready GLB model with its license stated. Code from the AI is not executed.
- **Only permissively licensed libraries:** clipper2-ts (BSL-1.0), delaunator (ISC), zod (MIT), MCP SDK (Apache-2.0). We do not take the straight-skeleton package: it is built from CGAL under GPL.

## Risks

- **More houses.** With real plots there will be more of them than in MFCG. Measured at stage 2: 60 thousand residents, 8936 buildings, 240 frames per second, opening takes 13 s. No simplification in the distance was needed. Cities of 100-200 thousand have not been checked in 3D.
- **Cliffs.** The current terrain smooths slopes down to the water, and the ground mesh is coarse, 3-8 m. A city on a cliff needs sheer drops, terraces and stairs. Heights in the plan will appear at stage 1, sheer drops in 3D at stage 2.
- **Sharp corners and narrow pieces** break plots. The smallest angle and size are checked at every step.
- **Plausible but dull.** Numbers do not guarantee beauty, so a showing after each stage is mandatory.
