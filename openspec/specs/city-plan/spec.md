# city-plan Specification

## Purpose

Builds the plan of a medieval or fantasy city in metres from a brief: from land, water and roads to walls and districts, with a repeatable result and with pinned conditions kept.

## Requirements

### Requirement: Brief
The system SHALL build a plan from a brief that states the site, the population, the age of the city and the seed, and SHALL reject a wrong brief with a clear reason.

#### Scenario: Repeat
- **WHEN** the same brief with the same seed is built twice
- **THEN** the plans are completely identical

#### Scenario: Wrong value
- **WHEN** the brief names an unknown site or a negative population
- **THEN** no plan is built, and the reason names the field and the allowed values

### Requirement: Site of the city
The system SHALL compose the site from independent landmarks: sea, river, relief and springs, SHALL offer ready combinations and SHALL store land heights and water depth.

#### Scenario: Cape with a cliff
- **WHEN** the cape with a cliff is chosen
- **THEN** the city is surrounded by sea on three sides, there is at least one road in from the land, and the castle stands on the high side by the cliff

#### Scenario: Harbour by a river
- **WHEN** the brief has both a sea and a river
- **THEN** the river flows into the sea near the city

#### Scenario: Refining a set
- **WHEN** a ready site is chosen and a different relief is given separately
- **THEN** only the relief changes, and the other landmarks of the set are kept

### Requirement: Roads
The system SHALL lay roads from the edges of the map to the market, the harbour and the castle, taking slopes and water into account, and SHALL merge roads that are close to each other.

#### Scenario: River
- **WHEN** a road crosses a river
- **THEN** there is a bridge at that place, and outside bridges no road runs on water

#### Scenario: Connectivity
- **WHEN** the plan is built
- **THEN** the market can be reached by roads from every gate

### Requirement: Size of the city
The system SHALL derive the area of the city from the population.

#### Scenario: Ten thousand inhabitants
- **WHEN** 10,000 inhabitants are given
- **THEN** the area of all parts of the city together differs from the historical norm for this population by no more than a quarter

### Requirement: Walls and growth
The system SHALL run walls along the edge of the buildings, tied to the shore and the cliff. In a city with several eras of growth, a street SHALL run where the former wall stood, and there SHALL NOT be fragments of the wall inside the city.

#### Scenario: Closed wall
- **WHEN** the city is surrounded by a wall
- **THEN** the wall together with the shore or the cliff closes the city off, and there are gaps only at gates and water

#### Scenario: Old city
- **WHEN** the brief has two or more eras of growth, walls and at least 1,000 inhabitants
- **THEN** the nucleus is visible on the plan, and a street runs where its wall stood

#### Scenario: Clean centre
- **WHEN** the city is opened in 3D
- **THEN** there are no pieces of fortress wall between the houses inside the city, except the castle wall

### Requirement: Districts
The system SHALL divide the city into districts whose borders follow roads, walls and water, without gaps or overlaps, SHALL give each district a permanent number and SHALL show the age of the part in their pattern.

#### Scenario: Sum of areas
- **WHEN** the plan is built
- **THEN** the districts, streets, market and castle together cover the whole city, and the districts do not overlap

#### Scenario: Old nucleus
- **WHEN** the city has two or more eras of growth
- **THEN** the districts of the nucleus are on average noticeably smaller than the districts of the last era

### Requirement: Pinned conditions
The system SHALL accept pinned places of the market, castle, harbour and roads in as part of the brief and SHALL report every condition that cannot be met.

#### Scenario: Castle is given
- **WHEN** the brief gives a place for the castle on land
- **THEN** with any seed the castle stands there

#### Scenario: Condition that cannot be met
- **WHEN** a harbour is set where there is no water
- **THEN** the system names this condition and the reason, and does not move the harbour silently

### Requirement: Growth points
The system SHALL grow the city from one or several points, each with its own kind, era and share, SHALL derive them from the site if they are not given, and SHALL connect the parts of the city by a road, a bridge or a crossing.

#### Scenario: Wide river
- **WHEN** the city stands on a wide river
- **THEN** there is a part of the city on both banks, and a bridge connects them

#### Scenario: Strait
- **WHEN** the city stands by a strait
- **THEN** a part of the city stands on the other shore, and a ferry crossing leads there

#### Scenario: Given points
- **WHEN** the brief lists growth points
- **THEN** the plan has exactly these, and for each one that found no room it says why

### Requirement: Several harbours and markets
The system SHALL build as many harbours as are pinned in the brief and SHALL set aside an area for each market.

#### Scenario: Two harbours
- **WHEN** the brief has two harbours on different shores
- **THEN** each has its own jetties and its own road into the city

### Requirement: Own hills and riverbeds
The system SHALL accept in the brief hills with a place, radius and height, and riverbeds with reference points and width.

#### Scenario: Hill on a plain
- **WHEN** the brief has a plain and one hill 30 m high
- **THEN** the land at that place is about 30 m higher than the land around it

