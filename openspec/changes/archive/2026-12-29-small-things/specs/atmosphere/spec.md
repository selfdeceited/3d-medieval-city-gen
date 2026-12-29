## ADDED Requirements

### Requirement: Foam at piers
Where a river runs, water SHALL foam at the piers of bridges, at the piers of water gates and at mills, with a trail down the stream that moves with the current. The foam SHALL follow the level of the water and the speed of the rivers, and SHALL not be a part of exported models.

#### Scenario: A stone bridge
- **WHEN** a bridge with several arches stands in a wide river
- **THEN** each of its piers has a trail of foam on the side where the water goes

#### Scenario: Still water
- **WHEN** the speed of the rivers is set to zero
- **THEN** there is no such foam
