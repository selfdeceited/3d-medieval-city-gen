## ADDED Requirements
### Requirement: Editing the inside of a castle
The plan page SHALL let the user draw an inner wall across a castle with an outline, move the wall or its points, and remove it. The first wall drawn SHALL keep the inner walls that the castle had. The panel of the castle SHALL offer towers at even distances or only at the corners, and a choice to have only one's own buildings and gardens inside. Moving a castle SHALL move its walls, towers, buildings and gardens with it.

#### Scenario: A wall across the yard
- **WHEN** the user draws a line from one side of a castle to the other
- **THEN** the castle gets this wall with a gate, and the walls it had stay

#### Scenario: Nothing extra
- **WHEN** the user turns on “Only my own buildings and gardens inside”
- **THEN** the buildings that the castle added by itself disappear

#### Scenario: Moving everything
- **WHEN** the user drags a castle that has its own walls and halls
- **THEN** the walls and halls keep their places in the castle
