## ADDED Requirements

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
