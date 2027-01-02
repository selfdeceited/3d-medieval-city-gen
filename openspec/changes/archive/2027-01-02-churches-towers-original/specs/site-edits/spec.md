## ADDED Requirements
### Requirement: Fewer towers of one wall
The system SHALL remove every other tower of a wall of a finished city at once, and keep those at the ends of an open wall.

#### Scenario: A wall of any map
- **WHEN** the user clicks a city wall and presses “Fewer towers”
- **THEN** about half of its towers are gone, and “Undo” brings them back
