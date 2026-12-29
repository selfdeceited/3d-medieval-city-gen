# plan-editing Specification

## Purpose

Changes the chosen draft of a city one place at a time: move, add or remove a market, harbour, castle, hill or river without touching the rest.

## Requirements

### Requirement: Pinning a draft
The system SHALL turn a built plan into a brief where all the places found are written out explicitly, and the same plan SHALL be built from this brief.

#### Scenario: The same city
- **WHEN** a plan is pinned and built again
- **THEN** the ground, roads, walls and districts match the original ones

### Requirement: Actions on landmarks
The system SHALL move, add and remove the growth points, harbours, roads in, castle, hills and rivers of a pinned draft and change their properties; the main market SHALL only be moved and renamed.

#### Scenario: A second harbour
- **WHEN** another harbour is added at a different place of the shore to a draft with a harbour
- **THEN** the plan has two harbours with jetties, a road leads to each, and the market, castle and roads in stand in their former places

#### Scenario: A second market
- **WHEN** a market is added
- **THEN** there is a market square at this place, and a part of the city grows around it

#### Scenario: A river is moved
- **WHEN** a control point of a river is shifted
- **THEN** the river bed runs through the new place, and the hills away from it do not change

### Requirement: Refusal of an impossible edit
The system SHALL reject an edit after which some place has nowhere to stand, and SHALL name the reason.

#### Scenario: A castle in the water
- **WHEN** the castle is moved into the sea
- **THEN** the draft stays as it was and it is said that there is water there

### Requirement: Bridges
The system SHALL let the user put a bridge on a river, move it, change its width and remove it, like other landmarks. An edit SHALL be rejected with a reason if there is no river nearby, another bridge is too close or some place cannot be reached without the bridge.

#### Scenario: A new bridge
- **WHEN** the user puts a bridge next to a river
- **THEN** the bridge stands across the river, and roads lead up to it

#### Scenario: Moving
- **WHEN** a bridge is moved along the river
- **THEN** the road goes through the new place, and the market, castle and roads in stay in their places

#### Scenario: The only bridge
- **WHEN** a bridge is removed without which a road in or a part of the city cannot be reached
- **THEN** the draft stays as it was and it is said what is cut off

#### Scenario: A river is moved
- **WHEN** a river with set bridges is shifted
- **THEN** the bridges stay on it

### Requirement: Editing islands
The system SHALL let the user add an island in the sea or on a river, move it, change its size and remove it. Everything that stands on the island SHALL move together with it. An edit SHALL be rejected with a reason if there is nowhere to place the island or something stands on the island being removed.

#### Scenario: An island with a castle
- **WHEN** an island is added in the sea by the city and the castle is moved onto it
- **THEN** the castle stands on the island, a bridge or a ferry crossing leads there, and the other places have not shifted

#### Scenario: Moving
- **WHEN** an island with a castle is moved
- **THEN** the castle has shifted by the same distance and stayed on the island

#### Scenario: An occupied island
- **WHEN** an island on which the castle stands is removed
- **THEN** the draft stays as it was and it is said that the castle is on the island

### Requirement: Changing the character of a district
The system SHALL allow giving a district of a draft a character and returning the one chosen by the place. The other districts SHALL stay as they were.

#### Scenario: A poor district instead of an ordinary one
- **WHEN** a district is given the character “Poor”
- **THEN** only the houses in it change, and the roads, walls and other districts stay in place

#### Scenario: Return
- **WHEN** the district's own character is taken off
- **THEN** the plan is again the same as before the edit

### Requirement: Your own street
A draft SHALL accept streets drawn through points by hand or by command. Ends within 16 m of a street SHALL join it, and houses SHALL stand along the new street and not on it.
#### Scenario: A street through a district
- **WHEN** the user marks points from one lane to another
- **THEN** the district is split in two, and the rest of the city is as before
#### Scenario: An obstacle
- **WHEN** the line crosses a wall, a castle or water
- **THEN** the edit is rejected with a reason and advice

### Requirement: Editing canals
A canal SHALL be added as a line (`add`, `kind: canal`), change its width, move by its points and be removed without changing the rivers. An edit of any bridge SHALL write down the bridges that stand now and from then on keep to this list.

#### Scenario: A new canal in a finished city
- **WHEN** a canal is drawn through the city
- **THEN** the districts on both sides remain, and bridges stand across the canal

#### Scenario: An extra bridge
- **WHEN** one bridge across a canal is removed
- **THEN** it disappears, and the others stand

### Requirement: Editing main streets and the border
It SHALL be possible to add a main street through points, bend it, widen it and remove it. It SHALL be possible to get the border from the present city or draw it, move its points and remove it.

#### Scenario: A border from the present city
- **WHEN** a border is added without points
- **THEN** it follows the present city, and its points can be dragged

