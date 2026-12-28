## ADDED Requirements

### Requirement: Maps of Canvas of Kings
The app SHALL open a `.mommap` file wherever it opens a city file and turn it into a map of its own, with the houses, roads, walls, water, bridges, fields and trees where their author put them, those inside quarters and along roads included. A damaged or foreign file and a map without houses SHALL be refused with a reason, and the open city SHALL stay.

#### Scenario: A drawn town
- **WHEN** a map with single houses, a quarter and a roof drawn along a line is opened
- **THEN** all of them are buildings that do not stand in one another

#### Scenario: A damaged file
- **WHEN** the file is cut in the middle
- **THEN** the app says that the map is damaged

### Requirement: Drawn land in steps
Raised plots of a drawn map SHALL become terraces, 1.5 metres for a unit of height before the relief setting, with a cliff where the author asked for one, and drawn stairs SHALL climb them. Water that ends at the border of the drawing SHALL go on behind it, a bay inside SHALL stay as drawn, and paving, walls and houses laid over the sea SHALL stand on an island.

#### Scenario: A paved terrace with stairs
- **WHEN** a plot raised by 3 units has a cliff and stairs at its edge
- **THEN** the land on it is 4.5 metres higher, the edge is a cliff and the stairs lead from the lower land to the upper
