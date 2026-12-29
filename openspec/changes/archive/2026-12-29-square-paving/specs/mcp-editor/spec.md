## ADDED Requirements

### Requirement: Paving of a square through MCP
The system SHALL list the squares of the open city with number, place and surface, and SHALL let an MCP client change the surface, colour, edge and roads of one square or give it back to the city.

#### Scenario: An unknown square
- **WHEN** a client names a square that does not exist
- **THEN** nothing changes and the answer names the possible numbers
