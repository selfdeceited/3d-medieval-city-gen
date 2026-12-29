## MODIFIED Requirements

### Requirement: Drawn land in steps
Raised plots of a drawn map SHALL become terraces, 3.2 metres for a unit of height before the relief setting, with a cliff where the author asked for one, and drawn stairs SHALL climb them. Water that ends at the border of the drawing SHALL go on behind it, a bay inside SHALL stay as drawn, and paving, walls and houses laid over the sea SHALL stand on an island.

#### Scenario: A paved terrace with stairs
- **WHEN** a plot raised by 3 units has a cliff and stairs at its edge
- **THEN** the land on it is 9.6 metres higher, the edge is a cliff and the stairs lead from the lower land to the upper

## ADDED Requirements

### Requirement: Roads between drawn terraces
A road of a drawn map that crosses the edge of a terrace SHALL climb it as a slope spread along the road and not as a step. A house at the edge SHALL stand on one level and have its door on the side of that level where a side allows it.

#### Scenario: A road onto a terrace
- **WHEN** a long straight road leads over the cliff of a raised plot
- **THEN** it rises evenly and nowhere like the cliff beside it

### Requirement: Solid parts of a drawn castle
A closed wall of a drawn map SHALL be a solid part of the castle: walls on all sides and a paved platform with battlements at the height of the walls that lead to it. Towers at its corners, houses and things drawn on it SHALL stand on that platform.

#### Scenario: A house on a platform
- **WHEN** a house is drawn inside a closed wall
- **THEN** it stands on the platform, higher than a house beside the wall