#### Scenario: River drawn short of the sea
- **WHEN** the line of a river ends on land a little before a drawn sea and points at it
- **THEN** the river flows into the sea and does not appear on the land behind it

### Requirement: Given bridges
The system SHALL accept in the brief a list of bridges: place on the river and width. With a list, roads SHALL cross rivers only by these bridges, and a road SHALL lead to each bridge from both banks. Without a list the system chooses the places of the bridges.

#### Scenario: Second bridge
- **WHEN** the brief has two bridges over one river
- **THEN** the plan has exactly these two bridges, across the river, and roads come to each from both sides

#### Scenario: No road
- **WHEN** a place that needs a road is cut off by a river without a bridge
- **THEN** this is named among the unmet conditions

### Requirement: Detached part of the city
The system SHALL put a part that is meant to stand apart at a distance that depends on the sizes of both parts, and SHALL place it on the map in full.

#### Scenario: Two large cities side by side
- **WHEN** the brief contains two large parts and the second stands apart
- **THEN** in most variants fields remain between them, and both walls are fully visible

### Requirement: Islands
The system SHALL accept in the brief islands with a place and radius, in the sea or on a river, SHALL leave water on all sides between an island and the shore and SHALL offer ready sites: an island off the coast and an island in a river. A brief without islands SHALL give the same plan as before.

#### Scenario: Island off the coast
- **WHEN** the island off the coast is chosen
- **THEN** the market stands on the island, the sea is around it, and the roads in come from the mainland

#### Scenario: Island in a river
- **WHEN** the island in a river is chosen
- **THEN** the river flows around the island in two arms, the market stands on the island, and bridges lead to both banks

#### Scenario: Castle on an island
- **WHEN** the brief has an island for the castle
- **THEN** the castle stands entirely on this island, and there is a way to it from the city

#### Scenario: Island on land
- **WHEN** an island is set where there is no water nearby
- **THEN** the system names this condition and the reason

### Requirement: Way to an island
The system SHALL connect an island on which something stands with the rest of the city by a bridge over a narrow strait or a ferry crossing over a wide one, and outside bridges roads SHALL NOT run on the sea.

#### Scenario: Narrow strait
- **WHEN** the strait at an island with a part of the city is narrower than 150 m
- **THEN** a bridge stands over it, and the road over it reaches the market

#### Scenario: City on a distant island
- **WHEN** the mainland is farther than bridges are built
- **THEN** the roads in converge at a landing on the mainland, and from there a ferry crossing goes to the island

### Requirement: Castle gate
The system SHALL choose the castle gate together with the road to it: the road SHALL start at the gate, leave the wall at a right angle and not cross the castle walls anywhere else. Other streets SHALL NOT pass through the castle.

#### Scenario: City with a castle
- **WHEN** a plan with a castle is built
- **THEN** the market can be reached from the castle gate by road without crossing the castle walls

#### Scenario: Space before the gate
- **WHEN** the plan is built up with houses
- **THEN** there is a free space before the castle gate, and on the road to it there are no houses or fences

### Requirement: Belt around the castle
The system SHALL leave around the castle walls a belt free of houses and yards, from 14 to 30 m wide depending on the size of the city, and SHALL put the suburb and other growth points beyond this belt.

#### Scenario: Houses by the castle
- **WHEN** a city with a castle is built
- **THEN** no house stands closer to the castle wall than the width of the belt, and there is a road to the castle gate

### Requirement: Wall by a river
The system SHALL run the city wall to a river in a straight line and put two towers on the banks facing each other. The wall SHALL cross a river no wider than 42 m, and on a wider one a passage SHALL remain between the towers.

#### Scenario: Stream through the city
- **WHEN** a stream crosses a walled city
- **THEN** where the stream enters and leaves, the wall is unbroken and nowhere ends in water

#### Scenario: Wide river
- **WHEN** the city stands on both banks of a river 65 m wide
- **THEN** the walls of both banks end in towers standing opposite each other

#### Scenario: River mouth
- **WHEN** a river flows into the sea inside the city
- **THEN** there is no wall across the river at the sea

### Requirement: Towers at equal intervals
The system SHALL put the towers of the city wall at its ends and sharp corners, and divide the wall between them, the gates and the shores into equal intervals.

#### Scenario: Long straight wall
- **WHEN** there are 150 m of wall between a gate and a corner
- **THEN** the towers on it stand at the same distance from each other

### Requirement: Canals inside the city
The brief SHALL accept up to 16 canals `canals`, each with a line and a width from 5 to 60 metres, on any land. A canal MUST NOT stop the growth of the city: a piece of land between canals is built up if the city has grown to it. The end of a canal near other water SHALL be extended to reach it.

#### Scenario: Islands are built up
- **WHEN** several canals are run through the middle of the city
- **THEN** most of the islands between them are taken by built-up blocks

