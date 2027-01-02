# building-models Specification

## Purpose

Describes the procedural 3D models of dwelling houses and landmarks that are built from the outlines of buildings on the map.

## Requirements

### Requirement: Correspondence to the plan
The system SHALL build every building exactly by its outline on the map, with no omissions and no extra buildings.

#### Scenario: A full city
- **WHEN** an export has 480 buildings
- **THEN** the scene has 480 buildings, and the base of each matches the outline on the map

### Requirement: Believable variety
The system SHALL vary the number of floors, the roof, the colour and the details of buildings, taking the area and the location into account: houses are taller by the centre, lower on the outskirts.

#### Scenario: Centre and outskirts
- **WHEN** a city is built with the default settings
- **THEN** the average height of houses by the square is greater than the average height of houses of the suburb

### Requirement: Repeatability
The system SHALL give one and the same result for the same city and settings.

#### Scenario: Loading again
- **WHEN** one and the same file is loaded twice with the same settings
- **THEN** all buildings get the same models

### Requirement: Roofs
The system SHALL support gable, hip, pyramid and flat roofs and close an outline of any shape with a roof without holes.

#### Scenario: A complex outline
- **WHEN** the outline of a building is not convex and a gable roof is chosen for it
- **THEN** the building gets a closed roof without gaps and inside-out faces

### Requirement: Facade details
The system SHALL add to houses windows, doors, chimneys and timber framing, which can be turned on and off.

#### Scenario: Turning details off
- **WHEN** the user turns timber framing off
- **THEN** the beams disappear from all houses, and the other details remain

### Requirement: Landmarks
The system SHALL build the castle, the cathedral and the parish churches as special models that differ from dwelling houses in silhouette and height.

#### Scenario: A cathedral
- **WHEN** a building has the role of the cathedral
- **THEN** its model has a tower or a spire and is taller than the surrounding houses

### Requirement: Local materials and details
The system SHALL support brick houses, round-arched and pointed openings, carved screens, stepped and shaped gables, domes, awnings on flat roofs, corner turrets, wrought spires and curved roof slopes.

#### Scenario: A brick port
- **WHEN** the share of brick houses is 100% and stepped gables are chosen
- **THEN** the walls of the houses are laid of brick, and the ends under gable roofs finish in steps

#### Scenario: Former cities
- **WHEN** the new settings are off
- **THEN** the houses look the same as before those settings appeared

### Requirement: Kinds of churches
The system SHALL build churches in a Gothic kind, a domed kind with a bell tower or a domed kind with minarets.

#### Scenario: A desert city
- **WHEN** the kind of churches with minarets is chosen
- **THEN** the cathedral and the parish churches have a dome and separate slender towers, and their base matches the outline on the map

### Requirement: Wooden houses
The system SHALL build log houses and plank houses in the share set by the user, and optionally add a stone ground floor, carved window frames, balconies and dragon heads on the ridge.

#### Scenario: Share of log houses
- **WHEN** the user sets the share of log houses to 100%, and of stone and brick houses to 0%
- **THEN** ordinary houses become log houses, and their number of floors does not change

### Requirement: Shape of the roof overhang
The system SHALL allow changing the roof overhang, the upturn of corners, a turf covering and stones on the roof.

#### Scenario: A wide overhang on a narrow street
- **WHEN** the overhang is more than half the gap between houses
- **THEN** the roof of a house gets a smaller overhang and does not pass through its neighbour

### Requirement: Wooden and eastern temples
The system SHALL build tented-roof churches, stave churches and pagodas.

#### Scenario: Changing the kind of temple
- **WHEN** the user chooses pagodas
- **THEN** the churches and the cathedral become multi-tiered, and their places on the plan do not change

### Requirement: Free passage at doors
Steps at a door SHALL leave a passage along the street. If a straight stair would take up too much room, it SHALL run along the wall, and if there is not enough room for that either, the door SHALL come down to the street.
#### Scenario: A house on a steep narrow lane
- **WHEN** the floor of a house is noticeably higher than a narrow street
- **THEN** the steps take up no more than half of its width

### Requirement: A house on a slope stands by the street
The system SHALL put the floor of a house by the street no higher than two ordinary steps above it, if this does not require digging the house in deeper than 2.6 m.

