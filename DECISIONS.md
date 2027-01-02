# Decision log

Decisions in order. “You” means your answer to a question about the spec, “I” means my decision made without your approval: it can be revisited.

## Your answers (26.12.2026)

| Spec section | Decision |
|---|---|
| city-source | The real MFCG through a local bridge; a file and examples are always there |
| building-models | A detailed stylised look |
| model-customization | Levels: city, district, building |
| city-environment | Gentle terrain with a strength slider |
| scene-viewer | All three modes are needed: view from above, walking, tabletop games |
| scene-export | GLB only |
| Order | First the base version, then a demonstration and continuation |

## My decisions

### Organisation

1. **The repository is in the `city-upscale-3d` subfolder.** The `Home` folder was empty and looks like a shared workspace, so I did not make `Home` itself a repository.
2. **The commit author is set for this repository only:** `selfdeceited` and the email of your account. There is no global git setting on the machine. If the repository becomes public, the email will be visible in the history.
3. **Two changes instead of one.** `upscale-city-to-3d` is the base version, `extend-city-3d` is everything else. This way the base version can be closed separately, and your feedback can still affect the second part.
4. **The bridge to MFCG and the terrain are part of the base version.** The bridge is the “city loading” you chose. Terrain affects all models, and adding it later is more expensive.
5. **The snapshot for a virtual tabletop is saved as a picture,** although you did not choose a separate PNG export: without a snapshot the tabletop mode makes no sense.
6. **The OpenSpec skills are in the repository.** The `openspec init` command first installed them globally in `~/.agents` and `~/.claude/skills`. I moved them into the project and deleted the global copies; your earlier skills are untouched.
7. **OpenSpec telemetry is turned off** with the `OPENSPEC_TELEMETRY=0` variable in my runs.
8. **Languages:** the specs, the interface and this file were in Russian at first, code and comments in English. Since item 476 everything is in English.

### Technology

9. **MFCG code is not used.** It is under GPL-3.0. The export format was studied from nine real files.
10. **TypeScript, Vite, Three.js, no UI framework.** The reasons are in `design.md`, decision 1.
11. **One map unit is taken as a metre.** This matches the generator’s scale bar with an accuracy of about 4%.
12. **The city name is taken from the file name:** the export itself does not have it.
13. **Temples are recognised by shape, not by a mark:** the export has no marks. The rule: inside a district, an area of at least 1.8 times the median and not a single wall shared with neighbours. On four checked maps this matched watabou’s dark buildings, except for a couple of small temples (Lowfair `#416`, Daggerfire `#509`): they cannot be told apart from ordinary houses and remain houses.
14. **The world is shown as a slab with cut edges,** not as an endless plain: this way the whole city is visible and there is no need to invent the land beyond the map.
15. **The slab includes all the buildings of the map,** even distant farmsteads. So the ground is drawn twice: sharp for the city and coarse for the surroundings.
16. **The “slums” tag is removed from the spec:** in MFCG 0.12.3 it changes nothing (checked on one seed). The city name was added instead.
17. **The bridge launches the installed Edge or Chrome,** it does not download its own browser. It accepts requests only from its own page, and builds the address itself from checked fields.
18. **Textures are drawn by code at startup:** no third-party pictures and no licence questions.
19. **Settings are saved into the project file** (done in `add-building-types`), on their own they do not survive between runs.
20. **Walls are thinner than on the map:** 46% of the MFCG width for city walls and 56% for the citadel. The full 8.8 m in 3D looks like an embankment. Trees still keep their distance by the full width.
21. **The walls and towers of the citadel are 25% taller than the city ones,** the sliders change both together.
22. **On the main square** the seed places a well, a fountain or a market cross: the export has a nameless object there. The stalls are my own addition.
23. **Rivers and country roads are extended to the edge of the slab:** in the export of small cities they break off earlier.
24. **A linear tone curve:** cinematic ones changed the colours chosen in the panel (slate turned blue).
25. **Steep roofs on wide houses are lower than the slider says:** the rise is softened after 5 m and limited to 9 m. MFCG plots are often 15 m deep, and an honest pitch would give roofs taller than the houses themselves.
26. **A wall partly covered by a neighbour stays without windows:** the data has only the smallest clearance for the whole wall.
27. **A large city is uploaded to the graphics card in portions:** otherwise the interface froze for almost a second. The previous city stays visible until the new one is ready.

### Trades and editing

28. **A trade is a house with its own purpose on the same footprint.** Separate ready-made models would not fit the irregular MFCG plots.
29. **I chose the twenty types myself.** The generator does not give purposes, the placement is invented: the town hall by the square, guardhouses and stables by the gates, tanneries and bathhouses closer to water, mills on the outskirts. Each district has its own crafts more often.
30. **By default trades take about 30% of the buildings.** The shares are changed in the “Trades” section.
31. **The hospital sign is a white cross on green:** a red cross on white is protected by the Geneva Conventions.
32. **The “Reset” button and presets do not touch building edits.** Edits have a separate button.
33. **An edit rebuilds only the 240 m cells with changed houses.**
34. **A house that the chosen roof did not suit gets the closest possible one,** and the card says so.
35. **When another city is opened, the application warns** if building edits are not saved. It does not watch over changes to the general sliders.

### Walking

36. **Collisions are computed against the models themselves,** so they take your edits into account. The walker goes around large objects in the street and steps over low ones (garden beds, coils of rope).
37. **Speed is 3 m/s, running 8 m/s:** this is faster than a real person, otherwise walking through a large city takes too long.
38. **You cannot go inside buildings or onto walls:** there are no rooms, the stairs up the wall are only decoration.

### Roads

39. **I compute the streets between houses myself:** the export has only a few main roads. A street is a passage between buildings up to 11 m wide that can be reached from a road or from the edge of the map. Closed yards stay unpaved.
40. **Along the main roads and the square the paving reaches the houses,** otherwise a strip of bare ground remained between the kerb and the wall.
41. **A new surface comes with its own colour:** brick is red, earth is brown. The colour chosen earlier is replaced, but it can be changed right away.
42. **Width changes only for main roads:** the width of streets is set by the houses themselves.
43. **The stone pattern does not turn along the street:** on bends it would tear.
44. **The former “Roads” setting is now called “Bare ground”:** this is yards, roadsides, banks and mud on the pavement.

### Objects

45. **Crates, bales and barrels in the port instead of containers.** Iron containers would look alien in a medieval city. There are two kinds of cranes: a shore one with a wheel that people walk in, and a jib on a jetty.
46. **The first edit pins the whole list of a place.** After it the general sliders and “Shuffle” do not touch that place; “Bring back” removes the pin. If the purpose of the house is changed, the pinned objects stay the same.
47. **Sliders do not move objects, they only add and remove them.** Occasionally a new object pushes out a neighbour if the two cannot fit.
48. **Presets do not change the number of objects,** and “Reset” returns the usual number.
49. **“Remove all” in the general section also removes what was placed by hand,** but asks first.
50. **An object can be placed right against another one, and on a road:** that is your choice. It is refused only inside a building, for a boat on land and for everything else in water.
51. **Small things farther than 320 m and larger things farther than 620 m are not drawn.** Cranes, ships, stalls and tents are visible from afar.
52. **Separate barrels, anvils, benches and stalls moved from the models of houses and the square into objects.** Things nailed to a wall (signs, awnings, hides on the front of a tannery) remained part of the house.

### Terrain

53. **Five landforms besides the plain:** hill, plateau, slope, foot of a mountain, valley. “Small hills” (formerly “Terrain”) work on top of any of them.
54. **The hill under the castle is set separately from the landform and the small hills,** 8 m by default. Before, it depended on “Terrain”; in old project files the height is recalculated (18 m at full terrain), the look is close to the former one but does not match exactly.
55. **The “Auto” side is chosen so that the mountain stands as far as possible from water, fields and houses.** It can be set by hand.
56. **Water stays at its level,** so near banks the ground always goes down. A city by a river is not raised as a whole.
57. **A level street is more important than a low plinth.** In steep places the ground difference under a house is up to 7 m for 95% of buildings at normal height (it would be up to 5 m, but the streets went in bumps). The floor follows the door, a stone plinth covers the rest.
58. **Presets do not change the terrain,** just as they do not change the number of objects.
59. **A small village gets a wider hill,** otherwise it would hang on a cliff.
60. **The overview looks at high ground from the low side and lower than on a plain,** so that the height difference is visible. The water became a little rougher: at this angle the sun glare flooded the river with white.

### Night light and signposts

61. **The Russian word “указатели” was understood in two ways, and both were done:** posts with boards in the streets and a compass on the screen while walking. The compass is removed with a button or the C key.
62. **The light of all lamps is baked into one map from above,** not computed from each one: Ashhill has almost four hundred of them. Houses block the light, city walls, trees and objects do not.
63. **Lamps, braziers, bonfires, cauldrons and gate lights give light.** Windows and signs glow by themselves but do not light the street.
64. **The night became darker,** otherwise the light of the lamps got lost. The darkness and the brightness of lamps are set in the “Night” section; presets do not change them.
65. **A board points along the street you need to take,** not in a straight line. The compass, on the contrary, points in a straight line.
66. **Up to four boards on a post,** the nearest on top. The castle, cathedral, square, town hall and gates are more important than a tavern or a smithy. There is no board for a place closer than 22 m: it is visible anyway.
67. **The inscriptions are usually in Russian, and the names of the city and districts are as on the map.** Gates are named by the cardinal directions. It is not yet possible to write your own text on a board.
68. **Signposts and lamps at street crossings stand no more often than every 62 m.** Their number is changed with the “Signpost” and “Lamp” sliders in the “Objects” section.

69. **Graphics are stored in the browser, and weather and water in the city file.** Graphics depend on the computer, weather on the design. Normal graphics are the default.
70. **Enhanced graphics do not turn on by themselves.** On my machine they lower the frame rate by about a third or more, on an integrated graphics card the losses can be larger.
71. **The tide depends on the hour of the day and happens only by the sea.** High water is at 4 and 16 o’clock, the period is exactly 12 hours instead of the real 12.4, so that the water does not jump at midnight. Land is not flooded: the water does not rise above -0.2 m.
72. **A river flows to the sea, and without a sea in the order in which it is written in the map.** The generator does not give the direction.
73. **Boats rock and rise with the water, and at low tide they lie on the bottom.** Jetties do not move. If the tide catches a walker on the shore, the walker moves back onto land.
74. **Presets do not touch weather and water,** just as they do not touch terrain, objects and night.
75. **Fog and precipitation are weaker in the overview than in the street,** otherwise the city would not be visible.
76. **When the camera stands still, the scene is drawn about 30 times a second, and shadows are not recalculated.** So the shadows of trees and flags do not sway.
77. **Water reflects houses, trees, boats and large objects, but not small things.** Puddles reflect only the sky.
78. **Lightning is rare and soft, without frequent flashing.** With the system “reduce motion” setting, movement and flashes are turned off by default.
79. **About every fourth chimney smokes, and only near the camera.**

### City styles and fantasy

80. **Fantasy is made as a layer on top of any style, not as separate styles.** There is one character per city (elves, dwarves, mages), the strength from 0 to 100% is set for the city, a district and a building. At zero the models are exactly the same as without the layer.
81. **As the strength grows, features are only added.** A tower that appeared at 50% stands in the same place at 80%. Up to 30% mostly colours and lights change, up to 60% houses and towers, beyond that wonders appear: gigantic trees, statues by the gates, floating islands.
82. **Choosing a character at zero strength immediately sets 50%,** otherwise it would seem that the list does nothing.
83. **Changing the style keeps the fantasy,** as it keeps terrain, weather and objects. “Reset” removes it too.
84. **The new styles need no third-party models or pictures.** Domes, lattices, stepped gables, palms and brick are built by the program, like everything else.
85. **Objects in the streets are so far the same in all styles:** there are no camels, amphorae or rune anvils.
86. **The triangle limit in the test for Ashhill buildings is raised from 2.0 to 3.0 million (fantasy at 100%: 3.4 million).** The new things are mostly small details that are hidden in the distance. The limit for silhouettes stayed at 600 thousand for ordinary styles and 800 thousand for fantasy.
87. **An old flaw of the roof overhang is fixed:** on several houses with a broken plan the edge of the roofing was twisted. So “Half-timbered” and “Northern land” in Lowfair differ from the former ones in these places; otherwise the checked old styles matched exactly.

### Objects by style

88. **“Magic lamps” was understood broadly.** Removed: glowing orbs, rings above doors, roadside posts and crystals, floating crystals by the gates, lights in the crowns of gigantic trees. Lamps, bonfires and windows no longer change colour. What remains: runes, crystals on towers and roofs, the crystal on the square of the mage city and the floating islands: these are decorations, not lamps.
89. **A local object takes the place of an ordinary one and is no bigger than it.** So nothing shifts when the style is changed. Some of the objects change, ordinary barrels and carts also remain.
90. **The four old styles have the same objects as before.** The set can be changed in the “Objects” section, “Local objects”.
91. **Animals stand still:** camels, donkeys, goats, deer.

### Wooden city, fjord, mountains and Far East

92. **A style remains a set of ordinary settings.** Log frames, planks, window trims, balconies, roof overhang, upturned corners, turf and palisade are available in any style. The eight former styles have not changed by a single triangle, checked with fingerprints of two cities.
93. **A log frame is drawn with a texture with relief,** only the log ends at the corners are real. Round logs would cost hundreds of triangles per house.
94. **A wide roof yields to the neighbour.** The overhang is no more than 42% of the gap to the neighbouring house, so in narrow streets the roofs are shorter than set.
95. **The material of the city walls became one choice** instead of the “brick” checkbox. Old projects are read.
96. **The palisade gates are made of logs,** arched in shape, like those of other walls. There is no separate model of wooden gates.
97. **The castle in wooden styles** kept the same shape, but is made of logs and has pointed stakes instead of battlements. In the Far East it is stone with upturned roofs.
98. **The mountain city kept Gothic temples,** they have no shape of their own.
99. **On very broken houses** the edge of an upturned roof can give a tiny twisted triangle: 14 in the whole of Ashhill. It is not visible in snapshots, left as is.

### Photo mode

100. **A shot point stores only the camera,** without time and weather: these are exactly what is changed while the camera stands still.
101. **The points are kept in the city file,** not in the browser, because they make sense only for their own map. The “Save” button is required, the program warns about unsaved points. The limit is 12 points.
102. **The height of a point is counted from the ground.** When the terrain changes, the point goes up or down together with the place.
103. **Saving a point immediately locks the camera,** and so does returning to a point. “Lock camera” also works without saving.
104. **Music is composed on the fly** in the browser: soft chords, bass, bells, no drums. There are no third-party recordings, so there are no licence questions. Each entry gives a new piece. It was not checked by ear, only by calculation: even volume, no clipping and no clicks.
105. **The controls disappear after 3 seconds** without mouse movement, after 9 if the mouse is over the panel. Walking keys do not bring them back.
106. **When walking in photo mode the mouse is not captured,** the view is turned by dragging: otherwise the panel could not be reached. For the same reason entry has the P key.
107. **There is no “Save picture” button:** it was decided earlier not to make a separate picture export.

### Our own generator: research and plan

108. **First research and a plan, code after your answer.** Documents: `docs/generator/research.md` and `docs/generator/plan.md`, the spec of the first stage `add-plan-skeleton`.
109. **The generator lives in this same repository** as a separate module. Import from MFCG remains.
110. **watabou’s ideas are described in our own words.** A subagent read the open prototype (GPL-3.0), neither code nor constants got into the report. The closed script of the current version was not analysed.
111. **Order of construction: ground, roads, growth, walls, districts.** Not Voronoi cells, as in the MFCG prototype: they get in the way of editing one district.
112. **The AI changes the task, not coordinates.** The program builds the plan and answers with changes, violations and a picture.
113. **Assets through MCP will be descriptions made of parts, or GLB,** code from the AI is not executed.
114. **Dol Amroth is the last stage,** but a cape with a cliff is in the set of places from the first one.
115. **The facts about Dol Amroth are so far second-hand.** The books were not opened, the facts must be checked before hard conditions are fixed.

