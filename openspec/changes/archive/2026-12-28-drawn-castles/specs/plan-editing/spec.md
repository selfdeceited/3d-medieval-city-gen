## ADDED Requirements

### Requirement: Editing a large castle
The plan page SHALL let the user draw a castle through three or more points, drag its corners, add new ones, move all of it by its label, remove it, and change its name, the number of its yards and the choice between towers and bastions. The castle that the city chose itself SHALL get an outline of its own with one button. A castle drawn over the present one SHALL replace it; drawn elsewhere it SHALL be added, up to four.

#### Scenario: An outline for the present castle
- **WHEN** the user presses “Draw its own outline” on the castle of a draft
- **THEN** the castle stands in the same place, and its corners can be dragged

#### Scenario: A second castle
- **WHEN** the user draws a castle away from the present one
- **THEN** the draft has two castles, and the first one has not moved

#### Scenario: No room
- **WHEN** the user draws a castle over the market or in the water
- **THEN** the draft stays as it was, and the reason is told
