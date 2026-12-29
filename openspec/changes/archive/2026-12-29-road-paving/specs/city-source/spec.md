## ADDED Requirements

### Requirement: Surfaces of drawn roads
The system SHALL take the surface, softness and width of every road from a map of Canvas of Kings: dense paving, scattered cobbles, gravel, cart roads, footpaths and ruts. Footpaths and ruts SHALL NOT become main roads. The switch for drawn squares SHALL turn this off as well.

#### Scenario: Ruts through the fields
- **WHEN** a map with a long pair of ruts is opened
- **THEN** a narrow earthen track with a soft edge runs there, not a paved main road
