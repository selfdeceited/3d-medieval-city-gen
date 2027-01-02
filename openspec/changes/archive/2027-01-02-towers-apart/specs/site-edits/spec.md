## ADDED Requirements
### Requirement: Towers of changed walls keep apart
The system SHALL NOT build a tower of a wall that the user has built or moved where it would run into another tower or a gate. Towers of the map SHALL stay, a gate SHALL lose only the tower without room, and the editor SHALL tell which towers were left out.

#### Scenario: A new wall begins at a tower
- **WHEN** the user draws a wall that begins at a tower of the city wall
- **THEN** the wall joins this tower, and no second one stands in it

#### Scenario: No room at a corner
- **WHEN** the user asks for a tower at a corner right beside a gate
- **THEN** nothing is built, and the editor says that another tower is too close
