## ADDED Requirements
### Requirement: Port works
The plan SHALL lay embankments along drawn shores, shipyards on even dry shore near their point, forts on land or in water and harbour chains between two points. Houses and roads SHALL keep off shipyards and forts, and a road SHALL lead to each of them that stands on land. A work without a place SHALL be reported with its reason.
#### Scenario: Shipyard beside the town
- **WHEN** the brief names a shipyard near a flat shore
- **THEN** its yard lies on dry ground with the slip at the water, a road reaches it and no house stands in it
#### Scenario: Line far from water
- **WHEN** an embankment is drawn far from any water
- **THEN** the plan has no embankment there and says why
#### Scenario: Older towns
- **WHEN** a brief names none of these works
- **THEN** its plan is the same as before
