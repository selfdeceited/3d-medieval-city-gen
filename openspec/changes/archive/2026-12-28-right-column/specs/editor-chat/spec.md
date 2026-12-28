## ADDED Requirements

### Requirement: Folded assistant
On both pages the assistant SHALL be folded into a button in the lower right corner until it is asked for. A click SHALL open the field, a second click or Esc SHALL fold it. The page SHALL remember this for the tab, and the button SHALL show that Claude works.

#### Scenario: The first visit
- **WHEN** a user opens the 3D page or the plan page for the first time
- **THEN** only the button is there, and the field is not visible

#### Scenario: A request from elsewhere
- **WHEN** the user presses “Make one up with AI” for the arms or drops a picture onto the page
- **THEN** the assistant opens by itself

## MODIFIED Requirements

### Requirement: Explanation of the field
The field for requests SHALL open beside the other controls if there is room, and SHALL begin with a question mark. The mark SHALL open an explanation: what the field can do, how it works, where the messages go and what is needed for this, with examples of requests.

#### Scenario: First acquaintance
- **WHEN** the user presses the question mark and chooses an example
- **THEN** the example is in the field, and it can be corrected and sent

#### Scenario: A narrow window
- **WHEN** there is no room beside the other controls
- **THEN** the field takes a row of its own and is not squeezed
