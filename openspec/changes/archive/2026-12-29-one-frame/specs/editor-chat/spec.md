## MODIFIED Requirements

### Requirement: Folded assistant
On both pages the assistant SHALL be folded into a button in the bar at the top until it is asked for. A click SHALL open the field, a second click or Esc SHALL fold it. The page SHALL remember this for the tab, and the button SHALL show that Claude works.

#### Scenario: The first visit
- **WHEN** a user opens the 3D page or the plan page for the first time
- **THEN** only the button is there, and the field is not visible

#### Scenario: A request from elsewhere
- **WHEN** the user presses “Make one up with AI” for the arms or drops a picture onto the page
- **THEN** the assistant opens by itself