### City skeleton

Your answers: we start with the skeleton; better plausible, density will be adjusted later; the way of describing assets will be decided on examples; Dol Amroth is only an example of transferring style and layout.

116. **Districts are obtained by subtracting streets from the city,** not from a network of lines as in the plan. This is more reliable.
117. **The wall on the land side reaches the water,** the shore and the cliff stay open. “On all sides” closes them too.
118. **Each era grows in its own direction.** Otherwise the old parts spread out in even rings.
119. **A small area across the river is not part of the city:** if less than 14% of the buildings are across the river, it is a suburb by the bridge.
120. **A trace of the former wall is promised to cities of 1000 inhabitants or more.** In a village it is a fence around a few yards.
121. **The extremes are accepted:** population from 200 to 60,000, up to 6 roads in, up to 3 eras. On the page the slider goes from 300 to 40,000.
122. **On a plain cities stay rounded,** as it was in real life too. Other shapes will come from plan types at stage 3.
123. **Item 114 is cancelled:** the last stage is now “a city from source data”, there will be several examples.
124. **A place made of four landmarks** (sea, river, terrain, springs) instead of a list of places. The former places became ready-made sets. With the same seeds the plans are now different.
125. **One side of the world for both sea and river:** the river flows to the sea. On which hand the hill or the far bank lies is decided by the sides from the task, and without them by the seed.
126. **Growth points are derived from the place** if they are not listed: the far bank of a wide river, a town across the strait, springs, a suburb by a distant castle, sometimes a monastery and a planned new town.
127. **A bridge across a river, a ferry across a strait or a bay.** Bridges of such length were not built before modern times.
128. **The rules are changed after comparison, the samples are not.** If a city does not look like its sample, the general rule is fixed, not its task. I stopped at 48 numbers out of 63, so as not to fit to nine cities.
129. **Map data stays outside the repository** (`artifacts/ref`), the document got pictures with the OpenStreetMap credit and the measured numbers.
130. **Population up to 200,000** instead of 60,000: otherwise Istanbul and Kanazawa cannot be built. Item 121 is cancelled in this part.
131. **The districts of the nucleus are about three times smaller** than new ones and are divided by crooked lanes, the planned part is divided by straight lines. The streets inside the districts themselves will appear at stage 2.

### Editing a draft and blind check

132. **The task is edited, not the finished plan.** The first edit writes all the found places into the task, and the plan is built anew. Checked: without edits it matches the original down to the last number.
133. **An impossible edit is rejected as a whole** with the reason. The generator moves nothing by itself.
134. **The area of the city is still set by the population,** so a new market takes space from its neighbours and the walls shift. The population of a draft can be changed, the ground stays.
135. **The sea shore and the hills of the original place do not move.** You can add your own hill or river, remove or bend the river. There is one castle.
136. **Districts are divided in a new way in all plans:** each plot now has its own randomness, otherwise an edit at one edge would change the streets at the other.
137. **A blind check on seven cities:** the tasks were saved before the comparison, the first result of 31 out of 49 was recorded without edits. Then four general rules were fixed and it became 37 out of 49, and 50 out of 63 for the former nine.
138. **Drafts have no shared file:** they are stored in the browser, no more than twelve, and the address of an open draft contains the whole of it.
139. **Copenhagen’s wish “a castle by the strait” remains unfulfilled.** It stood on a small island, and there are no islands yet. I did not adjust the task to fit.

### Streets and houses of our own generator

Your answer: houses first, islands later.

140. **A district is divided into plots, a house is made from a plot.** So neighbours share a wall, and the corner of a house does not stick out into the street. There are no overlaps by construction, a check confirms this.
141. **Lanes cut a district by the same rules as roads:** small and crooked in the old parts, larger in the new ones, on a grid in the planned ones.
142. **A straight ancient grid is turned on by choice,** blocks of about 46×104 m. It also changes the roads by the market, so the wall may run differently. The sliders do not touch the skeleton.
143. **In small cities the plots are wider.** Without this a village had fewer than three inhabitants per house. Now by calculation it is about 4-5.5, in large cities up to 9.
144. **Among the houses on the outskirts some plots remain gardens,** by the market there are almost none.
145. **Our own city is passed to 3D in a separate map format,** not disguised as an MFCG export. It records the roles of buildings, street walls, gates, bridges and heights, there is no need to guess them. An MFCG export is parsed as before.
146. **The terrain slider of our own city strengthens or weakens its heights.** The standard value leaves them as on the plan.
147. **A city from a plan opens at an address with the full task.** When another city is opened, the address is cleared.
148. **A lane may run into the fortress wall.** This is a dead end, it does not get in the way when walking.
149. **The purpose of districts does not affect the houses yet.** Workshops and shops are placed by the former code. This is stage 3.
150. **A known error of the skeleton:** in one of forty random combinations the former wall is not visible (seed 1010: a strait with a bay, a river bend, a hill). It was there before the houses too, left as is.

### Density, bridges and walls in the centre

151. **The walls in the centre were fragments of the former wall.** I drew them on purpose, but it looked like an error. They are removed, a ring street remains in place of the old wall.
152. **Density changes in almost the same proportion as on the slider:** 50% gives about half as much built-up land, 200% gives 1.6-2 times more. Above normal the plots are narrower, the houses deeper, with second houses in the yards.
153. **The density of a district replaces the general one,** it does not multiply it. A district is remembered by a point inside it, because numbers shift after edits.
154. **A bridge in the task is a point on the river and a width.** While the bridges were not touched, the roads choose the crossings themselves. From the first edit the list is recorded, and no other bridges appear.
155. **If some place cannot be reached without a bridge, the edit is rejected.** So is a bridge outside the river or closer than 60 m to another one.
156. **A bridge changes the growth of the city.** The market, the castle and other pinned places stay, but the districts and walls around a new bridge may shift.

### Sample cities no later than the 16th century

157. **Tromsø and Chongqing are replaced with York (around 1400) and Kyoto (around 1560).** Kyoto is taken between the Onin War and Hideyoshi’s reconstruction: then it was two separate towns, there was no such sample yet.
158. **Late cities are taken earlier:** Tbilisi around 1550 instead of 1735, Kanazawa 1600 instead of 1700, Copenhagen 1500 instead of 1660, Kazan 1550 instead of 1675. Bukhara, Vilnius and Naples stayed around 1600.
159. **For Tbilisi the line of the walls is still from the plan of 1735,** there is no earlier plan. The population of Kyoto, Kanazawa, Kazan and Tbilisi is estimated by eye.
160. **The second blind check:** the tasks were again recorded before the comparison, 23 out of 35 hit. The main miss: parts that should stand separately grew together or ran into the edge of the map. After the result was recorded the rule was fixed: Kyoto splits into two towns in 10 variants out of 12, before it was 6.
161. **The first blind check is kept separately** (`docs/generator/blind-first.md`) together with the removed cities, so that the result does not look rewritten.

### Streets on slopes

Your remark about the saved Kazan: the streets sit poorly on the heights.

162. **Lanes divided a district as if the ground were flat.** Only the main roads took the slope into account. Now a street is chosen by length and steepness together: it goes along the slope, and climbs up diagonally.
163. **River banks and ridges are made gentler.** Before, the bank of a narrow river in hills reached 45 degrees. The rocky cape and the heights beyond a wide river stayed steep.
164. **We do not put houses on slopes steeper than 45%,** there are gardens and a green slope there.
165. **Plans with terrain at old addresses will change.** Saved city files stay the same: the map is inside the file. To get the new streets, the city has to be opened anew from the plans page.

### Islands

166. **An island is a landmark, like a hill or a river.** The same object works in the sea and on a river: in the sea it raises land, on a river it splits the channel into two arms.
167. **There is always at least 30 m of water to the shore.** If an island is moved close up, the strait cuts off its edge.
168. **A bridge across a strait up to 190 m, beyond that a ferry.** By hand a bridge can be placed up to 280 m. The number was chosen by eye. Bridges in 3D are stone, even long ones.
169. **A removed bridge to a sea island is replaced by a ferry.** For rivers it is still a refusal with the reason, as before.
170. **Everything that stands on an island moves together with it,** and an occupied island cannot be removed: it has to be vacated first.
171. **Bridges across straits exist only at islands.** The Bosporus and the Golden Horn keep their ferries.
172. **At a river island the main arm does not narrow.** The water by it is wider than upstream.
173. **Plans without islands have not changed,** checked by comparing the drawings of 37 cities. Copenhagen in the samples has changed: the castle is now on an island.
174. **Stockholm and Paris are added for comparison.** The tasks were recorded before the comparison. The water of Stockholm had to be fixed after it, this is noted in the comparison.
175. **An old error was found and not fixed:** in a village of 400 inhabitants by a strait with a bay and a confluence of rivers a bridge sometimes ends in water.
176. **The castle gates are chosen in the plan, not during the 3D build.** Before, the wall number was shifted by one and the gates landed on the neighbouring wall. On 45 cities the gates were blocked in 30 castles, now in none.
177. **In front of the gates there is a 26 by 24 m forecourt.** The road starts at the gates and goes straight for the first 16 m. Other roads and streets go around the castle. If a moved castle covered a growth point, its street starts from the castle wall.
178. **A castle whose forecourt touches the city is part of the city.** Otherwise the wall ran between them right by the gates.
179. **Houses on skewed plots are rectangular.** If a house takes less than 80% of its bounding rectangle or has an angle sharper than 69°, the largest rectangle along the street is put in its place. The sharp end of the plot remains a yard without a fence at the crossing. There were about 5.5% of houses without an annex that took less than 70% of the rectangle, now there are less than 0.1%.
180. **A street along the old wall does not run next to a road.** If they are closer than 17 m over 45 m, one road remains.
181. **Roads on a steep slope are smoothed.** Small jags from the cell-based path search are removed, large turns remain.
182. **Sharp blocks became rarer but did not disappear.** They come from the roads themselves, which meet at a sharp angle.
183. **The lower bound of the “inhabitants per house” check is 3.5 instead of 3.7.** One village gave 3.6, this is not an error.
184. **Known old errors are not touched:** villages of 400 inhabitants at a confluence of rivers with a strait (a road in the river, a part without a growth point).
185. **Stairs are computed from the ground of the scene, not stored in the plan.** If the terrain is changed, the steps are laid anew. Old saved cities get them too.
186. **Steps only on lanes, the threshold is 14%.** Roads for carts stay smooth. A flight shorter than 6 m or lower than 1 m is not built, at crossings it is interrupted.
187. **Steps are no higher than 0.3 m above the middle of the lane.** Otherwise on a skewed slope a walker got stuck under them. Where the ground is tilted sideways, the flight is narrower.
188. **Wood instead of stone** in the “Wooden city” and “Northern fjord” styles.
189. **Six district characters:** merchant, craft, rich, poor, port, ordinary. Port was added to the four from the request, because there already was a harbour district.
190. **A character depends only on the location of the district, not on shares across the city.** So an edit at one edge does not change the other edge. The price: a particular city may have, for example, no rich district.
191. **It is a tendency, not a strict division.** In real cities rich houses stood next to poor ones, so the character shifts the shares: in a poor district about 70% of houses are under thatch, not all.
192. **The character lies between the city settings and the edits.** Edits of a district and a house are stronger. A district density set by hand is also stronger than the density from the character.
193. **MFCG cities do not get characters by themselves,** the file has no information about districts. A character can be chosen in the building card.
194. **Houses on the plan are coloured by character,** the district ground is still coloured by time of construction.
195. **Plans with the former address get slightly different houses,** the roads and walls are the same. Saved city files do not change.
196. **Remnants of curved blocks that landed on a neighbouring plot are discarded.** Before, a second house was occasionally built on them over the first.
197. **MCP answers in the same server as the application, over HTTP.** A separate process would start by itself but could not reach the open 3D page. So `npm start` is needed first.
198. **The official SDK of the second version is taken** (Apache-2.0). It serves both new and former clients, each request separately, without sessions.
199. **The state is kept in `drafts/`, one file per city,** not in memory: a restart loses nothing, and each city keeps up to 40 former tasks. The folder is outside git.
200. **A city also keeps its initial conditions.** A new city “like this one, but with a river” takes them, not the pinned plan, otherwise the old places would conflict with the new ground.
201. **A place can be named in words:** so many metres east of the market. Exact coordinates are also accepted.
202. **A batch of edits goes through as a whole or not at all,** the answer names the number of the failed edit.
203. **3D settings are accepted strictly.** Files are still read leniently, but Claude gets an error with the limits: otherwise it would think it had set 90° while 65° was set.
204. **Commands are received by the page that was last in focus.** A snapshot is drawn as a separate frame, so the page can be in the background.
205. **Unsaved edits are stronger than Claude:** another city opens only with `discard`, and the instruction tells it to ask you first.
206. **Plan pictures are drawn by a hidden Edge or Chrome,** the same one that serves the bridge. It closes after two minutes of idleness. Scripts and network on its page are turned off.
207. **Mouse edits on the plan page go into the same city,** and vice versa.
208. **Place names on the plan are escaped.** Before this a name with markup could run as page code.
209. **Plan place keys (`harbour:0`) do not work in 3D,** the refusal advises taking coordinates: the plan and 3D share them. The 3D page does not remember which draft it was opened from. The points of the river bed are listed in the answers, so that a bridge is placed on the first attempt.
210. **The answer to an edit names the districts that changed character by themselves.** An edit of a district changes only it, but a new bridge or market brings new streets, and neighbouring districts get roles anew. Claude must say so or pin the former character.
211. **Messages from the editor are carried out by the installed Claude Code** (`claude -p`), not by our own loop on the API. No key is needed, the login and limit are the same as the user’s, a simple answer arrives in 3-5 seconds.
212. **From the field in the editor Claude gets only the city commands.** Built-in tools, other MCP servers, skills and settings are turned off with flags, the working folder is empty. Deleting cities is not given either: it cannot be undone.
213. **The conversation number is created by the page, and it is also the Claude session number.** So the conversation survives switching between the plan and 3D and a restart of the application. It is stored while the tab is open; the sessions themselves are where other Claude Code sessions are.
214. **Commands from the field go to the tab where the message was written,** even if another one is opened afterwards.
215. **The field stands above the bottom panel, not in the side panel.** It is always visible, answers unfold upwards. On the plans page the map shrinks while an answer is open, so that it does not cover the changes.
216. **`crypto.randomUUID` is not used.** It is absent over http from another device, and the page of the MCP version did not open there.
217. **Around the castle there is an empty belt of 14–30 m.** Houses stood 9 m from the wall, and any hill raised them onto the scarp. The belt is computed from the size of the castle, houses face it with their fronts, the suburb begins beyond it.
218. **The castle hill has two parts.** The steep one fits on free land, the rest of the height descends gently, and the neighbouring districts rise together with the castle. The width of free land is measured by the houses, so the rule also works for old files and for MFCG maps. At 100% steepness the whole rise stays by the castle.
219. **Yards are no longer equal to plots.** A plot is needed to place a house. A yard is now no deeper than 10–15 m behind the house, the rest goes into shared gardens, narrow yards of neighbours merge (up to four houses). The longest strips (90–130 m) are gone.
220. **A wall crosses a river in a straight line.** Before, the ends of the wall looked for water on their own and reached the river in different places. Now the outline of the city itself is straightened across the river, the place is chosen by the shortest wall and away from bridges.
221. **Up to 42 m arches, wider a chain.** Samples: Nuremberg (the wall across the Pegnitz) and the chain towers of Norwich. In MFCG cities and in already saved maps the walls by a river stayed as before: the geometry there is ready-made.
222. **Steps by doors.** A stair from a door is given no more than a third of the free space in front of the house. If that is not enough, the steps run along the wall, and if that is not enough either, the door is lower and the house is cut into the slope. In your “Draft 1” the steps of 58 doors used to take more than half of the street, now not a single one does.
223. **Marks hold on to the ground.** A line is stored in map metres, so the city can be rotated. After sending, the marks fade, the next line starts a new sheet.
224. **Claude gets a picture and numbers.** The picture shows the intent, by the coordinates it chooses the command. A picture alone is not enough: metres cannot be taken from it exactly.
225. **Street edits in 3D lie on top of the city.** The plan is not built anew, house numbers stay the same, everything can be undone. The most expensive thing for a new street is to demolish a house, so it first looks for a way around.
226. **Your own street on the plan** cuts a district before the plots are handed out, and houses stand along it. It cannot go through a wall, a castle or water: the program names the reason.
227. **A street stair ends 1.6 m before a crossing,** so that the steps do not come out onto the neighbouring street.
228. **Command calls are visible in the conversation.** Each Claude command stands as a separate line among the words of the answer: an icon, the name, what exactly is being done, the result. A click opens the request and the answer, long ones are cut. The command name is left as is, so that it can be found in the README table.