#### Scenario: A hill behind the house
- **WHEN** the ground behind a house is two metres higher than the street
- **THEN** one or two steps lead to the door, and the back wall goes into the ground

### Requirement: White-stone temples with onion domes
The system SHALL build white-stone churches: a cube with round gables, half round choirs and one or five domes on drums, with a bell tower, a bell wall, two stair towers or gables upon gables by the chosen shape of the temple. They SHALL be of stone even where the other big buildings are of logs, and they SHALL stay on their plot.

#### Scenario: A stone cathedral in a wooden city
- **WHEN** the user opens a wooden city and chooses white-stone temples
- **THEN** the churches are of white stone, and the castle and the walls stay of logs

#### Scenario: A crooked plot
- **WHEN** the plot of a church is not a rectangle
- **THEN** the cube stands in its widest part, and a low gallery fills the rest

### Requirement: Long houses have several entrances
A house whose free wall is much longer than one household needs SHALL have further doors along that wall, where the ground lies right before it, and more chimneys along its ridge. The roof SHALL follow every bend of the outline.

#### Scenario: A long house on level ground
- **WHEN** a house with a street wall of 40 metres is drawn on level ground
- **THEN** it has at least three doors in that wall

### Requirement: Looks of drawn houses
A building of a drawn map SHALL look like its drawing: tiled, shingled or thatched roof, an inn, a warehouse, a tower, a mill, a lighthouse. Changes made by the user SHALL go over that look. Thatch and shingles chosen for one house SHALL have a colour of their own instead of the colour of the roofs of the city.

#### Scenario: A thatched cottage
- **WHEN** a drawn map with tiled houses has a thatched cottage
- **THEN** the cottage has one floor and a straw-coloured thatched roof

### Requirement: Ruins
A ruined house or tower of a drawn map SHALL be drawn as broken walls of uneven height without a roof, with a way in, fallen stones and burnt beams. A change of the building by the user SHALL build it up again.

#### Scenario: A burnt quarter
- **WHEN** a drawn map has ruined houses
- **THEN** their walls end at different heights and there is no roof over them

#### Scenario: A rebuilt house
- **WHEN** the user sets two floors for a ruin
- **THEN** a whole house of two floors stands there

### Requirement: Turrets on roofs
A share of ordinary houses with a pitched roof SHALL carry a turret that rises through the roof: under a cone, a folded tent, a pyramid, a small dome or, in eastern styles, tiers. Large houses SHALL have it more often. Chimneys and dormers SHALL stand clear of it, and it SHALL never be wider than its house allows.

#### Scenario: A share of houses
- **WHEN** the share of roof turrets is above zero
- **THEN** some houses, mostly large ones, have turrets of different shapes above their ridges

#### Scenario: No turrets
- **WHEN** the share is zero
- **THEN** no house has one by chance

### Requirement: Towers drawn on houses
A tower that a drawn map puts on a house SHALL be a turret of that house with the drawn shape and size, and the house SHALL stay whole. Near an edge it SHALL be moved inwards and rest on a corbel.

#### Scenario: A star tower on a house
- **WHEN** a map has a star tower in the middle of a house
- **THEN** the house keeps its walls and roof, and a spire with four rays rises from the roof

### Requirement: Round hall
There SHALL be a ready look of a round stone hall with windows between buttresses, a pointed roof with a lantern and a porch. It SHALL be chosen by hand or by a name in any language of the app, and give way to the great hall on a plot of less than 16 m.

#### Scenario: By its name
- **WHEN** a building of 36 by 36 m is called “Round hall”
- **THEN** it is round

### Requirement: Tones of drawn turrets
A turret that is lighter on a drawn map than the houses SHALL have a roof lighter than that of its house, in two steps. A dark one SHALL have the colour of its house. A roof colour chosen by the user SHALL apply to both.

#### Scenario: Three towers
- **WHEN** a map has a pale, a middle and a dark tower on houses
- **THEN** the first two have lighter roofs than their houses, and the third has the same

### Requirement: Stone of the houses
Bare stone of houses, yard walls, bridges and quays SHALL have a colour of its own, apart from the walls of the town. In a file without that colour it SHALL be the colour of the walls.

