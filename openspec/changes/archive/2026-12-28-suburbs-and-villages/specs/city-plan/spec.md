## ADDED Requirements
### Requirement: Suburbs with an outline
The brief SHALL accept up to 24 outlines of suburbs, each with an optional name. They SHALL replace the suburbs that come by themselves, and an empty list SHALL mean a city without suburbs. The city, water, walls and other buildings SHALL be cut out of an outline. Inside there SHALL be lanes and houses along them, and a church in a suburb of 2.5 ha or more.

#### Scenario: A quarter before the gate
- **WHEN** the brief has an outline that touches the city wall from outside
- **THEN** the land inside it is built up with houses and lanes, and no house stands on the wall or in the city's land

#### Scenario: No room
- **WHEN** an outline lies entirely inside the city or in the water
- **THEN** the plan says that this suburb has no place

### Requirement: Villages
The brief SHALL accept up to 12 villages, each with a point, an approximate number of houses from 4 to 80 and a name. A village SHALL stand along a road that passes within 45 m of its point, or a road SHALL be laid to it. It MUST stand at least 60 m away from the city. From 12 houses on it SHALL have a church. Houses of villages MUST not be counted among the houses of the city.

#### Scenario: A village in the fields
- **WHEN** a village is placed where no road passes
- **THEN** a road leads to it, and houses with yards stand on both sides of the road

#### Scenario: Too close
- **WHEN** a village is placed in the city or closer than 60 m to it
- **THEN** the plan says how far away a village has to stand

### Requirement: Villages of a new city
A new city with the `works` condition SHALL get one village from 1,500 inhabitants, two from 6,000 and three from 20,000, each at a road of its own, as far as there is suitable land. Without the condition the plan MUST remain as before.

#### Scenario: A new city
- **WHEN** a city of 8,000 inhabitants with the `works` condition is built on a plain
- **THEN** two villages stand at different roads outside it
