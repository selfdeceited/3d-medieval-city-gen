# User guide

The [README](../README.md) tells how to start the app.

The hosted site has no Claude, no MCP and no fetching of cities from watabou's generator by number.

The app is a web application that makes up medieval cities and shows them in 3D with configurable models. The plan is built by the app's own generator; maps from [Medieval Fantasy City Generator](https://watabou.itch.io/medieval-fantasy-city-generator) by watabou open too.

## Contents

- [Choose the language](#choose-the-language)
- [Find your way](#find-your-way)
- [Make a city](#make-a-city)
- [Open a city from watabou's generator](#open-a-city-from-watabous-generator)
- [Plan a city](#plan-a-city)
- [Change the plan](#change-the-plan)
- [Big buildings and what a city gets by itself](#big-buildings-and-what-a-city-gets-by-itself)
- [Look and style](#look-and-style)
- [Edit buildings and objects](#edit-buildings-and-objects)
- [Change things by words](#change-things-by-words)
- [View and walk the city](#view-and-walk-the-city)
- [Take photos](#take-photos)
- [Make a battle map for tabletop games and Foundry](#make-a-battle-map-for-tabletop-games-and-foundry)
- [Export and save](#export-and-save)

## Choose the language

The app has nine languages: English, Russian, German, French, Spanish, Portuguese, Polish, Chinese and Japanese. To choose one, press the button with the flag and the gear at the top right, on either page.

## Find your way

The plans page and the 3D page have the same frame.

**At the top** is one bar:

- the name of the city;
- the ways to see it: **Plan**, **City**, **Walk**, **Photo** and **Battle map**. You can go from any of them to any other, also from a plan right into a walk. The city waits while you are in its plan: if you change nothing, it is back at once, just as you left it. A city from another program has no plan, so “Plan” is off there;
- **“New city”**: a new city, one of three famous ones (Edoras, Illian, Baldur’s Gate; once you change something in it, “Original look” brings it back as it came), a file or an example; on the plans page, variants to choose from;
- **“Save”** (in 3D): the city file, the 3D model, a picture, a map for a virtual tabletop;
- **AI** opens the assistant. A second click or Esc folds it;
- **the flag and the gear**: language, graphics, mouse and keys, links.

**At the left** are the settings by sections. A second click on a section hides them. In 3D a section shows its main settings first; “All settings” unfolds the rest and tells how many of them you have changed. **At the right** is the card of what you have chosen: a house, a street, a gate. **In the lower right corner** of the map is the zoom; in 3D the whole city, the names and the time of day are there too.

**To find a setting**, type a word into the field above the sections, or press `/` first. It looks through settings, their choices, styles, buildings of the city, objects and graphics. What it finds can be changed right there; the heading over it opens the section. Endings of words do not matter.

## Make a city

**“New city”** creates a new city in the app's own generator: size, place, walls, castle, harbour, name and seed. Without a name, the city names itself. Detailed settings and drafts are on the plans page.

**Name of the city.** “Plan” in 3D opens the city's plan, with the “Name of the city” field on the right. Type a name and press Enter: it is saved in the draft and in the address.

## Open a map from Canvas of Kings

This app has no connection with [Canvas of Kings](https://store.steampowered.com/app/2498570/Canvas_of_Kings/) or its developer; it only opens the maps you made there. Open the `.mommap` file with the “Choose file” button in the “New city” window, or drop it on the window. Every house, also those of quarters and roads, stands where it was drawn, with a roof of its kind: tiles, shingles, straw. Walls, palisades, gates, bridges, water, fields and trees are taken from the map too. A tower that you put on a house is a turret on its roof, with its own shape and size; one that stands apart is a tower of that shape. A closed wall is a solid part of the castle: a paved platform with battlements, on which houses, towers and catapults stand. Squares keep the surface you painted: cobbles have a soft edge with the roads over them, slabs lie in even rows, and wood is a deck of planks. Roads keep their drawing as well: dense paving with a clean edge, scattered cobbles, gravel, a cart road, a footpath or two ruts, each as wide as it was drawn. “Roads and squares paved as on the map” in the “Roads and squares” tab of “Streets” turns this off.

Raised plots become terraces, with cliffs where the map has them, and stairs climb them. One unit of height is 3.2 metres; the relief slider in the land settings changes that for the whole city. Stalls, tents, goods, carts, boats, ships, wells, cattle, bushes and flags stand where they were drawn, garlands hang over the streets from wall to wall, and ruined houses are ruins. The program adds nothing of its own to squares, jetties, shores and fields of such a map. People, birds, furniture and other small things are left out.

After opening, the city can be edited and saved like any other. Click a thing to move or remove it. Any change to a ruin builds the house up again.

## Open a city from watabou's generator

This is a collapsed section in the “New city” window. Open a city by its features (“By features”), by a permanent link (“By link”) or from three examples (“Examples”). A JSON file (in the generator: right button, Export, JSON) opens with the “Choose file” button.

**The bridge to the generator.** A browser does not let a page read data from another site, so the local server fetches the city: it opens the generator in a hidden Edge or Chrome window and saves the generator's own export. The request is made only on your command and takes 5 to 7 seconds. Without the internet, files and examples work.

## Plan a city

The plans page (`/plan.html`, linked from the “New city” window) belongs to the app's own generator.

### New cities and the open city

The page has two sides, and the words at the top of the settings tell which one you see.

- **Conditions of new cities.** The page shows six variants. Each change of size, land or walls builds all of them anew; “Other variants” shows six more.
- **The open city.** Open a variant, and the settings change this city only. Its land stays. With the first change it becomes a draft, and the variant itself stays on the sheet. “New city” at the top leads back to the conditions.

On the first visit three steps over the variants show the way. They go away once you open a city or close them. On a phone the settings are folded into a strip of icons, so that the map is seen first.

### What the plan contains

It builds the frame of the city: terrain, roads, bridges, fords, walls, gates, castle, harbour and districts, and inside them lanes, plots, houses, yards, churches and fields. The road to the castle arrives right at its gate, and an open space is left in front of it; houses on slanted plots stand straight.

The site is made up of sea, river, terrain and sources, and there are 18 ready combinations. The city grows from one or several growth points.

You can take a brief modelled on a real city: Budapest, Tbilisi, Istanbul, Prague, Lübeck, Siena, Fez, Kanazawa, Bukhara, Vilnius, Naples, Copenhagen, York, Kazan, Tyre, Kyoto. All are no later than the 16th century.

The page address repeats the plan.

Checking hundreds of plans: `node tools/plans.ts cape 40`, random combinations: `node tools/plans.ts mix 40`. Comparison with real cities: `node tools/towns.ts`, results in [generator/references.md](generator/references.md).

### Streets and houses

The sliders are “Building density” (from 30 to 200%), “House size” and “Lane width”, and there is a choice of the “Old centre” (“Crooked lanes” or “Straight ancient grid”). The sliders do not move roads or walls.

Towns of fewer than 8,000 people have the box “Compact small town” on the “City” page. It is on for new towns: 1,000 people live on about 7 hectares instead of 16, lots are narrow, houses stand almost wall to wall, and yards around great buildings are small. Without it a small town is loose, with large gardens. Saved drafts and old links stay as they were. The box is also there in an open draft: the land stays the same, the castle and the centres move nearer to the market or away from it, and what stands on a hill, by the water or was put by hand keeps its place.

“Long houses around yards” sets the share of blocks that long, bent houses close around a common yard with a way in. It is 0 at first. Small and steep blocks keep separate houses.

In a draft, density can also be set for a single district: click a district on the plan or in the list; “Same as the city” returns the common value.

The “Open in 3D” button builds the city in the scene; its address can be saved.

Check: `node tools/fabric.ts all 4`, `node tools/fabric.ts towns 1`.

### Character of the districts

Merchant by the market, rich by the castle and higher up, craft by the water and gates, poor on the outskirts and steep slopes, port by the jetties. The character affects the size and height of houses, stone or thatch, workshops, shops, warehouses and things in the yards.

On the plan it is the colour of the houses, and the character of a selected district can be changed. In 3D, change the character in the building card on the district tab; the “Difference between districts” slider weakens the difference.

### Stairs

Lanes steeper than 14% become stairs; on the plan they are hatched. The “Stairs on lanes steeper than” slider in the road settings changes the threshold, and its end position removes the stairs. MFCG cities have no heights or lanes in their file, so they have no stairs.

## Change the plan

### Move and add places

In an open variant, the marks of the market, castle, harbours, roads in, parts of the city, rivers and bridges can be dragged with the mouse, a finger or the arrow keys. The “Add” bar under the plan puts new places: a second harbour, another market, a monastery, a hill, a river, a bridge.

After the first bridge edit, roads cross rivers only over the given bridges, and a slider changes the width of a bridge.

The variant then becomes a draft, and everything else in it stays where it is. If a place has nowhere to stand, the edit is not accepted and the reason is given. Ctrl+Z undoes.

Drafts are on their own sheet, “New cities” on the next one, and the die at the bottom right shows other variants.

Check of random edits: `node tools/edits.ts 9`.

### Zoom the plan

The “+” and “−” buttons, the wheel or the keys +, − and 0. A zoomed plan is moved with the mouse. Claude sees the same part that you do.

### Islands

The places “Island off the coast” and “Island in a river”, and a castle on its own island. In a draft, an island is placed by clicking on water and moves with everything that stands on it. A bridge crosses a narrow strait, a ferry a wide one.

### Canals

Use the “Canal” button in a draft or the `canals` list in the conditions. The city grows on both sides of a canal, streets and stone embankments run along the water, and bridges stand where a main street crosses the canal, plus a few more so that every island can be reached. The “Bridges over canals” slider (`spans`) changes the spacing of the bridges; the bridges themselves can be moved, removed and named.

### Main streets and border

Use the “Main street” and “Border” buttons in a draft or the `avenues` and `outline` lists in the conditions. This is how a plan is carried over from a ready map: the streets follow their lines, the city takes the land inside the border, and the population is counted from the area. The first click on “Border” fixes the current edge of the city; after that its points can be dragged.

### Squares and buildings

Use the “Square” and “Building” buttons in a draft or the `squares` and `halls` lists in the conditions. A square can have any shape, and the market takes the first of them. A building needs room, and its model is taken from the library together with its size: the plan keeps the ground under it free, and in 3D it stands exactly there.

### Hills and ridges

A hill in a draft has a height and a radius, and also a form: a rounded, flat or sharp top or a crater, steeper or gentler sides, crags and spurs, a stretch and a direction. The “Ridge” button of the “Nature” group draws a chain of hills or mountains through several points; it has a width, a height, the same form and a name of its own. Nobody builds on very steep sides. The place “Under a mountain ridge” puts a ridge behind the city at once. In the conditions these are the `hills` and `ridges` lists. The 3D scene reaches as far as the hills and ridges you drew, up to 600 m beyond its usual edge. Mountains from 130 m high carry snow; “Snow on the peaks” under “Nature”, “Terrain” changes how much.

### Ravines, oxbow lakes and backwaters

The “Ravine” button draws a steep gully, with or without a stream at the bottom. Houses keep out of it, and main roads cross it on bridges; over a deep one it is a viaduct. The ravine winds between its points, the “Bends” slider tells how much. In every bend the outer side is steep and the inner one gentle, and long ravines have short side gullies. The “Oxbow lake” button sets the narrow bed of a former bend: point beside a river, and it takes the shape of the river's bends; its points and its label can be dragged. The “Backwater” button sets a quiet bay in the bank of the nearest river. A river has a slider for the height of its banks. The places “Winding river with oxbow lakes” and “Ravines above a stream” have all of this from the start. In the conditions these are the `ravines`, `oxbows` and `backwaters` lists and the `banks` of a river. Water is level everywhere, so a ravine with a stream is always cut down to the water, on a high hill deeper than you asked.

### Parks and ponds

Use the “Park” and “Pond” buttons in a draft or the `greens` and `ponds` lists in the conditions. A park can be turned into a meadow or a graveyard and named. Houses and streets go around them, a park moves together with its ponds, and the water in a pond stays at its own height, even on a hill.

### Woods, orchards, tournament grounds, army camps and burial mounds

Use the “Woodland”, “Orchard”, “Tourney ground”, “Army camp” and “Burial mounds” buttons in the group “Nature” of a draft, or the same kinds in the `greens` list in the conditions. Each is drawn through several points, and the panel can turn one into another.

- A wood is thick with trees and has an uneven edge and glades. Roads go through it.
- An orchard has fruit trees of one kind in even rows. It can stand inside the walls too.
- A tournament ground gets lists with stands, a ring for fights on foot, targets and the tents of the knights. The lists need at least 60 by 45 m.
- An army camp gets rows of tents, the commander's tent, wagons and horses. A larger one also has a palisade with a gate and watchtowers.

- Burial mounds are round hills of turf with doors of stone and white flowers. A strip 20 m wide along a road gets one row that looks at the road, from 34 m there are two rows with a path between.

A road comes to the camp and to the tournament ground by itself. If a road or a wall cuts one of them in two, the larger part stays.

### Large castles

Use the “Large castle” button in a draft or the `castles` list in the conditions. Draw the outer wall through several points: yards, inner walls with gates, the keep, stables, stores, a chapel and a way through them come by themselves. The panel sets the name, the number of yards and bastions instead of towers. A city can have four castles. The castle that the city chose itself gets its own outline with one button. A moat is dug only around the main castle.

To repeat a castle you know, lay out its inside too. The “Castle wall” button draws an inner wall through several points; it gets a gate by itself. Buildings and green places that you put inside the outer wall belong to the castle, and a building of the form “Fortress” becomes its keep. In the panel, leave towers only at the corners and tick “Only my own buildings and gardens inside”, so that the castle adds nothing itself. The chat can do all of this too, and it can also place each tower.

### Marshes and causeways

Use the “Marsh” button in a draft or the `marshes` list in the conditions. A rough outline will do: the city, squares, parks and water stay dry. A marsh has no houses or fields; it has pools and reeds, and main roads cross it on a stone causeway. The length of the causeway is shown in the plan's information.

### Shore

Use the “Jetties”, “Breakwater” and “Ferry” buttons in a draft or the `wharves`, `moles`, `ferries` lists in the conditions.

- A line of jetties is drawn along the shore, and small jetties with boats line up on it by themselves.
- A breakwater is stone in 3D, with a lighthouse at the far end; you can walk along it from the shore.
- The “Lighthouse” button of the “Port” group puts up a lighthouse on its own, also on a cape far from the houses; a road comes to its door. At night two beams turn around the lamp and run over the water; the “Lighthouses” choice next to the other lights of the night can make it a flickering fire or a steady light. In 3D a lighthouse is also among the objects of the harbour, in four looks.
- A ferry needs two points on different banks: landings with a shelter are built there, a barge stands at one of them, and roads come to both.

### Large port

Use the “Quay”, “Shipyard”, “Fort” and “Chain” buttons in a draft or the `embankments`, `docks`, `forts`, `chains` lists in the conditions.

- A quay is a stone wall with a paved walk, steps to the water and lamps.
- A shipyard finds a level shore by itself.
- A fort stands on the shore or in the water.
- A chain closes the entrance to the harbour.

Cogs, carracks and galleys stand at the jetties, the quay and in the roadstead. New seaside cities with a harbour get a quay by themselves from 6,000 inhabitants, and a shipyard from 10,000.

## Big buildings and what a city gets by itself

**Palaces and other big buildings.** There are twenty ready kinds: palace with a forecourt, palace with an inner court, great hall, round hall, town hall, manor, inn, fortress, temple, monastery, barracks, arsenal, covered market, guild hall, customs house, granary, leper house, domed temple, arena, lighthouse. A building can be up to 300 m long. The kind is chosen by itself from the name and size, or by hand on the plans page; neighbouring buildings differ in towers, roofs and stone. In styles with great buildings of logs (wooden city, northern fjord) the great hall is a long hall with a porch on carved posts, a stone terrace and stairs.

**Monasteries.** A church, a yard with a covered gallery, wings, a gate, vegetable beds, an orchard and a fence. A city of 5,000 inhabitants or more gets a monastery by itself, from 15,000 two. You can move it, remove it or put it outside the city, and the road to its gate is laid by itself.

**Round hall.** A stone hall in the shape of a circle: tall windows between buttresses, a high pointed roof with a lantern and a porch. A large one has a lower walk around it, some have battlements, and on a long plot it gets side wings. It needs 16 m each way, 36 by 36 m is usual. There is a “Round hall” button in the “Buildings” group, and a name such as “Round hall” chooses this look by itself.

**Arena and domed temple.** The “Arena” button of the “Buildings” group puts up rows of seats around a floor of sand, with two passages you can walk through, a seat for the lord of the city and flags in the colours of its arms. When it is about twice as long as wide, it is a race track with a wall and turning posts in the middle. It can stand in the city or outside the walls. A domed temple is round, with seven towers and a porch. Neither appears by itself: they are put on the plans page or by words.

**Moats, barracks and arsenal.** Moats by the walls and around the castle are dug into the ground: with water and dams on level ground, dry on a slope, with drawbridges at the gates. Barracks stand around a parade ground, and there are cannons in front of the arsenal. A new city gets them by itself according to its size; on the plans page moats can be chosen or removed.

**Wall of the old town.** A walled city of two or three eras had a wall before it grew. “Wall of the old town” in “Fortress” on the plans page says what became of it: pulled down, with a street in its place, parts left, or standing. It then runs between the old quarters and the new ones up to the river, the castle or the wall of today, with gates on the main roads and a street along its foot.

**Towers and churches.** “Towers on the walls” in “Fortress” on the plans page sets how many towers the city wall gets: only at the gates, few, as usual or many. Banks of a river keep theirs. Without the tick “Churches” in “Buildings” the city has no cathedral, no parish churches and no monastery of its own accord; houses take their place. What you put on the plan by hand stays. The tick is in the “New city” window too.

**Trade and mills.** A covered market with stalls, guild halls by the square, a customs house with scales, a granary and water mills on rivers. A new city gets them by itself according to its size; on the plans page they are in the “Trade” group.

**Surroundings.** Inns and shacks of the poor stand outside the gates; away from the city are a leper house with a chapel and a quarry that you can go down into. A new city gets them by itself according to its size; the “Outside the gates” choice is in the “Fortress” section.

**Suburbs and villages.** Houses before the gates come by themselves. On the plans page the “Suburb” button of the “Parts” group draws one of any shape, by points, and the panel of a suburb that came by itself turns all of them into outlines. A village takes a click in the fields: a road comes to it, and it has yards, a church and a name; the number of houses is set in its panel. A new city of 1,500 people or more gets one to three villages by itself. When a city is made from a map, the suburbs and villages of the map are traced too.

**Arms.** On the “Arms” tab the coat of arms is shown large, and the “Make one up with AI” button asks Claude for a new one, with or without your wish. Each city gets its own arms already on the plan: they hang on the gates, the towers and the town hall. The field, division of the shield, figure and colours are changed in the “Arms” section or by words.

**Different cathedrals and castles.** Four kinds of cathedral and four kinds of castle. The city chooses them itself, and the kind can be set in the buildings section and in the building card. Big buildings follow the style of the city.

**Small things on the 3D page.** A click on a palace, town hall or other big building changes its ready kind. Drawbridges can be raised, and the chain at the harbour entrance lowered. Named bridges have boards, and mill wheels turn with the current.

## Look and style

### Models and styles

There are sixteen styles (half-timbered, southern coast, northern land, stone capital, desert city, white islands, brick port, dark gothic, wooden city, northern fjord, mountain city, Japanese city, Chinese city, Balkan city, Tuscan hills, Mesoamerican city) and settings for houses, roofs, facades, the castle and temples, walls, trees and colours. The “Shuffle” button changes the houses but not the plan. Shops follow the style too: striped awnings, plain cloth over arches, sails on poles, wooden hoods or short curtains (“Houses”, “Shops and workshops”, “Shop fronts”). In the Mesoamerican city the temples are stepped pyramids (two stairways to a red and a blue shrine, one steep pyramid with a high comb, a round one or steps on all sides, or a long low house), the castle is a palace around a court or a citadel with a pyramid, and an arena becomes a court for the ball game. “Facades” has painted bands on the walls and a switch for dormers, turrets and mills on roofs; both work in every style. The colour of bare stone on houses and bridges is set apart from that of the town walls.

Styles also differ in the shape of the houses. “Gables” puts steps, curves, dragon heads or horse heads on their ends. Under “Roofs” you choose whether gables or eaves face the street, and how many flat-roofed houses have a yard inside or vaults. Under “Windows and beams” there are stairs outside, living rooms over a cellar, galleries, bays over the street, family towers and the windows of the ground floor. Under “Walls” the towers can be round, square or narrowing upwards.

Temples have a style of their own under “Castle and temples”. In the wooden city two of them fit well: “White stone with onion domes” turns every church into white stone, and “White-stone cathedral, tent-roofed churches” leaves the parish churches of logs. The castle and the walls stay of logs either way. The card of a church has “Temple style” for this one building.

### Fantasy

An elven city, a dwarven one or a city of mages on top of any style. The degree goes from 0 to 100%: first colours, then houses and towers, and finally wonders. A district and a building can have their own degree.

### Terrain

A city on a hill, on a plateau, on a slope, at the foot of a mountain or in a valley. You can set the height difference, the side, snow on the peaks, and the height and steepness of the hill under the castle. In cities from the app's own generator the plan sets the hills, and in 3D you change their height and the mountains beyond the city. Neighbouring districts rise together with the castle; at 100% steepness it stands on a rock and the city stays below.

### Trees, orchards and flowers

What grows depends on the place: willows by the water, poplars and oaks along the roads, fruit trees in the yards, birches, oaks or pines in the woods, flowers on the grass. The “Kind of trees” setting changes the character of the whole land, from palms to birches and spruces.

The “Orchards and vineyards” slider turns a part of the fields into orchards, from none to all. Apples, pears, plums and grapes grow there, in the south oranges and olives. The plan of the city stays the same.

On high graphics, grass grows up to 160 metres around the place you look at, with ferns below the trees, patches of wild flowers and tall grasses in open meadows.

### Roads

Main roads, streets, the square and country tracks are set separately: cobbles, setts, stone slabs, brick, gravel, earth or planks, their own colour, width of the main roads, wear and kerb. They change at once, without rebuilding.

**Soft edges.** “Softness of road edges” and “Softness of square edges” set how far paving melts into what lies beside it. 0% is a clean cut, 25% is the usual look, and at 100% the stones thin out over about four metres to each side. A soft edge has no kerb.

**One square.** Click a square in the city: its card has the paving, colour, softness of the edge and “Roads run over it” for this square alone. With the last one the streets are seen across the square. The “Reset” button beside a setting returns it to the general value. Where squares lie on one another, a click takes the upper one.

**One road.** Roads and streets work the same way: click one, and its card has the paving, colour and softness of the edge for this road alone, along its whole length. Pavement between the road and the houses beside it changes together with it. This works for main roads, for the streets of cities from the app's own generator and of drawn maps, and for streets that you laid yourself. City files from Watabou name only the main roads, so there all other streets keep one common setting.

### Bridges

“Streets” → “Bridges” sets what bridges are built of: stone, brick, stone with shops on it, planks on posts, planks under a roof, a high timber arc or ropes. Bridges for carts and footbridges are set separately. “Mixed” chooses for each bridge: the more timber in the town, the more timber bridges, and one bridge near the market may carry shops. The houses on it are the same as in the town and change with its style.

Click a bridge to give it a kind of its own. Shops need a bridge at least 18 metres long and 4.5 wide; a smaller one stays plain.

### A single tree

Click a tree or a bush and press “Remove” in its card, or the Delete key. Nothing else in the city moves. To bring it back, click the place where it stood; the card there can also bring back all removed trees at once. The city file remembers them, and they stay away in walks, pictures and exports. For fewer trees everywhere use “Nature”.

### Weather, wind and water

- **Weather and wind:** clear, cloudy, rain, thunderstorm, fog or snow. Rain wets roofs and paving, snow settles on top, and broad-leaved trees, bushes, orchards and vineyards stand bare until it is gone. Wind sways trees, flags and laundry, and drives clouds and smoke.
- **Water:** flow of rivers, waves, foam at the shore, water level. Where a river runs fast, it foams at the piers of bridges, at water gates and at mills; with the flow at zero this foam is gone. Cities by the sea have high and low tides, which depend on the time of day.

### Graphics

Under the gear at the top right: simple, normal or high (trees with leaves and bark, grass, shadows in corners, glow, reflections in water, sharp shadows), separate effects and the colour of the picture. The choice is kept in the browser. An address with `?graphics=simple`, `normal` or `high` sets the level at once.

### Night

Lamps, braziers and bonfires light the paving and walls around them; brightness and darkness are set in “Weather” → “Light at night”. Windows are lit with different strength and flicker a little; with “Motion” off in “Graphics” they stand still.

### “Paper” filter

A city drawn by hand: ink outlines, pale paints, an old sheet. “Old engraving” draws the same in ink alone with hatching. The strength of the outline and the old edges are adjustable. The filter is chosen in photo mode, in “Graphics” under the gear and separately for the battle map, from which it goes into the picture and into the scene for Foundry.

### Names and labels

The “Names” button shows the names of the city, districts and streets. Cities from the app's own generator get names by themselves: after a bridge, cathedral, castle, earth wall, bank or those who live there. A district, a gate, a street, a square or a hill can be renamed on the plans page: select it and type a name; an empty field brings the usual one back. Streets are listed in the “Streets” tab, and on a plan zoomed in a click on a street chooses it. “Name on the map” in the “Nature” group names any other place, such as a bay or a heath. Own names go before the others in 3D and stand on signposts, in the compass and in notes for Foundry. When walking, the compass names the street and district. Turned-on labels also go onto the battle map.

## Edit buildings and objects

### Trades

**Ruins** (Style → Ruins) put a share of the houses in ruins, abandoned and grown over or burnt down. They lie together, as after a fire; churches and the castle fall last. “Fallen city walls” breaks down stretches and towers of the walls and leaves breaches. Click a building to ruin it alone or to build it up again, and set a district apart in its settings. Any other change of a ruin builds the house up again.

Stalls on the markets look like the shops: “Shop fronts” gives them striped awnings, plain cloth, sails on poles, plank roofs or short curtains.

Twenty types: workshops, shops, taverns, a hospital, a school, a town hall, a bathhouse and others. Their shares are adjustable, and a list in the panel leads to a building.

### Buildings

A click on a building changes its use, floors, walls, roof, the turret on it (its shape, size and the steepness of its roof) and colours; the second tab changes the whole district, the third the objects around it. The building outranks the district, the district outranks the city, and everything can be brought back.

“Move” in the card puts a house elsewhere, “Remove” or the Delete key takes it away. A click on its empty place offers to bring it back.

A click on a tower of a wall, a gate or the castle changes that tower alone: its height, width, top and the steepness of its roof, or removes it. The steepness of all tower roofs is set in “Walls and towers”, that of the turrets on houses in “Facades”.

### Walls and fences

A click on a city wall, a castle wall, a palisade or a fence takes it in hand. Handles appear at its corners:

- drag a corner to move it, or a plus between two corners to make a new one; the arrow keys move the chosen corner by a metre, with Shift by five;
- “Fewer towers” removes every other tower of this wall, also on maps of other generators;
- a click on a corner lets you remove it, or put a tower there and take it away; next to another tower or a gate there is no room for one, and the line above the buttons says so;
- “Remove this stretch” makes a breach where you clicked; “Remove the wall” takes all of it, and a click on its place brings it back.

Height, thickness, material, battlements (square, swallowtail, pointed, rounded or none) and roundness belong to this wall alone. A fence can be of planks, pickets, wattle, rails, a hedge, a low stone wall or iron railings. “As on the map” takes all changes of one wall back.

“Draw a wall” in “Fortress” → “City walls” and “Draw a fence” in “Streets” → “Fences” build new ones by clicks; a click on the first corner closes the ring. Towers that would run into others are left out, so a new wall simply joins a tower of the old one. Gates appear where streets cross the wall, a river gets a water gate or a boom, and nothing is built in the water. Houses in the way of a wall go and come back with it; a fence itself stops at houses and streets.

The same sections hold the settings of all walls and all fences at once. Solid blocks of a drawn castle only change their height, material and battlements, or go away.

### Objects

There are more than a hundred kinds; some depend on the style (camels in the desert, cannons in the port) and on fantasy (telescopes for mages). They stand where they belong: cranes, crates and boats by the jetties, barrels in a tavern yard, an anvil by the smithy, stalls in rows on the square with lanes between them, lamps along the roads, haystacks in the fields.

The “Objects” section is a catalogue with pictures drawn from the models themselves. A closed group shows three of its objects and how many stand in the city; the field above finds an object by a word. A click on a tile opens what can be done with this kind: its number, down to zero, “Place” to put one with a click in the city, and “Show in the city” to go from one such object to the next. The total number and the number of each group are there too.

A click on an object in the city opens the list of its place: turn, move, replace, remove (or the Delete key), add an object, remove all, bring back. Replacing and adding use the same catalogue.

## Change things by words

The AI button in the bar at the top of both pages opens the “What to change?” field. The question mark beside it explains what it is and how it works. Write “give this house a blue roof” or “add a market across the river”, and Claude does it before your eyes. More in [Claude and MCP](claude-and-mcp.md).

## View and walk the city

**Viewing.** The left button moves, the right one rotates, the wheel zooms. The time slider changes the light, and windows light up at night. The “Time runs” button moves it by itself: a day in two minutes.

**Walking.** The “Walk” button puts you in the street in front of the selected building. WASD or arrows: walk, Shift: run, mouse: look. The first Esc frees the mouse, the second returns to the overview.

**Signposts.** At crossroads, the square and the gates stand posts with the names of places; their boards point along the right street. When walking, a compass at the top shows places and distance (key C).

## Take photos

Press “Photo” at the top or the P key. The city fills the screen, only time, weather and filter remain of the settings, and calm music plays.

- “Save picture” saves a clean frame as PNG, at least 3840 pixels on the long side.
- Lit windows, lamps and small objects are drawn up to the horizon here; elsewhere only the near ones are, for the sake of speed.
- Without mouse movement the controls disappear.
- The camera can be locked, and a viewpoint can be saved as a shot (up to 12, from above and in the street) and returned to.
- “Flight” lets the camera go by itself: around the city, down a street, over the river and the roofs, around the cathedral or the castle, up from the square. Drag the view or turn the wheel to take over at any moment.
- Esc or “Exit” closes the mode.

## Make a battle map for tabletop games and Foundry

### Battle map

A view strictly from above for a virtual tabletop. Set the cell size in metres, the board size in cells and the number of pixels per cell, move the city under the frame and save a PNG. The city can be rotated and the grid removed.

### Scene for Foundry VTT

A button in the same mode saves an archive with the map, walls, doors, lamps and markers of places, streets and districts. Yards and gates are open, roofs are visible, and what is behind houses is hidden.

Put the `city3d` folder from the archive into the Data folder of your Foundry, then import the scene file into an empty scene (right button, Import Data). It suits versions 12–14; the details are in the archive.

## Export and save

**Saving.** “Save” → “City file” writes the map, settings, edits, time, camera angle and shots into one file. It opens in the same place as maps.

**Model export.** “Save” → “3D model” saves the whole city to a GLB file for Blender, game engines and other programs. Buildings, fortifications, bridges, trees, objects, ground and water are in it as separate groups.
