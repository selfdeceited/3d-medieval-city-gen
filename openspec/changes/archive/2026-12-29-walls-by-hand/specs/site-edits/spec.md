## ADDED Requirements

### Requirement: Shape of a wall or a fence
The system SHALL let the user move, add and remove corners of a wall or a fence of a finished city, take single stretches away and put towers on corners of a wall or remove them. Gates SHALL stand where streets cross the new line, and nothing SHALL be built in the water.

#### Scenario: A corner is pulled out
- **WHEN** the user drags a corner of a city wall outwards and lets go
- **THEN** the wall and its tower stand at the new place, and streets that cross it go through gates

#### Scenario: A breach
- **WHEN** the user removes one stretch of a wall
- **THEN** only this stretch is missing, and it can be brought back

### Requirement: Build and remove walls and fences
The system SHALL build new walls and fences along a line drawn by clicks, open or closed, and remove any wall or fence and bring it back. Houses under a new wall SHALL go and return with it; a new fence SHALL break off at houses and streets.

#### Scenario: A new wall through houses
- **WHEN** the user draws a wall across a block
- **THEN** the houses in its way are gone, and removing the wall brings them back

#### Scenario: Bring back a wall
- **WHEN** the user clicks the place of a removed wall and brings it back
- **THEN** the city matches the original one

### Requirement: Look of one wall or fence
The system SHALL change the height, thickness, material, battlements and roundness of a single wall and the kind, height and roundness of a single fence, and take each of them back separately.

#### Scenario: One higher wall
- **WHEN** the user makes one wall higher
- **THEN** the other walls keep their height