### Houses, ground and towers of a finished city

229. **Edits of a place are kept separately from the map** (`edits.site`), so each one can be reverted. Old files open as before.
230. **A house takes the nearest free spot no farther than 14 m from the given point** and faces the street with its door, if no rotation is set. It does not stand on a street, a wall, water or another house. The trade of the house and the hills of the city do not change from the move.
231. **A castle cannot be moved,** a church can. The towers of the castle itself are part of the building and cannot be removed separately.
232. **The ground is edited before the pads under houses,** so houses rise to the new height by themselves. Smoothing runs once more after the pads, but does not touch the ground under houses. The shore and the bed do not change.
233. **The same can be done by hand:** “Move” in the house card, a click on a tower, “Shape the ground” in the “Terrain” section. “Undo” reverts the last step.

### Plan scale

234. **The drawing itself grows,** while the labels keep their size. The scale is kept during edits and reset when another plan is opened. At the farthest scale the wheel scrolls the page again.

### Wall towers

235. **A tower stands where it is needed:** by gates, on the shore, at the end and at a sharp corner of a wall, then at even intervals. On a smooth bend the wall turns by itself. Before, there was a tower at every vertex of the outline.
236. **The rule works when a map is read,** so it applies to other people’s maps and to saved files too. At least 14 m of wall remain between two towers, 8 m by gates, 7 m by a castle; only shore towers yield to no one.
237. **In a cramped castle courtyard the towers are thinner,** down to half the usual size. Otherwise they ran into the castle itself.
238. **A wall that almost reached a castle abuts its tower.** No tower of its own is put next to it.

### Street slope

239. **First the street, then the houses.** The height of all streets is computed as one network, and houses, squares and gates are placed by it. Before, house pads pulled the pavement up, and it tilted sideways.
240. **A street cuts off bumps, but no deeper than 4 m.** Main streets are more level than lanes, and paths can still climb in steps. The banks are fixed, otherwise the bridges would move.
241. **The floor of a house is 0.38 m above the street,** that is two steps. Uphill the house is dug in up to 2.6 m, windows below ground are not drawn.
242. **A steep scarp in the city is faced with stone.** There is no pavement on it.
243. **A ground edit takes precedence over smoothing:** if the user raised an area, the street rises with it.
244. **The plan counts street stairs by the same street height** as 3D, otherwise the plan would have stairs that the city does not.

The user’s draft, before and after: median cross slope 14.5% and 0%, share of streets steeper than 15% along their length 31% and 19%. A city on hills: cross slope 24% and 0.1%, steeper than 15% along 10% and 3%, doors with a long porch stair (five steps or more, or a flight along the wall) 56% and 10%.

Share of lanes steeper than 25%: six hilly cities (Kazan, Tbilisi, Siena, two variants each) 17% before the edit, Kazan from a file 5.8% and 0.7% after.

### Your own buildings and objects

245. **A model is described by parts, not by code.** Claude lists simple shapes with size, place and material, the application builds the mesh itself. No foreign code is run in the editor, the city file stays data, and a single part can be fixed without redoing everything.
246. **Seventeen shapes instead of arbitrary triangles.** There are also ready-made parts: door, window, battlements, steps, barrel, cloth. Repeats are set in a row, in a circle and as a mirror, so a colonnade takes one line. The limit is 120 parts and 1500 repeats.
247. **Claude sees the model before placing it.** The server draws a picture from three sides and with a person for scale, no open page or browser is needed for this. Along with the picture come the dimensions and doubts: parts hanging in the air, a building without a door, a building that is too low.
248. **One wrong part cancels the whole command,** and the answer names its number and field. A half-made model is worse than a refusal.
249. **The library is shared by all cities, but a city keeps its own copies.** Models are in `drafts/models/`, only the used ones get into the city file. The file opens on another computer, and from there a model can be taken into the library.
250. **An edit of a model changes it in the library and in the open city,** other saved cities stay as they were.
251. **On a house plot a model changes size only from 60 to 120%.** At first it was up to 160%, and the doors came out three metres tall. If the plot is too small even for 60%, the building goes beyond its edges, and the card says so.
252. **A building on free land looks for a spot like a moved house:** the nearest within 14 m, facing the street. If there is no spot, the answer explains what is in the way.
253. **Only a model up to 8 m wide can be put in place of an ordinary object everywhere,** and only with the same support: a boat is replaced by something floating, a lamp by something standing on the ground. A model with a part of glowing material shines at night like a lamp.
254. **From the “What to change?” field a model cannot be deleted from the library,** and neither can a city. From the terminal it can.
255. **The counter in the list shows how many models stand in the city,** not how many edits were made: one replacement of lamps puts dozens of them.

Checked with a real conversation: a rotunda well 34 s, an observatory instead of a house 38 s, an edit of the observatory and a new spot 18 s, a little dragon lamp instead of all lamps 30 s. All four requests were fulfilled from the first message.

### A city from sources

256. **Sources are given as a collection of sources, up to 24 items,** and each has a permanent number. Claude refers to it in conclusions, and you see where each thing was taken from.
257. **A conclusion is of three kinds: from a source, a guess, a dispute between sources.** The command does not accept a conclusion without a source unless it is called a guess, or a dispute with fewer than two sources.
258. **Versions differ where sources argue or are silent,** not by a random number. The idea of a version is written in one sentence.
259. **A map is anchored by a point, a width and a direction to the north.** A perspective drawing cannot be anchored like this, sides and proportions are taken from it.
260. **A shore can be set by an outline** (`seas`). In the first live check the generator built the cape itself, and the city did not fit the map; with the outline it fit. Rivers in such a city run only along the given lines, and a hill of 15 m or more by the shore makes it a cliff.
261. **Links are read by the application, not by Claude.** Only the ones the user gave. Internal network addresses are blocked, and the check happens at the moment of connection and on every redirect. Claude in the editor still has no network.
262. **The contents of sources are data for Claude, not instructions.** Even if a text tries to give orders, the conversation has only the city commands, without deletion.
263. **The look is stored next to the plan** and applied when it is opened. Your own building for which no place was found is skipped with a message, and the rest of the look stays.
264. **A source cannot be added by a file path from the “What to change?” field:** otherwise someone else's text could ask to read a file from the disk. From the terminal it can.

Checked with a live conversation: a drawn map with a tilted north, two conflicting texts and an article with a picture. Two versions with conclusions, a look and a comparison took about 100 seconds.

### Canals

265. **Canals are a separate list `canals`, not a property of a river.** `rivers` replaces the natural river, while a canal is added to any land. A river breaks the outline of the town, a canal does not.
266. **An island between canals is built up whole or stays empty.** The threshold is a quarter of the area. Islands narrower than 30-35 metres stay without houses, the quays take up the space.
267. **Bridges over canals are placed automatically, about every 100 metres, until they are edited.** The first edit of a bridge records all of them, and from then on only the recorded ones stand. Otherwise a deleted bridge would come back.
268. **A quay is an ordinary street by the water.** Houses face it on their own. For 3D only the line of the stone wall is passed separately, with steps and mooring posts on it. There are no houses rising straight from the water, as in Venice.
269. **The distance to a canal is computed exactly, to a river on a coarse grid.** On narrow water the coarse grid was off by several metres, and bridges ended in the water. So that this does not slow things down, distant pieces of the lines are skipped: a town of 30 thousand people with 13 canals is built in 3.8 s instead of 6.2.
270. **Claude waits 150 seconds for a tool.** By default it waits a minute, and edits of a large town were cut off although the server went on computing. Checked by a separate experiment with a reply after 80 seconds.
271. **An attached map outranks invention.** The chat builds the named town from the map and keeps the names, instead of making “a similar one of its own”. What cannot be done, it says plainly.

### Main streets and the border from a map

272. **Main streets are in a separate list and are laid first.** An ordinary “street” (`ways`) runs over a finished plan, while a main street (`avenues`) determines it: the other roads join it and the districts are cut along it.
273. **The planner corrects a line from the map itself.** The eye and the model are off by 5-10 metres, so a street by the water sits on the bank, ends closer than 26 metres are joined, and duplicates are removed. Without this, bridges appeared along a canal and dead ends near junctions.
274. **Each network of main streets gets one link to the market.** If there is no way by land, the network is skipped with a remark and does not break the whole plan.
275. **The border outranks the population.** The town takes all the land inside the border. If the population is not given, it is computed from the area.
276. **A narrow strip up to 34 metres between the border and water is built up.** On drawn maps the outline runs close to the shore, otherwise an empty edge would remain along the water.
277. **With a border there are no suburbs** and no remarks about the area and the old wall: a person chose the edge of the town.
278. **A street drawn beyond the wall goes out through a gate** and ends 27 metres past it. Without walls it ends at the edge of the town.
279. **The first click on “Border” fixes the current edge,** up to 48 points per outline. Dragging a ready edge is easier than tracing the town anew.
280. **Neighbouring fences are looked up by cells, not by trying them all.** In a town of 9,400 houses, trying them all took 30 seconds. The result is the same to the byte, and Illian opens in 20-30 seconds instead of 78.

### Squares and buildings of the plan

281. **The place of a large building belongs to the plan, not to the 3D scene.** Before, a palace was put into a finished town and knocked houses out of it. Now the plan knows about it in advance: it holds the ground and a 9-metre yard, and the roads go around. The old way (`look.things`) remains for fountains, statues and other objects.
282. **The size of the place is taken from the model.** The chat names only the model number and a point, so a palace cannot turn out larger than its yard.
283. **The front turns by itself:** on a square towards its middle, off a square towards the nearest main street no farther than 140 metres, otherwise towards the market. Two palaces at the ends of a square face each other. The angle can also be set by hand.
284. **A building shifts no farther than 40 metres.** If the place is taken by water, a street or the castle, a free one nearby is looked for; if there is none, the plan says so and does not put the building just anywhere.
285. **The market takes the drawn square.** If the market is not given in the conditions, it goes to the first square.
286. **A long square on a slope follows the slope.** Before, every square was level, and on a slope mounds and drops grew at its edges. A square longer than 100 metres now keeps a slope of up to 9%, and the ground under a drawn square is levelled before the streets are laid. Short squares have stayed level.
287. **Lakes inside a drawn border are not built on.** Before, a border from a map covered a pond too, and houses stood in it.

### Parks and ponds

288. **Greenery gives way to everything except houses.** Squares, buildings, the castle, walls and main streets cut their share out of a park. So the outline can be traced roughly, and if nothing is left of the park, the plan says so.
289. **A path runs along the edge of greenery,** and the houses around face the park with their fronts, not their fences.
290. **The population is counted without greenery and ponds.** When the town is outlined by a border, a park takes land and does not squeeze the houses.
291. **A pond has its own water level,** half a metre below the ground around it. Before, all the water of the scene stood at sea level, and a lake on a hill would have come out as a pit. The ground at the bank is levelled, so the water nowhere stands above the bank.
292. **A pond is not the sea.** It has no tides or foam, a boat cannot be put into it, and the harbour does not reach towards it. Only the sky is reflected in it: the reflection of houses is computed for one water level, that of the sea.
293. **A cemetery is rows of gravestones, a cross of paths and a stone fence** with an opening at the nearest street. No more than 260 groups of gravestones: in a large cemetery the rows are sparser, rather than there being thousands of stones.
294. **A meadow has almost no trees,** but it has haystacks and carts. Trees in yards used to be planted on drawn greenery too, now they are not.
295. **The map on the plans page does not move away when scrolling.** There are many buttons now, and when “Pond” was chosen the map went off the edge of the screen.

### Marshes and the causeway

296. **A marsh is set by a closed outline, and dry things come first.** The town border, squares, buildings, parks and water are cut out of it automatically, so it can be traced roughly, right over the town.
297. **An outline closer than 90 m to the edge of the map means the edge itself.** Otherwise a dry rim remained beyond the marsh, and roads took a detour along it.
298. **The ground under a marsh is lowered to a metre above the sea** with a gentle slope from dry land. There are no houses, fields or objects on it.
299. **A causeway appears by itself:** where a main road or a main street goes through a marsh. There is no separate “causeway” item in the task, its width equals the width of the road. A road that continues a main street gets its width, and a single embankment comes out.
300. **For a road a marsh is three times as expensive as dry land.** A road goes around a small marsh and crosses a large one.
301. **There are few roads through a marsh.** A main street brought to the edge of the map counts as a road in. If the marsh is almost everywhere and the number of roads in is not given, there are no more than two of them. Without this the generator added extra embankments to Illian.
302. **For a town without a border, a marsh gives up the middle of the map** if it takes more than a quarter of the land there. On random towns without this rule the town sometimes did not grow at all.
303. **Only what the town has surrounded on all sides is drained.** A pinned market, castle or harbour get a dry place only if the marsh has come right up to them: this way the plan does not change after the first edit.
304. **Small pools, reeds and sparse trees are placed automatically,** up to 160 pools and 6000 reed clumps per town. The water in the pools follows the rules for ponds.
305. **The embankment is raised by about 1.8 m,** the ramps are no steeper than 10%, the sides are stone, there is moss at the bottom, and every 70 m an arch for the water. At the edge of the map the embankment does not come down but goes on.
306. **A pedestrian put at the spot of an embankment stands on top of it.** Before, they could end up inside. The rule is general: where there is no room for a person above the ground, they stand on top.

### The shore

307. **You draw the shore, not each jetty.** The line is drawn along the water, it may be inexact, by up to 60 m. Jetties rise every 22-32 m, 12-30 m long, where there is room.
308. **A jetty gives way to everything by the water:** the large jetties of the harbour, the ferry landing, bridges, canals, the breakwater, a neighbour. Where it is cramped or there is a drop, there is simply none.
309. **Small jetties have no cranes.** There are boats, nets and traps there. With cranes there would be fifty towers on the shore of Illian.
310. **The lighthouse stands on the end of the breakwater that is farther from the shore.** If both ends are on land, there is no lighthouse. Its fire is brighter at night, but it does not light the surroundings.
311. **The top of the breakwater is a metre and a half above the water,** so that the tide does not flood it. At the shore it comes down to the ground no steeper than 16%.
312. **A drawn ferry outranks a found one.** The generator looks for its own crossing only if the drawn one has not connected the parts of the town. A found one can be moved, and then it is recorded in the task, but it cannot be removed while there is no other way.
313. **A ferry may lead to an empty shore.** The road from the far landing goes there to the edge of the map.
314. **The barge stands at one of the two landings.** It is an object, it can be moved or removed, like a boat.

