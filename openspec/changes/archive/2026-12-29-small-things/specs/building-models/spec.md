## ADDED Requirements

### Requirement: Round hall
There SHALL be a ready look of a round stone hall with windows between buttresses, a pointed roof with a lantern and a porch. It SHALL be chosen by hand or by a name in any language of the app, and give way to the great hall on a plot of less than 16 m.

#### Scenario: By its name
- **WHEN** a building of 36 by 36 m is called “Round hall”
- **THEN** it is round

### Requirement: Tones of drawn turrets
A turret that is lighter on a drawn map than the houses SHALL have a roof lighter than that of its house, in two steps. A dark one SHALL have the colour of its house. A roof colour chosen by the user SHALL apply to both.

#### Scenario: Three towers
- **WHEN** a map has a pale, a middle and a dark tower on houses
- **THEN** the first two have lighter roofs than their houses, and the third has the same
