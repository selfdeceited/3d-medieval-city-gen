## ADDED Requirements

### Requirement: Ruins
A ruined house or tower of a drawn map SHALL be drawn as broken walls of uneven height without a roof, with a way in, fallen stones and burnt beams. A change of the building by the user SHALL build it up again.

#### Scenario: A burnt quarter
- **WHEN** a drawn map has ruined houses
- **THEN** their walls end at different heights and there is no roof over them

#### Scenario: A rebuilt house
- **WHEN** the user sets two floors for a ruin
- **THEN** a whole house of two floors stands there
