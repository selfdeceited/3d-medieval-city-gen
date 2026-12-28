## ADDED Requirements

### Requirement: Names through MCP
An assistant SHALL be able to name gates, streets, squares, hills and points of the land, both in the conditions of a new town and by edits. The answer about a town SHALL tell the keys of its gates and of up to 40 streets with their names, and marks of the user on the plan SHALL tell the key of the street under them.

#### Scenario: Several names at once
- **WHEN** the assistant sends one batch that names two streets and a gate
- **THEN** all of them have their names, the town is built once, and the answer lists them as named by the user
