## ADDED Requirements

### Requirement: Walls and fences through MCP
The system SHALL list walls and the nearest fences with keys and corners on request, and change, build, remove and bring them back through MCP by the same rules as by hand. A wrong value SHALL be refused with a reason.

#### Scenario: A new hedge
- **WHEN** Claude builds a fence of the kind hedge along two points
- **THEN** the hedge stands in the open city, and the answer names its key

#### Scenario: A wish that does not fit
- **WHEN** Claude gives a fence a wall material
- **THEN** nothing changes, and the answer says what a fence has
