## ADDED Requirements

### Requirement: Turret of a house
The user SHALL be able to choose the shape and size of the turret on a house, to add one to a house without it and to take it off, in the card of the house and through MCP. A turret SHALL go along when its house is moved.

#### Scenario: Another shape
- **WHEN** the user picks the four-rayed spire for a house and makes it larger
- **THEN** that house alone gets such a turret of the new size

#### Scenario: Taken off
- **WHEN** the user picks no turret
- **THEN** the roof is whole again
