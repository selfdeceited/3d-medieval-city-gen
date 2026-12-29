## REMOVED Requirements

### Requirement: Controls at the right edge
**Reason**: The controls of both pages now stand in one frame.
**Migration**: See “One bar over both pages” and “A side for each kind of controls”.

## ADDED Requirements

### Requirement: One bar over both pages
Both pages SHALL have the same bar at the top: the name of the city, the ways to see it (plan, city, walk, photo, battle map), a new city, the assistant, and a gear. The present way SHALL be marked, and each SHALL be reachable from any other with one click. A way that is not available MUST stay in its place and tell why. The bar SHALL be away in photo mode and MUST fit the screen of a phone.

#### Scenario: From the plan into a walk
- **WHEN** a city is open on the plan page and the user presses “Walk”
- **THEN** the 3D page opens this city and the walk begins

#### Scenario: From a walk to the map
- **WHEN** the user presses “Battle map” during a walk
- **THEN** the walk ends and the map is shown

#### Scenario: Back to the plan
- **WHEN** the open city has a plan and the user presses “Plan”
- **THEN** the plan of this city opens

#### Scenario: A city without a plan
- **WHEN** the open city comes from a file of watabou's generator
- **THEN** “Plan” cannot be pressed and tells that this city came without one

### Requirement: A side for each kind of controls
On both pages the settings SHALL be at the left, what is chosen in the city at the right, and the zoom in the lower right corner of the map. On the 3D page the zoom, the whole city, the names and the hour SHALL stand together there and MUST NOT be covered by the card.

#### Scenario: A house is chosen
- **WHEN** the user clicks a house in 3D
- **THEN** its card opens at the right, and the settings at the left stay as they were

#### Scenario: Zoom with buttons
- **WHEN** the user presses “+” in 3D
- **THEN** the camera comes nearer to the place it looks at

### Requirement: Menu of what can be saved
The 3D page SHALL gather in one menu the file of the city, the 3D model, a picture and the map for a virtual tabletop, each with a line that tells what it is.

#### Scenario: A map for a game
- **WHEN** the user opens “Save” and chooses “Map for a virtual tabletop”
- **THEN** the battle map opens with its tools
