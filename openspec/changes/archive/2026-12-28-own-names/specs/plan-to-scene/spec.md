## ADDED Requirements

### Requirement: Names of the user in 3D
The map of a town SHALL carry the names that the user gave to gates, streets, squares, hills and points of the land. The labels over the scene SHALL show them before the generated ones. The compass and the signposts SHALL lead to them, and a scene for Foundry SHALL have a note with each name on its board.

#### Scenario: Own gate
- **WHEN** a gate is called “Lion Gate” and the town opens in 3D with labels on
- **THEN** the label stands over the gate, and signposts and the compass say “Lion Gate” instead of the side of the world