#### Scenario: The border is removed
- **WHEN** the border is deleted
- **THEN** the city again takes up land according to its population

### Requirement: Editing squares and buildings
It SHALL be possible to draw a square through points, move it, change it and remove it. It SHALL be possible to add a place for a building, move it, turn it, change its size, choose a model and remove it.

#### Scenario: A square is moved
- **WHEN** a square is moved as a whole
- **THEN** the buildings on it and the market move together with it

#### Scenario: A building on the plan page
- **WHEN** the user puts a building on the plan and chooses a model
- **THEN** the place takes the size of this model, and the houses go around it

### Requirement: Editing greenery and ponds
It SHALL be possible to draw greenery and a pond through points, move, change and remove them. It SHALL be possible to change the kind of greenery (park, meadow, graveyard, woodland, orchard, tournament ground, army camp) and its name. Woodland, an orchard, a tournament ground and an army camp SHALL have buttons of their own.

#### Scenario: A park is moved
- **WHEN** a park is moved as a whole
- **THEN** the ponds and buildings in it move together with it

#### Scenario: A camp with its own button
- **WHEN** an outline is drawn with the button of an army camp
- **THEN** a camp of this outline appears on the draft

### Requirement: Editing marshes
It SHALL be possible to draw a marsh through points, move it as a whole or by a point and remove it.

#### Scenario: A marsh is removed
- **WHEN** the user deletes a marsh
- **THEN** the ground, fields and roads there are ordinary again, and there is no causeway

### Requirement: Editing the shore
A shore with jetties, a breakwater and a ferry SHALL be added, moved as a whole and by points and removed. A breakwater SHALL have a width that can be changed. A ferry chosen by the generator SHALL move in the same way, and it SHALL be impossible to remove the only crossing.

#### Scenario: A ferry is moved
- **WHEN** a person drags the end of a ferry along the shore
- **THEN** the landing and the road move to the new place, and the rest of the city is as before

### Requirement: Spacing and names of bridges
The spacing of bridges across canals SHALL be changed with a slider and by an edit of the city, as long as the bridges have not been placed by hand. A bridge SHALL have a name that can be changed.

#### Scenario: The name of a bridge
- **WHEN** a person types in the name of a bridge
- **THEN** it is written on the plan and saved in the draft

### Requirement: Editing port works
The user SHALL be able to add, move and remove embankments, shipyards, forts and chains on the plan, and to change the size of a fort.
#### Scenario: Chain across the mouth
- **WHEN** the user marks two points on both sides of a harbour mouth
- **THEN** the draft shows a chain between them that can be moved by its ends

### Requirement: A batch of edits
The edits of one batch SHALL be applied all or none. Simple edits in a row SHALL give the same plan as the same edits one by one, and the city SHALL be built once for them. An error SHALL name the number of the edit after which the city cannot be built.

#### Scenario: Many edits in a large city
- **WHEN** the chat sends 16 edits of buildings in a city of 38 thousand inhabitants
- **THEN** the answer comes in seconds, not minutes

#### Scenario: A bad edit in the middle
- **WHEN** one of the edits of a batch puts a shipyard far from water
- **THEN** the draft stays as it was, and the error names the number of this edit

### Requirement: Choice of the kind of a building
On the plan page a person SHALL choose the kind of a building from ready ones or from their own models and SHALL be able to return to the choice by name.

#### Scenario: A town hall instead of a palace
- **WHEN** a person chooses the kind “Town hall with a tower” for a building
- **THEN** the place of the building stays as it was, and the kind is written into the draft

### Requirement: Large structures by default
A new plan page SHALL turn on monasteries, a quay and a shipyard and let them be turned off with one checkbox. The places found SHALL be edited like drawn ones, and what was removed MUST NOT appear again.

#### Scenario: Remove the shipyard
- **WHEN** a person removes a shipyard that the generator put
- **THEN** it is absent after later edits too

#### Scenario: Remove the monastery
- **WHEN** a person removes a monastery that the generator put
- **THEN** it is absent after later edits too

### Requirement: A lot for a monastery
When the monastery kind is chosen for a building on a small lot, the lot SHALL grow to a size that holds the yard.

#### Scenario: A monastery instead of a homestead
- **WHEN** the kind “Monastery with a cloister and a garden” is chosen for a 24 × 24 m building
- **THEN** the lot becomes 68 × 58 m

### Requirement: Tools by the map
Everything that can be added to the plan SHALL lie in sections on a horizontal strip of icons under the map. The list of a section MUST close when a tool is chosen. A hint about the next step SHALL be visible over the map and MUST NOT intercept clicks on it.

#### Scenario: A quay
- **WHEN** a person opens the “Port” section and chooses “Quay”
- **THEN** the list closes, and the hint and the buttons “Lay the quay” and “Cancel” are visible above the map