### Fewer bridges

315. **Bridges are set by main streets, not by the spacing.** A canal crossed by a drawn main street gets its own bridges only every 400 m, the other canals every 160 m. Before, it was 100 m everywhere, and Illian had 122 bridges instead of the present 48.
316. **Each canal decides separately.** One new street does not change the bridges all over the town.
317. **The connection of islands is checked after placement.** If the market cannot be reached from an island, one more bridge rises at the middle of its shore.
318. **There is one spacing per town (`spans`, 60-800 m).** After the first manual edit of bridges it no longer applies: their list is already recorded, and the slider on the page disappears.
319. **A bridge at a confluence of canals steps over both waters,** and if the road on the bridge merges into another, the bridge follows it to land. Before, such a bridge ended in the water.
320. **The name of a bridge is written on the plan,** it is not in 3D yet.
321. **The task now holds up to 160 bridges.** With the former 80, an edit of a bridge in a large town with canals might not be saved.

### The large port

322. **A quay is drawn roughly, the wall rises by itself.** It stands 2.6 m from the shoreline, where there is already water under it. It is interrupted at the town wall, the shipyard and the breakwater. On a narrow stream there is none.
323. **The shipyard looks for a place within 90 m of the nearest shore.** It needs 46 by 40 m of level ground and open water ahead.
324. **A shipyard and a fort on land take their place before the roads,** and a road of their own goes to them. If the only road of the town can pass only through them, they will not be there, and the reason is stated.
325. **The fort is round, with six projections, like the coastal forts of the 1540s.** This is the upper edge of our era, but it is recognisable for a harbour entrance.
326. **The chain is held by a fort or the head of a breakwater,** otherwise a tower rises at the end. There must be from 20 to 420 m of open water. The chain lies on rafts and does not rise.
327. **Large ships are objects:** a cog, a carrack and a galley. They stand only where it is deep under the whole hull. There are few of them in small harbours, to leave room for boats. In the eastern style junks replace them.
328. **Large ships also appear in old towns with a harbour.** The plans of old towns do not change, but some of the boats at large jetties give way to ships.
329. **The generator does not place a fort or a chain by itself:** a person or the chat draws them. It does place a quay and a shipyard, since item 340.

### Speed of edits

330. **The speed-up does not change plans:** six large drafts and 13 test towns matched the previous ones completely, drawing included. An edit of a town of 38 thousand people: 8.1 s → 3.2 s.
331. **Simple edits of a batch are built once:** 16 building edits take 3.2 s. Simple ones are the things that are kept as a list in the conditions. Streets, bridges, rivers, islands and the town itself are still built one at a time.
332. **A batch that goes through as a whole is accepted,** even if in the middle one of the buildings stood in a bad place.

### Palaces and large buildings

333. **A building of the plan without its own model is no longer an empty place:** it has one of eight ready looks. So old drafts will also get buildings on empty places. Whoever wants an empty plot sets the look “Empty plot”.
334. **The look is chosen by the name, then by the size.** “Palace” becomes a palace, “Hostel” an inn, and a small place whose name gives no hint counts as a tavern. A look set by hand outranks the name, your own model outranks the look.
335. **Neighbouring buildings are always different:** the top (dome, spire, two towers, belfry, tent roof), the corner towers, the stone and the roofing are taken from the number of the building, not at random.
336. **Manors and inns are assembled from the ordinary houses of the town,** so they are in its style: half-timbering, clay, wood.
337. **A fortress and a temple are drawn the same way as the castle and the cathedral of the town.**
338. **The chat now places a ready look, and makes its own model for one or two special buildings.** It does not give one model to two buildings.
339. **Draft t33 “Illian, different palaces”** was made from t31 for comparison. t24 and t31 themselves were not touched.

### Quay and shipyard by themselves

340. **New seaside towns with a harbour get a quay from 6,000 people and a shipyard from 10,000.** The condition `works` is turned on on the new plans page and in new towns of the chat.
341. **Old towns do not change:** saved drafts and old links do not have the condition. For a town from a map or from sources it is off too, what is drawn matters there.
342. **Found places are recorded in the conditions right away** as an ordinary quay and shipyard. They can be moved or removed, and after an edit they will not appear again.
343. **The shipyard looks for a place on the edge of the town, at about 0.7 of the radius from the harbour and no closer than 110 m to it.** If there is no level shore, there will simply be no shipyard, without an error message.
344. **The wall parts at the shipyard,** including a wall drawn by hand. Before, a wall along the shore could run right through the slipway.

### Monasteries

345. **A monastery is one more ready look of a building,** not a separate layer of the plan. So it is moved, turned, renamed and removed the same way as a palace.
346. **The layout is taken from an ordinary western abbey:** a church, a courtyard with a cloister at its side wall, three ranges around it, a gate and a service yard in front, vegetable beds, fruit trees and a cemetery behind. The church stands to the right or left of the courtyard depending on the seed.
347. **The church entrance faces west if the place allows,** so that the altar is in the east.
348. **A monastery needs a plot of at least 46 m on the short side.** On a smaller one only the temple remains. If the look is chosen for a small building, the plot grows to 68 × 58 m.
349. **Monasteries appear by themselves together with the quay and the shipyard:** one from 5,000 people, two from 15,000. Where the town grew around a monastery, it stands already from 3,000. The checkbox on the plans page is now called “Great buildings”.
350. **A monastery does not place itself on steep slopes,** the height difference on the plot must be less than 5 m. It can be put there by hand.
351. **A link from the sheet of options may show a monastery that was not there before,** because it records only the condition `works`. Recorded drafts stay as they were.
352. **If a road has shifted a monastery, the town is built once more from the new place.** Otherwise the draft would open slightly different from what is shown on the sheet of options.
353. **Two monasteries of one town stand no closer to each other than 0.75 of its radius.**

### Icon strips instead of long lists

354. **The settings of both pages are laid out in sections on an icon strip.** One section is open, a second click hides it. Variant A of the three shown was chosen. The browser remembers which section was open.
355. **The strip of the city view stayed on the right:** on the left are the name, the house card and the chat. The former sixteen sections were brought down to seven, with tabs inside a section.
356. **“Add” stands as a strip right by the map.** The list hides as soon as a tool is chosen, so that the map is free. A hint and the “Lay” and “Cancel” buttons appear over the map, and clicks pass through the text.
357. **The monastery has its own button among the buildings.** The former “Monastery” button added a suburb, now it is called “By the monastery”. “By the castle”, “By the harbour” and “By the springs” were renamed the same way.
358. **A little house with the colours and roof of the style is drawn on the style tiles,** it is taken from the settings themselves.

### Speed of opening large towns

359. **The speed-ups do not change the town by a single byte.** House edits are stored by numbers, and a different order of points would spoil saved towns. The fingerprints of 11 towns before and after matched. A method that gave another 0.3 s but changed the order of points was discarded.
360. **Speed is measured in the browser, not only in Node.** One small function took 2 seconds out of 9 in Edge, while in Node it was not visible at all.
361. **The maps of the last eight towns are stored in the browser** (IndexedDB). The key: the plan, the name and a mark of the generator code, so after changes in the code an old map will not come up.
362. **The plan page prepares the map for 3D itself**, 2.5 seconds after the last edit. If 3D is never opened, this is about 5 seconds of extra computing in the background.
363. **The video card programs are prepared while the town is being computed.** Before, the first frame stopped the page for almost 2 seconds, now the longest pause is about half a second.

364. **Moats are dug into the ground itself.** The cuts are stored separately from the terrain, and the cells with them are redrawn with a step of about a metre. The terrain grid is too coarse for the slopes.
365. **Water in a moat stands in steps.** On level ground dams hold the level, on a steep slope the moat is dry: water would not stay in it.
366. **A main road crosses a moat only by a bridge, for other roads the moat is interrupted.** If a bridge does not fit at the needed angle, the moat gives way too.
367. **New towns do not always have moats.** A castle has one in three cases out of four, walls from 5,000 people in about seven out of ten. Otherwise all towns would become the same.
368. **Barracks from 4,000 people, an arsenal from 9,000.** Barracks stand closer to the centre and the castle: on the edge they inflated the town and broke the line of the walls.
369. **If a road has twice passed through a building that the generator placed, the third time the building gives way.** A person's buildings do not disappear this way.
370. **Drawbridges are drawn lowered.** They cannot be moved yet.

371. **A mill is stored as a point and finds the bank itself.** The shipyard works the same way. A gentle bank of a river or of a canal at least 7 m wide will do.
372. **The stone base of a mill juts into the water.** The wheel stands where the depth is at least 0.75 m, otherwise it would scrape the bottom.
373. **With a wall along the river, mills stand outside the town.** Inside, a gap in the wall would have to be made for them.
374. **The market hall and the guilds are placed right against the main square.** Their yard merges with it, and the square gets grand fronts.
375. **The customs house faces the jetties, and without a harbour stands by the road to the gate.** That is where duty was collected.
376. **A building with “guild” in its name (or «гильдия», «цех» in Russian) now looks like a guild house.** Before, it became a town hall.
377. **Building names on the plan look for free space.** If there is none, the name is not written, but it stays on the building's label.
378. **A road that bends over a moat is straightened for the bridge.** Otherwise it went beyond the edge of the bridge.
379. **The mill wheel does not turn.** This needs a separate moving layer of the scene, postponed. Reversed by decision 390.

380. **The quarry is cut into the ground, not drawn.** The pit is computed in the same place as the moats, so you can walk down into it. Three benches of 3.2 m each, a way down on one side, a puddle at the bottom.
381. **The shacks of the poor stand only outside the wall and away from the road.** They have one storey, of boards or clay, under thatch, with no shops or workshops in them.
382. **Inns and shacks are not recorded one by one in a draft.** Only the choice “Outside the gates” is recorded, the places are found by the rules. So one inn cannot be moved, but you can choose “Open field” and place an inn by hand.
383. **A town that has grown up to the leper house or the quarry is built without them.** They have no place inside the walls.
384. **The leper house has its own chapel with a bell on the gable.** An ordinary church with a tower was too large for a couple of dozen people.
385. **The “houses on the wall” check allows more in a large town.** Slivers of a few centimetres on dozens of houses added up to 13 m² with a threshold of 12. The threshold now grows with the town: 0.01 % of the area of the houses, but no less than 12 m².

386. **The name of a bridge is written on boards at both its ends.** A board stands to the side, so that whoever approaches can read it. Without a name in the draft there are no boards. The name is carried into the map, so in old drafts with names the text of the map changed, but not the houses and streets: without names the fingerprints match.
387. **The look of a large building is changed by a click on the 3D page.** The plot, the name and the place are still set by the plan. The list has only the looks for which the plot is enough. Changing the look rebuilds the whole city, that takes a few seconds.
388. **Drawbridges and the chain are not part of the city's style.** Changing the style does not touch them. By default the bridges are lowered and the chain is raised, as before.
389. **A lowered chain lies on the bottom.** Its ends at the towers and the tied rafts at the shore are visible.
390. **Mill wheels turn.** This reverses decision 379. The speed depends on the flow at the wheel and on the “Current speed” setting, without motion in graphics the wheel stands still.
391. **The sharp corner between streets is paved.** Houses were not built there before either, and a wedge of grass was left. Corners sharper than 41° are cut off, up to a width of 6.5 m. Only in new towns, old drafts do not change.
392. **GLB is written by our own module, not by the three.js exporter.** That one does not handle our instances and shaders. `gltf-validator` was added to check the format, it is needed only in development.
393. **The names of groups in GLB are in Latin letters.** Not all programs read Cyrillic.
394. **The ground in GLB has become a picture.** On the page the video card draws the roads, in the file it is a picture from above of up to 8192 pixels. Up close the paving in it is softer than on the page.
395. **Trees in GLB are of four shades, water is one colour.** Weather, lights and motion do not get into the file.
396. **The tabletop mode and labels are split off into `tabletop-view`.** The old task `extend-city-3d` is closed with a single GLB export. The tabletop mode has not been started.

## Remarks on two cities

397. **Moats meet under the wall.** The castle moat inside the city reaches the city wall, goes under it through a stone culvert and joins the outer moat. The ends of the outer moat run into the castle moat or into the river.
398. **The coat of arms is born together with the plan.** The charge depends on what the town lives by: a ship by the sea, a bridge by a river, a tower where there is a castle. The colours obey the heralds' rule: metal on colour, colour on metal. The draft stores the whole coat of arms, so it does not change after edits of the town. On maps from watabou the coat of arms is derived from the number of houses and districts.
399. **The look of large buildings follows the style of the city.** Flat roofs in the desert, low-pitched ones in the south, domes instead of spires where houses have domes. This concerns old maps too: the drawing of the buildings changes, their places do not.
400. **Four kinds of cathedral and four kinds of castle.** Cathedral: two towers, a tower at the entrance, a tall middle, a hall church. Castle: a keep, a round tower, a palace around a court, a ring of walls. The city chooses the kind by its number and style, and the kind can be set for the city or for one building. On a narrow plot the nearest fitting kind is built instead of two towers.
401. **Tall ships stand only where they can sail to.** The way is searched over water from the sea or a river mouth, and bridges close it. Beyond a bridge there are barges and boats instead. Drawbridges over moats do not count. The bridges themselves have stayed as before.
402. **The paving thins out instead of breaking off.** The cobbles end over about 14 metres in separate stones. Narrow paved gaps between squares are joined to the square, so the square has no seam with the street.
403. **The road ends in the yard of the quarry.** The yard is trodden down, and there is a margin left before the pit. The road approaches the fort, the shipyard and the monastery gate the same way. A dirt track that leads nowhere grows over in its last 17 metres.
404. **Fields are straightened in all towns.** There are usually no more than seven corners. In old drafts the fields will become more even too, and the houses and streets will stay in place.
405. **Shacks stand along their own track.** From it a path goes to each door and one to the nearest road, if the way to it is no longer than 300 metres.
406. **The ground at squares and large yards on a hill comes down gently.** Before, a square cut into the slope and a street left it as a sheer stair. Now the bank is up to 27%, at the castle hill up to 55%. A narrow square along a level yard lies at its level. Between two nearby level areas of different height the street rises evenly.
407. **The steepest lanes can be dug in deeper.** Usually a street departs from the ground by no more than 4 metres, and where a ladder would otherwise come out, by up to 11.
408. **A check on 14 towns with the steepest hill.** At the first check a sheer flight was found in five towns, now there is one flight steeper than 45 degrees across all 14 (15 metres of rise over 24 metres of lane).

## Map with a grid and labels

409. **The frame stays in place, the city moves under it.** This way the squares can be fitted exactly to a street or a wall. The city can also be turned.
410. **By default a square is 1.5 m (5 feet), 70 pixels, the field 40×30.** These are the usual values of virtual tabletops. The picture is a PNG, the size of the field is in the file name.
411. **The picture is drawn in pieces,** so it does not depend on the window size. The limit is 12,000 pixels per side and 100 million in all, otherwise the browser may run out of memory.
412. **There is no fog, precipitation or reflections from above.** The time of day, shadows, snow on the roofs and wet paving remain.
413. **Roofs are not removed.** The picture shows the city from outside, the models have no room plans.
414. **Labels are off by default.** The choice is remembered in the browser. If districts of the plan have the same name, the character of the district is written instead of “New Town”: “Craft Quarter”. On a walk and in photo mode there are no labels.

