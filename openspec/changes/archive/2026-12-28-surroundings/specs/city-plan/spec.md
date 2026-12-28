## MODIFIED Requirements
### Requirement: Greenery on the plan
The brief SHALL accept up to 48 outlines of greenery and open ground: park, meadow, cemetery, woodland, tournament ground or army camp, with or without a name. On them there MUST be no houses or yards. Squares, buildings, the castle, walls and roads SHALL cut their place out of them. An outline that lies mostly inside a castle with an outline SHALL become a garden of this castle. The population of the city SHALL not depend on the area of greenery if it was given as a number.

#### Scenario: Park by a square
- **WHEN** the outline of a park is drawn roughly and runs into a square and a main street
- **THEN** the square and the street are intact, the park takes the rest, and there are no houses in it

#### Scenario: No room for the park
- **WHEN** the outline lies in water
- **THEN** there is no park on the plan, and the report says why

#### Scenario: Beyond the map
- **WHEN** the outline of a wood lies entirely beyond the edge of the map
- **THEN** there is no wood on the plan, and the report names the edge of the map as the reason

## ADDED Requirements
### Requirement: Army camps and tournament grounds on the plan
A road SHALL come to the gate of an army camp and of a tournament ground where the land allows it. Neither of the two SHALL lie on both sides of a road or a wall: the largest piece stays.

#### Scenario: An army camp in the fields
- **WHEN** an army camp is drawn outside the walls
- **THEN** a road leads to its gate, and there are no houses in it
