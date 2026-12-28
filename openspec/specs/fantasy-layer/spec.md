# fantasy-layer Specification

## Purpose

A fairy-tale layer over any style of a city: its character, its degree for the city, a district and a building, wonders at a high degree.

## Requirements

### Requirement: Degree of fantasy
For any style of a city the system SHALL give a fantasy character (elven, dwarven, city of mages) and a degree from 0 to 100%.

#### Scenario: An ordinary city
- **WHEN** the degree is 0
- **THEN** the models of the city are the same as without the fantasy layer, whatever character is chosen

#### Scenario: Increase
- **WHEN** the user increases the degree
- **THEN** there are more fairy-tale features, and those already there stay in their places

#### Scenario: Change of style
- **WHEN** the user chooses another style of the city
- **THEN** the fantasy character and degree are kept

### Requirement: Three characters
The system SHALL give each character its own forms of buildings and towers, decoration of squares and things in the streets. Lamps, fire and windows SHALL give ordinary light.

#### Scenario: High degree
- **WHEN** the degree is over 60%
- **THEN** elves have giant trees, dwarves have statues of guards at the gates, mages have floating islands

#### Scenario: Things
- **WHEN** the degree grows
- **THEN** there are more fairy-tale things, and those already standing do not change

#### Scenario: Night
- **WHEN** night falls in a fairy-tale city
- **THEN** the streets are lit by the same lamps and fires as in an ordinary city

### Requirement: Degree for a part of the city
The system SHALL allow setting the degree separately for a district and for a building.

#### Scenario: A district of mages
- **WHEN** the degree of the city is 0 and that of a district is 80%
- **THEN** only the buildings of this district look fairy-tale
