# mcp-planning Specification

## Purpose

Describes creating and editing cities in words through MCP without an open page.

## Requirements

### Requirement: A city from conditions
From conditions the system SHALL build from one to six variants and return for each a number, figures, broken conditions, links and a common picture.

#### Scenario: Several variants
- **WHEN** conditions are given and the number of variants is 4
- **THEN** four cities with different seeds are saved, and the picture shows them side by side with their numbers

#### Scenario: A condition is not met
- **WHEN** a condition cannot be met on this land
- **THEN** the answer names the place and the reason

### Requirement: Conditions of another city
The system SHALL allow taking the conditions of a finished city or of an example of a real city and changing some of them.

#### Scenario: The same city with a river
- **WHEN** a city is taken and given a river
- **THEN** a new city with the former conditions and a river appears, and the source one does not change

### Requirement: Inspection
The system SHALL return a picture of the whole city or of a part of it, and a list of places and districts with keys for edits.

#### Scenario: A part of the city
- **WHEN** the surroundings of a place are requested
- **THEN** the picture shows only them, larger

### Requirement: Editing
The system SHALL apply a batch of edits of places, districts and the whole city entirely or not at all, and report what has changed.

#### Scenario: A bad edit in a batch
- **WHEN** the second of three edits is impossible
- **THEN** the city stays as it was, and the answer names the second edit and the reason

#### Scenario: An edit touched neighbouring districts
- **WHEN** after a new bridge or market, districts that the edit did not name got another character
- **THEN** the answer lists them with the old and the new character

### Requirement: Undo and storage
The system SHALL keep cities between runs, undo edits and delete a city only by its number.

#### Scenario: Restart
- **WHEN** the app is restarted
- **THEN** the cities and the history of their edits are in place

### Requirement: A short link
The system SHALL open a city by its number on the plan page and in 3D.

#### Scenario: A link to the plan
- **WHEN** the plan page is opened with the number of a city
- **THEN** the city is shown as a draft that can be edited with the mouse

### Requirement: Buildings of the plan through MCP
The conditions and edits SHALL accept a building with the number of a model from the library. The size and name MUST be taken from the model if they were not named. An unknown model SHALL be refused with a reason.

#### Scenario: A palace by model number
- **WHEN** the conditions name the number of a model and a place
- **THEN** the plan leaves ground of its size for it

### Requirement: Greenery and ponds through MCP
The conditions and edits SHALL accept greenery of every kind, woodland, orchards, tournament grounds and army camps included, and ponds, and the information about the plan SHALL name their keys, kind, name and size.

#### Scenario: A graveyard on request
- **WHEN** an edit adds greenery of the kind “graveyard” by points
- **THEN** it appears on the plan, and the answer has its key

### Requirement: Marshes through MCP
The conditions and edits SHALL accept marshes, and the information about the plan SHALL name their keys and causeways.

#### Scenario: A marsh by points
- **WHEN** an edit adds a marsh by points
- **THEN** it appears on the plan, and the answer has its key

### Requirement: The shore in the conditions
MCP SHALL accept `wharves`, `moles` and `ferries` in the conditions of a town and the edits `wharf`, `mole`, `ferry`. The information about the town SHALL name the number of jetties when a wharf shore is set.

#### Scenario: A breakwater by an edit
- **WHEN** an agent adds a `mole` with a line into the sea
- **THEN** it is seen among the places of the town with its width and points

### Requirement: Bridges through MCP
MCP SHALL accept the bridge spacing `spans` in the conditions and the edit of a town, and the name of a bridge `name`.

#### Scenario: Fewer bridges
- **WHEN** the assistant changes `spans` of a city with canals to 800
- **THEN** there are no more bridges than before

### Requirement: Port works through MCP
The conditions of a town and the plan edits SHALL accept embankments, shipyards, forts and chains.
#### Scenario: Port in the conditions
- **WHEN** a client makes a town with embankments, docks, forts and chains
- **THEN** the plan holds them or names the ones that found no place

### Requirement: Ready looks for the chat
The conditions and edits through MCP SHALL accept the look of a building and list all looks with recommended sizes.