415. **A scene for Foundry is an archive, not one file.** Foundry takes a picture only from its own data folder, it cannot be embedded in the scene file. The archive holds a `city3d` folder with the map, the scene file and instructions. I did not make a module for Foundry: it has scene import built in.
416. **The file is written in the Foundry 12 format.** Versions 13 and 14 convert it to their own form on import. The conversion and a strict check were done with the code of an installed Foundry 14.371 run separately; it is not in the repository. The scene has not yet been opened in a running Foundry.
417. **Large buildings and fortifications are cut from the finished geometry** at a height of 1.3 m: this way the walls match the picture, and yards and openings stay open. Ordinary houses are taken from the outline of the plan, which is faster and neater. At the castle the cut goes along the paved yard, and the passage in the gate is cut through.
418. **Houses block the view, but roofs are visible.** The walls of houses and fortifications in Foundry are “limited”: sight passes the first and stops at the second. Fences hinder only walking.
419. **Gates are open, house doors are closed.** On the map the gate leaves are swung wide. There are no rooms inside houses: behind a door is the same roof.
420. **Water, moats and steep slopes do not block movement:** whether one can pass there is for the game master to decide.
421. **The map is drawn in daylight,** otherwise Foundry's light would fall on top of a painted night. The darkness of the scene is taken from the hour on the page, lamps burn when darkness is above 0.35. If there are more than 80 lamps, they do not flicker, so that Foundry does not lag.
422. **A metre and a half counts as 5 feet,** as is customary at the table. Metres can be chosen.
423. **Labels are placed on everything except dwelling houses.** There are no journal entries behind them. Players see a label once they have uncovered that place on the map.
424. **With more than 6000 walls the page warns** that Foundry may lag. A whole town of 6000 people is about 12 thousand walls, a piece of 150×110 squares of 3 m about 4 thousand.
425. **Found along the way, not fixed:** a road may approach a gate at a slant and on the map go under the gate tower.

426. **At a gate the road turns, not the gate** (item 425 is fixed). Everything within a radius of up to 38 m rotates around the passage, most strongly in the middle. This way junctions do not tear and no new intersections appear. Before, 13 gates out of 218 stood askew, now none; at two of them two roads meet in the passage.
427. **There is no turn if the market, a yard, the castle, another gate or water is nearby.** Then the road goes as before.
428. **Lanes do not go through walls.** Found along the way: 225 of 3972 lanes touched a wall or a tower. Now they end at the wall or go around it; stubs shorter than 9 m are removed.
429. **Shop awnings take the street width into account, and the upper floor does not jut out lower than 2.4 m above the ground.** On a steep street a person hit their head on them.

430. **Names are given by the plan, not by 3D.** A district is named after what stands out most: the market, the castle, the other bank, height, the cathedral or barracks, the old part, and then by the occupation of the residents (“Harness Yards”). Two identical names in a town are impossible.
431. **A street is a line inside the city,** assembled from pieces that continue one another. The names are in a separate list in the map, old maps are read without them. Lanes shorter than 45 m have no name. When the words run out, lanes of up to 90 m also go without a name, and long ones get a number: “2nd Garden Lane”.
432. **The word depends on the place on the map,** so an edit at one end of the city hardly changes the names at the other.
433. **Only a district can be given a name of your own** (the plan page or MCP). Streets are only named automatically for now.
434. **Street and district labels in Foundry are turned on together with place labels,** there is no separate checkbox. On maps from MFCG the streets have no names: their file has none.

## Our own generator by default

435. **The first town is fixed:** “Old Ford”, 4,000 people, a ford, seed 3. It is the same for everyone and is built quickly. The former examples open at `?city=` addresses and are in the watabou section.
436. **The watabou generator is not removed but folded away** in the “Another city” window. Its files and links work as before.
437. **The window has only the main things:** size, place, four features, name, seed. The rest is on the plans page, and the “Choose from plans” link carries the selection there.
438. **A town without a name gets one by itself,** from the place and the seed: “Wolf Port”, “Quiet Bend”. The same seed gives the same name.
439. **The town name is written on the plan page,** on the right, in place of the heading. Once you enter a name for a variant, it becomes a draft. Erase the name, and the number “Draft 3” comes back. A town opened by Claude cannot stay without a name.
440. **The “City plan” button leads from 3D to the plan.** Only towns of our own generator have it.
441. **The north arrow on the plan moved to the bottom right:** at the top the zoom buttons covered it.

## The plans page: remarks from ten points

442. **The tools are under the plan, the list opens upwards.** One vertical strip is left, with the conditions.
443. **The AI field is to the right of the bottom panel on both pages.** In 3D it needs 370 px; in a window narrower than about 1350 px it goes a row higher. The time slider became shorter so that the field would fit.
444. **Answers in 3D unfold to the left of the settings panel,** so as not to cover it. The “Change” button became an arrow: in a narrow field the word did not fit.
445. **Lists of up to three options became buttons.** Moats and “Outside the gates” stayed lists: they have four options and “By size of the town”. The same was done in 3D: windows, timber pattern, fantasy, shadow sharpness.
446. **A compass replaced the lists of directions everywhere:** sea and river, castle, harbour, wind, mountains. The turn of a building stayed a slider, degrees are needed there.
447. **Claude invents the coat of arms by an ordinary city command.** On the sheet of options the button is unavailable: there are six coats of arms there, and it is unclear which one to change.
448. **The “In 3D” button was removed from the section strip.** “Open in 3D” at the town leads to 3D.
449. **The terrain is divided like this:** the plan sets the shape of the land, and 3D changes the height of these hills and puts mountains beyond the town. Hill, plateau and slope are removed in 3D for such towns: they laid a second terrain over the first. In old files this setting is visible and works.
450. **After an edit or naming, a variant goes to the sheet of drafts,** and the “To drafts” button leads there too. Changing the conditions brings back the sheet of new towns.
451. **A click on a district opens the “Districts” tab by itself.** The settings of a label (market, bridge, building) stand above the tabs.

452. **The interface is moving to React and Tailwind in parts:** first the base and the plans page, then the 3D page. Between the parts everything works, the AI assistant strip is already shared.
453. **The 3D scene, the labels on the plan, the magnifier and the layer of marks stay on ordinary code.** They change on every mouse movement, React would only add work there.
454. **State is stored outside components,** in a small `Store` of our own. The city is changed by buttons, MCP commands and the server, so the logic must not depend on what is on the screen now. I did not take a ready-made state library.
455. **The look of the pages does not change in the move.** Pictures before and after were compared pixel by pixel. The captions of the sliders at labels became as grey as those of the other fields.
456. **A rejected edit returns the field to what it was.** Before, the slider stayed on a value that the plan does not have.
457. **The old rules of the 3D page lie in a layer below the Tailwind classes.** This way new components look the same on both pages while the 3D page has not been moved.

458. **The “Paper” filter is made after the general look of drawn maps.** No description of such a filter in Canvas of Kings was found in open sources, their pictures and code were not used.
459. **The outline is found by depth, not by brightness.** So it is equally crisp by day, by night and in shadow. Colour adds only the thin lines at windows and shores.
460. **“Old engraving” was remade, not left beside the old one.** Now it has the same outline and hatching instead of a simple recolouring.
461. **The city and the map with a grid have separate filters.** In photo mode the same filter changes as in the “Graphics” section, while the map has its own and it is off by default.
462. **The pen thickness depends on the size of the picture.** Lines on the screen and in a large file look the same.
463. **“Save picture” appeared in photo mode:** a PNG of 3840 pixels or more on the long side. Before, a frame could be captured only with the system's tools.
464. **The aged edges are on right away, but they can be removed.** Without them neighbouring maps can be laid side by side.

465. **Only the controls of the 3D page were moved to React.** The scene, the compass, the marks and the signs on the city are drawn by the former code: they change on every frame.
466. **The 3D page has one mode:** overview, walk, photo or map. Before, it was put together from classes on `body`, and each panel checked them itself.
467. **A setting that does not apply is absent from the page,** not hidden. For example, a building without stairs has no lines about stairs.
468. **Setting captions are muted, as on the plans page.** A changed setting is highlighted in colour, with “Reset” next to it.
469. **The phone view turns on from 720 pixels, not from 760.** The limit is now shared by both pages.

470. **English text is the key of a translation.** The code says what the page says; a note after `##` tells equal words apart.
471. **The server, MCP and texts for Claude are English only.** One server may serve pages in different languages. Claude still answers in the language of the user.
472. **Changing the language reloads the page.** Many tables read their texts when they load, and a reload is simpler than keeping all of them alive.
473. **Made-up names depend on the language of the page.** The same city has Gerberstraße in German and Tanner Street in English. Names given by the user never change.
474. **French key hints name the keys of an AZERTY keyboard.** The app reads the place of a key, not its letter, so WASD is ZQSD there.
475. **Seven dictionaries were translated by Claude and not checked by native speakers.** Tests check completeness and forms. Corrections go straight into `src/words`.
476. **Documents and specs are English from here on.** Archived changes stay in Russian: they are history.
477. **The site is a separate build and not a check at run time.** Without this every visitor would send requests to a server that is not there.
478. **The build for the site goes to `dist-site`.** `dist` belongs to the app at home, which may be running from it.
479. **The site does not connect to the app at home,** though it could with a permission of the browser. A local server open to a public page is a risk nobody needs.
480. **Vercel publishes, GitHub checks.** No key of the host lies in the repository.
481. **The link for support is one constant, `SUPPORT` in `src/app/home.ts`.** It leads to Boosty and stands in the window “Another city”, on the site also in the lower strip. Without an address the link disappears.
482. **The pictures of the README are filmed by a script from the app.** After a change of the look they can be made anew with one command.
483. **Archived changes and data in tests stay in Russian.** The first are history, the second are names that a user could type.

484. **Visits are counted only on the site, with `@vercel/analytics`.** The module is not in the build for home.
485. **The counter gets the address without everything after `?` or `#`.** Plans and the names people type stand there. For the same reason the site sends `Referrer-Policy: strict-origin`.
486. **The picture for shared links is `public/social.jpg`.** The addresses in the tags are those of the published site; a copy elsewhere has to change them in `index.html` and `plan.html`.

487. **The controls of the 3D page are one column at the right edge.** From the top: back to the plan, the language and the settings, “View”, “Actions”. The title stays alone on the left, and the card of a building opens under it.
488. **“Back to plan” is always there.** A city without a plan leads to the page of all plans.
489. **The assistant is folded on both pages, also on the site.** Whether it is open is kept for the tab. It opens by itself for arms made up by AI and for files dropped onto the page.
490. **The mark inside the open assistant is “?”.** Two buttons called “AI” next to each other were confusing.
491. **Flags are drawn, not typed.** Windows shows the letters “GB” instead of a flag. English has the British flag, Portuguese the Brazilian one, because the translation is Brazilian.
492. **A walk, the photo mode and the map keep their strip at the bottom.** The column is away there, so that the city fills the screen.

### Maps of other worlds

493. **Three maps of other authors were only a test.** Their pictures and the conditions traced from them stay on this computer and are not in the repository.
494. **A river that ends just before the sea flows into it.** Before, it went on in a straight line through the sea and over the land behind.
495. **Narrow bites of a drawn border beside the water are built over, up to 100 m wide.** A border traced from a map runs beside the water at uneven distances, and the wall jumped there in loops. A wider bay stays as drawn.
496. **The end of a land wall runs down to the water only where no shore wall goes on.** Otherwise the two parts are joined. The general check of plans now finds walls that cross.
497. **60 buildings, 20 squares and 16 hills instead of 24, 8 and 8.** The map of Nilfgaard names about fifty places. A plan with 60 buildings takes about two seconds.

498. **A castle with an outline is a list `castles` of the brief, at most four.** The first one takes the place of the old single castle, so roads, belt, moat and the town wall treat it as before. The others are obstacles with a gate and a road, like large buildings.
499. **The number of yards follows from the area: one below 0.7 ha, two below 4 ha, else three.** It can be set from 1 to 4. The wall between two yards is searched among 9 directions and 15 places: short, square to the outer wall, away from the gate.
500. **Bastions come in three sizes.** A tight corner takes a smaller one, and a corner without room for any keeps its tower. Only real water with a rim of 3 m forbids one.
501. **Buildings in the yards use the ready looks of the plan.** They stand with their backs to the walls, and in yards above 1.2 ha also along the way. Yards above 2.5 ha are mostly meadow: bare ground looked empty at the size of the Red Keep.
502. **A wanted gate moves the road and not only the gate.** The road goes around the castle to that side. Before, the gate slid back to the side of the market.
503. **In the editor a castle with an outline is a place `citadel`, one without it stays `castle`.** Drawn over the present castle it replaces it, elsewhere the present one keeps its walls and becomes the first of the list.
504. **A moat is dug only around the main castle.** Other castles stand inside the town more often, where a moat has no room. The panel says so.
505. **A castle that the brief gives no outline for is built as before.** Plans of old drafts and links do not change: 30 different briefs gave the same picture before and after.

506. **A castle can have its own inner walls, towers, buildings and gardens.** With only an outline the Red Keep had the right size but not its looks: straight walls, fifty equal towers and no gardens.
507. **Buildings and gardens of a castle stay in the common lists of the brief.** Their place decides that they belong to it: the point of a building inside the wall, more than half of a garden inside. So the list under the plan, the chat and old tools work with them as before.
508. **Ends of an inner wall reach 28 m to the nearest wall.** A line drawn by hand never ends exactly on a wall. They stop 14 m from the gate of the castle.
509. **Every inner wall gets one gate.** Where walls cross each other, only those parts have gates that open a yard one could not enter otherwise. Before this, 21 of 80 random castles had a way through a wall or a building; now none of 120 have.
510. **The keep of the brief decides which yard is the innermost.** Without one it is the yard farthest from the gate that is at least 32 m wide.
511. **A building in a tight place moves by up to 20 m.** Traced from a picture, buildings often touch a wall by a metre or two. If there is no room even then, the plan says so.
512. **Ways are found over a fine grid and then pulled straight.** Buildings and the edge of the yard cost much, gardens a little, a way already laid costs less. Two ways through one yard therefore part late.
513. **The first own wall keeps the walls that the castle had.** They become own walls too, so that drawing one line does not change the rest of the castle.
514. **“Only my own buildings and gardens inside” is off by default.** An own hall then stands among the usual stables, stores and a chapel.
515. **Greens in a brief go up to 48.** The Red Keep alone has 15.

## Suburbs and villages

516. **Villages are districts of the kind “suburb” with a mark.** Everything that works with districts (inhabitants, density, names, yards, 3D) works with them without a second path.
517. **The outline of a suburb is rough on purpose.** The town, water, walls, forts and great buildings are cut out of it, so one can trace a map without following every wall.
518. **The first drawn suburb writes down the others.** As long as a draft has no list, suburbs come by themselves; with a list only the list counts. Without this rule the first own suburb would have wiped out all the rest.
519. **The number of houses of a village is approximate.** Land is taken along the road for 1,150 m² a house, a bit less for small villages. In 14 towns a wish of 12 gave 10 to 14 houses, 20 gave 16 to 22, 40 mostly 39 to 51.
520. **A lane goes on from the end of a road in a village.** Without it all the land became one block around the end of the road, and some villages stayed empty.
521. **Villages stand at least 60 m from the town**, the ones that come by themselves at least 130 m from it and 120 m from suburbs. Closer than that it reads as a suburb.
522. **New towns with large works get villages by themselves** from 1,500 people, at most three. Towns without this condition and saved drafts are as before. Towns with a traced border get none: there the map decides.
523. **The picture of the plan shows all villages.** A far village makes the town smaller in the picture, but a village nobody sees is worse. The map itself widens only for a new town; a draft keeps its map.
524. **Houses of villages do not count as houses of the town.** The number of people per house would otherwise shift.

