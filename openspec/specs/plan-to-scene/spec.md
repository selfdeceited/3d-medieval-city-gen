# plan-to-scene Specification

## Purpose

Passes the plan of the project's own generator into the 3D scene with all the known information: roles of buildings, street walls, gates, bridges, heights.

## Requirements

### Requirement: The plan in 3D
The system SHALL open any variant or draft in the 3D scene with its houses, streets, walls, gates, castle, bridges, jetties, water and heights.

#### Scenario: Opening
- **WHEN** the user presses “Open in 3D” at a plan
- **THEN** this city stands in the scene, and one can walk through it

#### Scenario: Heights
- **WHEN** there is a hill or a cliff on the plan
- **THEN** it stands at the same place in the scene, and the terrain setting changes its strength

#### Scenario: The address
- **WHEN** the address of an open city is saved and opened again
- **THEN** the same city opens

### Requirement: Ready information instead of guesses
The system SHALL take the roles of buildings, street walls, lanes, wall circuits, gates and bridges from the plan, and SHALL parse an MFCG export as before.

#### Scenario: A door
- **WHEN** the yard behind a house is wider than the street
- **THEN** the door still opens onto the street

### Requirement: Yards
The system SHALL show the yards of its own city green and enclose them with fences without blocking the streets.

#### Scenario: A walk
- **WHEN** the user walks along a street between houses
- **THEN** a yard is separated from the street by a house, a wall or a fence

### Requirement: Saving your own city
A project SHALL store the whole map of your own city, and edits of houses SHALL stay in their places after the file is opened.

#### Scenario: Save and open
- **WHEN** a house is changed in your own city, and the project is saved and opened
- **THEN** the same house is changed

### Requirement: Islands in the scene
The system SHALL show an island as land amid the sea, with a shore, houses and a bridge to it, and SHALL save it in the city file.

#### Scenario: A city on an island
- **WHEN** a plan with an island in the sea is opened in 3D
- **THEN** the island rises out of the water, water surrounds it on all sides, and a bridge connects the shores

### Requirement: Character of districts in the scene
The system SHALL pass the character of districts into the scene and store it in the city file. A file without characters SHALL open as before.

#### Scenario: An old file
- **WHEN** a city saved before characters appeared is opened
- **THEN** all its districts are ordinary

### Requirement: Stone banks of canals
In 3D the banks of canals inside the city SHALL be stone walls with a paved edge, steps to the water and mooring posts. Outside the city the bank of a canal stays earthen.

#### Scenario: A canal from the street
- **WHEN** one looks at a city canal from a bridge
- **THEN** the water stands between stone walls, not between earth slopes

### Requirement: Buildings of the plan in 3D
When a city is opened in 3D, every building of the plan that has a model SHALL stand exactly at its place and with the turn from the plan. If the model is not in the library, the user MUST learn about it.

The ground under a building SHALL be level. A square longer than 100 metres on a slope SHALL go in an even incline no steeper than 9%, without bumps and drops at the edges.

#### Scenario: A long square on a slope
- **WHEN** a square 260 metres long lies on a slope with a drop of tens of metres
- **THEN** the paving goes down smoothly together with the slope, and the building on it stands on level ground

#### Scenario: Palaces on a square
- **WHEN** a city with two palaces on a square is opened
- **THEN** both palaces stand on it, and no house intersects them

### Requirement: Greenery and ponds in 3D
A park SHALL have trees and paths, a meadow grass with occasional trees, a graveyard graves and a fence. A pond SHALL have level water at the height of the ground around it, trees and objects MUST NOT stand in it, and a walker SHALL NOT go into the water.

#### Scenario: A pond on a hill
- **WHEN** a pond lies at a height of 30 metres
- **THEN** the water stands right at its banks, not at sea level

