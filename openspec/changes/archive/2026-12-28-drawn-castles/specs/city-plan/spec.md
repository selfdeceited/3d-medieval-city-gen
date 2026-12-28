## ADDED Requirements

### Requirement: Castles with an outline
The brief SHALL accept up to four castles as closed outlines on dry land of at least 900 m². The first one SHALL be the main castle of the city. Each castle SHALL have a gate with a road to it, and the market, squares, districts and houses SHALL stay outside its walls. A castle that has no room SHALL be reported with a reason. A brief without outlines MUST give the same plan as before.

#### Scenario: Several castles
- **WHEN** the brief has two outlines in different parts of the city
- **THEN** both castles stand there with their own walls, and a road comes to the gate of each

#### Scenario: A wanted gate
- **WHEN** a castle has a point for its gate
- **THEN** the gate is on that side, and the road goes around the castle to it

#### Scenario: A castle on the market
- **WHEN** an outline covers the place of the market
- **THEN** the plan reports that the market is in this place

### Requirement: Yards of a castle
A castle with an outline SHALL have from one to four yards one behind the other, with walls and gates between them. Without a wish the number SHALL follow from the area. The keep SHALL stand in the innermost yard. Buildings SHALL stand along the walls and the way through the yards and MUST NOT overlap each other, the walls or the way. Wide yards SHALL have a meadow or a garden.

#### Scenario: A castle as large as a quarter
- **WHEN** a castle has an outline of about 20 ha
- **THEN** it has three yards, and one way leads through all gates to the keep

### Requirement: Bastions of a castle
A castle with an outline SHALL take bastions at its corners instead of towers when the brief asks for them. A bastion that has no room SHALL be smaller, and a corner without room for any SHALL keep a tower. The gate MUST NOT stand in a bastion.

#### Scenario: A pentagon
- **WHEN** a castle has five corners on dry land and bastions
- **THEN** arrow-shaped bastions stand at the corners, and the gate is between two of them