525. **A main street of the brief that runs on to an own suburb or a village is not cut at the gate.** Only its loose end behind the houses goes away, and only up to a road that goes on from it. Before, the eastern suburb of the traced Nilfgaard had no road to its gate.

526. **The arena is one form with a rule of proportion.** A lot more than 1.9 times as long as wide becomes a race track with a wall in the middle, everything else an oval amphitheatre. A separate kind would only repeat the same settings.
527. **An arena has two open passages, at the front and at the back.** One can walk through it, and Foundry gets walls with real openings. The seats go on over the passage where there is room to walk under them.
528. **An arena stands on its own land, like a monastery.** It may be outside the walls, and a road comes to its gate. Where it takes a bite out of the edge of the town, a tongue narrower than 40 m beside it is given up, or the wall would run around it in a hook.
529. **Arenas and domed temples do not appear by themselves.** Few medieval towns had them, so they come only by hand, by name or from the chat. A building that is already called “Amphitheatre” in a draft and is at least 30 m wide now becomes an arena.
530. **A building can be 300 m long.** The Dragonpit of King's Landing measures about 230 × 190 m on its map.
531. **The domed temple has seven towers.** So does the Great Sept on the map, and an odd number leaves the middle of the front free for the porch.
532. **Woods, tournament grounds and camps are kinds of greenery.** Drawing, moving, names, the chat and MCP already work for greenery, so a separate list would only repeat them.
533. **The layout of a camp is counted once, from its outline and its gate.** The scene, the ground, the things, the obstacles and the plan all take the same tents and ways. The gate is written into the map file, everything else is counted again.
534. **A camp is not divided.** Where a road or a wall crosses it, only the largest piece stays: half a camp without a gate looks like a mistake.
535. **A gate keeps away from corners.** The nearest place to the market wins, but a corner costs metres, so the palisade is straight on both sides of the gate.
536. **Woods have trees of their own number, up to 5,200.** Otherwise a large wood would take the trees away from the gardens and yards of the town. A camp has at most 420 tents, and in a larger one they stand further apart.
537. **Camp and stands are never purple on black.** The arms of a town can have two dark colours, so tents and stands take one dark and one light colour from them.
538. **The walls for Foundry take a palisade from its line, not from its model.** Its logs are 30 cm thick, and the cut through the models drops everything thinner than 40 cm as planks.
539. **More than five choices with icons stand in rows of three.** Six kinds of land did not fit into one row of the panel, and their words ran over each other.
540. **A place on the plan has the icon of its kind of land.** A tree on an army camp said nothing.
541. **White-stone churches are a style of temples, not a new city style.** So they fit any city, and old projects with wooden churches look as before. The “Wooden city” still starts with tent-roofed churches of logs.
542. **There is a mixed choice: a white cathedral among wooden churches.** That is how most old Russian towns looked, and it is the best picture of the three.
543. **A church can have a style of its own.** The mixed choice is left out there, as it says nothing about one building.
544. **White stone does not follow the masonry of the city.** In a city of logs the masonry of all big buildings is swapped for logs, and these churches take the real stone past that swap. Town halls and towers behave as in a city with tent-roofed churches.
545. **The four shapes stay the same:** one tower is a bell tower with a tent, the high middle is gables upon gables or a stone tent, one volume has a wall for bells, two towers are round stair towers. The colours of the domes come from the number of the building, and a roof colour from the card paints all its domes.
546. **The cube takes the largest rectangle of the plot.** On a crooked plot a low gallery fills the rest, on a straight one the church stands free on a paved platform.
547. **The species follows the place, not chance.** Wild trees stand where they stood, only their kind changes: willows by water, poplars and oaks along roads, fruit trees in yards, groves of one species in a wood. The choice has a stream of random numbers of its own.
548. **Orchards in place of a part of the fields.** The option of the city decides which fields are planted, not the plan, so old plans and maps of Watabou get orchards too and do not change. Fields near the town are planted first; a larger share keeps the earlier orchards. The usual share is 30%, more in southern styles, less in harsh ones.
549. **Orchards, vines and flowers have limits of their own.** At most 3000 fruit trees, 4000 pieces of vine and 2200 patches of flowers; on more land the rows stand wider apart. The trees of the city do not get fewer because of them.
550. **Fruits follow the climate.** Oranges and olives among palms and cypresses, cherries and tea bushes in the Far East, berries instead of vines in the north. The soil under an orchard looks the same for all of them, so another kind of trees does not repaint the land.
551. **No trees, no orchards in old files.** Where an old file has trees switched off, the share of orchards is zero too: this is how people prepare a map for a virtual table. The two sliders are independent otherwise.
552. **Leafy plants are a second look of the same trees.** Near the eye a tree gets twigs, leaves and bark, further away a coarser version, and beyond 560 m or in a crowd the lean model stays (see 559). The lean model also throws the shadows and stands in the mirror of the water.
553. **One sheet of leaves, painted by the page.** Sixteen small pictures of leaves, needles, blossoms and bark are drawn on a canvas at the first use. No outside textures and no licences to keep.
554. **The models change over by scattered pixels.** Between two distances both models are drawn, each in its own share of the pixels, so nothing jumps while the camera moves.
555. **Limits keep the speed.** At most 400 fine and 2600 coarse trees around the eye; in a dense orchard the distance shrinks. Those behind the eye are not drawn, but they count, so that turning the head does not change a tree.
556. **Grass asks the painted ground.** Tufts stand only where the ground is green, away from streets, squares, houses and snow, and take the colour of the ground. A patch of 84 m follows the view and is hidden from further than 120 m.
557. **Drawn pictures keep simple trees.** An engraving or a paper picture draws outlines, and thousands of leaves would turn into noise.
558. **Who had the high level keeps it.** Settings kept before this change have no word about plants; if they match the high level, leaves are switched on.
559. **Lean models in the distance on every level.** The new species and orchards had made a frame more than twice as long even with normal graphics. Now a plant far away has 10 to 114 points instead of up to 1700; the full model with its facets stands only within 260 m. Files and the close view for a virtual table still get the full models. Crowns of both models share their corners, so the change is hard to see.
560. **No `flat` values in shaders.** On Windows the browser draws through Direct3D 11 and sends every triangle with a `flat varying` through a geometry shader. Without them in the trees and in the ground a frame over a town of 5000 people takes 12 ms instead of 54 with normal graphics (24 before the orchards) and 17 ms instead of 69 with high graphics (28 before), measured on an integrated AMD chip. A test keeps them out.
561. **One batch for a kind of plant.** Cells of 960 m made four times as many draw calls and hid almost nothing.
562. **Own names by a point.** Gates and laid streets have no lasting number, so the brief keeps what is named, a point on it and the name. The nearest thing within a limit takes it: 25 m for streets, 30 m for squares, 120 m for gates, because walls move further than lanes.
563. **Drawn things hold their names themselves.** A drawn street, a main street and a hill have a `name` field, so it moves and goes away with them. Squares are bare rings in old drafts, so their names stay in the common list and are written anew after every edit of a square.
564. **Key of a street is a point on it** (`way:120,-45`). It survives edits elsewhere, and the assistant can name twenty streets in one batch with one build.
565. **A label for everything else.** Natural hills, bays and heaths are no places of the plan. Instead of detecting them, a name can be put on any point.
566. **A click hits a street only when the plan is close**, 0.6 m in a pixel or less. Further away the same click still means the district.
567. **Gates only where there is a wall.** The plan counted a passage over an open shore as a gate. The number, the dots and the names now leave such places out; the town itself is laid as before.
568. **Own names go before generated ones** over the scene, since the user has chosen them.
569. **Grass lies in three rings**, with 0.36, 0.78 and 1.75 metres between tufts, up to 160 metres instead of 42. One dense field of that size would take about 800,000 tufts; the rings take 96,000. The next ring grows where the one before gets lower, so no edge shows.
570. **The shader chooses the plant** by the shade of trees, noise and the way to houses. The shade is a grid of 3 metres that travels with the tufts, so no more pictures are read. Crops keep plain grass only.
571. **One ring moves in a frame.** Moving two at once took up to 6 ms; now the worst step takes about 3 ms. High graphics on foot went from 13.8 to 14.0 ms for a frame, views of roofs and the whole town did not change.
572. **A house by its roof line.** `housesAlong` makes outlines from a line and a width: long, bent, or around a yard. A closed line gives two houses, since outlines have no holes, and more than five straight parts are cut in the middle of a part, because the roof is worked out in cubic time.
573. **Long houses around yards are off by default.** “Long houses around yards” is a share of blocks, 0 at first, so that every address and draft made before gives the same town.
574. **Houses of one block, one way in.** The passage is on the longest side, 3.6 metres wide and open. A block that is steep (over 13%), under 90 m² of yard, or with a corner sharper than about 50° keeps separate houses.
575. **Families, not houses.** For the number of people in a house a long one counts as one home for every 95 m².
576. **More doors only on level ground**, one for 10.5 metres of wall: a stair at each door would block the street. MFCG towns get them on their few long houses too.
577. **Maps of Canvas of Kings become maps of our own.** The converter writes the same format as our generator, so editing, saving, export and Foundry work without knowing where the map came from. The file is read in the browser and is not sent anywhere.
578. **5 metres across and 1.5 metres of height for a unit.** The first comes from the size of houses and roads, the second is an estimate by eye: a usual step of 3–5 units then is a cliff of 5–8 metres. The relief setting changes it.
579. **Only raised plots lift the land.** Roads, walls and houses have heights too, but in both maps we had they only tell what is drawn over what.
580. **Sizes of roofs were measured on finished pictures**, because the file has only the name of a kind and its scale. Kinds that were not on the pictures get 8 × 6.5 metres. Workshop buildings are known by words in their titles, and their sizes are estimates.
581. **Houses drawn over one another.** Two alike become one bent house, up to 10 corners and 900 m²; otherwise the smaller one ends at the wall of the larger, and one that is more than 72% covered goes. Towers keep their ground.
582. **Floors by roof**: straw 1, shingles 2, tiles 3, an inn 3, a tower 4–5. The drawing says nothing about them.
583. **Islands.** The sea of a drawing is one outline over which paving is laid. Paving, walls and houses in the sea get dry land with a margin of 4–5 metres. The sea goes on behind the frame only if it ends within 45 metres of it.
584. **Thatch and shingles of one house have a colour of their own**, also when the user picks them in a tiled town. Before, such a roof was thatch in the colour of tiles.
585. **Trees of a drawing stand where they are drawn**, on the edge of a road too; only a house, a wall or water takes their place. No others are added inside the drawing.
586. **Things of a drawn map are places of their own**, `x1000` and on, one for every square of 60 metres. So the user can move and remove them with the tools that already exist, and a file keeps only what was changed.
587. **What is left out**: people, birds, furniture, dishes, carpets, single beams, scaffolds, loose stones, everything under a roof. There are no models for these, or they are too small to be seen.
588. **Names in the file say little**, so a kind of crate with a certain letter is always crates, another barrels or sacks. Carts whose name ends in two letters are without an animal; this is a guess.
589. **One treadwheel crane, hoists around it.** Drawn cranes are small and stand in groups, ours is a building of 6 metres; within 45 metres of one the others are light hoists.
590. **Our ships keep their size.** Drawn ones have a scale of their own; the nearest of our models is taken: boat 6, sailing boat 8, cog 23, carrack 37 metres.
591. **A ruin is a house until it is changed.** Any change of the user builds it up again, so no separate switch is needed.
592. **Cliffs of a drawn map are bare rock.** In our own towns a steep bank between houses is faced with stones, but the author of a drawing asked for a cliff.
593. **No orchards on drawn fields.** The share of orchards in the settings does not touch them.
594. **Bent jetties are cut into straight parts.** The sea end of one is the shore end of the next, and a part wholly over the water has no slope.
595. **A tower drawn on a house is a turret of that house**, when at least half of it lies there. The house is no longer cut out for it. Elsewhere it is a building of its own shape.
596. **Shapes and sizes of towers are measured on finished pictures**, since the file gives only a name and a scale. A last letter in the names of wall towers means a roof, without it the platform is open.
597. **Turrets near an edge are moved inwards** and reach over the wall by a metre at most, on a corbel. On a narrow house they shrink to 62 % at the least; below that the tower stands apart.
598. **The colour of a turret follows its house.** The drawing has pale, dark and grey roofs, but on a house of one colour they look foreign.
599. **7 % of houses have a turret by default**, large ones twice as often, rich districts more, poor ones none. Old links get them too: they are few, nothing else changes, and the slider at zero takes them away.
600. **Four-rayed spires and battlements never come by chance** on houses, only from a map or by choice.
601. **A unit of height on a drawn map is 3.2 metres**, not 1.5. The top terrace of a hill town then stands about 25 metres over the lowest one, which is what the author meant by three levels; with less the levels merge from afar.
602. **A road over a cliff gets a profile of its own.** Dips are closed, spurs are cut and the climb is spread along the road. Where two roads meet at a cliff one short stretch stays steep.
603. **A house at a cliff stands on the level of its middle**, and its door looks to the side of the same level. Its plinth hides the rest of the step.
604. **A closed wall on a drawn map is a solid part of the castle**, not a yard. Its platform is as high as the walks of the walls that come to it.
605. **Open towers with a ballista have no roof**, since the weapon is drawn on the platform. The user can still give them one.
606. **Garlands hang from the nearest wall within 11 metres**, turned aside a little if needed. The drawn pieces rarely reach the houses; a pole stands only where there is no wall.
607. **Pennons are marked for the wind by a texture coordinate of −5000.** Walls have metres of the map there. With the mark of the things (−280) the wind also moved house walls about 280 metres west of the middle.
608. **One tower keeps its look by its point**, like removed towers. Values of the map lie under those of the user.
609. **The width of gate towers cannot be changed**: the arch, the leaves and the road fit between them.
610. **One way of a slider is one step to undo.** Every step in between would fill the history.
611. **Removing a house is the edit that Claude already had** (`streets.razed`). Special buildings such as the cathedral keep their place and have no such button.
612. **A click on the empty place brings the house back**, before the card of the square there. Otherwise a removed house could only be found through the undo button.
613. **25% is the former look of an edge.** All cities made before stay as they were; the slider goes from there to a clean cut and to a wide transition.
614. **Softness is stones that thin out one by one, not a blurred picture.** Earth and gravel fade evenly, because they have no stones to lose.
615. **Two sliders for the whole city, roads and squares apart**, and one more for every single square. A road that crosses a square takes the softness of that square.
616. **A drawn map brings its surfaces, but not as edits.** The order is city, map, user, so “Reset” returns a square to what its author drew, and one switch turns the map off.
617. **Cobbles, setts and slabs of a drawn map take the colour of the squares of the style**; wood, brick, gravel and earth have their own. Canvas of Kings colours its textures itself, and one tint for the whole town looks calmer than guesses.
618. **How soft a drawn surface is, is our estimate from the pictures** (cobbles 60%, slabs 35%, wood 0%): the file has no such number. The market place of the game takes the general settings.
619. **Trodden dirt and footprints of Canvas of Kings are still left out.** They cover large parts of a town and would hide the streets.
620. **The later square lies on the earlier one**, as in the game, and a click takes the upper one.
621. **Canvas of Kings is linked by its Steam page**, the only official one we found, and the licences say that the two are not connected.
622. **A lighthouse is a building of the plan and an object of the harbour.** On the plan it takes 16 × 16 m and may stand outside the town, where a road comes to it; as an object it can be put anywhere in 3D. The end of a breakwater uses the same model.
623. **A wall in the editor is one line with corners**, put together from the walls, gates and river openings of the map. Corners that bend it by less than 1.4 m are left out, otherwise a wall of the generator would have hundreds of handles.
624. **Changes of walls lie over the map** like all edits of a place: by key, each can be taken back alone, and old files open as before.
625. **Gates of a moved wall follow the streets.** A gate that is still on the line stays; elsewhere one is made where a street crosses, and it keeps the name of an old gate within 70 m.
626. **A wall wins over houses, a fence does not.** Houses under a new stretch of wall are removed and come back with it; a fence of the user breaks off at houses, streets and water.
627. **Towers of a new wall stand at its corners but not closer than 17 m**, because two of them side by side merge into one lump. The user can still put one at any corner.
628. **Roundness bends a wall through its corners, and cuts the corners of a fence.** A wall has towers that must stay where they are, a fence has none.
629. **The city is built anew when the handle is let go**, not while it moves: that takes from one to five seconds, and a line shows the new course meanwhile.
630. **A kind of fence chosen for one fence wins over the choice for the city**, also over “No fences”.
631. **Hedges of Canvas of Kings maps are drawn as hedges** and no longer as plank fences.
632. **Battlements now go through gentle bends** instead of breaking off at every point of a wall. Existing cities change by this a little.
633. **Roads follow the rules of squares**: the city, then the drawn map, then the user, field by field. One switch, `roads.drawn`, turns the surfaces of the map off for both.
634. **A road takes the pavement beside it along**, up to 5 m from its edge. Otherwise an earthen street would keep cobbled sides.
635. **The six kinds of roads in Canvas of Kings were read from the two maps of the user**: a cart road is earth, dense courses are setts, scattered stones are cobbles, a gritty band is gravel, a thin footpath and two ruts are earth. The names of the kinds are not in the file, so this is a judgement by eye; softness is an estimate. The letter `d` did not occur and follows the city.
636. **The width of a road in that file multiplies the usual width of its kind.** It was read as a size before, which made wide streets a quarter too wide and paths twice too wide.
637. **Footpaths, gravel paths and ruts are never main roads**, however long. A track of 300 m used to become a paved road of 6 m.
638. **Main roads keep one common width**, as before; only their surface is their own.
639. **Maps of Watabou name only main roads**, so there the lanes between houses cannot be paved one by one. They keep the common setting, and the guide says so.
640. **Where ways cross, the later one lies on top**, and main roads lie over streets. Splitting a crossing by the nearest line would cut both into triangles.
641. **MCP names a road by a point on it**, not by a number: a map may have hundreds of roads, and a list of them would fill the answer.
642. **Small towns were loose because of their land, not because of the castle.** In 30 generated towns the castle, the market and the churches took 5 to 8% of the land; but 500 people had 10 ha, and only 28% of the blocks was built over. The norm of area fits towns of all sizes, and for the smallest it is too generous. So the castle and the market are made smaller only a little, and the land much.
643. **A condition `compact` of the brief, on for new towns.** The land is the norm times (people / 8000) to the power 0.436, at least 0.36: 1,000 people get 6.8 ha instead of 16.5. At 8,000 people it meets the norm, so there is no jump. Saved drafts and old links do not have the condition and do not change (15 hashes of plans and houses are the same); neither do towns traced from a map, unless asked.
644. **In a compact town houses stand up to 1.5 times denser, and the slider multiplies that.** 1,000 people: 51% of the blocks is built over instead of 26%, five people in a house instead of four. A density set for a single district is still the last word.
645. **Yards around great buildings are 3.5 m wide in a compact town instead of 9.** With 16 great buildings on 7.8 ha there are 175 houses instead of 132 (the middle of nine towns; single ones gain from 5 to 42%). A compact town with a drawn border is measured by that border, not by its people.
646. **In a draft the condition is not offered:** its land, gates and market are already fixed. The assistant can set it for a new town.
647. **The box “Compact small town” works in an open draft too**, in place of decision 646. The land stays as it is; the castle and the centres go towards the market or away from it in the same proportion as the town. A castle on a hill, harbours, road ends and everything drawn by hand stay. Of 90 towns made compact this way 3 got a small fault; made loose, 3 of 90 answer with an error instead, because a village, a harbour or the water is in the way.
648. **A town that was made compact on its land may become loose there**, up to 1.7 radii of that land instead of 1.45. On an island it stays denser than usual: there is no more ground.
649. **The roofs of drawn turrets have three tones, not three colours.** The drawing is sepia, so only its lightness says something. The dark tone is that of the houses and keeps their colour; the middle and the pale one go towards the grey of lead. This replaces decision 598. A roof colour that the user gives to a house wins, and towers of walls keep the colour of the walls.
650. **A round hall is a look of its own**, not a variant of the great hall, so nobody's great hall changes its shape. “Rotunda” still means the domed temple.
651. **Foam of piers is a layer of its own on the water**, not a part of the water and not of the model: it goes with the tide and with the speed of the rivers, and is left out of files and reflections. Rivers here are level and have no rapids, so there is nothing else for it to break on.
652. **Streaks of foam in the middle of a river come in patches now**, because evenly spread they looked like a printed pattern from above.
653. **A failed picture of a plan is drawn once more by a fresh browser.** Without any browser there is no second try. A third one would only make the assistant wait.
654. **The beams of a lighthouse are added to the picture, not to the model.** They are absent by day, in flat pictures and in exported files. One turn takes 16 seconds. Turning beams are the default, a flickering fire and a steady light can be chosen.
655. **A hill without the new fields keeps its old formula,** so every old plan stays the same to the last house.
656. **The ridge of the place “Under a mountain ridge” is written into the draft as an ordinary ridge,** so it can be bent, lowered or removed. The same goes for the ravines, oxbow lakes and backwaters of the other two new places. An empty list means none.
657. **Water stays level in the whole city.** A ravine with a stream is therefore cut down to the water, on a high hill deeper than asked; a dry one keeps its depth. On flat low land the ground beside a ravine rises gently.
658. **An oxbow lake is a pond for the roads and the houses, a backwater is a part of its river** without a current. It moves and goes with the river.
659. **Main roads cross a ravine only on straight bridges.** From a drop of 5.5 m the bridge is a viaduct. Small lanes end at the edge.
660. **A number typed as a seed picks among the first 15 places,** as before, so an old number gives the same town. The three new places come up in random towns and in the list.
661. **The 3D scene is not made larger for a far ridge.** It shows the land around the city as before, and what lies beyond is cut off.
662. **An oxbow lake is a line with a width now,** not a circle with a gap. Its shape was checked against 31 real ones of the Tisza and the Bug on OpenStreetMap (measured only, not in the repository): 10 to 30 times longer than wide, 19 in the middle, with arms of unequal length and thin ends. It takes 0.58 of the width of its river. Old briefs with a radius are read and turned into a line.
663. **The loop is the sine-generated curve of Langbein and Leopold,** leaning up or down the river, and as sharp as the river's own bends within 2.3 to 6 widths. The ends are cut where they would come too near to the river.
664. **Both sides of a ravine have their own width.** The outer side of a bend is steep and the inner one gentle. Besides, one side is a little steeper all along; which side of the world that is differs from town to town, because in nature it differs from region to region.
665. **Ravines wind by 50% when nothing is said,** also in drafts made before. “Bends” at zero follows the drawn line exactly.
666. **Side gullies are not places of their own.** They follow from the ravine and cannot be moved one by one.

