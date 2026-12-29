## ADDED Requirements

### Requirement: Paving of a road through MCP
The system SHALL let an MCP client change the surface, colour and edge of the road or street at a point, or give it back to the city, and SHALL list the roads changed by hand.

#### Scenario: No road there
- **WHEN** a client names a point with no road within 12 metres
- **THEN** nothing changes and the answer tells which setting paves the gaps between houses
