## ADDED Requirements
### Requirement: A city without churches
The brief SHALL accept `churches: false`. Such a city SHALL have no cathedral, no parish churches and no monastery of its own accord, and houses SHALL take their place. Temples and monasteries put on the plan by hand SHALL stay. The wish SHALL be changeable in an open city too.

#### Scenario: Another people
- **WHEN** the user takes the tick “Churches” away
- **THEN** the variants have no cathedral and no churches

### Requirement: Number of towers of the city wall
The brief SHALL accept `towers`: `none`, `few`, `usual` or `dense`. It SHALL set how many towers stand on the city wall between the gates; towers of gates and of river banks SHALL stay. Without the field the plan SHALL be the same as before.

#### Scenario: Few towers
- **WHEN** the user chooses “Few”
- **THEN** the wall has about half as many towers as usual
