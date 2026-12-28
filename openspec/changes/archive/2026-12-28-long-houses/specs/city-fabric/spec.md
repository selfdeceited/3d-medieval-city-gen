## ADDED Requirements

### Requirement: Long houses around common yards
The brief SHALL accept a share of blocks, 0 by default, that long houses close along their edges around one common yard with a way in from the street. Blocks that are small, steep or sharp SHALL keep separate houses. With a share of 0 the fabric SHALL be the same as without the field.

#### Scenario: A town with yards
- **WHEN** a town on a plain is built with the share 1
- **THEN** many blocks have long and bent houses around a yard, and no house stands on a street or on another house

#### Scenario: An old draft
- **WHEN** a brief without the share is opened
- **THEN** the town is the same as before
