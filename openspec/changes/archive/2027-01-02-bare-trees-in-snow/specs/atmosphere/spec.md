## ADDED Requirements

### Requirement: Bare plants in the snow
In snowy weather the system SHALL show broad-leaved trees, bushes, orchards and vineyards without leaves, with branches in the outline of their crowns, and SHALL leave evergreen plants as they are. With other weather the leaves SHALL return. Neither SHALL rebuild the city.

#### Scenario: Snow falls
- **WHEN** the user chooses snow as the weather
- **THEN** oaks, apple trees and vines stand bare and spruces stay green

#### Scenario: The snow is gone
- **WHEN** the user returns to clear weather
- **THEN** every tree stands at its old place with leaves
