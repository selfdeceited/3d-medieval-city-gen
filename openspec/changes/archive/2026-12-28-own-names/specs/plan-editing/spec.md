## ADDED Requirements

### Requirement: Your own names of gates, streets, squares and hills
A person SHALL be able to name every gate in a wall, every named street, every drawn square and every drawn hill, with up to 40 characters. An empty name SHALL bring back the usual one. The name SHALL stay with its place through later edits, and the names of all other streets SHALL stay as they were.

#### Scenario: Name a street
- **WHEN** the user picks a street in the “Streets” tab, or clicks it on a plan zoomed in, and types “King’s Way”
- **THEN** the street is highlighted, and the name stands in the list, on the plan along the street and in the draft

#### Scenario: The town grows
- **WHEN** a gate has a name and the population is raised a little
- **THEN** the gate nearest to the old place has this name

#### Scenario: A square goes
- **WHEN** the user moves a named square and then removes it
- **THEN** the name moves with the square and disappears with it

### Requirement: Names on the map
The user SHALL be able to put a name on any point of the land, move it, change it and remove it. Nothing SHALL be built for it.

#### Scenario: Name a bay
- **WHEN** the user chooses “Name on the map” among the nature tools, points at a bay and types its name
- **THEN** the name stands there on the plan and over the scene in 3D, and the town stays as it was