#### Scenario: A palace without a model
- **WHEN** the chat adds a building with the look of a palace and a size
- **THEN** the plan frees the ground, and no model needs to be made

### Requirement: The port in the conditions of the chat
New cities through MCP SHALL get an embankment and a shipyard by themselves unless these are turned off. Cities from sources, with a drawn sea or modelled on a saved city MUST be built without this until the condition is set.

#### Scenario: A city from a map
- **WHEN** the chat builds a city from a map from sources
- **THEN** the port has only what the chat named

### Requirement: Monasteries in the conditions of the chat
The chat SHALL be able to put a monastery with the look `abbey` in the city and outside it. Without a size the monastery SHALL get a plot into which the courtyard fits.

#### Scenario: A monastery on request
- **WHEN** the chat adds a building with the look `abbey` without a size
- **THEN** a monastery of 68 × 58 m appears on the plan

### Requirement: The military part in the conditions of the chat
The chat SHALL be able to set moats with the field `moats` and put buildings with the looks `barracks` and `arsenal`. The answer about the plan SHALL have the length of the moats.

#### Scenario: A moat on request
- **WHEN** the chat changes `moats` of a city to `castle`
- **THEN** a moat appears around the castle, and the answer names its length

### Requirement: Trade in the conditions of the chat
The chat SHALL be able to put buildings with the looks `market`, `guild`, `customs`, `granary` and a mill as the place kind `mill`.

#### Scenario: A mill on request
- **WHEN** the chat adds a place of the kind `mill` by a river
- **THEN** a mill appears on the plan, and a road comes to it

### Requirement: Surroundings in the conditions of the chat
The chat SHALL be able to set the field `outskirts`, put a building of the look `leper` and a place of the kind `quarry`.

#### Scenario: A quarry on request
- **WHEN** the chat adds a place of the kind `quarry` outside the city
- **THEN** a quarry with a road appears on the plan

### Requirement: Castles in the conditions of the chat
The chat SHALL be able to give castles with the list `castles` (outline, yards, inner walls, towers, bastions, gate, name, only own buildings) and to add, move, change and remove them in a draft as places of the kind `citadel`, and their inner walls as places of the kind `bailey`. The description of the tools SHALL say that halls and greens placed inside the outline belong to the castle.

#### Scenario: A castle from a map
- **WHEN** the chat builds a city from a map on which the outline of a castle is seen
- **THEN** the castle of the plan has this outline

#### Scenario: A change on request
- **WHEN** the chat sets `bastions` of `citadel:0`
- **THEN** bastions stand at the corners of this castle

#### Scenario: A castle known in detail
- **WHEN** the chat gives a castle with inner walls, points of towers and halls inside the outline
- **THEN** the plan has these walls, towers and halls inside the castle

### Requirement: Suburbs and villages in the conditions of the chat
The chat SHALL be able to set the fields `suburbs` and `villages` in the conditions of a city and to add, move, change and remove places of the kinds `suburb` and `village`. The instructions of the server SHALL ask to trace built-up land outside the walls and villages from a map.

#### Scenario: A map with villages
- **WHEN** a city is made from a map that shows villages with names
- **THEN** they stand in the plan under these names

### Requirement: Arena in the conditions of the chat
The chat SHALL be able to put buildings with the looks `arena` and `dome`, up to 300 m long.

#### Scenario: A race track on request
- **WHEN** the chat adds a building with the look `arena` and the size 90 × 240 m
- **THEN** a race track appears on the plan

### Requirement: Names through MCP
An assistant SHALL be able to name gates, streets, squares, hills and points of the land, both in the conditions of a new town and by edits. The answer about a town SHALL tell the keys of its gates and of up to 40 streets with their names, and marks of the user on the plan SHALL tell the key of the street under them.

#### Scenario: Several names at once
- **WHEN** the assistant sends one batch that names two streets and a gate
- **THEN** all of them have their names, the town is built once, and the answer lists them as named by the user

### Requirement: A second try for a picture
When the picture of a plan could not be drawn, it SHALL be drawn once more in a fresh browser. The answer SHALL come without a picture only after the second failure, or when there is no browser at all.

#### Scenario: The hidden browser was closed
- **WHEN** the hidden browser does not answer
- **THEN** a new one draws the picture
