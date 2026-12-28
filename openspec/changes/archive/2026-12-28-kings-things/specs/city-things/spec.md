## ADDED Requirements

### Requirement: Things of a drawn map
Stalls, tents, goods, carts with their animals, boats, ships, cranes, wells, cattle and other known things of a drawn map SHALL stand where their author put them, except under a roof. The user SHALL be able to change them like any others, and the amount settings SHALL apply to them. Squares, jetties, shores and fields of such a map SHALL get no things by chance.

#### Scenario: A market on the map
- **WHEN** a drawn map has three stalls on a square
- **THEN** exactly these three stalls stand on it in 3D

#### Scenario: A boat pulled ashore
- **WHEN** one boat is drawn on the water and one on the beach
- **THEN** the first floats and the second lies on the sand

### Requirement: Wells, animals and festive things
The choice of things SHALL include a well, a string of flags, a statue of an angel, a ballista, a horse, an ox, a sheep and a pig, for any city.

#### Scenario: A horse in a yard
- **WHEN** the user picks a horse and a place in a yard
- **THEN** a horse stands there and stays after saving and opening the city