#### Scenario: Without canals nothing changes
- **WHEN** the brief has no canals
- **THEN** the plan is the same as before

### Requirement: Bridges and quays of canals
Streets SHALL run along the canals in the city. Bridges over a canal SHALL appear by themselves: about every 160 metres, or about every 400 if drawn main streets cross it. Every built-up island to which a bridge over a canal can be stretched SHALL be connected to the market. Bridges listed in `bridges` SHALL stand in addition to them as long as the canal has no `given` mark; with the mark only the listed ones SHALL stand.

#### Scenario: An island can be reached
- **WHEN** an island is built up and the canal is not marked `given`
- **THEN** the market can be reached from it over bridges

#### Scenario: Bridges on main streets
- **WHEN** drawn main streets cross a canal every 200 metres
- **THEN** there are no other bridges over it, unless an island would be cut off without them

### Requirement: Own main streets
The brief SHALL accept up to 40 main streets, each with a line and a width. They MUST be laid before the other roads and connected to the market. Along water a street SHALL run on the shore, across water on a bridge, through the city wall by a gate.

#### Scenario: Streets from a map
- **WHEN** the brief has main streets
- **THEN** each is visible on the plan in its place, and the districts are cut along them

#### Scenario: Inexact tracing by a canal
- **WHEN** the line of a street in places goes into the canal along which it runs
- **THEN** the street runs on the quay, and there is no bridge along the canal

### Requirement: City boundary
The brief SHALL accept up to 6 boundary outlines. The city MUST occupy the land inside them and not go beyond them, except for a narrow strip by the water and narrow bites beside that strip. Parts of the wall MUST not cross each other. If the population is not given, it SHALL be counted from the area inside the boundary.

#### Scenario: Boundary from a map
- **WHEN** the brief has a boundary and no population
- **THEN** the area of the city is close to the area of the outline, and the population matches it

#### Scenario: Market outside the boundary
- **WHEN** the market is pinned outside the outline
- **THEN** the report says that it stands outside the boundary

#### Scenario: Bite beside the water
- **WHEN** the outline runs along the shore and has a bite there about 50 metres wide
- **THEN** the city and its wall go past the bite, and a bay 180 metres wide stays open

### Requirement: Own squares
The brief SHALL accept up to 20 squares, each given by an outline. A square MUST lie on dry land inside the city, and houses and lanes do not enter it. The square inside which the market stands SHALL be the market square.

#### Scenario: Elongated square
- **WHEN** the brief has a long outline with the market inside
- **THEN** the market square repeats its shape, and there are no houses on it

#### Scenario: Square outside the city
- **WHEN** the outline lies outside the city boundary
- **THEN** there is no such square on the plan, and the report says why

### Requirement: Places of buildings
The brief SHALL accept up to 60 buildings with a place, size, rotation, name and model number. Under a building there MUST be no houses, roads, water or walls. A building outside the squares SHALL get a yard with an access way.

#### Scenario: Two palaces on a square
- **WHEN** two buildings stand at the ends of a square
- **THEN** both places are free, and the buildings face the middle of the square

#### Scenario: Building in water
- **WHEN** there is no free land near the named place
- **THEN** the building is not on the plan, and the report says why

### Requirement: Greenery on the plan
The brief SHALL accept up to 48 outlines of greenery and open ground: park, meadow, cemetery, woodland, orchard, tournament ground or army camp, with or without a name. On them there MUST be no houses or yards. Squares, buildings, the castle, walls and roads SHALL cut their place out of them. An outline that lies mostly inside a castle with an outline SHALL become a garden of this castle. The population of the city SHALL not depend on the area of greenery if it was given as a number.

#### Scenario: Park by a square
- **WHEN** the outline of a park is drawn roughly and runs into a square and a main street
- **THEN** the square and the street are intact, the park takes the rest, and there are no houses in it

#### Scenario: No room for the park
- **WHEN** the outline lies in water
- **THEN** there is no park on the plan, and the report says why

#### Scenario: Beyond the map
- **WHEN** the outline of a wood lies entirely beyond the edge of the map
- **THEN** there is no wood on the plan, and the report names the edge of the map as the reason

### Requirement: Ponds on the plan
The brief SHALL accept up to 24 ponds. Houses MUST not stand in a pond, and the roads of the plan SHALL go around it.

#### Scenario: Pond in a park
- **WHEN** a pond is set inside a park
- **THEN** it is visible on the plan, and the park remains around it

### Requirement: Marshes on the plan
The brief SHALL accept up to 12 marsh outlines of any size. In a marsh there MUST be no houses, suburbs or fields. The city boundary, squares, buildings, parks and mandatory places SHALL cut their place out of the marsh. The land of a marsh SHALL be low and flat, with small lakes away from the roads.

#### Scenario: Marsh outlined over the city
- **WHEN** the outline of a marsh runs into a city with a drawn boundary
- **THEN** the city is intact, and the marsh begins beyond its wall