### Requirement: A marsh and a causeway in 3D
A marsh SHALL have boggy ground, small pools, reeds and occasional trees. A causeway SHALL rise above the marsh, have stone sides and sloping ramps. A walker SHALL pass along it from end to end. Objects, trees and reeds MUST NOT stand on the causeway.

#### Scenario: Walking the causeway
- **WHEN** a walker goes along the main road through a marsh
- **THEN** they rise onto the causeway without steps and come down from it onto the road

### Requirement: The shore in 3D
In 3D, boats and not cranes SHALL stand at small jetties. A breakwater SHALL be a stone bank with a lighthouse at the far end; if it starts at the shore, it SHALL be possible to walk along it. A ferry SHALL have wide landings with a shelter and a barge at one of them.

#### Scenario: A walk along a breakwater
- **WHEN** a person goes from the shore along a breakwater
- **THEN** they reach the lighthouse without falling into the water

#### Scenario: A ferry landing
- **WHEN** there is a ferry in the plan
- **THEN** a barge stands at one landing, and both have a shelter

### Requirement: Port works in the scene
The scene SHALL show embankments as paved stone walls with steps to the water, shipyards with a hull on the slip, forts with guns and chains with their towers.
#### Scenario: Walk along the embankment
- **WHEN** the user walks from a street to a drawn embankment
- **THEN** the paving carries the walker along the water

### Requirement: Ready kinds of buildings in 3D
The scene SHALL build the buildings of the plan that have no model according to their kind on the allotted place, facing where they face on the plan, in the style of the city. Palaces with neighbouring numbers SHALL differ in their tops.

#### Scenario: A palace with a front yard
- **WHEN** a 60 by 70 m palace stands on the plan
- **THEN** in 3D it has three wings, a yard with a fountain, a fence and a gate

#### Scenario: A small place
- **WHEN** a palace is allotted a place smaller than 13 m
- **THEN** a house stands on it

### Requirement: A monastery in 3D
A building of the kind “Monastery with a cloister and a garden” SHALL get in 3D a church, a yard with a covered gallery, living quarters, a gate, a garden with vegetable beds and a fence. On a lot less than 46 m on its short side only the church SHALL stand.

#### Scenario: The entrance to the yard
- **WHEN** a person approaches the monastery from the street
- **THEN** an arched gate is open in the fence, and the yard is visible behind it

### Requirement: Fast opening of your own city
The system SHALL store in the browser the maps of the latest cities of its own generator and take a ready map instead of computing it anew. A map SHALL be computed again when the plan, the name or the code of the generator has changed. The plan page SHALL prepare the map of the open plan in advance. Without the storage a city SHALL open as before.

#### Scenario: Open again
- **WHEN** the user opens again a city they have already opened
- **THEN** the plan is not built anew, and the city appears faster

#### Scenario: The plan is changed
- **WHEN** the user edits the plan and opens 3D
- **THEN** the city by the new plan stands in the scene

### Requirement: Moats in 3D
A moat SHALL be dug into the ground of the scene. On gentle ground water SHALL stand in it, on steep ground it SHALL be dry, and dams SHALL hold the differences of level. A drawbridge that can be walked across SHALL lead over the moat.

#### Scenario: A walk through the gate
- **WHEN** a person goes along the road to the gate across the moat
- **THEN** they pass over the bridge and see the moat under it

### Requirement: Barracks and arsenal in 3D
Barracks SHALL get a fence with a gate, living quarters and a parade yard. An arsenal SHALL get a long building with wide gates and cannons in front of it.

#### Scenario: The parade yard
- **WHEN** a person enters the gate of the barracks
- **THEN** there is an open parade yard before them, and the buildings stand along the edges

### Requirement: Trade buildings in 3D
A covered market SHALL be open on all sides, on posts or on arches, with stalls inside. A guild hall SHALL have gables to the street and the coat of arms of the craft, a customs house a tower and scales before the entrance, a granary hatches under a hoisting beam on every floor.