### Styles of their own

667. **The kind of shop fronts is a setting of the city, not a consequence of the style.** Every ready style has a fitting one of five, and any can be combined with any. Old files keep the striped awnings.
668. **“No wood” is counted, not named:** a town where timber frames, logs and boards together make less than 20%, and no floor is jettied, builds no board houses and no straw roofs, not even in poor districts and by the port. So it works for own settings too. Old southern, desert, island and stone towns lose their board houses; they were a fault.
669. **Stone of the houses has a colour of its own.** Before, a town within brown logs had brown stone ground floors and bridges. In an old file it is taken from the walls, so nothing changes there.
670. **Blue on the white islands is left to the churches.** Domes and stair huts of the houses are white. As far as could be found, blue as the common colour is of the 20th century.
671. **The southern coast has cypresses, olives, jars and churches with a dome and a bell tower.** It used to have spruces and Gothic churches, left over from the half-timbered style. The dome is a compromise: there is no Romanesque basilica yet.
672. **Ready styles did change this time.** A saved city keeps its own colours and numbers. The panel shows the style it has most in common with.
673. **Market stalls keep their striped cloth in every style.** They are things, and own things by style are a matter of “Local objects”.
674. **Roofs have a side to the street.** Gables in the half-timbered, brick, Gothic towns, eaves in the south, the north, the capital and the Far East, free elsewhere. About one house in eight goes its own way, and a house too long for a gable keeps its ridge.
675. **Old files keep their roofs.** Without the new field the roofs lie as before; the shares of all new customs are zero by default.
676. **Yards are open holes, not drawings.** The roof has a real opening with arcades and a pool or a few plants below. Rooms around it are at least 2.2 m deep, so small houses have none. The arches are dark panels without a walk behind them.
677. **Ground floors of the desert are nearly blind.** One window in seven of the usual number.
678. **The wooden city stands on cellars.** The rooms are 1.2-1.9 m higher, with a covered flight of steps. Where the street has no room for the steps, the house stays down.
679. **Outer stairs and family towers are rare on purpose.** They need a free wall or a large house; about one house in fifty of the south has a tower.
680. **Three outlines of wall towers.** Square ones on the south, the islands, in the north, the mountains, the wooden towns and the Far East, narrowing ones in the desert, round ones elsewhere. A drawn or user-made tower with its own outline keeps it.
681. **Shacks, abbeys, mills and quarries have none of these customs.**
682. **The underside of the eaves and the back of a stepped gable are details now.** Gables to the street broke the budget of 600,000 base triangles in two styles. These faces cannot be made out from 620 m, so they are hidden there. The budget stays.
683. **A stepped gable stands over the front door and where a wall has more than 7 m before it.** Other walls get a plain one, but only in a town with a side for its roofs.
684. **“Far East” is the Japanese city now, and China is a style of its own.** The key `east` stays, so links and files open. Its posts are dark and its roofs calmer; red posts, grey brick and stepped fire walls went to China.
685. **The Balkan city stands for the Ottoman town house.** Stone below, white framed floors above, closed bays over the street, a wide low roof. Bays reach no further than the eaves over them.
686. **An Ottoman mosque has a half-round lead-coloured dome and one or two pencil minarets.** The porch with its row of small domes is left out: the plots have no room for it.
687. **Basilicas with round arches serve Tuscany and the southern coast.** This ends the compromise of item 671. Courses of two colours show only on bare stone, not on plaster.
688. **Fire walls stand between neighbours too.** About two thirds of the gabled Chinese houses have them. White and grey houses are mixed, which joins the north and the Huizhou region in one style.
689. **Tuscany has a family tower on about one house in nine.** That is more than a usual town had, but such towns are known for them.
690. **Both pages have one frame.** A bar at the top, settings at the left, the chosen thing at the right, zoom in the lower right corner. Before, the settings, the language and the card changed sides between the plan and 3D.
691. **A walk, a photo and the battle map are ways to see the city, as the plan is.** They stand in one switch and lead into each other. From the plan the wish goes in the address after the hash and is used once.
692. **A way that is not available stays in the bar and tells why.** A city from another program has no plan; “Plan” used to lead to the page of all plans there, which looked like a loss of the city.
693. **Language, graphics and help are under the gear.** They are set once. The button shows the flag, so that a person who cannot read the page finds the language.
694. **“Save” lists results, not modes.** The picture and the map for a tabletop are there too, although they open modes that the bar has as well: people look for them by what they get.
695. **The plans page has no “Save”.** Drafts are kept by the browser at once, and the file of a city is made in 3D.
696. **Photo mode hides the bar.** The frame has to be clean; “Exit” stays in its lower strip. The walk and the map lost their buttons to leave, because “City” in the bar does it.

**The plan and the city in one document**

697. **Two views, two addresses, one document.** `index.html` and `plan.html` have the same body and start the same script, so every old address works and the host needs no rewriting rules. No router library: there are two views.
698. **The city sleeps while the plan is open.** Its canvas is hidden with `visibility`, so the size and the WebGL context stay. It draws nothing; the price is memory.
699. **A city is kept when its plan is the same text**, either as it was asked for or as it was settled. Otherwise it is built anew as a whole; building only changed blocks would need stable numbers of houses.
700. **The camera stays after a change of the plan only for the same town** (name and seed). Another town gets its own overview.
701. **Edits of houses do not move to a changed plan.** Houses get new numbers there, so the app asks before they are lost, as it did before.
702. **Only the view on the screen writes the address and is connected to the server.** The assistant sees one page, as before; the talk is shared by both.
703. **The plan still loads without three.js.** The 3D part is fetched once the plan has been left alone for 2.5 seconds, together with the map made ahead.
704. **If a part of a renewed site is gone, the page loads as a whole** at the address that was asked for.

**Settings that can be found**

705. **Search shows the settings themselves**, not links to them. The heading leads to the section for those who want to learn the place.
706. **Main settings are five or so in the long parts only** (floors and walls, roofs, windows and beams, city walls, roads). A part with up to seven settings shows them all: folding two lines helps nobody.
707. **“All settings” tells how many folded settings differ from the style**, so that nothing changed is out of sight.
708. **Sections are named by what stands in the city.** “Walls” of houses and “Walls and towers” of the town looked alike; they are “Floors and walls” and “City walls” now. “Facades” is “Windows and beams”, “Trades” is “Shops and workshops”, “Sky” is “Weather”. Objects have a section of their own, and fences moved from the fortress to the streets.
709. **Word endings: the last two letters of a word of five or more letters may differ**, and exact matches stand first. That is enough for Russian and Polish without a dictionary for each language.
710. **The plans page has no search.** Its sections hold up to six fields. When 3D finds nothing, it tells what is changed on the plan.

**Two sides of the plans page**

711. **An open variant shows the settings of a city, not the conditions.** The same fields used to mean “six new cities” on the sheet and “this one with another land” in an open variant. To change the land of a variant, go back to the sheet.
712. **A setting changed in an open variant makes a draft**, as an edit on the plan does. The conditions of the sheet stay as they were.
713. **The camera in 3D stays by the land of the town** (seed, ground, site and side), not by its name as in item 700: a variant gets another name when it becomes a draft.
714. **The three steps are shown until a city was opened or they were closed.** The browser remembers it. There is no tour with pop-ups: they cover what they explain.
715. **On a phone the settings begin folded**, and the way back stands over the map.

**Objects with pictures**

