## ADDED Requirements

### Requirement: Castles in the conditions of the chat
The chat SHALL be able to give castles with the list `castles` (outline, yards, bastions, gate, name) and to add, move, change and remove them in a draft as places of the kind `citadel`.

#### Scenario: A castle from a map
- **WHEN** the chat builds a city from a map on which the outline of a castle is seen
- **THEN** the castle of the plan has this outline

#### Scenario: A change on request
- **WHEN** the chat sets `bastions` of `citadel:0`
- **THEN** bastions stand at the corners of this castle