#### Scenario: No room for the marsh
- **WHEN** the outline lies entirely in water or in the city
- **THEN** there is no marsh on the plan, and the report says why

### Requirement: Causeway across a marsh
Every segment of a main road inside a marsh SHALL be a causeway. The plan SHALL show the causeways, and the information about it SHALL state their length.

#### Scenario: Highway to the gate
- **WHEN** a road from the edge of the map to the gate goes through a marsh
- **THEN** in the marsh it lies on a causeway, and on firm land it remains an ordinary road

### Requirement: Wharf line
The brief SHALL accept up to 12 wharf lines `wharves`. Along each one the system SHALL put jetties from the nearest shore into the water, with gaps, not crossing each other, bridges, canal mouths, landings or breakwaters. A line without a suitable shore SHALL give a note.

#### Scenario: Shore from a map
- **WHEN** a line is drawn along the shore 20 m from the water
- **THEN** jetties stand along its whole length, start on land and end in water

#### Scenario: Line far from water
- **WHEN** there is no shore within 60 m of the line
- **THEN** the plan says that there is no room for jetties there

### Requirement: Breakwater
The brief SHALL accept up to 6 breakwaters `moles` with a line and a width. A breakwater SHALL lie in water; ends that come out on land SHALL be cut off at the shore. A breakwater on land SHALL give a note.

#### Scenario: Apart from the shore
- **WHEN** the line is entirely in the sea
- **THEN** the breakwater follows it and is not connected to the shore

### Requirement: Drawn ferry
The brief SHALL accept up to 4 ferries `ferries` of two points. The ends SHALL be moved to the nearest shore, and a road SHALL lead to each. If a ferry connects a part of the city across the water with the main one, the system SHALL NOT look for another crossing. If nobody lives across the water, the road from the far landing SHALL go to the edge of the map.

#### Scenario: Ferry in its place
- **WHEN** a suburb across the river is connected by a drawn ferry
- **THEN** the plan has one ferry, and it goes between the drawn points

#### Scenario: Empty shore
- **WHEN** a ferry is drawn to a shore where there are no parts of the city
- **THEN** a road leaves the far landing for the edge of the map

#### Scenario: Both ends on one shore
- **WHEN** there is no water between the points
- **THEN** the plan says that a ferry cannot go there

### Requirement: Spacing and names of bridges in the brief
The setting `spans` from 60 to 800 metres SHALL replace the usual spacing of bridges over canals. A bridge from `bridges` MAY have a name of up to 60 characters, and it SHALL be labelled on the plan.

#### Scenario: Own spacing
- **WHEN** `spans` in the brief is 100
- **THEN** there are more bridges than without it

### Requirement: Port works
The plan SHALL lay embankments along drawn shores, shipyards on even dry shore near their point, forts on land or in water and harbour chains between two points. Houses and roads SHALL keep off shipyards and forts, and a road SHALL lead to each of them that stands on land. A work without a place SHALL be reported with its reason.
#### Scenario: Shipyard beside the town
- **WHEN** the brief names a shipyard near a flat shore
- **THEN** its yard lies on dry ground with the slip at the water, a road reaches it and no house stands in it
#### Scenario: Line far from water
- **WHEN** an embankment is drawn far from any water
- **THEN** the plan has no embankment there and says why
#### Scenario: Older towns
- **WHEN** a brief names none of these works
- **THEN** its plan is the same as before

### Requirement: Kind of a building
A building of the plan without its own model SHALL have a kind: the one given in the conditions, or one chosen by name and size. The kind “Empty plot” SHALL leave the plot free.

#### Scenario: Kind by name
- **WHEN** the conditions have a building “Royal Palace” without a model and without a kind
- **THEN** it becomes a palace

### Requirement: Port of a large city
A seaside city with a harbour and the `works` condition SHALL get by itself a quay at the harbour from 6,000 inhabitants and a shipyard at the edge of the city from 10,000. If there is no room, they SHALL be absent without an error message. Without the condition the plan MUST remain as before.

#### Scenario: New port
- **WHEN** a seaside city of 10,000 inhabitants with a harbour and the `works` condition is built
- **THEN** a quay lies along the shore at the harbour, and a shipyard stands at the edge of the city

### Requirement: Wall at the shipyard
The city wall SHALL part at a shipyard, and the wall and its towers MUST not stand on its place.

#### Scenario: Wall along the shore
- **WHEN** the city is walled on the sea side too, and there is a shipyard on the shore
- **THEN** at the shipyard there is an opening in the wall with towers on its sides

### Requirement: Monastery of a large city
A city with the `works` condition SHALL get by itself a monastery from 5,000 inhabitants and a second one from 15,000, and with a monastery suburb from 3,000. If there is no level ground, it SHALL be absent without an error message. Without the condition the plan MUST remain as before.

#### Scenario: New city
- **WHEN** a city of 8,000 inhabitants is built on a plain with the `works` condition
- **THEN** a monastery stands on its own plot away from the market

