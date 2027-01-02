## ADDED Requirements
### Requirement: Ruins in the scene for Foundry
Walls of ruins and of fallen city walls SHALL follow the model: breaches and gaps SHALL stay open, and a ruin SHALL get neither a door nor a note.

#### Scenario: A burnt house on the battle map
- **WHEN** a frame with a burnt house is exported
- **THEN** only its standing walls are walls in Foundry, and a token walks in through a gap