### Requirement: Choice of moats
The plan page SHALL let the user choose moats: none, at the castle, at the walls or everywhere. With large structures by default, the choice SHALL be left to the size of the city.

#### Scenario: Remove moats
- **WHEN** a person chooses “No moats”
- **THEN** there are no moats after later edits too

### Requirement: Buttons of military buildings
Among the buildings there SHALL be buttons for barracks and an arsenal. Barracks SHALL get a lot that holds a parade yard.

#### Scenario: Put barracks
- **WHEN** a person presses the barracks button and then a place on the plan
- **THEN** barracks of 50 × 46 m appear there

### Requirement: The “Trade” group
The “Add” list SHALL have a “Trade” group with a covered market, a guild hall, a customs house, a granary and a mill. It SHALL be possible to move and remove a mill, and it MUST find the bank again by itself.

#### Scenario: Move a mill
- **WHEN** a person drags the mark of a mill along the river
- **THEN** it stands on the nearest suitable bank by the new place

### Requirement: Names of buildings on the plan
The name of a building SHALL NOT lie over other names on the plan. If there is no room around a building, the name SHALL NOT be written.

#### Scenario: A crowded square
- **WHEN** a market and three guild halls stand by a square
- **THEN** all the names written can be read

### Requirement: The “Outside the gates” choice
The conditions of the city SHALL include an “Outside the gates” choice. It SHALL be possible to put a quarry and a leper house with a button, move them and remove them. Roads and districts MUST stay as they were when the choice is changed.

#### Scenario: Add inns
- **WHEN** “Inns” is chosen in a finished draft
- **THEN** they appear by the roads, and the streets of the city do not change

### Requirement: Choice of the coat of arms
The plan page SHALL have an “Arms” section where the field, the second colour, the division, the charge and its colour are changed. The same edit SHALL be available to Claude.

#### Scenario: Changing the charge
- **WHEN** the user chooses another charge
- **THEN** the shield by the name changes, and the streets and houses stay in place

#### Scenario: Saving
- **WHEN** a draft is saved and opened again
- **THEN** the coat of arms is the same as before

### Requirement: Your own name of a district
A person and a connected assistant SHALL be able to name a district in their own way, with up to 40 characters. An empty name SHALL bring back the one the city gave.

#### Scenario: Name a district
- **WHEN** a person chooses a district on the plan and types in “Dragon Corner”
- **THEN** this name is visible in the list of districts, on the map and in 3D and is saved in the draft

### Requirement: Name of the city
The system SHALL let the user name the city on the plan page. The name SHALL be stored in the draft and in the address and passed to 3D.

#### Scenario: A new name
- **WHEN** the user types a name into the “Name of the city” field and presses Enter
- **THEN** the draft on the sheet is called so, the name remains after a reload and stands in the title of the 3D city

#### Scenario: A variant without a draft
- **WHEN** the user names a variant that is not pinned yet
- **THEN** the variant becomes a draft with this name

#### Scenario: An empty name
- **WHEN** the user erases the name of their draft
- **THEN** the draft is again called by its number

### Requirement: The coat of arms on its own tab
The coat of arms tab SHALL show the arms large together with their description and SHALL let the user ask AI for new arms, with a wish or without one.

#### Scenario: Arms on request
- **WHEN** a city is open and the user writes “fishermen” and presses “Make one up with AI”
- **THEN** the request goes into the conversation, and the new arms appear on the tab and by the name of the city

#### Scenario: No city is open
- **WHEN** the sheet of variants is on the screen
- **THEN** the button is unavailable, and it is said that a variant has to be opened first

### Requirement: A rejected edit does not stay in the fields

A setting field of a place or a district SHALL show the value chosen by the user while the plan is being built. If the edit is rejected, the field MUST return the value in force, and the reason for the refusal remains visible above the plan.

#### Scenario: A building does not fit

- **GIVEN** a plan is open and a building is selected that has no free ground next to it
- **WHEN** the user gives it the greatest depth
- **THEN** it is written above the plan why this is impossible
- **AND** the slider shows the former depth again

### Requirement: Editing a large castle
The plan page SHALL let the user draw a castle through three or more points, drag its corners, add new ones, move all of it by its label, remove it, and change its name, the number of its yards and the choice between towers and bastions. The castle that the city chose itself SHALL get an outline of its own with one button. A castle drawn over the present one SHALL replace it; drawn elsewhere it SHALL be added, up to four.

#### Scenario: An outline for the present castle
- **WHEN** the user presses “Draw its own outline” on the castle of a draft
- **THEN** the castle stands in the same place, and its corners can be dragged

#### Scenario: A second castle
- **WHEN** the user draws a castle away from the present one
- **THEN** the draft has two castles, and the first one has not moved

