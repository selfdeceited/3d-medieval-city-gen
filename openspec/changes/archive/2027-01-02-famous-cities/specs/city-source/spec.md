## ADDED Requirements

### Requirement: Famous cities
The window for a new city SHALL offer well-known cities of books and games, each with a picture, a name and a line about where it comes from. A chosen one SHALL open with its own look, its changes and a first view, without a server, and the address SHALL name it. The window SHALL say that the app is not connected with the authors and publishers.

#### Scenario: A famous city
- **WHEN** the user clicks the picture of Baldur’s Gate
- **THEN** the city opens with its old inner wall, the harbour and the fortress on the long bridge

#### Scenario: A reload
- **WHEN** the page is reloaded after that
- **THEN** the same city opens again
