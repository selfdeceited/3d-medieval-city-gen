## ADDED Requirements

### Requirement: Paving of a single road
The system SHALL let the user give one road or street its own surface, colour and softness of the edge along its whole length, together with the pavement beside it. Every field SHALL return to the general value on its own, and the project SHALL keep the changes. Streets laid by the user SHALL count as well.

#### Scenario: An earthen street
- **WHEN** the user clicks a street and chooses earth
- **THEN** only this street becomes earth, up to the houses, without a rebuild

#### Scenario: A road over a square
- **WHEN** the user clicks a road where it runs over a square
- **THEN** the card of the road opens

#### Scenario: A street is taken away
- **WHEN** the user removes a street that they laid
- **THEN** the other streets keep their surfaces
