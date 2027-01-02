# city-things Specification

## Purpose

Things in the streets, in yards, at the jetties and in the fields: where they stand, how many there are and how to edit them.

## Requirements

### Requirement: Things that suit the place
The system SHALL place things according to the purpose of the place: at buildings by their occupation, in yards separately from streets, at the jetties, on squares, at the gates, on shores, fields and roads.

#### Scenario: A tavern
- **WHEN** a tavern has a yard
- **THEN** barrels and a woodpile stand in the yard, and tables with benches stand in the street at the entrance

#### Scenario: A port
- **WHEN** the city has jetties
- **THEN** cranes, cargo and boats appear at them

### Requirement: A free passage
The system SHALL NOT place things inside buildings and walls, on the carriageway, in front of doors or inside one another.

#### Scenario: Dense fabric
- **WHEN** things are placed in any city
- **THEN** none of them crosses the footprint of a building, a road or another thing

### Requirement: Number of things
The system SHALL let the user change the total number of things, the number of each kind and the number in a district, down to none at all. Decreasing and increasing SHALL NOT move the other things.

#### Scenario: A city without barrels
- **WHEN** the user sets the kind “Barrel” to zero
- **THEN** the barrels of this kind disappear, and the other things stay in their places

### Requirement: Editing a place
The system SHALL allow choosing a thing or a building by a click and removing, adding, moving, turning or replacing a single thing, removing all things of the place and bringing back the original arrangement.

#### Scenario: An edit fixes the place
- **WHEN** the user removed one barrel at a tavern and then changed the general settings
- **THEN** the arrangement at the tavern stays as the user left it

#### Scenario: Saving
- **WHEN** a project with edits of things is saved and opened again
- **THEN** all things stand the same way

### Requirement: Things on a walk
The system SHALL NOT let a walker pass through large things.

#### Scenario: A cart in the street
- **WHEN** a walker walks into a cart
- **THEN** the walker goes around it and does not pass through it

### Requirement: Signposts
The system SHALL put signposts at crossroads, on squares and at the gates; each board SHALL bear the name of a place and point in the direction of the shortest way to it along the streets.

#### Scenario: A crossroads
- **WHEN** the user comes up to a signpost in a city with a castle
- **THEN** the names of places can be read on the boards, and a board points along the street that leads to its place

#### Scenario: A moved signpost
- **WHEN** the user moves a signpost
- **THEN** its boards show the right direction from the new place

#### Scenario: The use of a building is changed
- **WHEN** the user turns a house into a hospital
- **THEN** the nearest signposts may lead to it

### Requirement: Local things
The system SHALL replace some of the ordinary things with things of the chosen style in the same places. The set SHALL change together with the style and separately from it.

#### Scenario: A desert city
- **WHEN** the user chooses the desert city
- **THEN** jugs and amphorae stand in place of some barrels, camels in place of some carts, and the other things stay in their places

#### Scenario: One kind
- **WHEN** the user sets the kind “Camel” to zero
- **THEN** the camels disappear, and the other things do not change

### Requirement: Large ships
Large ships SHALL lie at the piers of a harbour, at embankments and on the roadstead, only where the water is deep under the whole hull. They SHALL be managed like other things.
#### Scenario: Harbour of a large town
- **WHEN** a harbour has long piers in open water
- **THEN** cogs, carracks or galleys lie there and no hull touches the land or a pier

### Requirement: Bridge names
At both ends of a bridge that has a name the system SHALL put a post with a board that bears this name. The signposts of the city SHALL lead to such a bridge.

#### Scenario: A named bridge
- **WHEN** a bridge is named “Stone Bridge” in the draft and the city is opened in 3D
- **THEN** a board “Stone Bridge” stands at each end of the bridge

#### Scenario: A bridge without a name
- **WHEN** a bridge has no name
- **THEN** it has no boards

### Requirement: Things of a drawn map
Stalls, tents, goods, carts with their animals, boats, ships, cranes, wells, cattle and other known things of a drawn map SHALL stand where their author put them, except under a roof. The user SHALL be able to change them like any others, and the amount settings SHALL apply to them. Squares, jetties, shores and fields of such a map SHALL get no things by chance.

#### Scenario: A market on the map
- **WHEN** a drawn map has three stalls on a square
- **THEN** exactly these three stalls stand on it in 3D

#### Scenario: A boat pulled ashore
- **WHEN** one boat is drawn on the water and one on the beach
- **THEN** the first floats and the second lies on the sand

### Requirement: Wells, animals and festive things
The choice of things SHALL include a well, a string of flags, a statue of an angel, a ballista, a horse, an ox, a sheep and a pig, for any city.

#### Scenario: A horse in a yard
- **WHEN** the user picks a horse and a place in a yard
- **THEN** a horse stands there and stays after saving and opening the city

### Requirement: Lighthouse as an object
The system SHALL offer a lighthouse in several looks among the objects that the user can put into a finished city.

#### Scenario: Put by hand
- **WHEN** the user puts a lighthouse on a free place by the water
- **THEN** it stands there and shines at night

### Requirement: Pictures of things
Every kind of object and every own model SHALL have a picture drawn from the model that stands in the city. The pictures SHALL work without a server and SHALL be drawn only when they come into view.

#### Scenario: Any kind
- **WHEN** a picture of any usual kind is drawn
- **THEN** it shows the object on a clear background

#### Scenario: Site without a server
- **WHEN** the objects are opened on the public site
- **THEN** the tiles show pictures

### Requirement: Catalogue of things
Objects SHALL be chosen from one catalogue of groups and tiles with a field that filters by word. The settings, adding an object to a place, replacing one and an own model that stands instead of a usual object SHALL all use it.

#### Scenario: Find by word
- **WHEN** a word is typed into the field
- **THEN** only the matching objects are shown, the best match first

#### Scenario: Tools of a kind
- **WHEN** a tile is clicked in the settings
- **THEN** its number, “Place” and “Show in the city” open below it

#### Scenario: Replace an object
- **WHEN** a tile is clicked in the catalogue of a chosen object
- **THEN** the object of the place becomes that kind

### Requirement: An orderly market
Market stalls SHALL stand on a square in straight rows, back to back in pairs with lanes for the buyers between their fronts, or along the sides of the square around an open middle. Goods SHALL lie behind the stalls.

#### Scenario: A large square
- **WHEN** a city has a large market square
- **THEN** its stalls form rows with equal steps, and their fronts look into the lanes

### Requirement: Mesoamerican things
In the Mesoamerican city the things SHALL be local ones: fire bowls in place of lamps, stalls under palm leaves, mats with goods, carved stelae, a skull rack, turkeys and dugout canoes. Carts, wheels, anvils, horses and ships SHALL NOT appear unless the user places them. Every such thing SHALL be in the list of objects under “Mesoamerica”.

#### Scenario: No wheels
- **WHEN** the user picks the Mesoamerican city
- **THEN** baskets, pots and agaves stand where carts stood

### Requirement: Market stalls match the shops
Stalls on the markets SHALL have the look chosen for shop fronts: striped awnings, plain cloth, sails, plank roofs or short curtains. Their places and number SHALL NOT depend on the look.

#### Scenario: A desert market
- **WHEN** the city is in the desert style
- **THEN** its market stalls stand under sails on poles
