## ADDED Requirements

### Requirement: Trees through MCP
The system SHALL let MCP remove the tree nearest to a point or all trees within a radius, and bring removed trees back near a point or all together. It SHALL answer with an error when no such tree is there.

#### Scenario: A clearing
- **WHEN** Claude asks to remove the trees within 10 metres of a point
- **THEN** all trees there disappear in the open city and the answer says how many
