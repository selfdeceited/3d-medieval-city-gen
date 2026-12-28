# city-interpretation Specification

## Purpose

Restores the roles of objects that the MFCG export does not give directly, so that each object gets a suitable 3D model.

## Requirements

### Requirement: Castle and citadel
The system SHALL treat as a citadel the wall outline inside which the castle stands, and distinguish it from the city wall.

#### Scenario: City with a citadel
- **WHEN** the export has two wall outlines and one large building stands inside the smaller one
- **THEN** this building gets the role of a castle, and the smaller outline gets the role of a citadel wall

### Requirement: Cathedral and churches
The system SHALL find the cathedral at the main square and the parish churches among the large detached buildings of the districts.

#### Scenario: Church by the square
- **WHEN** a building much larger than the typical one stands next to the square
- **THEN** it gets the role of a cathedral

#### Scenario: City without a church
- **WHEN** the city has no square and no building noticeably larger than the others
- **THEN** no building gets the role of a cathedral

### Requirement: Gates
The system SHALL determine a gate where a road passes through a wall vertex, and put towers at the other vertices.

#### Scenario: Road through a wall
- **WHEN** a vertex of a road coincides with a vertex of a wall
- **THEN** a gate oriented along the road is determined at this point

### Requirement: Wall gaps at water
The system SHALL not build a wall on segments lying on the coastline, and SHALL leave a water passage where a river crosses the wall.

#### Scenario: Port city
- **WHEN** the wall outline partly runs along the seashore
- **THEN** there is no wall on this part, and the land remains enclosed

#### Scenario: River through the city
- **WHEN** a river passes through a wall vertex
- **THEN** the riverbed is not blocked by the wall

### Requirement: Bridges and piers
The system SHALL determine a bridge at every crossing of a road with a river and distinguish the decks: piers at the shore and footbridges across the river.

#### Scenario: Road across a river
- **WHEN** a road crosses a river
- **THEN** exactly one bridge, no narrower than the road, is determined at this place

### Requirement: District of a building
The system SHALL assign every building to a named district, and treat buildings outside all districts as suburbs.

#### Scenario: Building in a district
- **WHEN** a building stands inside the borders of a district
- **THEN** the information about the building states the name of this district