### Requirement: Monastery plot
Houses and roads MUST not enter the monastery plot. A road SHALL lead to its gate, and it MAY stand outside the city.

#### Scenario: Monastery beyond the walls
- **WHEN** a monastery is put in a field outside the city
- **THEN** it stays in place, and a road comes to its gate

### Requirement: Moats at walls and castle
The plan SHALL lay a moat along the city walls, around the castle, or both, according to the `moats` condition. A moat MUST not come up to towers, walls, open water or buildings. Without the condition and without `works` the plan MUST remain as before.

#### Scenario: Moat around the city
- **WHEN** a city of 8,000 inhabitants is built with walls and the condition `moats: all`
- **THEN** a moat runs along the walls and around the castle, and no building falls into it

### Requirement: Bridges over the moat
A main road SHALL cross a moat by a bridge that starts outside. Where a bridge does not fit, the moat SHALL be interrupted, and the road MUST stay on the ground.

#### Scenario: Gate with a moat
- **WHEN** a road leaves a gate across a moat
- **THEN** a bridge stands before the gate, and the moat passes under it

### Requirement: Barracks and arsenal of the city
A city with the `works` condition and with walls or a castle SHALL get by itself barracks from 4,000 inhabitants and an arsenal from 9,000. If there is no level ground, they SHALL be absent without an error message.

#### Scenario: Large city
- **WHEN** a city of 16,000 inhabitants is built on a plain with the `works` condition
- **THEN** the plan has barracks with a parade yard and an arsenal

### Requirement: Trade buildings of the city
A city with the `works` condition SHALL get by itself a guild hall from 5,000 inhabitants, a covered market from 6,000, a customs house from 7,000 and a granary from 8,000. The market and the guilds SHALL stand at the main square, the customs house at the harbour or on the road to the gate. If there is no room, a building SHALL be absent without an error message.

#### Scenario: City at a ford
- **WHEN** a city of 8,000 inhabitants is built by a river with the `works` condition
- **THEN** a covered market and a guild hall stand at the square, and a customs house at the jetties

### Requirement: Water mills
A mill SHALL stand on the nearest gentle bank of a river or canal at least 7 m wide, and a road SHALL lead to it. Houses and roads MUST not enter its plot. A city with the `works` condition on a river SHALL get one mill from 2,500 inhabitants, two from 8,000 and three from 20,000.

#### Scenario: Mill at a point
- **WHEN** the conditions give a point for a mill not far from a river
- **THEN** it stands on the nearest free bank with its wheel to the water

#### Scenario: No river
- **WHEN** there is no suitable bank near the point
- **THEN** the plan says that there is nowhere to put the mill

### Requirement: Land outside the gates
The `outskirts` condition SHALL say what stands outside the gates: nothing, inns, shacks or both. Without it a city with the `works` condition SHALL get inns from 3,000 inhabitants and shacks from 4,500. They MUST stand outside the wall and not overlap roads, houses or each other.

#### Scenario: Walled city
- **WHEN** a city of 8,000 inhabitants is built with the `works` condition
- **THEN** inns stand by the roads before the gates, and shacks away from the roads

#### Scenario: Open field
- **WHEN** `none` is chosen
- **THEN** there are neither inns nor shacks outside the gates

### Requirement: Leper house
A city with the `works` condition from 6,000 inhabitants SHALL get a leper house by a road away from the city. It MUST not stand inside the city.

#### Scenario: City at a ford
- **WHEN** a city of 8,000 inhabitants is built
- **THEN** one leper house stands beyond the city boundary not far from a road

### Requirement: Quarry
A quarry SHALL occupy dry free land of 78 by 62 m no farther than 90 m from the given point, and a road SHALL lead to it. A city with the `works` condition from 7,000 inhabitants SHALL get it by itself, outside the city. Houses, walls and roads to other places MUST not enter its plot.

#### Scenario: Quarry at a point
- **WHEN** the conditions give a point on free land
- **THEN** the quarry stands near it, and a road comes to it

#### Scenario: Point in water
- **WHEN** there is no dry land near the point
- **THEN** the plan says that there is no room

### Requirement: Moats without breaks
The moats of the city and the castle SHALL form one whole: each end of a moat SHALL run into another moat, into a river or into a wall under which the moat continues.

#### Scenario: Castle at the city wall
- **WHEN** a city has moats at the walls and around the castle
- **THEN** the ends of the outer moat lie on the castle moat or at the river

### Requirement: Coat of arms of the city
The plan SHALL have a coat of arms: a field, a second colour, a division of the shield, a charge and its colour. The arms SHALL follow from the seed and the site of the city, and the parts given in the brief SHALL be kept.

#### Scenario: Repeat
- **WHEN** one brief is built twice
- **THEN** the arms are the same

#### Scenario: Readability
- **WHEN** the arms are chosen by the program
- **THEN** the charge and the field are never both metals or both colours

