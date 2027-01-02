## ADDED Requirements

### Requirement: Drawn land is in the scene
The scene SHALL reach as far as the hills, ridges, camps, tournament grounds, graveyards, parks and burial mounds that the user drew, up to 600 m beyond its usual edge. Woods, meadows and orchards SHALL NOT widen it.

#### Scenario: Ridge far from the town
- **WHEN** a ridge is drawn 600 m from a small town
- **THEN** the scene shows it whole

### Requirement: Even foot of a steep hill
A level place on a steep hill SHALL pass into the slope around it without a step: its influence on the land fades with the distance, and a street away from it SHALL leave its own land by no more than 12 m.

#### Scenario: Town on a tall hill
- **WHEN** a town stands on a hill 80 m high with its market on the top
- **THEN** no cliff appears in the land outside its walls
