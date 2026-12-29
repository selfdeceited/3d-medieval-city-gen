## ADDED Requirements

### Requirement: Kinds of fences
The system SHALL draw fences as planks, pickets, wattle, rails, hedges, low stone walls or iron railings: as on the map, or one kind for the whole city, or none, with a height and roundness of corners for all.

#### Scenario: Hedges everywhere
- **WHEN** the user chooses hedges for the city
- **THEN** all fences become hedges except those that have a kind of their own

### Requirement: Battlements and thickness of walls
The system SHALL offer square, swallowtail, pointed and rounded battlements and a thickness for all walls of the city.

#### Scenario: Swallowtail battlements
- **WHEN** the user chooses swallowtail battlements
- **THEN** walls, gates and open towers carry them