#### Scenario: Unknown charge
- **WHEN** the brief names a charge that does not exist
- **THEN** no plan is built, and the reason names the field `arms.charge`

### Requirement: Even fields
Fields SHALL have almost straight sides unless water, roads and neighbouring fields prevent it.

#### Scenario: Fields by the city
- **WHEN** a city with fields is built
- **THEN** half of the fields have no more than seven corners

### Requirement: Paths to the shacks
Shacks SHALL stand along a common path, from which footpaths lead to every door and to the nearest road.

#### Scenario: Shacks outside the gates
- **WHEN** the city has shacks
- **THEN** a footpath comes to the door of each of them

### Requirement: Road to a place
The road to a quarry SHALL end in its yard without reaching the pit; the road to a fort, a shipyard and a monastery SHALL reach the entrance.

#### Scenario: Quarry
- **WHEN** the city has a quarry
- **THEN** the end of the road lies inside the quarry yard

### Requirement: Straight passage through a gate
A road SHALL pass the city gate square to the wall. If it approaches at a sharp angle, it SHALL turn smoothly before the gate and return to its course, and the adjoining streets SHALL stay connected to it. If there is no room nearby for the turn, the road SHALL remain as before.

#### Scenario: Road comes to the wall at a slant
- **WHEN** the angle between the road and the wall is sharp, and there is free space around the gate
- **THEN** the road in the passage is perpendicular to the wall and does not touch the gate towers

### Requirement: Lanes at the wall
Lanes and small streets SHALL NOT pass through walls and towers outside gates. A lane that runs into a wall SHALL end at it, and a lane that only touches it SHALL run alongside.

#### Scenario: Lane crosses the wall
- **WHEN** the line of a lane crosses the wall outside a gate
- **THEN** in the scene it ends at the wall on both sides, and pieces shorter than 9 m disappear

### Requirement: Names of districts and streets
Every district of the plan SHALL have a name that is not repeated in the city. Main streets and sufficiently long streets and lanes SHALL have unique names. A name SHALL follow from the place: a bridge, the market, the castle, a great building, a shore, the former wall or the occupation of the inhabitants. The same plan MUST give the same names.

#### Scenario: Street to the castle
- **WHEN** the city has a castle with a road
- **THEN** this road is called Castle Street

#### Scenario: Old map
- **WHEN** a user opens a map saved before names appeared
- **THEN** the city opens, and the streets stay without labels

### Requirement: Castles with an outline
The brief SHALL accept up to four castles as closed outlines on dry land of at least 900 m². The first one SHALL be the main castle of the city. Each castle SHALL have a gate with a road to it, and the market, squares, districts and houses SHALL stay outside its walls. A castle that has no room SHALL be reported with a reason. A brief without outlines MUST give the same plan as before.

#### Scenario: Several castles
- **WHEN** the brief has two outlines in different parts of the city
- **THEN** both castles stand there with their own walls, and a road comes to the gate of each

#### Scenario: A wanted gate
- **WHEN** a castle has a point for its gate
- **THEN** the gate is on that side, and the road goes around the castle to it

#### Scenario: A castle on the market
- **WHEN** an outline covers the place of the market
- **THEN** the plan reports that the market is in this place

### Requirement: Yards of a castle
A castle with an outline SHALL have from one to four yards one behind the other, with walls and gates between them. Without a wish the number SHALL follow from the area. The keep SHALL stand in the innermost yard. Buildings SHALL stand along the walls and the way through the yards and MUST NOT overlap each other, the walls or the way. Wide yards SHALL have a meadow or a garden. When the brief gives the castle its own inner walls, the yards SHALL follow from these walls instead.

#### Scenario: A castle as large as a quarter
- **WHEN** a castle has an outline of about 20 ha and no inner walls of its own
- **THEN** it has three yards, and one way leads through all gates to the keep

### Requirement: Bastions of a castle
A castle with an outline SHALL take bastions at its corners instead of towers when the brief asks for them. A bastion that has no room SHALL be smaller, and a corner without room for any SHALL keep a tower. The gate MUST NOT stand in a bastion.

#### Scenario: A pentagon
- **WHEN** a castle has five corners on dry land and bastions
- **THEN** arrow-shaped bastions stand at the corners, and the gate is between two of them

### Requirement: Inner walls of a castle from the brief
A castle with an outline SHALL accept up to 12 inner walls as lines of 2 to 40 points, each with or without a point for its gate. The ends of a wall SHALL reach the nearest wall when it is near, and the parts outside the castle SHALL be cut off. A gate SHALL lead into every yard that has room for one, also where walls cross each other. Ways SHALL lead from the outer gate to the keep and to the inner gates and MUST NOT go through walls or buildings.

#### Scenario: A bent wall
- **WHEN** a castle has an inner wall with bends
- **THEN** the wall stands along this line, and the way passes through its gate

#### Scenario: Crossing walls
- **WHEN** two inner walls cross each other
- **THEN** each of the yards between them can be entered through a gate

