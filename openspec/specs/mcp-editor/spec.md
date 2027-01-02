# mcp-editor Specification

## Purpose

Describes how an open 3D tab is controlled through MCP.

## Requirements

### Requirement: An open tab
The system SHALL pass commands to the 3D tab that was last in focus, and SHALL answer with a clear reason and a link when there is no tab.

#### Scenario: No tab
- **WHEN** an editor command is called without an open tab
- **THEN** the answer asks to open the link and does not wait

### Requirement: Open a city
The system SHALL open in the tab a city made through MCP, and SHALL NOT lose unsaved edits without explicit consent.

#### Scenario: There are edits
- **WHEN** the tab has unsaved edits and there is no consent
- **THEN** the city does not change, and the answer explains why

### Requirement: Changing the view
The system SHALL change the style, settings, districts, houses, things, weather and time and undo the last such change.

#### Scenario: One house
- **WHEN** a house is given the type “tavern” and three storeys
- **THEN** only it changes, and the card and the panel show the new value

#### Scenario: A bad value
- **WHEN** a value is outside the limits
- **THEN** nothing changes, and the answer names the limits

### Requirement: Search and picture
The system SHALL find buildings by type, district and place and return a picture of the chosen view.

#### Scenario: A picture of a tavern
- **WHEN** the camera is pointed at a found building, with a picture
- **THEN** the answer has a picture of this building without panels

### Requirement: Visibility for a person
The system SHALL show in the tab that Claude has changed it.

#### Scenario: A change
- **WHEN** Claude changes the style
- **THEN** a short message about this appears in the tab

### Requirement: Edits of a place
The system SHALL accept in `change_editor` edits of houses, ground and towers and say in the answer what came out and what differs from the request.

#### Scenario: No tower nearby
- **WHEN** there is no tower at the point
- **THEN** nothing changes, and the answer names the nearest tower

### Requirement: The look of a large building through MCP
The edit tool SHALL change the look of a large building by its number. The state of the editor SHALL list such buildings with number, name and current look.

#### Scenario: An unsuitable look
- **WHEN** the assistant asks for a look for which the plot is too small
- **THEN** the edit is rejected, and the answer lists the suitable looks

### Requirement: Paving of a square through MCP
The system SHALL list the squares of the open city with number, place and surface, and SHALL let an MCP client change the surface, colour, edge and roads of one square or give it back to the city.

#### Scenario: An unknown square
- **WHEN** a client names a square that does not exist
- **THEN** nothing changes and the answer names the possible numbers

### Requirement: Walls and fences through MCP
The system SHALL list walls and the nearest fences with keys and corners on request, and change, build, remove and bring them back through MCP by the same rules as by hand. A wrong value SHALL be refused with a reason.

#### Scenario: A new hedge
- **WHEN** Claude builds a fence of the kind hedge along two points
- **THEN** the hedge stands in the open city, and the answer names its key

#### Scenario: A wish that does not fit
- **WHEN** Claude gives a fence a wall material
- **THEN** nothing changes, and the answer says what a fence has

### Requirement: Paving of a road through MCP
The system SHALL let an MCP client change the surface, colour and edge of the road or street at a point, or give it back to the city, and SHALL list the roads changed by hand.

#### Scenario: No road there
- **WHEN** a client names a point with no road within 12 metres
- **THEN** nothing changes and the answer tells which setting paves the gaps between houses

### Requirement: Bridges through MCP
The system SHALL list the bridges of the open city with their kinds and SHALL let MCP change the kind of one bridge or return it to the general setting.

#### Scenario: Shops on one bridge
- **WHEN** Claude asks for shops on a bridge that has room
- **THEN** the bridge carries shops in the open city

### Requirement: Trees through MCP
The system SHALL let MCP remove the tree nearest to a point or all trees within a radius, and bring removed trees back near a point or all together. It SHALL answer with an error when no such tree is there.

#### Scenario: A clearing
- **WHEN** Claude asks to remove the trees within 10 metres of a point
- **THEN** all trees there disappear in the open city and the answer says how many
