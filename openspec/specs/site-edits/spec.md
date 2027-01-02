# site-edits Specification

## Purpose

Describes edits of the houses, ground and towers of a finished 3D city on top of its map.

## Requirements

### Requirement: Move a house
The system SHALL move and turn a house of a finished city, keeping its number, look, edits and things, and SHALL NOT change other houses except the windows of neighbours.

#### Scenario: A free place
- **WHEN** a house is moved to a free place
- **THEN** it stands there, and the rest of the city is as before

#### Scenario: An occupied place
- **WHEN** another house stands at the given point
- **THEN** the house is set nearby, no farther than 14 m, or nothing changes and the reason is named

#### Scenario: Another street
- **WHEN** a house is moved to another street without a given rotation
- **THEN** it faces that street with the same side it turned to the former one

### Requirement: Correct the ground
The system SHALL smooth, level, raise and lower an area of ground with a soft edge and SHALL NOT change the water and the bed.

#### Scenario: Smooth
- **WHEN** an area with a ledge is smoothed
- **THEN** the greatest slope inside it is smaller than before, and the ground around is as before

#### Scenario: Raise
- **WHEN** an area is raised by 5 m
- **THEN** its middle is 5 m higher, and the houses stand on the new ground

### Requirement: Remove a tower
The system SHALL remove a single tower of a wall, castle or gate, keeping the wall without gaps.

#### Scenario: A tower on a corner
- **WHEN** a corner tower is removed
- **THEN** both walls meet in this corner

### Requirement: Bring back
The system SHALL bring back each edit of a place separately, keep the edits in the file of the city and open files without them.

#### Scenario: Bring back a house
- **WHEN** a moved house is brought back
- **THEN** the city matches the original one

### Requirement: By hand
The system SHALL give the same edits on the page: from the card of a house, by a click on a tower and with a relief brush, and undo the last one.

#### Scenario: A house under the pointer
- **WHEN** the user has chosen “Move” and moves the pointer
- **THEN** a glowing outline shows where the house will stand

### Requirement: Look of one tower
The system SHALL change the height, width, top and steepness of the roof of a single tower of a wall, castle or gate, on the page and through MCP, and take each of them back separately. The width of a gate tower SHALL follow from its gate. One movement of a slider SHALL be one step to undo.

#### Scenario: A taller tower
- **WHEN** the user clicks a tower and makes it higher and wider
- **THEN** that tower alone grows, and the walls still meet it without gaps

#### Scenario: Back to the others
- **WHEN** the user resets a value
- **THEN** the tower takes that of the city again

### Requirement: Remove a house
The user SHALL be able to remove a house from its card or with the Delete key and to bring it back at once or later by a click on its empty place.

#### Scenario: Removed and brought back
- **WHEN** the user removes a house, closes the tool and clicks the empty place
- **THEN** the page offers to bring the house back, and it returns with its look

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

### Requirement: Single trees can be removed
The system SHALL let the user select a single tree or bush with a click and remove it without rebuilding the city. A removed tree SHALL stay away under other settings, in the saved file, in walks and in exports, until the user brings it back from its empty place or resets the edits.

#### Scenario: A tree hides a house
- **WHEN** the user clicks a tree and removes it
- **THEN** it disappears at once and nothing else changes

#### Scenario: The tree is wanted again
- **WHEN** the user clicks the place where it stood
- **THEN** the card offers to bring it back

### Requirement: Towers of changed walls keep apart
The system SHALL NOT build a tower of a wall that the user has built or moved where it would run into another tower or a gate. Towers of the map SHALL stay, a gate SHALL lose only the tower without room, and the editor SHALL tell which towers were left out.

#### Scenario: A new wall begins at a tower
- **WHEN** the user draws a wall that begins at a tower of the city wall
- **THEN** the wall joins this tower, and no second one stands in it

#### Scenario: No room at a corner
- **WHEN** the user asks for a tower at a corner right beside a gate
- **THEN** nothing is built, and the editor says that another tower is too close

### Requirement: Fewer towers of one wall
The system SHALL remove every other tower of a wall of a finished city at once, and keep those at the ends of an open wall.

#### Scenario: A wall of any map
- **WHEN** the user clicks a city wall and presses “Fewer towers”
- **THEN** about half of its towers are gone, and “Undo” brings them back