### Requirement: Towers of a castle from the brief
A castle with an outline SHALL take its towers either at even distances, or only at the corners, or at up to 80 points of the brief that lie near its walls.

#### Scenario: Towers from a map
- **WHEN** the brief gives points for the towers
- **THEN** towers stand at these points on the walls and nowhere else

### Requirement: Own buildings and gardens of a castle
A building of the brief whose place is inside a castle with an outline SHALL belong to this castle, and a building of the form `keep` SHALL be its keep. A building that touches a wall or another building SHALL give way by up to 20 m; if there is still no room, the plan SHALL report it. The castle SHALL fill the rest of its yards by itself unless the brief asks for only its own buildings and gardens.

#### Scenario: Only what was drawn
- **WHEN** the castle has a keep, a hall and two gardens from the brief and asks for nothing else
- **THEN** exactly these stand inside its walls

#### Scenario: Too big
- **WHEN** a building does not fit between the walls of the castle
- **THEN** the plan reports the building and the reason

### Requirement: Suburbs with an outline
The brief SHALL accept up to 24 outlines of suburbs, each with an optional name. They SHALL replace the suburbs that come by themselves, and an empty list SHALL mean a city without suburbs. The city, water, walls and other buildings SHALL be cut out of an outline. Inside there SHALL be lanes and houses along them, and a church in a suburb of 2.5 ha or more.

#### Scenario: A quarter before the gate
- **WHEN** the brief has an outline that touches the city wall from outside
- **THEN** the land inside it is built up with houses and lanes, and no house stands on the wall or in the city's land

#### Scenario: No room
- **WHEN** an outline lies entirely inside the city or in the water
- **THEN** the plan says that this suburb has no place

### Requirement: Villages
The brief SHALL accept up to 12 villages, each with a point, an approximate number of houses from 4 to 80 and a name. A village SHALL stand along a road that passes within 45 m of its point, or a road SHALL be laid to it. It MUST stand at least 60 m away from the city. From 12 houses on it SHALL have a church. Houses of villages MUST not be counted among the houses of the city.

#### Scenario: A village in the fields
- **WHEN** a village is placed where no road passes
- **THEN** a road leads to it, and houses with yards stand on both sides of the road

#### Scenario: Too close
- **WHEN** a village is placed in the city or closer than 60 m to it
- **THEN** the plan says how far away a village has to stand

### Requirement: Villages of a new city
A new city with the `works` condition SHALL get one village from 1,500 inhabitants, two from 6,000 and three from 20,000, each at a road of its own, as far as there is suitable land. Without the condition the plan MUST remain as before.

#### Scenario: A new city
- **WHEN** a city of 8,000 inhabitants with the `works` condition is built on a plain
- **THEN** two villages stand at different roads outside it

### Requirement: Arena and domed temple
The kinds of a building SHALL include an arena and a domed temple. A building SHALL be up to 300 m long. An arena MUST be at least 30 m each way, and it MAY stand outside the town with a road to its gate.

#### Scenario: Arena before the walls
- **WHEN** the conditions have an arena in the fields
- **THEN** it stands there, and a road reaches its gate

#### Scenario: Kind by the name of an arena
- **WHEN** the conditions have a building “Amphitheatre” of 90 × 110 m without a kind
- **THEN** it becomes an arena

### Requirement: Army camps and tournament grounds on the plan
A road SHALL come to the gate of an army camp and of a tournament ground where the land allows it. Neither of the two SHALL lie on both sides of a road or a wall: the largest piece stays.

#### Scenario: An army camp in the fields
- **WHEN** an army camp is drawn outside the walls
- **THEN** a road leads to its gate, and there are no houses in it

### Requirement: Compact small towns
A town of fewer than 8,000 inhabitants with the `compact` condition SHALL take less land than the usual norm, the less the smaller it is, and meet the norm at 8,000 without a jump. New towns SHALL have the condition by themselves. A brief without it, and a larger town, SHALL give the same plan as before.

#### Scenario: A town of a thousand people
- **WHEN** a walled town of 1,000 inhabitants is built on a plain with and without the condition
- **THEN** the compact one takes less than 55% of the land of the other

#### Scenario: An old draft
- **WHEN** a brief without the condition is opened
- **THEN** its plan is the same as before

### Requirement: Forms of hills
The system SHALL let every hill of the brief have a rounded, flat, sharp or crater top, steeper or gentler sides, crags and spurs, a stretch and a direction. A hill without these fields SHALL stay exactly as it was before they existed. Nobody SHALL build on sides that are too steep.

#### Scenario: Flat hill
- **WHEN** a hill of 60 m has a flat top
- **THEN** the land within a third of its radius is almost level and keeps the full height

### Requirement: Ridges
The system SHALL accept in the brief chains of hills or mountains, each a line of the crest with a width, a height, a form and a name, and SHALL offer a ready site under a mountain ridge. An empty list SHALL leave the site without its usual ridge.

