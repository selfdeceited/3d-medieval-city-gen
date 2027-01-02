# scene-viewer Specification

## Purpose

Describes the interactive viewing of a city: navigation, lighting and the expected smoothness of work.

## Requirements

### Requirement: Overview camera
The system SHALL allow rotating, moving and zooming the camera and returning to the view of the whole city.

#### Scenario: Return to the overview
- **WHEN** the user presses the overview button
- **THEN** the whole built-up city gets into the frame

### Requirement: Time of day
The system SHALL change the position of the sun, the colour of the sky and the shadows according to the chosen time and light the windows at night.

#### Scenario: Night
- **WHEN** the user chooses midnight
- **THEN** the scene darkens, and some of the windows glow

### Requirement: Smoothness
The system SHALL show a city of 3800 buildings at no less than 30 frames per second at 1920×1080 on a laptop RTX 3050 Ti and not block the interface during a rebuild.

#### Scenario: A large city
- **WHEN** the built-in large city is loaded and the camera rotates
- **THEN** the frame rate does not fall below 30

#### Scenario: A rebuild
- **WHEN** the user moves the height slider in a large city
- **THEN** the interface responds during the rebuild, and the result appears no later than after 2 seconds

### Requirement: Walking
The system SHALL give a walking mode at eye level in which one cannot pass through buildings, walls and tree trunks and cannot go into water.

#### Scenario: Running into a wall
- **WHEN** the user in walking mode goes into a building
- **THEN** the movement stops at the facade or slides along it

#### Scenario: A bridge and a gate
- **WHEN** the user goes along a road across a bridge or through a city gate
- **THEN** they pass through

### Requirement: Start and end of a walk
The system SHALL put the user on a free spot of a street next to the selected building or the centre of the view and return the overview camera above the place where the walk ended.

#### Scenario: A walk from a building
- **WHEN** a building is selected and the user starts a walk
- **THEN** they stand on the street in front of the facade of this building, facing it

### Requirement: Light of lanterns
At night the system SHALL light the ground, walls, objects and trees around lanterns, braziers, bonfires and gate lamps and SHALL let the user change the brightness of lanterns and the darkness of the night without rebuilding the city.

#### Scenario: A street at night
- **WHEN** night is chosen and a lantern stands nearby
- **THEN** the roadway and the walls facing it are lit with warm light, and behind the house it is dark

#### Scenario: A lantern is removed
- **WHEN** the user removes a lantern
- **THEN** its patch of light disappears

#### Scenario: Day
- **WHEN** noon is chosen
- **THEN** the lanterns light nothing

### Requirement: Compass during a walk
During a walk the system SHALL show the cardinal directions, the direction and distance to notable places and the name of the district, and SHALL let the user hide this display.

#### Scenario: A turn
- **WHEN** the user turns to the castle
- **THEN** the label “Castle” is in the middle of the compass

### Requirement: Tabletop game mode
The system SHALL give a strict top view without perspective with a square grid of adjustable spacing and save a picture of an area with a set number of pixels per cell.

#### Scenario: A picture for a virtual tabletop
- **WHEN** the user sets a cell of 1.5 m, 70 pixels per cell and saves an area of 40×30 cells
- **THEN** they get an image of 2800×2100 where the grid lines coincide with the borders of the cells

### Requirement: Labels
The system SHALL show the names of the city, districts and streets over the scene and allow hiding them. The name of a street SHALL run along it, not upside down, and only where it fits.

#### Scenario: Labels are off
- **WHEN** the user turns the labels off
- **THEN** the names disappear from the scene

#### Scenario: Zooming in
- **WHEN** the user zooms in on a city whose streets have names
- **THEN** street labels appear that did not fit before

### Requirement: The street on the compass
During a walk along a street with a name the compass SHALL show its name and the district.

#### Scenario: A walk along the main street
- **WHEN** a person stands on Great Street
- **THEN** “Great Street” and the name of the district are written under the compass

### Requirement: Filter of the grid map
The system SHALL let the user choose a filter of its own for the grid map, show it under the frame and draw the picture with it without visible seams. The choice SHALL be remembered on this computer and MUST NOT change the look of the city itself.

#### Scenario: A map on paper
- **WHEN** the user chooses “Paper” and saves a picture of the field
- **THEN** the size of the picture does not change, the edges of the houses are outlined in ink, and the grid lies over the drawing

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

### Requirement: Plan and 3D in one document
The app SHALL go between the plan and the 3D views without loading the page. A city whose plan did not change SHALL be shown as it was left, with its camera, settings and edits. After a change of the plan only the city SHALL be built anew, seen from the same place and in the same style. The view that is not on the screen SHALL NOT draw, take keys or answer commands of the assistant.

#### Scenario: There and back
- **WHEN** the user goes from the city to its plan and back without changing it
- **THEN** the same city is on the screen at once, with the same camera and edits, and nothing was loaded or built

#### Scenario: A changed plan
- **WHEN** the user changes the plan and goes to the city
- **THEN** the city is built by the new plan and is seen from the same place

#### Scenario: Buttons of the browser
- **WHEN** the user presses “Back” in the browser after going from the plan to the city
- **THEN** the plan is on the screen, without loading the page

#### Scenario: Edits before another city
- **WHEN** the city has unsaved edits and another plan is opened in 3D
- **THEN** the app asks first, and without a yes the old city stays with its edits

### Requirement: Original look of a famous city
A famous city SHALL tell when it differs from how it came, and go back to its own edits and settings on request. A saved file of it SHALL keep this as long as its map is the same.

#### Scenario: Back to the original
- **WHEN** the user changes Baldur’s Gate and presses “Original look”
- **THEN** the changes are gone, and its old wall and the shops on the bridge stand