#### Scenario: Under the roof of the market
- **WHEN** a person enters the covered market from the street
- **THEN** they walk between the stalls under a roof

### Requirement: A mill in 3D
A mill SHALL stand on a stone base by the water, and its wheel SHALL be lowered into the water.

#### Scenario: The view from the river
- **WHEN** one looks at the mill from the water
- **THEN** the lower part of the wheel is under water, and the house stands on the bank

### Requirement: A quarry in 3D
A quarry SHALL be a real pit in the ground: three benches, a way down that can be walked, a crane, a shelter and stacks of stone.

#### Scenario: Going down into the quarry
- **WHEN** a person goes along the way down
- **THEN** they end up below the edge of the pit and see the stone benches

### Requirement: Shacks and a leper house in 3D
Shacks SHALL have one floor, be made of boards or clay, be thatched and have no shops. A leper house SHALL have a fence with a gate, a chapel, small houses around a lawn, a well and an alms stone in front of the gate.

#### Scenario: The view from the city gate
- **WHEN** a person goes out of the gate of a city with shacks
- **THEN** the shacks are noticeably lower and poorer than the houses behind the wall

### Requirement: The coat of arms in 3D
The coat of arms of the city SHALL be visible on the gates, the flags of the towers and public buildings, and SHALL match the arms on the plan.

#### Scenario: Opening a plan
- **WHEN** a plan is opened in 3D
- **THEN** a shield with the arms of this plan hangs on the gate

### Requirement: Ships and bridges
Ships with tall masts SHALL stand only where one can sail from the sea or the river mouth without passing under a fixed bridge.

#### Scenario: A river beyond a bridge
- **WHEN** jetties lie upstream of a bridge
- **THEN** barges and boats stand there, but no ships

### Requirement: Buildings of the plan in the style of the city
The large buildings of the plan SHALL follow the style of the city: the shape of roofs, their pitch, domes and colours.

#### Scenario: A desert city
- **WHEN** the desert style is chosen for a city
- **THEN** the town hall, the guild hall and the barracks have flat roofs without tall gables

### Requirement: Return to the plan
The system SHALL show a link to its plan next to the name of a 3D city of its own generator. Cities from other sources SHALL NOT have the link.

#### Scenario: The plan of an open city
- **WHEN** the user presses “City plan”
- **THEN** the draft of this same city opens with the same name

#### Scenario: A city from an MFCG file
- **WHEN** a city from an MFCG file is open
- **THEN** there is no link to a plan

### Requirement: A castle with an outline in 3D
The scene SHALL show a castle with an outline with its outer and inner walls, gates, towers or bastions, the keep, the buildings of the yards, the way and the greenery. A bastion SHALL be a platform at the height of the wall walk with a parapet and a small turret at its tip.

#### Scenario: A castle with bastions
- **WHEN** a plan with a five-cornered castle with bastions is opened in 3D
- **THEN** the bastions stand out from the corners of the wall, and the keep and the buildings stand inside

#### Scenario: Saving
- **WHEN** a city with such a castle is saved to a file and opened again
- **THEN** its walls and bastions are the same

### Requirement: The inside of a castle in 3D
The scene SHALL show inner walls of any shape with their gates and towers, and the buildings and gardens that the brief put into the castle, in their places. A building with its own model SHALL show this model.

#### Scenario: A castle from a map
- **WHEN** a plan with a castle with bent inner walls, a great hall and gardens is opened in 3D
- **THEN** the walls, the hall and the gardens stand as on the plan

### Requirement: Villages and suburbs in 3D
Houses, churches, yards and lanes of villages and suburbs SHALL stand in 3D as on the plan, and the names of villages SHALL be names of districts there.

#### Scenario: A village in the scene
- **WHEN** a plan with a village is opened in 3D
- **THEN** its houses and church stand along its road