#### Scenario: Ridge behind the city
- **WHEN** the site “Under a mountain ridge” is chosen
- **THEN** a chain of peaks runs along one side of the city, and houses keep to its foot

### Requirement: Ravines
The system SHALL accept in the brief ravines, each a line with a width, a depth and an optional stream at the bottom. Houses, lots and walls' towers SHALL keep out of their sides. A main road SHALL cross a ravine on a straight bridge. A ravine with a stream SHALL reach down to the level of the water.

#### Scenario: Ravine through the town
- **WHEN** a ravine 12 m deep lies between the market and a gate
- **THEN** no house stands in it, and the main road goes over it on a bridge

### Requirement: Oxbow lakes and backwaters
The system SHALL accept in the brief oxbow lakes, former river beds with still water that roads and houses go around, and backwaters, bays that open into the nearest river and have no current. A backwater with no river in reach SHALL be reported with the reason.

#### Scenario: Backwater far from a river
- **WHEN** a backwater is asked for 500 m from the only river
- **THEN** the plan is built without it and says that the river is too far away

### Requirement: Banks and small rivers
The system SHALL let a river have steep banks of a given height, and SHALL offer ready sites with a winding river that has left oxbow lakes and backwaters behind, and with ravines above a stream.

#### Scenario: Winding river
- **WHEN** the site “Winding river with oxbow lakes” is chosen
- **THEN** the river bends beside the city, and still water lies in its former bends

### Requirement: Natural form of ravines
A ravine SHALL wind between its points as much as the brief says, from exactly as drawn to many bends. In a bend its outer side SHALL be steeper than its inner one, and a long ravine SHALL have short side gullies.

#### Scenario: Bend of a ravine
- **WHEN** a ravine turns to the left
- **THEN** its right side falls steeply and its left side gently

### Requirement: Natural form of oxbow lakes
An oxbow lake SHALL be a former river bed: a line with a width smaller than the river's, tapering at both ends, which point at the river and stop before it. When only a place is given, the lake SHALL take the shape of a bend of the nearest river. A brief with a middle, a radius and a direction SHALL still be read.

#### Scenario: Oxbow beside a river
- **WHEN** the user points at a place beside a river 24 m wide
- **THEN** a loop about 14 m wide and many times longer appears there, with both ends towards the river

### Requirement: Burial mounds
A green of the kind “Burial mounds” SHALL be filled with round hills of turf that do not touch each other or its edge, each with a door of stone. From 34 m across they SHALL stand in two rows with a path between; a narrower one SHALL have one row that looks at the nearest road. Houses, trees and things SHALL keep off them.

#### Scenario: Mounds along a road
- **WHEN** the user draws two narrow strips along both sides of a road
- **THEN** each has a row of mounds whose doors look at the road

### Requirement: A city without churches
The brief SHALL accept `churches: false`. Such a city SHALL have no cathedral, no parish churches and no monastery of its own accord, and houses SHALL take their place. Temples and monasteries put on the plan by hand SHALL stay. The wish SHALL be changeable in an open city too.

#### Scenario: Another people
- **WHEN** the user takes the tick “Churches” away
- **THEN** the variants have no cathedral and no churches

### Requirement: Number of towers of the city wall
The brief SHALL accept `towers`: `none`, `few`, `usual` or `dense`. It SHALL set how many towers stand on the city wall between the gates; towers of gates and of river banks SHALL stay. Without the field the plan SHALL be the same as before.

#### Scenario: Few towers
- **WHEN** the user chooses “Few”
- **THEN** the wall has about half as many towers as usual

### Requirement: Works and walls keep clear of each other
Town walls SHALL NOT run through mills or cross each other, embankments SHALL stay at the water, and streets SHALL end at the wall of a castle.

#### Scenario: A mill where the wall meets the river
- **WHEN** a mill stands on the bank where a town wall comes to a river
- **THEN** the wall reaches the river beside the mill

### Requirement: Room for towns shut in by water
A town that lacks land between rivers and the sea SHALL go on over the river, up to the size its population needs.

#### Scenario: Cape between two rivers
- **WHEN** the market lies between two arms of a river at the sea, with too little land for the population
- **THEN** a part of the town stands on another bank

### Requirement: Wall of the old town
A walled town of two or three eras SHALL offer what became of the wall before its last growth: pulled down, parts left or standing; without a choice it is pulled down. The wall SHALL run between the old quarters and the new ones with a street along its foot. Every main road SHALL pass it through a gate or a gap. It MUST NOT cross water, squares, great buildings or the outer wall, and no house SHALL stand in it.

#### Scenario: A standing wall
- **WHEN** a walled town of two eras is built with the old wall standing
- **THEN** a wall with gates on the main roads parts the old town from the new one

#### Scenario: No choice
- **WHEN** the brief says nothing about the old wall
- **THEN** the plan is the same as before, with a street in its place
