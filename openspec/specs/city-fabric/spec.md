# city-fabric Specification

## Purpose

Fills the frame of the city: lanes, blocks, plots, houses, yards, churches and fields, with adjustable density and sizes.

## Requirements

### Requirement: Streets and blocks
The system SHALL divide districts into blocks by lanes, SHALL make the blocks of old parts smaller and more crooked than those of new ones and SHALL leave each block a way out to a street.

#### Scenario: Old and new
- **WHEN** the city has two eras of growth
- **THEN** the average block of the old nucleus is smaller than a block of the new part

#### Scenario: Edit at one end
- **WHEN** a place at the edge of the city changes in a draft
- **THEN** the blocks that the edit did not reach stay as before

### Requirement: Straight grid of the old centre
The system SHALL, if chosen, build the old nucleus as a straight grid whose main streets meet at the market.

#### Scenario: Antique centre
- **WHEN** the straight grid is chosen in the brief
- **THEN** the streets of the nucleus run in two directions at a right angle, and the roads in come to the main streets of the grid

### Requirement: Plots and houses
The system SHALL divide blocks into plots with a way out to a street and SHALL put on them houses that do not overlap and do not stand on a street, in water or on a wall. The street wall of a house SHALL be known.

#### Scenario: Dense centre
- **WHEN** a plot stands by the market
- **THEN** its house faces straight onto the street and most often touches its neighbours

#### Scenario: Number of houses
- **WHEN** a city of ten thousand inhabitants is built
- **THEN** there are from four to nine inhabitants per house

### Requirement: Churches and fields
The system SHALL put a cathedral at the market of the city and parish churches in the districts, each with its own yard, and SHALL surround the city with fields.

#### Scenario: Parishes
- **WHEN** the city has more than three thousand inhabitants
- **THEN** it has a cathedral and at least one church

### Requirement: Fabric settings
The system SHALL accept in the brief a density from 30% to 200%, the size of houses and the width of lanes, and changing them SHALL not change the frame. Density SHALL noticeably change the share of land under houses: at the upper limit it is at least one and a half times the usual, at the lower limit no more than half the usual.

#### Scenario: Denser
- **WHEN** the density is increased
- **THEN** there are more houses and more built-up land, and the roads, walls and districts stay as before

#### Scenario: Crowding
- **WHEN** the density is much higher than usual
- **THEN** second houses stand in the yards, and the houses on the street touch their neighbours

### Requirement: District density
The system SHALL accept for any district its own density instead of the common one, and it SHALL change the houses of this district only.

#### Scenario: One district
- **WHEN** a district is given its own density
- **THEN** its houses change, and the houses of the other districts stay as before

#### Scenario: Common density
- **WHEN** the common density is changed after that
- **THEN** the district with its own density stays as it was

### Requirement: Streets on a slope
The system SHALL take the steepness of the land into account when it divides districts and blocks by streets: on a slope streets SHALL run mostly along it, and climbs SHALL be as gentle as possible. In the steepest places there SHALL NOT be houses.

#### Scenario: Hilly city
- **WHEN** a city is built on a hill or ridges
- **THEN** lanes steeper than 25% make up no more than a few percent of their length

#### Scenario: Level ground
- **WHEN** the land is level
- **THEN** a block is divided by the shortest convenient street

### Requirement: Shape of houses
The system SHALL put houses close to a rectangle even on slanted plots; the sharp end of a plot SHALL remain a yard or a garden. When choosing streets inside districts, the system SHALL avoid sharp wedges between them.

#### Scenario: Sharp crossing
- **WHEN** two streets meet at a sharp angle
- **THEN** there is no wedge-shaped house at the very corner, and the nearest house stands straight along one of the streets

#### Scenario: The whole city
- **WHEN** a city is built with the usual settings
- **THEN** houses that occupy less than 70% of their bounding rectangle and have no annex are no more than one in a hundred

### Requirement: Character of a district
The system SHALL give each district a character: merchant, craft, rich, poor, port or ordinary, and SHALL choose it by the place of the district: market, castle, water, gates, height and era. The character SHALL change the density and size of houses. An edit in one place SHALL NOT change the character of districts that it does not touch.

#### Scenario: District at the market
- **WHEN** a city is built
- **THEN** the district that faces the main market more than the others is a merchant one

#### Scenario: Outskirts
- **WHEN** many cities are built
- **THEN** poor districts are on average farther from the market than rich and merchant ones

#### Scenario: Size of houses
- **WHEN** the city has rich and poor districts
- **THEN** the houses in the rich ones are on average larger

### Requirement: Yards and gardens
The system SHALL limit the yard behind a house to 10–15 metres, gather the land deep inside a block into common gardens and join the narrow yards of neighbours, so that fences do not cut a block into strips.

#### Scenario: Deep block
- **WHEN** a wide middle of the block remains behind the houses
- **THEN** it is divided into gardens, and nine out of ten yards and gardens are no longer than 2.3 times their width

#### Scenario: Houses do not change
- **WHEN** the division into yards changes
- **THEN** each house stands in its own yard, and the yards do not overlap each other

### Requirement: Sharp corners between streets
In a city with the “Great buildings” choice, the system SHALL pave the sharp end of a block between two streets. There MUST be no stairs on such a place. Drafts without this choice stay as before.

#### Scenario: Two streets meet at an angle of 30°
- **WHEN** the generator builds a block with such an angle
- **THEN** the wedge is paved up to a width of 6.5 m, and there is no house on it

### Requirement: Long houses around common yards
The brief SHALL accept a share of blocks, 0 by default, that long houses close along their edges around one common yard with a way in from the street. Blocks that are small, steep or sharp SHALL keep separate houses. With a share of 0 the fabric SHALL be the same as without the field.

#### Scenario: A town with yards
- **WHEN** a town on a plain is built with the share 1
- **THEN** many blocks have long and bent houses around a yard, and no house stands on a street or on another house

#### Scenario: An old draft
- **WHEN** a brief without the share is opened
- **THEN** the town is the same as before

### Requirement: Houses of a compact town
In a town with the `compact` condition houses SHALL stand closer than usual, and yards around great buildings SHALL be narrow. The density slider SHALL multiply this density, and a density of a single district SHALL remain the last word.

#### Scenario: Many great buildings
- **WHEN** a small walled town with a drawn border and 12 great buildings is built with several seeds, with and without the condition
- **THEN** all 12 buildings stand in every compact one, and these have together at least a tenth more houses