### Requirement: Arena and domed temple in 3D
An arena SHALL have rows of seats around sand and two open passages. When it is about twice as long as wide or longer, it SHALL be a race track with a wall along its middle. A domed temple SHALL be round, with a great dome and seven towers.

#### Scenario: Walk into an arena
- **WHEN** a person walks through the gate of an arena
- **THEN** they come out onto the sand, and the seats stop them on both sides

### Requirement: Woods, camps and tournament grounds in 3D
Woodland SHALL be thick with trees and have an uneven edge. An army camp SHALL have rows of tents, a commander's tent and, when it is large enough, a palisade with a gate and watchtowers. A tournament ground SHALL have lists with stands when they fit, and pavilions. Tents MUST NOT stand on each other, on the lists or outside the outline, and no trees SHALL grow in a camp. The gate of a palisade SHALL be open to a walker and in the walls of a virtual table.

#### Scenario: A large army camp
- **WHEN** a camp of 170 by 150 metres is opened in 3D
- **THEN** it has a palisade with one gate, watchtowers and rows of tents, and one can walk in through the gate

#### Scenario: A small camp
- **WHEN** a camp is only 36 metres wide
- **THEN** there are a few tents without a palisade

### Requirement: Orchards of the plan in 3D
A piece of greenery of the kind “orchard” SHALL have fruit trees of one species in even rows, whatever the share of orchards among the fields is.

#### Scenario: An orchard inside the walls
- **WHEN** an orchard is drawn between the houses and opened in 3D
- **THEN** fruit trees stand there in rows, and none of them stands on a house or a street

### Requirement: Names of the user in 3D
The map of a town SHALL carry the names that the user gave to gates, streets, squares, hills and points of the land. The labels over the scene SHALL show them before the generated ones. The compass and the signposts SHALL lead to them, and a scene for Foundry SHALL have a note with each name on its board.

#### Scenario: Own gate
- **WHEN** a gate is called “Lion Gate” and the town opens in 3D with labels on
- **THEN** the label stands over the gate, and signposts and the compass say “Lion Gate” instead of the side of the world

### Requirement: A lighthouse in 3D
The system SHALL build a lighthouse placed on the plan as a tall tower with a fire that burns at night, also outside the town, with a road to its door.

#### Scenario: A lighthouse on a cape
- **WHEN** a lighthouse is put on a cape away from the houses
- **THEN** it stands there in 3D, and its fire is lit at night

### Requirement: Ravines and still water in 3D
In 3D a ravine SHALL be cut into the ground with bushes on its sides, a road SHALL cross a deep one on a viaduct with tall arches, reeds SHALL grow around oxbow lakes and backwaters, and still water SHALL show no current.

#### Scenario: Road over a ravine
- **WHEN** a main road crosses a ravine deeper than 5.5 m
- **THEN** it stands on tall arches whose piers reach the bottom

### Requirement: Drawn land is in the scene
The scene SHALL reach as far as the hills, ridges, camps, tournament grounds, graveyards, parks and burial mounds that the user drew, up to 600 m beyond its usual edge. Woods, meadows and orchards SHALL NOT widen it.

#### Scenario: Ridge far from the town
- **WHEN** a ridge is drawn 600 m from a small town
- **THEN** the scene shows it whole

### Requirement: Even foot of a steep hill
A level place on a steep hill SHALL pass into the slope around it without a step: its influence on the land fades with the distance, and a street away from it SHALL leave its own land by no more than 12 m.

#### Scenario: Town on a tall hill
- **WHEN** a town stands on a hill 80 m high with its market on the top
- **THEN** no cliff appears in the land outside its walls

### Requirement: Wall of the old town in the scene
The scene SHALL show the wall of the old town as a wall of its own with towers and gates, a little lower than the outer wall. Its gates SHALL give no names to the signs in the streets.

#### Scenario: Walking through
- **WHEN** a city with a standing old wall is opened
- **THEN** the main street passes through its gate from the new quarters into the old town