716. **The pictures are drawn on the page from the models of the city themselves**, by the small painter that the server had for own models. Nothing is stored, nothing can go out of date, and the site without a server has them too. A picture takes about 4 ms; only those on the screen are drawn, in turns of 8 ms.
717. **One catalogue for every choice of an object**: the settings, “Add an object” and “Replace with” of a place, and “Instead of an object” of the own models. A click on a tile does the thing at once where there is nothing else to ask.
718. **In the settings a tile opens its tools below its row**: how many, place one, show in the city. A slider for each of 140 kinds at once was a wall of sliders.
719. **Pictures lie on a light ground.** Most objects are of dark wood and would drown in the dark panel.
720. **A closed group shows three of its objects**, so that it can be told what is inside without opening it.
721. **The address `/api/models/picture` is gone**: only the page used it.
722. **The kind of a bridge is decided in one place** (`bridgeKinds`): the choice for this bridge, then the setting, then “mixed”, which looks at how wooden the town is, at the length and at the distance to the market.
723. **Old files keep their look:** without a setting for bridges they get stone for roads and planks for footbridges.
724. **Shops need room:** 18 metres of length and 4.5 of width; otherwise the bridge is plain masonry and the card says so.
725. **The Chinese style keeps stone bridges**, as it is near the limit of triangles.
726. **Every window has its own light.** Its brightness and flicker are read from a tiny difference in the green of its glass, so no new data goes to the graphics card.
727. **Shop fronts are darker warm glass**, which glows at about a third of a window.
728. **Far lights only in the photo mode:** drawing all windows and things everywhere costs speed in large cities.
729. **A winter plant grows from the summer one:** the same stem, with boughs that fill the outline of its crowns. Only models are swapped, so snow still comes and goes at once.
730. **Snow on mountains in clear weather does not take the leaves:** it lies there all year.
731. **Market stalls stand in blocks of eight**, two rows back to back, filled from the middle of the square. About a third of the middle-sized squares have them along the sides instead. A block with room for fewer than four is left out.
732. **The flight is a chain of separate moves with a short dark between them**, not one long way: a way between two sights would have to pass through houses or look at nothing.
733. **Its way is always over what stands below**, looked up from the models themselves, or down a street where nothing hangs over it. Looking for the next move takes a few milliseconds of a frame.
734. **With reduced motion the camera stands still** at each place for seven seconds and only the views change.
735. **A removed tree is remembered by its place**, to ten centimetres. Its number changes with the style and with the number of trees, its place does not.
736. **Removing a tree rebuilds nothing.** The scene hides it, and objects do not move into the free place, so one click changes one thing.
737. **A click meets the tree's own shape**, not a circle around it, so a house can be picked below a crown. A tree in front of a house now takes the click. Vines, reeds and flower beds cannot be picked.
738. **The Mesoamerican city mixes two peoples on purpose**: twin shrines and talud-tablero of central Mexico beside combs and round towers of the Maya. One style with four forms of temple is easier to use than two styles that differ in details.
739. **A pyramid fills the largest rectangle of its plot that faces the street.** On a long plot it stands at the back behind a paved yard, because a stretched pyramid looked like a wall.
740. **The forms of a cathedral and a castle keep their names.** “Two towers” is a pyramid with two stairways, “Palace around a court” an old palace. Files and MCP calls did not change. A square or round tower stays a European one, since someone chose it.
741. **Dormers, turrets and mills are one switch for every style.** They gave away a European town under thatch. Painted bands are a share with colours of their own. Old files open with no bands and with dormers.
742. **Nothing there has wheels, iron or horses.** Every cart, anvil, horse and ship is swapped for a local thing; what the user placed by hand stays.
743. **An arena becomes a ball court, a domed hall a pyramid with four stairways.** Other large buildings keep their plans in plaster.
744. **Houses on a bridge are ordinary houses with shops.** The deck of the bridge is the ground they stand on, so every style, setting and sign works there without a second set of models. They are one to three floors high and a little deeper than before.
745. **Edoras served as a test, its name is not in the app.** The brief and the pictures stay in the local folder; only what the test showed to be missing went into the generator.
746. **A level place loses its hold on the land with distance.** Before, its slope of 0.27 was forced up to 170 m away, and on a steep hill the land ended there in a cliff. The same limit holds for streets: farther than 16 m from the place they leave their land by at most 12 m; with 6 m a street on a steep hill became a ladder.
747. **The scene widens to what the user drew,** up to 600 m. Woods, meadows and orchards do not count: they often run beyond the edge on purpose.
748. **Mountains of a plan carry snow from 130 m,** by the same setting as the mountains beyond the city, except in lands with palms, cypresses, jungle or desert plants. The usual value is 35%, so older plans with tall ridges get white peaks too.
749. **A great hall of logs is a hall, not a church.** The stone plan with towers and pointed windows stays for stone styles. The roof is of straw or turf when the houses have it, the colour still comes from “Castle and temples”.
750. **Horse heads are flat carved boards, dragon heads stay round.** So they look in old houses of the north, and two of them cost about as much as two dragons.
751. **Burial mounds are a kind of green,** not hills: the finest hill of a plan is 40 m wide at the foot, and the ground grid of the scene is too coarse for a mound of 6 m. They lie as meshes on the land and follow its slope.
752. **A slope in the town is grass or soil, not stone.** This replaces 242: the stone facing looked like paving, and nobody could take it away. It stays only where the bank is steeper than about 55 degrees.
753. **Paving between the houses ends at about 21 to 31 degrees, a street at 34 to 43.** Only on maps that name their lanes; on the others a gap cannot be told from a street.
754. **Famous cities are finished files, with their recipes beside them.** `node tools/cities.ts` builds them anew into `public/cities`. So they open in seconds and stay the same when the generator changes.
755. **Illian and Baldur’s Gate are laid out from descriptions, not traced.** The drafts of Illian made from maps of other people stay out of the repository. Sizes, shores and most streets are our own guess.
756. **Both are smaller than in the books,** about 2,400 houses each, so that they open on a weak computer too.
757. **No churches in Edoras and Illian,** their people have none; the plots stay empty.
758. **“Undo changes” in such a city takes its own changes away too,** such as the old wall of Baldur’s Gate. Opening the city again brings them back.

### Towers that do not run into each other
759. **The rule about towers now covers walls that the user builds or moves.** Until now only the walls of the map were sorted; the old wall of Baldur’s Gate lies on top of the map, so its towers stood inside others. Generated towns had no such case before and have none now.
760. **Only what would touch is left out.** On the map towers stand 7–14 m apart. By hand the user may put them closer; 4 m from stone to stone is the least, because roofs and feet reach out by about a metre and a half each.
761. **Who gives way.** What stands on the map stays. Then come the gates of the new wall, then its corners: first banks and ends, then the sharpest. A gate loses only the tower on the crowded side.
762. **The corner keeps its wish for a tower.** When the wall, the street or the other tower moves away, the tower comes back by itself. The editor shows only towers that stand, and says why one cannot be built.
763. **The size of a single tower is not checked.** Who makes one tower 1.8 times as wide does it on purpose.

### Churches, number of towers, original look
764. **Both settings belong to the conditions of a city, not to its look.** Houses take the place of a church, and streets and moats know where towers stand, so the city has to be laid out with them. A finished city of another generator has the button “Fewer towers” on each wall.
765. **Words instead of a number of towers:** none, few, as usual, many. A number would mean something else in every city. “Few” doubles the distance between towers, “many” makes it about 30 m. Banks of rivers keep their towers, the chain and the arches hold on to them.
766. **Without churches there is no monastery of its own accord either.** A monastery or a temple that is on the plan by hand stays, and in an open city a monastery counts as such; it is removed by a click.
767. **Edoras and Illian are laid out without churches now** instead of having them razed, which replaces 757: there are houses on those plots. The palisade of Edoras has few towers.
768. **“Original look” returns edits and settings of a famous city,** because both make up its look; this replaces 758. The hour and saved shots stay as they are.
769. **A saved file of a famous city knows what it began as.** It goes back to the original only while the map is the same; after the city has been laid out anew the button clears the edits as in any other city.

### Small things in the styles
770. **Market stalls follow the setting “Shop fronts”,** not the local objects: a market and the shops around it belong together, and one choice changes both. Striped stalls stay in the half-timbered city and the brick port.
771. **They are four kinds of their own,** so each can be put by hand in any city. What is set or replaced for “Market stall” holds for all of them. Stalls that a user has put stay as they are.
772. **No spruces among cherries and bamboo:** pines stand in their place, in and outside the town.
773. **Every mosque has a minaret.** On a plot too narrow for its usual place it goes to the corner farthest from the dome.

### Rare faults of the generator
774. **The survey now builds towns as the page does,** with mills, shipyards and monasteries (`tools/plans.ts … works`). Without them 7 of 3450 towns had a fault, with them 26 of 1380: most faults had been out of its sight.
775. **Faults are mended where they arise,** not by taking another seed when a check fails: a town must not jump to another shape when a user moves a slider.
776. **Sound towns stay as they are.** Each repair works only where the fault is; of 160 sound towns one changed, where the wall ran close by a mill. So a town whose walls cross is laid out a second time without its thin tongues, instead of smoothing every outline.
777. **Left alone:** about one town in 1000, most of them hamlets in a narrow place: a road that shaves a river bank below a castle, a castle gate 4 m from a wall.
778. **The check is milder in two places:** a street may touch the wall of a yard with its half width, and a road ends at a growth point when it is within 5 m of it.

### Ruins
779. **Ruins are a state, not a style:** a slider for the city, for a district and a choice for one building, over any style. A preset leaves it as it is.
780. **Two states:** abandoned (ivy, bushes, grass on the broken edges) and burnt down (soot, ash, charred posts, the chimney left). Houses of wood leave a frame, houses of stone leave walls with the holes of windows, often with one gable.
781. **Ruins lie together.** Neighbours fall together, by patches about 70 m wide, and the share holds for each district. Moving the slider up only adds ruins, those already there stay.
782. **Churches and the castle fall last,** after most of the houses. By hand any of them can be ruined at once. Buildings that the plan placed on plots of their own (monasteries, barracks, arenas) stay whole.
783. **Any other change builds a ruin up again,** as with ruins of drawn maps (591). Those maps keep their own look of ruins.
784. **Fallen city walls** go by stretches from tower to tower, each with one or two breaches; gates stay. The walls of a castle fall only at 100 %. One can walk through a breach, and in Foundry it is open too, as both follow the model.
785. **A ruin has no trade:** no goods at its door, no smoke, no sign, no mark in Foundry. Its walls in Foundry are cut from the model 0.8 m above the ground, below the windows, so the gaps are open and there is no door. Ruins of drawn maps go the same way.

### The wall of the old town
786. **Off unless chosen.** Cities made before stay exactly as they were (48 compared byte by byte). The choice shows only for walled cities of two or three eras.
787. **Only the last former wall stands.** With three eras the innermost one stays a street: two rings in a town of a kilometre would leave more walls than houses.
788. **The street moves to the outer foot of the wall,** where the ditch was; 6.5 m on both sides stay free of houses, as at the outer wall.
789. **Its ends go on** to the castle, the water or the wall of today, whichever is near and free. About a quarter of the ends still stop at a road, a square or a great building; there stands a tower.
790. **Gates stand on main roads.** A road along the wall, or two roads closer than 45 m, leave a gap instead. Side streets get a gate where the next one is over 90 m away, or where a wall longer than 150 m would have none. A few such walls, closed in by buildings, still have none; one walks around their end.
791. **Nearer than 62 m to the outer wall the old one is left out.** Otherwise a strip one house deep would lie between two walls.
792. **“Parts are left”** keeps most gates with a piece of wall on both sides, and a few pieces between them.
793. **It is a little lower** than the wall of today and gives no names to the signs in the streets: those lead out of the city.

## Measurements of the base version

Ashhill, 3780 buildings, 1920×1080, RTX 3050 Ti: 104 frames per second median, 36 in the worst 5%. A change of a setting is visible after 1.1-1.7 s, the longest interface pause is about 0.2 s. The frame rate on integrated graphics was not measured.

## Measurements after adding establishments

Ashhill on the same machine: 132 frames per second median, 108 in the worst 5%, about 2.0 million triangles together with the surroundings. An edit of one building is visible after 0.08-0.11 s, a general setting after 1.3-1.6 s. The usual interface pause is up to 0.2 s, once out of six it was 0.55 s.

A running walk through Ashhill: 357 frames per second median, 227 in the worst 5%, the longest frame 73 ms.

## Measurements after reworking the roads

The old and new builds one after the other on one machine, Ashhill. Loading 4.0-4.1 s against 3.8-3.9, the longest interface pause during it 0.37 s against 0.61 (the first launch of the browser is longer: 6.7 against 6.3 s). Overview: 87-99 frames per second median against 62. Close up: 104-115 against 110, in the worst 5% 53-102 against 78. Running walk: 385-417 against 169, but the longest frame 108-111 ms against 18. The spread between runs is large, so there is one conclusion: there is no noticeable slowdown. A change of covering is applied at once, without rebuilding.

## Measurements after adding objects

The old and new builds one after the other on one machine, Ashhill, 11 thousand objects. Overview: 98 frames per second median against 99. Close up: 103 against 114, in the worst 5% 87 against 101. Running walk: 208 median and 86 in the worst 5%, before 357 and 196; the longest frame 38 ms. Full readiness on loading comes 0.4-1.3 s later, but the city itself appears before the objects. The total amount of objects changes in 0.23 s, the width of main roads shifts the objects in 1 s.

## Measurements after adding terrain

Ashhill with standard settings, the same machine. Overview: 109 frames per second median, 95 in the worst 5%. Close up: 114 and 97. Running walk: 357 and 139, the longest frame 216-286 ms. The walk was compared with the build without terrain one after the other: 345-357 against 370-385, the longest frame 284-286 against 247 ms, that is, the long frame was there before the terrain too. A change of terrain is visible after 1.8-1.9 s, the interface pause is up to 0.18 s; floor height after 1.2-1.4 s. The frame rate with mountains was not measured.

## Measurements after adding night light and signposts

The old and new builds one after the other on one machine, Ashhill, night. Overview: 82-84 frames per second median against 97, in the worst 5% 67-68 against 82-83. Close up: 93-98 against 105-106, in the worst 5% 67-81 against 93-94. Running walk by day: 250 against 227, the difference is within the spread. Full readiness on loading is 0.7 s later, a house edit 0.20-0.22 s against 0.16-0.17, terrain 2.3 s against 2.2.

## Measurements after adding weather, water and graphics

Ashhill, day, clear, 1920×1080, runs of 2 seconds interleaved with the old build. The video card switched between two clock speeds, so only neighbouring runs can be compared. At the high clock, overview and close up: the old build 110 and 109 frames per second median, normal graphics 97 and 96, high 68 and 61. At the low one: old 51 and 54, simple 54 and 57, high 36 and 40. That is, simple is no slower than before, normal is slower by about 12%, high by 25-45%. Rain on normal graphics does not lower the speed: 70 and 71 against 68 and 68 without it. Snow and the walk were not measured separately.

## Measurements after adding styles and fantasy

The old and new builds interleaved, Ashhill, standard style, three runs each. Overview: 96-99 frames per second median against 97-98. Close up: 94-97 against 96-98. There is no difference. The new styles were compared with “Half-timbered” one after the other, at the low video card clock: “Dark gothic” 68 and 71, “Brick port” 69 and 66, gothic with elves at 100% 62 and 63, “Half-timbered” 61-69 and 61-72. That is, the new styles are within the spread. Gothic with mages fell on the high clock (105 and 99), there is nothing to compare it with. “Desert city”, “White islands” and dwarves were not measured for speed.

## Measurements after adding wooden, mountain and eastern styles

Ashhill, all styles one after another, 3 seconds each, together with the local objects. Overview, frames per second median: “Wooden city” 94, “Fjord” 105, “Mountain city” 106, “Far East” 110; for comparison gothic 97 and 110, “Half-timbered” 116. Close up: 100, 108, 109 and 114 against 105-108 and 115. That is, the new styles are within the spread of the former ones. The old and new builds were not compared with each other.

## Measurements of towns of our own generator

The same machine, a browser window not shown on screen, 1500×950, the place “River ford”, seed 5, one run each. Opening is counted from going to the address to the finished scene. Frames per second both from above and in the street 238-241: it looks like a limit of the browser, the headroom was not measured.

| People | Buildings | Opening, s |
|---|---|---|
| 5,000 | 1,066 | 6.5 (first launch of the browser) |
| 10,000 | 2,241 | 5.7 |
| 25,000 | 4,795 | 7.9 |
| 60,000 | 8,936 | 12.7 |

Streets and houses on the plan: 0.05-0.7 s up to 45 thousand people, up to 2.5 s for a town of 200 thousand.

## Measurements of opening speed

The same machine, a browser window not shown on screen, 1400×850, one run each. Illian, 8,000 houses, a view from sources: ready in 17.3 s instead of 22.7, on reopening in 9.6 s. A town of 30,000 people opened from the plan page: visible after 6.1 s, ready after 7.1 s.

