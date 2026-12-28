## ADDED Requirements

### Requirement: A castle with an outline in 3D
The scene SHALL show a castle with an outline with its outer and inner walls, gates, towers or bastions, the keep, the buildings of the yards, the way and the greenery. A bastion SHALL be a platform at the height of the wall walk with a parapet and a small turret at its tip.

#### Scenario: A castle with bastions
- **WHEN** a plan with a five-cornered castle with bastions is opened in 3D
- **THEN** the bastions stand out from the corners of the wall, and the keep and the buildings stand inside

#### Scenario: Saving
- **WHEN** a city with such a castle is saved to a file and opened again
- **THEN** its walls and bastions are the same
