## ADDED Requirements

### Requirement: Search of settings
The 3D page SHALL find settings by words of their names, choices and sections, in any order and with other word endings. Styles, buildings of the city, objects and graphics SHALL be found too. A found setting MUST be changeable in the list of results, and its heading SHALL open the section where it lies. If nothing is found, the page SHALL tell so and offer the plan of the city, if there is one.

#### Scenario: By a choice
- **WHEN** the user types “snow”
- **THEN** the choice of weather is in the results and can be changed there

#### Scenario: Another ending
- **WHEN** the user types “башня” in Russian
- **THEN** “Высота башен” is among the results

#### Scenario: To the section
- **WHEN** the user presses the heading over a found setting
- **THEN** its section opens, with the folded settings unfolded if it is one of them

### Requirement: Main settings first
A section tab with many settings SHALL show the main ones first and fold the rest under “All settings”. The fold SHALL tell how many settings in it differ from the style.

#### Scenario: A folded change
- **WHEN** the user switches the battlements off, which lie in the fold of the city walls
- **THEN** “All settings” of that tab tells that one is changed
