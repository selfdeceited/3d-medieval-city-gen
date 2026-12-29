## ADDED Requirements

### Requirement: Softness of paved edges
The system SHALL let the user set how far the edges of roads and streets, and those of squares, melt into what lies beside them: from a clean cut to a transition several metres wide. The usual value SHALL keep the former look.

#### Scenario: A soft square
- **WHEN** the user raises the softness of square edges to the maximum
- **THEN** the stones thin out over a few metres, the kerb disappears, and nothing is rebuilt

### Requirement: Paving of a single square
The system SHALL let the user give one square its own surface, colour and softness of the edge, and choose whether roads run over it. Every field SHALL return to the general value on its own, and the project SHALL keep the changes.

#### Scenario: Planks on one square
- **WHEN** the user clicks a square and chooses planks
- **THEN** only this square becomes a deck of planks, without a rebuild

#### Scenario: Roads run over it
- **WHEN** the user turns on roads over a square
- **THEN** the roads are seen across it, with no bare soil between the two

#### Scenario: One square on another
- **WHEN** the user clicks where two squares lie on each other
- **THEN** the card of the upper one opens
