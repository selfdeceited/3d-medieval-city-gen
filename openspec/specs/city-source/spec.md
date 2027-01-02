# city-source Specification

## Purpose

Gives the user an MFCG city for the 3D scene: from a file, a built-in example, a link or a set of generator parameters, with clear error messages.

## Requirements

### Requirement: Loading an export file
The system SHALL accept a JSON file exported from MFCG, through a file choice and by dragging it onto the window, and build a 3D city from it.

#### Scenario: A correct file
- **WHEN** the user drags onto the window a JSON exported from MFCG 0.12.3
- **THEN** the system shows the 3D city built from this file

#### Scenario: A file without optional layers
- **WHEN** the export has no water layer, and the lists of walls, squares and parks are empty
- **THEN** the city is built without these objects and without an error

### Requirement: Refusal of unsuitable data
The system SHALL reject a file that is not an export of an MFCG city, state the reason and keep the current scene unchanged.

#### Scenario: Not JSON
- **WHEN** the user loads a file that cannot be parsed as JSON
- **THEN** the system says that the file is not JSON, and the previous city stays on the screen

#### Scenario: A foreign GeoJSON
- **WHEN** the file has no layer of buildings
- **THEN** the system says that this is not an export of an MFCG city

### Requirement: A new city from parameters
The system SHALL get a new city from MFCG by the chosen size, seed and features: citadel, square, temple, walls, river, shore, parks, and set the name of the city if the user wishes.

#### Scenario: Set parameters
- **WHEN** the user chooses a large city with walls and a river, sets a seed and starts the generation
- **THEN** the system shows a 3D city made by MFCG with these parameters

#### Scenario: A random seed
- **WHEN** the user starts the generation without a seed
- **THEN** the system chooses a random seed and shows it, so that the city can be repeated

### Requirement: A city from an MFCG link
The system SHALL accept an MFCG permalink and load the city that it describes.

#### Scenario: A permalink
- **WHEN** the user pastes a link of the generator with seed and tags
- **THEN** the system shows the 3D version of the city with this same map

#### Scenario: A foreign address
- **WHEN** the user pastes a link to another site
- **THEN** the system rejects it and does not contact this address

### Requirement: An unavailable generator
The system SHALL report that the generator is unavailable and keep file loading and the examples working.

#### Scenario: No network
- **WHEN** generation is requested without access to the MFCG page
- **THEN** the system shows the reason and offers to load a file or an example, and the previous city stays on the screen

### Requirement: The app's own generator by default
On the first start the system SHALL show a city of its own generator and offer this generator first in the window for choosing a city: size, place, walls, castle, harbour, large buildings, name and seed. The watabou generator SHALL remain available in a collapsed section of the same window.

#### Scenario: First start
- **WHEN** the user opens the app for the first time
- **THEN** a 3D city of the app's own generator appears on the screen

#### Scenario: A new city
- **WHEN** the user chooses a small city in a bay without walls, sets a seed and presses “Create city”
- **THEN** the system builds such a city without using the network, and reloading by the address shows the same city

#### Scenario: A city without a name
- **WHEN** the user creates a city and does not type a name
- **THEN** the city gets a made-up name that suits the place

#### Scenario: A wrong seed
- **WHEN** the user types something that is not a number into the seed
- **THEN** the system explains the error, and the open city stays

### Requirement: Examples of watabou cities
The system SHALL offer built-in MFCG cities of different sizes, available without a network, in the section of the watabou generator.

#### Scenario: Opening an example
- **WHEN** the user expands the section of the watabou generator and chooses an example
- **THEN** a 3D city from the example appears on the screen without using the network

### Requirement: Maps of Canvas of Kings
The app SHALL open a `.mommap` file wherever it opens a city file and turn it into a map of its own, with the houses, roads, walls, water, bridges, fields and trees where their author put them, those inside quarters and along roads included. A damaged or foreign file and a map without houses SHALL be refused with a reason, and the open city SHALL stay.

#### Scenario: A drawn town
- **WHEN** a map with single houses, a quarter and a roof drawn along a line is opened
- **THEN** all of them are buildings that do not stand in one another

#### Scenario: A damaged file
- **WHEN** the file is cut in the middle
- **THEN** the app says that the map is damaged

### Requirement: Drawn land in steps
Raised plots of a drawn map SHALL become terraces, 3.2 metres for a unit of height before the relief setting, with a cliff where the author asked for one, and drawn stairs SHALL climb them. Water that ends at the border of the drawing SHALL go on behind it, a bay inside SHALL stay as drawn, and paving, walls and houses laid over the sea SHALL stand on an island.

#### Scenario: A paved terrace with stairs
- **WHEN** a plot raised by 3 units has a cliff and stairs at its edge
- **THEN** the land on it is 9.6 metres higher, the edge is a cliff and the stairs lead from the lower land to the upper

### Requirement: Roads between drawn terraces
A road of a drawn map that crosses the edge of a terrace SHALL climb it as a slope spread along the road and not as a step. A house at the edge SHALL stand on one level and have its door on the side of that level where a side allows it.

#### Scenario: A road onto a terrace
- **WHEN** a long straight road leads over the cliff of a raised plot
- **THEN** it rises evenly and nowhere like the cliff beside it

### Requirement: Solid parts of a drawn castle
A closed wall of a drawn map SHALL be a solid part of the castle: walls on all sides and a paved platform with battlements at the height of the walls that lead to it. Towers at its corners, houses and things drawn on it SHALL stand on that platform.

#### Scenario: A house on a platform
- **WHEN** a house is drawn inside a closed wall
- **THEN** it stands on the platform, higher than a house beside the wall

### Requirement: Surfaces of drawn squares
The system SHALL take the surfaces of squares from a map of Canvas of Kings: cobbles with a soft edge and roads over them, slabs, and decks of planks with a clean edge. The user SHALL be able to turn this off for the whole city.

#### Scenario: A harbour deck
- **WHEN** a map with a wooden deck at the harbour is opened
- **THEN** the deck is made of planks, and the squares of stone keep their stone

### Requirement: Surfaces of drawn roads
The system SHALL take the surface, softness and width of every road from a map of Canvas of Kings: dense paving, scattered cobbles, gravel, cart roads, footpaths and ruts. Footpaths and ruts SHALL NOT become main roads. The switch for drawn squares SHALL turn this off as well.

#### Scenario: Ruts through the fields
- **WHEN** a map with a long pair of ruts is opened
- **THEN** a narrow earthen track with a soft edge runs there, not a paved main road

### Requirement: Famous cities
The window for a new city SHALL offer well-known cities of books and games, each with a picture, a name and a line about where it comes from. A chosen one SHALL open with its own look, its changes and a first view, without a server, and the address SHALL name it. The window SHALL say that the app is not connected with the authors and publishers.

#### Scenario: A famous city
- **WHEN** the user clicks the picture of Baldur’s Gate
- **THEN** the city opens with its old inner wall, the harbour and the fortress on the long bridge

#### Scenario: A reload
- **WHEN** the page is reloaded after that
- **THEN** the same city opens again
