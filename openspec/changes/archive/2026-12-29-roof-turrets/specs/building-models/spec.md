## ADDED Requirements

### Requirement: Turrets on roofs
A share of ordinary houses with a pitched roof SHALL carry a turret that rises through the roof: under a cone, a folded tent, a pyramid, a small dome or, in eastern styles, tiers. Large houses SHALL have it more often. Chimneys and dormers SHALL stand clear of it, and it SHALL never be wider than its house allows.

#### Scenario: A share of houses
- **WHEN** the share of roof turrets is above zero
- **THEN** some houses, mostly large ones, have turrets of different shapes above their ridges

#### Scenario: No turrets
- **WHEN** the share is zero
- **THEN** no house has one by chance

### Requirement: Towers drawn on houses
A tower that a drawn map puts on a house SHALL be a turret of that house with the drawn shape and size, and the house SHALL stay whole. Near an edge it SHALL be moved inwards and rest on a corbel.

#### Scenario: A star tower on a house
- **WHEN** a map has a star tower in the middle of a house
- **THEN** the house keeps its walls and roof, and a spire with four rays rises from the roof
