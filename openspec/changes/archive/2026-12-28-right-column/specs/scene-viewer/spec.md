## ADDED Requirements

### Requirement: Controls at the right edge
The 3D page SHALL have its controls in one column at the right edge, from top to bottom: the way back to the plan, the language, the settings of the look, the ways to view the city, and the actions with it. The buttons for viewing and the actions SHALL have pictures. All of them MUST fit the screen of a phone.

#### Scenario: Back to the plan
- **WHEN** the open city has a plan and the user presses “Back to plan”
- **THEN** the plan of this city opens

#### Scenario: A city without a plan
- **WHEN** the open city comes from a file of watabou's generator
- **THEN** the same place leads to the page of all plans

#### Scenario: Settings are hidden
- **WHEN** the user closes the settings
- **THEN** the ways to view the city and the actions stay in reach
