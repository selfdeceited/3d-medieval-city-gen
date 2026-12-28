## ADDED Requirements
### Requirement: Plants that suit the place
The system SHALL show many species of trees, bushes and flowers, and the species SHALL suit the place: willows by the water, poplars and oaks along the roads, fruit trees in the yards, stands of one kind in the woods. The choice of a species MUST NOT change where the wild trees stand.

#### Scenario: By the river
- **WHEN** a city with a river is open and the trees are the usual ones
- **THEN** willows grow on its banks more often than elsewhere

### Requirement: Orchards and vineyards
A part of the fields SHALL grow fruit trees or vines in even rows, and the user SHALL be able to set this part from none to all. A larger part SHALL keep the orchards that are there already. The fruit SHALL suit the chosen character of trees. An orchard MUST NOT change the plan of the city.

#### Scenario: More orchards
- **WHEN** the user raises the share of orchards
- **THEN** more fields near the town turn into orchards and vineyards, and the former ones stay

#### Scenario: Orchards of the south
- **WHEN** palms or cypresses are chosen
- **THEN** oranges and olives grow in the orchards

#### Scenario: No orchards
- **WHEN** the share is zero
- **THEN** all the fields are ploughed
