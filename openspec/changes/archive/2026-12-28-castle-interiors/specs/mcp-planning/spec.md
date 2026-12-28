## MODIFIED Requirements
### Requirement: Castles in the conditions of the chat
The chat SHALL be able to give castles with the list `castles` (outline, yards, inner walls, towers, bastions, gate, name, only own buildings) and to add, move, change and remove them in a draft as places of the kind `citadel`, and their inner walls as places of the kind `bailey`. The description of the tools SHALL say that halls and greens placed inside the outline belong to the castle.

#### Scenario: A castle from a map
- **WHEN** the chat builds a city from a map on which the outline of a castle is seen
- **THEN** the castle of the plan has this outline

#### Scenario: A change on request
- **WHEN** the chat sets `bastions` of `citadel:0`
- **THEN** bastions stand at the corners of this castle

#### Scenario: A castle known in detail
- **WHEN** the chat gives a castle with inner walls, points of towers and halls inside the outline
- **THEN** the plan has these walls, towers and halls inside the castle
