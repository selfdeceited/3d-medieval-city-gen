# mcp-access Specification

## Purpose

Describes how Claude connects to the app and how this access is limited.

## Requirements

### Requirement: Connection
The system SHALL answer by the MCP protocol at the address `/mcp` of the local server of the app and supply a connection file for Claude Code.

#### Scenario: List of commands
- **WHEN** the app is running and an MCP client has connected
- **THEN** the client gets the commands of the generator and the editor with descriptions and limits of values

### Requirement: This computer only
The system SHALL reject requests with a foreign host name and requests of foreign sites to all addresses connected with MCP.

#### Scenario: A foreign site
- **WHEN** a page of another site calls `/mcp`, `/api/towns` or `/api/editor`
- **THEN** the server answers 403 and carries out nothing

### Requirement: Data, not a program
Through MCP the system SHALL accept only descriptions, with every field checked, and SHALL NOT execute sent code or read files at a sent path.

#### Scenario: An unknown field
- **WHEN** the conditions have a field that does not exist, or a value outside the limits
- **THEN** the command is not carried out, and the answer names the field and the allowed values

### Requirement: Safe names
The system SHALL show sent names as text.

#### Scenario: Markup in a name
- **WHEN** a place is named `<img onerror=…>`
- **THEN** these characters are visible on the picture of the plan, and the markup has no effect
