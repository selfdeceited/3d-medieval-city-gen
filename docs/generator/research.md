# Research: how to build city plans

26.12.2026. Marks: **verified** (the source was opened or measured by us), **second-hand** (only an excerpt or a secondary source was seen), **conclusion** (our own).

From watabou's open prototype (TownGeneratorOS, GPL-3.0) only the ideas were taken, in our own words. Neither code nor tuned constants were carried over. The closed script of the current MFCG was not taken apart, only the author's descriptions and ready exports.

## 1. How watabou's city is put together

The early open prototype, verified from the [sources](https://github.com/watabou/TownGeneratorOS):

1. Points on a spiral, denser at the centre, become Voronoi cells. The cells nearest the centre become the city. The size is set by the number of cells, not by population.
2. The wall follows the outer outline of the cells, and gates stand at the corners where several cells meet.
3. Streets look for the shortest path along cell borders from the gates to the square.
4. Districts are handed out by rating the spot: merchants nearer the centre, the administration and the temple by the square, the nobility by the park, slums farthest of all.
5. A district is cut in half until the pieces are the size of a house. There is no separate plot with a yard.

Later the author changed the approach, and this matters to us:

- 0.6: lanes bend along a height field, but the map stays flat ([note](https://watabou.itch.io/medieval-fantasy-city-generator/devlog/67134/060-custom-colors-scale-bar-elevation)).
- 0.9: the cut bends and meets the edges at a right angle, so crossings look natural (second-hand).
- 0.10: streets are laid through the whole district, and the cells are barely visible (second-hand). The author moved away from cells to streets.
- Village Generator starts with roads right away, and a density map decides where the houses, fields and palisade go.

**What users miss** (verified from discussions on itch.io):

- edits are not saved, there is only a link to the original city ([discussion](https://itch.io/t/4263295/saving-modifications));
- the outline, the roads in, the river and the shore cannot be set before generation ([1](https://itch.io/t/6385446/any-way-to-implement-an-base-shape-for-the-city-and-from-where-roads-come-from), [2](https://itch.io/t/294243/feature-request-generation-constrains));
- only the district borders cannot be rerolled ([discussion](https://itch.io/t/5292573/request-option-to-reroll-district-boundaries-and-quantity)) and gates cannot be added ([discussion](https://itch.io/t/3926375/placing-gates));
- there are no river jetties, islands or deliberate peninsulas ([1](https://itch.io/t/4283142/river-docks), [2](https://itch.io/t/3848399/peninsula)), and no inner walls ([discussion](https://itch.io/t/295038/inner-city-walls)).

## 2. What eight exports of MFCG 0.12.3 showed

Measured by us (`artifacts/mfcg-stats.ts`, `mfcg-norm.ts`). The norms are in section 4.

| What | MFCG | In history | Conclusion |
|---|---|---|---|
| Area inside the walls | 15-161 ha | the formula gives 17-129 ha at 5 residents per house | plausible |
| House footprint | 230-390 m² median | timber 35-45, brick 70-200 m² | houses are noticeably bigger, especially the timber ones |
| Plot and yard | none | 7-18 m along the street, 24-140 m deep | the main flaw |
| Tower spacing | 85-168 m | 25-60 m, 80-120 on long walls | somewhat few towers |
| Gates per kilometre | 1.7-2.7 | 2-3 | plausible |
| Roads in the export | 2-7 | | 47-70% of houses are more than 50 m from them (28% in the village of Blackgrove) |

From the drawings: the outline is almost always close to a circle, the roads meet at one square, all districts are cut the same way. There is no port front by the sea, and the city shows no past.

## 3. Comparable tools and methods

| What | Idea we take | What we avoid |
|---|---|---|
| [MapGenerator](https://github.com/ProbableTrain/MapGenerator) (LGPL) | a field of street directions for regular and port districts | the look of an American grid |
| [Emilien 2012, villages on terrain](https://perso.liris.cnrs.fr/egalin/Articles/2012-villages.pdf) | interest maps (slope, water, defence) and roads that benefit from following roads already laid | 150 parameters per type, minutes of computation |
| [Galin 2010, roads](https://perso.liris.cnrs.fr/egalin/Articles/2010-roads.pdf) (from the abstract) | the least-cost path that accounts for slope and water | |
| [Vanegas 2012, plots](https://www.cs.purdue.edu/cgvlab/papers/aliaga/eg2012.pdf) | after an edit the plots are matched with the old ones and keep their properties | |
| [Lipp 2011, editing layouts](https://www.cg.tuwien.ac.at/research/publications/2011/lipp2011a/lipp2011a-draft.pdf) | layers, protected elements, predictable merging | |
| [CityEngine](https://doc.arcgis.com/en/cityengine/latest/help/help-grow-a-street.htm) | growing streets from selected ones, an obstacle map | |
| [Mythralen](https://forums.unrealengine.com/t/mythralen-ue5-procedural-rpg-world-work-in-progress/2747626) | prevent overlaps from the start instead of fixing them later; check every step | |
| Townscaper, global Voronoi smoothing | | an edit that spreads over the whole plan |

**Control by AI.** Work of recent years agrees on one thing: a language model is bad at placing coordinates and good at stating relations. In [Holodeck](https://arxiv.org/html/2312.09067v2), placement by relations scored 0.706 against 0.364 for coordinates from the model. When a model drew a road network itself, one plan took [14 attempts](https://www.cogitatiopress.com/urbanplanning/article/download/12126/5172) on average. In [CityX](https://arxiv.org/html/2407.17572v4), a detailed description of the tools together with their limits raised the share of successful runs from 36 to 94%.

**Conclusion:** the AI writes the brief (conditions, relations, what is locked, what to change), and the program builds the streets and houses and answers with a list of changes and violations.

## 4. Historical rules and numbers

**Size.** From [173 cities around 1300](https://pmc.ncbi.nlm.nih.gov/articles/PMC5051806): area (ha) ≈ 0.119 × population^0.714, together with suburbs and empty land. The spread is wide: Lübeck 200 ha, Siena 180 ha with twice the population.

| Population | Median residents per ha | Usual range |
|---|---|---|
| 3-6 thousand | 92 | 58-143 |
| 6-12 thousand | 104 | 78-147 |
| 12-25 thousand | 130 | 79-204 |
| 25-60 thousand | 165 | 120-273 |

**Streets and plots**

| What | Value | Source |
|---|---|---|
| Main street, side street, alley | 6-10, 5-6, 2-2.5 m | [bastides](https://en.wikipedia.org/wiki/Bastide) |
| Plot in a bastide | 8 × 24 m | same |
| English plot | 7.5-18 × 60-140 m | second-hand |
| Plot in Kraków | 21 × 42 m, often halved at once | [Wratislavia Antiqua IV](https://wratislavia.antiqua.uwr.edu.pl/wp-content/uploads/sites/573/2025/03/IV.-Organization-of-the-burgage-plot-space.pdf) |
| Square in a bastide | 50-72 m on a side | [bastides](https://en.wikipedia.org/wiki/Bastide) |
| Tower spacing in Kraków, Tallinn | 40-60 m, up to 50-100 m | [Kraków](https://medievalheritage.eu/en/main-page/heritage/poland/krakow-old-town-defensive-walls/), [Tallinn](https://medievalheritage.eu/en/main-page/heritage/estonia/tallinn-city-defensive-walls/) |

**Plan types** will become ready sets of rules: around a market, along a market street, regular, ring, on a ridge between rivers, port, on a hill, medina, Japanese castle town, remains of a Roman grid.

**What stands where.** Tanners downstream and at the edge. Friaries of the mendicant orders by the gates. A leper house by the road outside the gates. The gallows in plain view outside the city. The rich by the market, the poor in back lanes and suburbs. The castle on the wall or on the highest point, with its own way out.

**The trace of time.** An old nucleus with the first wall, then suburbs along the roads, then a new wall. Where the old wall stood a ring street remains, at the former gates a bend in the road and a funnel-shaped market. Old plots are split up, and there are gardens by the new wall.

**What we do not trust.** The popular shares of trades such as “one blacksmith per 1500 residents” come from the Paris tax roll of 1292, and the author of the article advises against using it for study. They will serve only as rough seasoning. No reliable norms were found for wells, mills or the share of built-up land.

**Cities to check against:** Nördlingen (rings), Lübeck (ridge and port), Siena (hill), Cologne (Roman nucleus), Norwich (loose fabric), Bruges (canals). OpenStreetMap data is under ODbL: it is fine for comparison, we do not put it in the repository.

## 5. Trial case: Dol Amroth

The books themselves were not opened, everything comes from secondary pages that refer to them. The quotations must be checked before the conditions are locked.

| Level | Conditions |
|---|---|
| **Hard** (texts) | a peninsula to the west, a city and a port, the prince's castle by the sea, a high place, the tower of Tirith Aear with a bell |
| **Soft** (reconstructions agree) | the castle and tower on the highest cliff facing the sea, the harbour on the sheltered side, sea walls, the rich up above, sailors below, a swan motif |
| **Free** | population, area, street network, gates, number of districts, side of the harbour |

- We looked at descriptions of the MERP module Havens of Gondor, LOTRO and two Minecraft Middle-earth plans. We did not see the maps themselves, and some of the information comes from search excerpts.
- They differ on: the side of the harbour, the number of districts, whether the tower stands inside the palace, where the gates are.
- A “Swan Haven” was not found in the texts: the swan is on the prince's coat of arms, and the Elven haven of Edhellond is a separate place.
- To start with, 8-15 thousand residents, which is 73-114 ha. The closest real relative: Dubrovnik plus a hill town.
- We keep the fact in words, the source and the level of confidence. We do not copy other people's pictures.