#### Scenario: A town within logs
- **WHEN** the walls of the town are brown logs
- **THEN** stone ground floors and bridges stay grey

### Requirement: Roofs keep to their street
The city options SHALL set whether houses turn their gables or their eaves to the street, or stand as their outline asks. Most houses SHALL follow; a house whose outline is too long for it SHALL keep its ridge along its length. A file saved without this option SHALL keep its roofs.

#### Scenario: Gables to the street
- **WHEN** the user picks gables to the street
- **THEN** most pitched roofs show a gable over the front door

#### Scenario: An old file
- **WHEN** a project without the option is opened
- **THEN** its roofs lie as before

### Requirement: Houses follow the customs of their land
The city options SHALL set the shares of houses with a yard inside, vaults, stairs outside, a cellar floor under the living rooms, side galleries and a family tower, and the share of ground floor windows. A custom SHALL be left out where the house or the street has no room for it. Ready styles SHALL use the customs of their land.

#### Scenario: Desert
- **WHEN** the desert style is applied
- **THEN** many large houses are built around an open yard and few windows look at the street from the ground floor

#### Scenario: Wooden city
- **WHEN** the wooden style is applied
- **THEN** many houses stand on a cellar floor with a roofed flight of steps

#### Scenario: Stairs and things
- **WHEN** a house has stairs outside
- **THEN** no barrels, crates or other things stand on them

### Requirement: Bays, fire walls and temples of more lands
Houses SHALL be able to carry closed bays of their upper floors over the street, by a share in the city options, where the street has room and the eaves cover them. Gables SHALL include stepped fire walls under tiles that also stand between neighbours. Temples SHALL include basilicas with round arches and mosques with a low dome and slim pointed minarets.

#### Scenario: Balkan city
- **WHEN** the Balkan style is applied
- **THEN** many houses have a windowed bay over the street, and the temples are mosques with slim minarets

#### Scenario: Fire walls
- **WHEN** the Chinese style is applied
- **THEN** stepped walls with tiles rise between many neighbouring roofs

### Requirement: Temples on pyramids
With the pyramid style of temples a temple SHALL stand on a stepped pyramid that faces its street. The four forms of a cathedral SHALL give two stairways to a red and a blue shrine, one steep pyramid with a comb, a round pyramid or stairways on all sides, and a long house on a low base. The castle SHALL be a palace around a court or a citadel with a pyramid, unless a tower was chosen.

#### Scenario: Form by choice
- **WHEN** the user chooses the form “Two towers” in the Mesoamerican city
- **THEN** the cathedral is a pyramid with two stairways where its plot is wide enough

#### Scenario: Ball court
- **WHEN** a city with an arena takes the pyramid style
- **THEN** a court for the ball game stands in its place, and one can walk along its lane

### Requirement: Great hall of wood
Where great buildings are made of logs, a great hall SHALL be a long hall under one steep roof with a porch on carved posts, a stone terrace and stairs before its door, and low aisles where the plot is wide enough. Its roof SHALL be of straw or turf where the houses have such roofs. In other styles the great hall SHALL stay a stone building.

#### Scenario: Hall in a wooden town
- **WHEN** a plan with a great hall opens in the style “Northern fjord”
- **THEN** a hall with a porch and a terrace stands on its plot, without towers and pointed windows

### Requirement: Every mosque has a minaret
A temple with minarets SHALL have at least one in every form, on a narrow plot too.

#### Scenario: Narrow plot
- **WHEN** a mosque stands on a plot with no room beside its door
- **THEN** its minaret stands in the corner farthest from the dome

### Requirement: Abandoned and burnt buildings
Any building of any style SHALL be drawable as a ruin in two states: abandoned, with broken walls, ivy and bushes, or burnt down, with soot, ash and charred posts. A church or a castle SHALL leave higher walls with tall windows than a house. A ruin SHALL have no roof, no smoke and no goods at its door.

#### Scenario: A burnt church
- **WHEN** a church is set to burnt down
- **THEN** high sooty walls with empty windows stand there without a roof

#### Scenario: An abandoned wooden house
- **WHEN** a wooden house is abandoned
- **THEN** grey posts, a footing and bushes are left of it, or overgrown broken walls
