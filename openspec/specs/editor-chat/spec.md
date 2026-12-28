# editor-chat Specification

## Purpose

Describes how the user changes a city in words right on the page.

## Requirements

### Requirement: A message from the editor
The system SHALL show an input field on the 3D page and on the plan page and carry out what is written on the open city.

#### Scenario: Editing a house in words
- **WHEN** a house is selected in 3D and the user writes “give this house a blue roof”
- **THEN** the roof changes on the page, and the answer says what was done

#### Scenario: Editing the plan in words
- **WHEN** a draft of a plan is open and the user writes what to add
- **THEN** the plan on the page is updated, and the edit can be undone

### Requirement: Progress of the work
The system SHALL show each called command as a separate line and the text of the answer as it is produced, and SHALL allow stopping the work. The line SHALL name the command, say what exactly is being changed, and show whether it is running, has succeeded or has not.

#### Scenario: A command call
- **WHEN** Claude calls `change_editor` to lay a street
- **THEN** a line with an icon, the name of the command and the words “new street” appears in the conversation, and a click shows the request and the response
- **AND** the line stays in the conversation after the answer

#### Scenario: Stopping
- **WHEN** the user presses “Stop”
- **THEN** Claude stops, what has been done stays, and the field accepts messages again

### Requirement: Continuing the conversation
The system SHALL remember the conversation of a tab when moving between the plan and 3D, and start a new one by a button.

#### Scenario: Moving to 3D
- **WHEN** the user goes from the plan to 3D in the same tab and writes further
- **THEN** the earlier messages are visible, and Claude remembers them

### Requirement: Limits of access
The system SHALL give Claude from this field only the commands of the city and accept messages only from the pages of the app on this computer.

#### Scenario: A request outside the city
- **WHEN** a message asks to read a file
- **THEN** Claude has no such command, and says so

### Requirement: A clear refusal
The system SHALL explain what to do if Claude Code is not installed, is not signed in to an account or has hit a limit.

#### Scenario: Claude Code is not installed
- **WHEN** the program `claude` is not found
- **THEN** the page says that it needs to be installed and signed in to

### Requirement: A city from an attached map
When the user names a place and attaches its map, the assistant SHALL draw the plan after this map and keep the names from the request. It MUST NOT replace it with a similar city of its own. If something cannot be done, it SHALL say so directly.

#### Scenario: A city from a book
- **WHEN** a map of an invented city is attached with a request to build it
- **THEN** the map is georeferenced, the shores and canals are traced, and the city is named as in the request

### Requirement: Streets and boundary from the map
From an attached map the assistant SHALL trace the boundary of the built-up area and the main streets, in the same way as the shores and canals.

#### Scenario: A city with wide streets on the map
- **WHEN** the main streets and the edge of the built-up area are visible on the map
- **THEN** the conditions have both the streets and the boundary

### Requirement: Squares and buildings from the map
From an attached map the assistant SHALL trace the large squares and put the known buildings into the plan, not on top of the finished city.

#### Scenario: A square with palaces on the map
- **WHEN** a square with palaces is visible on the map
- **THEN** the conditions have its outline and the places of the palaces with models

### Requirement: Greenery and ponds from the map
From an attached map the assistant SHALL trace the noticeable parks, waste grounds, graveyards, woods, orchards, tournament grounds, army camps and ponds.

#### Scenario: A park on the map
- **WHEN** a large park with ponds is visible on the map
- **THEN** the conditions have its outline and the outlines of the ponds

### Requirement: Marshes from the map
From an attached map the assistant SHALL trace the marshes and swamps around the city. It SHALL draw a road on a causeway as a main street.

#### Scenario: A city among marshes
- **WHEN** marshes are labelled around the city on the map, and a causeway road goes through them
- **THEN** the conditions have the outlines of the marshes and the line of this road

### Requirement: The shore from the map
The instructions of the chat SHALL name wharves along the shore, a breakwater and a ferry among the things taken from a map.

#### Scenario: A port city
- **WHEN** wharves are drawn along the shore on the attached map
- **THEN** the chat traces this shore into `wharves`

### Requirement: Bridges from the map
The instructions of the chat SHALL say that bridges on main streets appear by themselves, and that the other bridges of the map and the named bridges are carried over into `bridges`.

#### Scenario: A named bridge
- **WHEN** a bridge is labelled on the map
- **THEN** the chat passes its place and name

### Requirement: Explanation of the field
The field for requests SHALL open beside the other controls if there is room, and SHALL begin with a question mark. The mark SHALL open an explanation: what the field can do, how it works, where the messages go and what is needed for this, with examples of requests.

#### Scenario: First acquaintance
- **WHEN** the user presses the question mark and chooses an example
- **THEN** the example is in the field, and it can be corrected and sent

#### Scenario: A narrow window
- **WHEN** there is no room beside the other controls
- **THEN** the field takes a row of its own and is not squeezed

### Requirement: Folded assistant
On both pages the assistant SHALL be folded into a button in the lower right corner until it is asked for. A click SHALL open the field, a second click or Esc SHALL fold it. The page SHALL remember this for the tab, and the button SHALL show that Claude works.

#### Scenario: The first visit
- **WHEN** a user opens the 3D page or the plan page for the first time
- **THEN** only the button is there, and the field is not visible

#### Scenario: A request from elsewhere
- **WHEN** the user presses “Make one up with AI” for the arms or drops a picture onto the page
- **THEN** the assistant opens by itself
