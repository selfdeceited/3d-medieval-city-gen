## ADDED Requirements

### Requirement: Kinds of bridges
The system SHALL build bridges of stone, of brick, with shops, of planks on posts, under a roof, as a high timber arc or on ropes: one kind for all roads and one for footbridges, or mixed by what the town is built of. Every bridge SHALL accept a kind of its own. Shops SHALL stand only on a bridge with room for them.

#### Scenario: A timber town
- **WHEN** the kind is mixed and the houses are of logs
- **THEN** most bridges are of timber

#### Scenario: One covered bridge
- **WHEN** the user clicks a bridge and chooses the covered kind
- **THEN** this bridge gets a roof and the others stay as they are

#### Scenario: An old file
- **WHEN** a file without kinds of bridges is opened
- **THEN** its road bridges are of stone and its footbridges of planks
