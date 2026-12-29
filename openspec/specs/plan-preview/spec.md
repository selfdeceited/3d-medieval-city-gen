# plan-preview Specification

## Purpose

Lets the user see and compare variants of a plan before the 3D city is built, so that remarks on the shape come up before remarks on the houses.

## Requirements

### Requirement: Sheet of variants
The system SHALL show side by side, at one scale, several variants of a plan from one brief with different seeds.

#### Scenario: New variants
- **WHEN** the user changes the site or the population
- **THEN** the sheet is updated, and the seed of each variant is visible

### Requirement: Large view
The system SHALL show the chosen variant large, with relief, water, roads, walls, districts, a scale bar and numbers: population, area, wall length, gates.

#### Scenario: Choosing a variant
- **WHEN** the user chooses a variant on the sheet
- **THEN** it opens large, and its address can be opened again to see the same plan

### Requirement: Unmet conditions
The system SHALL show next to the plan the conditions of the brief that could not be met.

#### Scenario: Harbour without water
- **WHEN** the harbour condition is not met
- **THEN** its name and the reason stand next to the plan

### Requirement: Choice of landmarks
The system SHALL let the user, on the plans page, choose a ready site, refine its landmarks and the number of growth points, and SHALL offer briefs modelled on real cities.

#### Scenario: Model
- **WHEN** the user chooses a model city
- **THEN** the sheet shows variants from its brief, and all fields can be changed further

#### Scenario: Address
- **WHEN** the landmarks are changed
- **THEN** the address of the page opens the same plan

### Requirement: Editing on the plan
The page SHALL show on the large plan marks of landmarks that can be moved with the mouse, a finger and the arrow keys, let the user add new ones by pointing at a place, delete them and undo edits. The previous picture SHALL stay on the screen while the new one is being built.

#### Scenario: Moving a mark
- **WHEN** the user drags the market mark
- **THEN** the plan is rebuilt with the market at that place, and the variants of the sheet do not change

#### Scenario: Refusal
- **WHEN** the place is not suitable
- **THEN** the mark returns, and the reason is named

#### Scenario: Undo
- **WHEN** the user presses Ctrl+Z
- **THEN** the draft returns to how it was before the last edit

### Requirement: Keeping drafts
The page SHALL keep edited drafts on a separate sheet, not next to new variants. The address of an open draft SHALL contain it in full.

#### Scenario: Address of a draft
- **WHEN** the address of a draft is opened in another window
- **THEN** the same city is visible

#### Scenario: Two sheets
- **WHEN** the user closes a draft
- **THEN** the “Drafts” sheet is open, and new variants wait on the “New cities” sheet

### Requirement: Fabric on the plan
The page SHALL show streets, plots and houses on the plans, let the user change density, house size and street width, choose the look of the old centre and SHALL open the plan in 3D.

#### Scenario: Density slider
- **WHEN** the user moves the density on an open plan
- **THEN** the houses change, and the walls and roads stay in place

#### Scenario: Going over
- **WHEN** a variant or a draft is open
- **THEN** there is an “Open in 3D” button next to it

### Requirement: Choosing a district
The page SHALL let the user choose a district by a click on the plan or in the list and change its density, and also return to the common one.

#### Scenario: District slider
- **WHEN** a district is chosen and its density is moved
- **THEN** the houses of this district change, and the list shows that it has its own density

### Requirement: Island on the plans page
The system SHALL show islands by a mark on a draft, SHALL let the user add an island by a click on water and change its size with a slider.

#### Scenario: Size
- **WHEN** the size of the chosen island is changed
- **THEN** the plan is rebuilt, and the island becomes a different size

### Requirement: Stairs on the plan
The system SHALL show on a plan with houses the places where a lane will become a stair.

#### Scenario: Steep lane
- **WHEN** the plan of a city on a slope is open
- **THEN** the steep stretches of lanes are hatched across

### Requirement: Character of districts on the plan
The system SHALL colour the houses on the plan by the character of the district, write it in the list of districts and let the user choose another one for the chosen district.

#### Scenario: List of districts
- **WHEN** the plan of a city is open
- **THEN** each district in the list has its character written and a mark of the same colour as its houses

### Requirement: Zoom of the plan
The system SHALL zoom into the open plan with buttons, the wheel and keys, move it with the mouse and keep the zoom during edits.

#### Scenario: Wheel
- **WHEN** the user turns the wheel over a place of the plan
- **THEN** the plan zooms in, and that place stays under the pointer

#### Scenario: Edit up close
- **WHEN** a mark is dragged on a zoomed plan
- **THEN** the place lands under the pointer, and the zoom is as before

### Requirement: Conditions by sections
The conditions of a plan SHALL be arranged in sections on a bar of icons. No more than one SHALL be open, and it can be hidden. The browser SHALL remember the open section.

#### Scenario: More room for variants
- **WHEN** a person presses the icon of the open section again
- **THEN** the fields are hidden, and the sheet of variants gets their room

### Requirement: Rerolling variants
On the sheet of new cities there SHALL be a button with a die at the bottom right that shows other variants under the same conditions.

#### Scenario: Die
- **WHEN** the user presses “Other variants”
- **THEN** the sheet has six cities with other seeds, and the conditions are as before

### Requirement: Tabs of a city
The information about the open city and the list of its districts SHALL lie on different tabs under the name.

#### Scenario: Click on a district
- **WHEN** the user clicks a district on the plan
- **THEN** the “Districts” tab is open with the settings of this district

### Requirement: Visual choice
A choice of two or three options on the plans page SHALL be shown as buttons with icons, and a direction SHALL be chosen on a compass. Both SHALL work from the keyboard.

#### Scenario: Side of the castle
- **WHEN** the user presses “NW” on the castle compass
- **THEN** the castle looks for a place in the north-west, and “North-west” is written next to it

### Requirement: Conditions and the open city apart
The plans page SHALL tell whether the settings at the left are the conditions of new cities or belong to the open city. An open city, a variant or a draft, SHALL offer only the settings that keep its land. The first change of an open variant SHALL make a draft of it and leave the conditions as they were.

#### Scenario: Walls of a variant
- **WHEN** the user opens a variant and takes its walls away in the settings
- **THEN** the city becomes a draft without walls, which can be undone, and the conditions of new cities still have walls

#### Scenario: Back to the conditions
- **WHEN** the user presses “New city” with a city open
- **THEN** the variants are on the screen, and the settings are the conditions of new cities

### Requirement: First steps
On the first visit the sheet of variants SHALL show the way to a city in three steps. The steps SHALL go away for good once a city was opened or the user has closed them.

#### Scenario: After the first city
- **WHEN** the user opens a variant and comes back to the sheet
- **THEN** the steps are gone

### Requirement: The map first on a phone
On the screen of a phone the settings of the plans page SHALL begin folded, and the map of an open city SHALL be in sight without scrolling, with the way back over it.

#### Scenario: A city on a phone
- **WHEN** an open city is shown on a screen 390 pixels wide
- **THEN** the whole map is in sight
