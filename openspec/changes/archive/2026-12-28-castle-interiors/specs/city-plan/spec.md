## MODIFIED Requirements
### Requirement: Greenery on the plan
The brief SHALL accept up to 48 outlines of greenery: park, meadow or cemetery, with or without a name. On greenery there MUST be no houses or yards. Squares, buildings, the castle, walls and roads SHALL cut their place out of it. An outline that lies mostly inside a castle with an outline SHALL become a garden of this castle. The population of the city SHALL not depend on the area of greenery if it was given as a number.

#### Scenario: Park by a square
- **WHEN** the outline of a park is drawn roughly and runs into a square and a main street
- **THEN** the square and the street are intact, the park takes the rest, and there are no houses in it

#### Scenario: No room for the park
- **WHEN** the outline lies in water
- **THEN** there is no park on the plan, and the report says why

### Requirement: Yards of a castle
A castle with an outline SHALL have from one to four yards one behind the other, with walls and gates between them. Without a wish the number SHALL follow from the area. The keep SHALL stand in the innermost yard. Buildings SHALL stand along the walls and the way through the yards and MUST NOT overlap each other, the walls or the way. Wide yards SHALL have a meadow or a garden. When the brief gives the castle its own inner walls, the yards SHALL follow from these walls instead.

#### Scenario: A castle as large as a quarter
- **WHEN** a castle has an outline of about 20 ha and no inner walls of its own
- **THEN** it has three yards, and one way leads through all gates to the keep

## ADDED Requirements
### Requirement: Inner walls of a castle from the brief
A castle with an outline SHALL accept up to 12 inner walls as lines of 2 to 40 points, each with or without a point for its gate. The ends of a wall SHALL reach the nearest wall when it is near, and the parts outside the castle SHALL be cut off. A gate SHALL lead into every yard that has room for one, also where walls cross each other. Ways SHALL lead from the outer gate to the keep and to the inner gates and MUST NOT go through walls or buildings.

#### Scenario: A bent wall
- **WHEN** a castle has an inner wall with bends
- **THEN** the wall stands along this line, and the way passes through its gate

#### Scenario: Crossing walls
- **WHEN** two inner walls cross each other
- **THEN** each of the yards between them can be entered through a gate

### Requirement: Towers of a castle from the brief
A castle with an outline SHALL take its towers either at even distances, or only at the corners, or at up to 80 points of the brief that lie near its walls.

#### Scenario: Towers from a map
- **WHEN** the brief gives points for the towers
- **THEN** towers stand at these points on the walls and nowhere else

### Requirement: Own buildings and gardens of a castle
A building of the brief whose place is inside a castle with an outline SHALL belong to this castle, and a building of the form `keep` SHALL be its keep. A building that touches a wall or another building SHALL give way by up to 20 m; if there is still no room, the plan SHALL report it. The castle SHALL fill the rest of its yards by itself unless the brief asks for only its own buildings and gardens.

#### Scenario: Only what was drawn
- **WHEN** the castle has a keep, a hall and two gardens from the brief and asks for nothing else
- **THEN** exactly these stand inside its walls

#### Scenario: Too big
- **WHEN** a building does not fit between the walls of the castle
- **THEN** the plan reports the building and the reason
