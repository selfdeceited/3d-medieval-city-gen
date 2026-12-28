## MODIFIED Requirements

### Requirement: Own hills and riverbeds
The system SHALL accept in the brief hills with a place, radius and height, and riverbeds with reference points and width.

#### Scenario: Hill on a plain
- **WHEN** the brief has a plain and one hill 30 m high
- **THEN** the land at that place is about 30 m higher than the land around it

#### Scenario: River drawn short of the sea
- **WHEN** the line of a river ends on land a little before a drawn sea and points at it
- **THEN** the river flows into the sea and does not appear on the land behind it

### Requirement: City boundary
The brief SHALL accept up to 6 boundary outlines. The city MUST occupy the land inside them and not go beyond them, except for a narrow strip by the water and narrow bites beside that strip. Parts of the wall MUST not cross each other. If the population is not given, it SHALL be counted from the area inside the boundary.

#### Scenario: Boundary from a map
- **WHEN** the brief has a boundary and no population
- **THEN** the area of the city is close to the area of the outline, and the population matches it

#### Scenario: Market outside the boundary
- **WHEN** the market is pinned outside the outline
- **THEN** the report says that it stands outside the boundary

#### Scenario: Bite beside the water
- **WHEN** the outline runs along the shore and has a bite there about 50 metres wide
- **THEN** the city and its wall go past the bite, and a bay 180 metres wide stays open

### Requirement: Own squares
The brief SHALL accept up to 20 squares, each given by an outline. A square MUST lie on dry land inside the city, and houses and lanes do not enter it. The square inside which the market stands SHALL be the market square.

#### Scenario: Elongated square
- **WHEN** the brief has a long outline with the market inside
- **THEN** the market square repeats its shape, and there are no houses on it

#### Scenario: Square outside the city
- **WHEN** the outline lies outside the city boundary
- **THEN** there is no such square on the plan, and the report says why

### Requirement: Places of buildings
The brief SHALL accept up to 60 buildings with a place, size, rotation, name and model number. Under a building there MUST be no houses, roads, water or walls. A building outside the squares SHALL get a yard with an access way.

#### Scenario: Two palaces on a square
- **WHEN** two buildings stand at the ends of a square
- **THEN** both places are free, and the buildings face the middle of the square

#### Scenario: Building in water
- **WHEN** there is no free land near the named place
- **THEN** the building is not on the plan, and the report says why
