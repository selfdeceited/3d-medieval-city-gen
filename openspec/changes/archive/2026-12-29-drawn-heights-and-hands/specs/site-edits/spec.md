## ADDED Requirements

### Requirement: Look of one tower
The system SHALL change the height, width, top and steepness of the roof of a single tower of a wall, castle or gate, on the page and through MCP, and take each of them back separately. The width of a gate tower SHALL follow from its gate. One movement of a slider SHALL be one step to undo.

#### Scenario: A taller tower
- **WHEN** the user clicks a tower and makes it higher and wider
- **THEN** that tower alone grows, and the walls still meet it without gaps

#### Scenario: Back to the others
- **WHEN** the user resets a value
- **THEN** the tower takes that of the city again

### Requirement: Remove a house
The user SHALL be able to remove a house from its card or with the Delete key and to bring it back at once or later by a click on its empty place.

#### Scenario: Removed and brought back
- **WHEN** the user removes a house, closes the tool and clicks the empty place
- **THEN** the page offers to bring the house back, and it returns with its look