#### Scenario: No room
- **WHEN** the user draws a castle over the market or in the water
- **THEN** the draft stays as it was, and the reason is told

### Requirement: Editing the inside of a castle
The plan page SHALL let the user draw an inner wall across a castle with an outline, move the wall or its points, and remove it. The first wall drawn SHALL keep the inner walls that the castle had. The panel of the castle SHALL offer towers at even distances or only at the corners, and a choice to have only one's own buildings and gardens inside. Moving a castle SHALL move its walls, towers, buildings and gardens with it.

#### Scenario: A wall across the yard
- **WHEN** the user draws a line from one side of a castle to the other
- **THEN** the castle gets this wall with a gate, and the walls it had stay

#### Scenario: Nothing extra
- **WHEN** the user turns on “Only my own buildings and gardens inside”
- **THEN** the buildings that the castle added by itself disappear

#### Scenario: Moving everything
- **WHEN** the user drags a castle that has its own walls and halls
- **THEN** the walls and halls keep their places in the castle

### Requirement: Editing suburbs and villages
On the plan page one SHALL be able to draw a suburb by points and to place a village by a click. A suburb SHALL be moved as a whole or by its points, named and removed; a village SHALL be moved, named, given a number of houses and removed. The first drawn suburb SHALL write down the suburbs the city already has as outlines, so that they stay. A suburb that came by itself SHALL offer to give all suburbs outlines.

#### Scenario: The first own suburb
- **WHEN** a suburb is drawn in a city whose suburbs came by themselves
- **THEN** the new suburb appears and the earlier ones remain in their places

#### Scenario: More houses in a village
- **WHEN** the number of houses of a village is raised
- **THEN** the village grows along its road, and the city does not change

### Requirement: Buttons of an arena and a domed temple
Among the buildings there SHALL be buttons for an arena and a domed temple. Each SHALL get a lot of a fitting size, and the plan SHALL show its round outline.

#### Scenario: Put an arena
- **WHEN** a person presses the arena button and then a place on the plan
- **THEN** an arena of 96 × 116 m appears there

### Requirement: Your own names of gates, streets, squares and hills
A person SHALL be able to name every gate in a wall, every named street, every drawn square and every drawn hill, with up to 40 characters. An empty name SHALL bring back the usual one. The name SHALL stay with its place through later edits, and the names of all other streets SHALL stay as they were.

#### Scenario: Name a street
- **WHEN** the user picks a street in the “Streets” tab, or clicks it on a plan zoomed in, and types “King’s Way”
- **THEN** the street is highlighted, and the name stands in the list, on the plan along the street and in the draft

#### Scenario: The town grows
- **WHEN** a gate has a name and the population is raised a little
- **THEN** the gate nearest to the old place has this name

#### Scenario: A square goes
- **WHEN** the user moves a named square and then removes it
- **THEN** the name moves with the square and disappears with it

### Requirement: Names on the map
The user SHALL be able to put a name on any point of the land, move it, change it and remove it. Nothing SHALL be built for it.

#### Scenario: Name a bay
- **WHEN** the user chooses “Name on the map” among the nature tools, points at a bay and types its name
- **THEN** the name stands there on the plan and over the scene in 3D, and the town stays as it was

### Requirement: Compact town in a draft
An open draft of fewer than 8,000 inhabitants without a drawn border SHALL offer the “Compact small town” box. Its land and market SHALL stay, and the castle and the centres SHALL move nearer to the market or away from it. A castle on a hill, harbours and what was drawn by hand SHALL keep their places. When something has no place, the draft SHALL stay as it was, with an explanation.

#### Scenario: A loose town becomes compact
- **WHEN** the user turns the box on in a draft of 1,500 inhabitants
- **THEN** the town takes less than 65% of its land, and its castle stands nearer to the market

#### Scenario: Undo
- **WHEN** the user undoes this
- **THEN** the draft is the same as before

### Requirement: Editing hills and ridges
A draft SHALL let the user add a ridge point by point, move its points, and change the top, the steepness, the crags, the width, the height and the name of hills and ridges, and the stretch and the direction of a hill. The ridge of the site SHALL be editable in the same way.

#### Scenario: Mountain into a plateau
- **WHEN** the user picks the flat top for a ridge
- **THEN** the plan shows level land along its crest and steep sides around it

### Requirement: Editing ravines and still water
A draft SHALL let the user add, move, change and remove ravines, oxbow lakes and backwaters, also those that the site brought, and set the height of the banks of a river. A backwater SHALL follow its river when the river is moved and SHALL go when the river is removed.

#### Scenario: River moved
- **WHEN** the user drags the point of a river that has a backwater beside it
- **THEN** the backwater moves with the bank
