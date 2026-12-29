## ADDED Requirements

### Requirement: Conditions and the open city apart
The plans page SHALL tell whether the settings at the left are the conditions of new cities or belong to the open city. An open city, a variant or a draft, SHALL offer only the settings that keep its land. The first change of an open variant SHALL make a draft of it and leave the conditions as they were.

#### Scenario: Walls of a variant
- **WHEN** the user opens a variant and takes its walls away in the settings
- **THEN** the city becomes a draft without walls, which can be undone, and the conditions of new cities still have walls

#### Scenario: Back to the conditions
- **WHEN** the user presses “New city” with a city open
- **THEN** the variants are on the screen, and the settings are the conditions of new cities

### Requirement: First steps
On the first visit the sheet of variants SHALL show the way to a city in three steps. The steps SHALL go away for good once a city was opened or the user has closed them.

#### Scenario: After the first city
- **WHEN** the user opens a variant and comes back to the sheet
- **THEN** the steps are gone

### Requirement: The map first on a phone
On the screen of a phone the settings of the plans page SHALL begin folded, and the map of an open city SHALL be in sight without scrolling, with the way back over it.

#### Scenario: A city on a phone
- **WHEN** an open city is shown on a screen 390 pixels wide
- **THEN** the whole map is in sight
