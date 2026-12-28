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
