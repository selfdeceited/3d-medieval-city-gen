# model-customization Specification

## Purpose

Allows changing the 3D models of a city built from a map without redrawing the plan: proportions, roofs, materials, details and surroundings.

## Requirements

### Requirement: City settings
The system SHALL give settings that change the models of the whole city: height and number of storeys, type and pitch of roofs, materials and colours, facade details, height of walls and towers, density of vegetation.

#### Scenario: Changing the pitch of roofs
- **WHEN** the user increases the pitch of roofs
- **THEN** the roofs of the city get steeper without reloading the city

### Requirement: Presets
The system SHALL offer ready presets of the look of a city and the possibility to regenerate the variety with a new seed.

#### Scenario: Change of preset
- **WHEN** the user chooses another preset
- **THEN** materials, roofs and proportions change, and the plan of the city stays as it was

### Requirement: District settings
The system SHALL allow overriding the settings of buildings for a chosen district.

#### Scenario: A rich district
- **WHEN** the user gives a district a large number of storeys
- **THEN** only the buildings of this district change

### Requirement: Building settings
The system SHALL allow choosing a building by a click and changing its use, number of storeys, walls, roof and colours.

#### Scenario: Turning a house into a temple
- **WHEN** the user chooses a house and changes its use to a temple
- **THEN** the model of this building is replaced with the model of a temple, and the other buildings do not change

### Requirement: Priority and reset
The system SHALL apply settings in the order building, district, city, and allow resetting an override at each level.

#### Scenario: Resetting a building
- **WHEN** the user resets the settings of a building
- **THEN** the building again follows the settings of its district and city

### Requirement: A quick edit
When one building is edited, the system SHALL rebuild only its surroundings, not the whole city.

#### Scenario: An edit in a large city
- **WHEN** the user changes one building in a city of 3780 buildings
- **THEN** only the models of the part of the map where it stands are sent again

### Requirement: Saving a project
The system SHALL save the city with all its settings to a file and restore the same scene from it.

#### Scenario: Saving and loading
- **WHEN** the user saves a project and loads it after a restart
- **THEN** the city, the settings and the overrides of districts and buildings match the saved ones

#### Scenario: A damaged project
- **WHEN** the project file has values that are not allowed
- **THEN** they are replaced with allowed ones or the file is rejected with an explanation, and the previous city stays

### Requirement: City archetypes
Among the presets the system SHALL offer the desert city, the white islands, the brick port and dark gothic.

#### Scenario: Choosing an archetype
- **WHEN** the user chooses one of them
- **THEN** houses, temples, walls, roads and trees change, and the plan, relief, weather and things stay

### Requirement: New details at three levels
The system SHALL allow changing the window shape and gable of a single building, the share of brick houses and the window shape of a district, and save this in the project.

#### Scenario: An old project
- **WHEN** a project saved before these settings appeared is opened
- **THEN** it opens, and the new settings get their default values

### Requirement: Wooden, northern, mountain and eastern archetypes
The system SHALL offer the styles “Wooden city”, “Northern fjord”, “Mountain city”, “Japanese city”, “Chinese city”, “Balkan city” and “Tuscan hills” together with their local things.

#### Scenario: Choosing the Far East
- **WHEN** the user chooses “Japanese city”
- **THEN** roofs, temples, towers, trees and things change, and the plan of the city stays as it was

#### Scenario: A project with brick walls
- **WHEN** a project with walls of brick, saved before the choice of wall material appeared, is opened
- **THEN** its walls stay brick

### Requirement: Viewpoints in a project
The system SHALL save viewpoints in the file of the city and warn if they are not saved.

#### Scenario: Opening a project with viewpoints
- **WHEN** the user opens a saved city and enters photo mode
- **THEN** its viewpoints are in place

### Requirement: Character of a district
The system SHALL change the look of houses by the character of the district and SHALL let the user choose the character in the card of a building, including in an MFCG city. Edits of a district and of a building SHALL be stronger than the character. A slider of the city SHALL set the strength of the differences; at zero the districts look the same.

#### Scenario: A rich district
- **WHEN** the character “Rich” is chosen for a district
- **THEN** there are fewer one-storey houses and more stone ones

#### Scenario: An edit is stronger
- **WHEN** tiles are chosen by hand for a poor district
- **THEN** the roofs are tiled, and the rest is as in a poor district

#### Scenario: No differences
- **WHEN** the slider of differences is at zero
- **THEN** the houses are the same as in a city without characters

### Requirement: Streets of a finished city
The editor SHALL lay a street along a line, demolish a house and level one flight of street stairs without building the plan anew, SHALL undo each of these edits and SHALL keep them in the file of the city.
#### Scenario: Join two streets
- **WHEN** a line leads from a dead end to a neighbouring street
- **THEN** the new street joins both, goes around houses where a small detour is enough, and fences on the way get a passage
#### Scenario: Demolition is named
- **WHEN** a house cannot be gone around
- **THEN** the answer lists the demolished houses, and the numbers of the others do not change
#### Scenario: One stair
- **WHEN** a flight is levelled
- **THEN** there is a slope in its place, and the other stairs are in place

### Requirement: Look settings by sections
The settings of the look of a city SHALL be laid out in sections on a strip of icons with captions, and in tabs within a section. A second click on an icon SHALL hide the settings and leave the strip.

#### Scenario: Roofs
- **WHEN** a person opens the “Houses” section and the “Roofs” tab
- **THEN** only the settings of roofs are visible

### Requirement: The look of a large building
A click on a large building of the plan SHALL open a card with a choice of a ready look. Only the looks for which the plot is large enough are offered. The choice SHALL be saved in the file of the city, and it can be undone.

#### Scenario: A palace becomes an arsenal
- **WHEN** the user clicks on a palace and chooses “Arsenal”
- **THEN** an arsenal stands on the same plot, and the button “Back to the look from the plan” brings the palace back

### Requirement: Drawbridges and the chain
The system SHALL let the user raise the drawbridges and lower the chain at the entrance to the harbour. A switch is visible only when the city has the thing. A change of style MUST NOT change their position.

#### Scenario: Bridges are raised
- **WHEN** the user turns on “Drawbridges raised”
- **THEN** the decks at the gates stand raised on chains

#### Scenario: Cities without a moat
- **WHEN** a city has no drawbridges
- **THEN** there is no bridge switch on the panel

### Requirement: Style of temples
The system SHALL let the user choose the style of all temples of a city, one of them being a white-stone cathedral among tent-roofed churches. The card of a church or a cathedral SHALL let the user give this building a style of its own, and the project SHALL keep it.

#### Scenario: Only the cathedral is of stone
- **WHEN** the user chooses the white-stone cathedral with tent-roofed churches in a wooden city
- **THEN** the cathedral is of white stone, and the parish churches stay of logs

#### Scenario: One church
- **WHEN** the user chooses white stone in the card of one church
- **THEN** only this church changes

### Requirement: Turret of a house
The user SHALL be able to choose the shape and size of the turret on a house, to add one to a house without it and to take it off, in the card of the house and through MCP. A turret SHALL go along when its house is moved.

#### Scenario: Another shape
- **WHEN** the user picks the four-rayed spire for a house and makes it larger
- **THEN** that house alone gets such a turret of the new size

#### Scenario: Taken off
- **WHEN** the user picks no turret
- **THEN** the roof is whole again

### Requirement: Steepness of tower roofs
The user SHALL be able to set how steep the pointed roofs of towers and of roof turrets are, from 40 to 200 percent of the usual, for the whole city and for a single turret or tower.

#### Scenario: Sharper turrets
- **WHEN** the user raises the steepness of turret roofs
- **THEN** the roofs of all turrets grow higher, and those with a value of their own keep it

### Requirement: Style of a changed look
When a file has a look that is not exactly a ready style, the panel SHALL show the style it has most settings in common with.

#### Scenario: File from before the styles changed
- **WHEN** the user opens a city saved in the former style of the white islands
- **THEN** the white islands are shown as chosen, and the look of the file stays

### Requirement: Search of settings
The 3D page SHALL find settings by words of their names, choices and sections, in any order and with other word endings. Styles, buildings of the city, objects and graphics SHALL be found too. A found setting MUST be changeable in the list of results, and its heading SHALL open the section where it lies. If nothing is found, the page SHALL tell so and offer the plan of the city, if there is one.

#### Scenario: By a choice
- **WHEN** the user types “snow”
- **THEN** the choice of weather is in the results and can be changed there

#### Scenario: Another ending
- **WHEN** the user types “башня” in Russian
- **THEN** “Высота башен” is among the results

#### Scenario: To the section
- **WHEN** the user presses the heading over a found setting
- **THEN** its section opens, with the folded settings unfolded if it is one of them

### Requirement: Main settings first
A section tab with many settings SHALL show the main ones first and fold the rest under “All settings”. The fold SHALL tell how many settings in it differ from the style.

#### Scenario: A folded change
- **WHEN** the user switches the battlements off, which lie in the fold of the city walls
- **THEN** “All settings” of that tab tells that one is changed

### Requirement: Mesoamerican archetype
The application SHALL offer the ready-made style “Mesoamerican city” with pyramids, low whitewashed houses around yards, palm thatch and jungle. The share of houses with painted bands, the colours of the bands, and dormers, turrets and mills on roofs SHALL be settings that work in every style. A file saved before SHALL open without bands and with its dormers.

#### Scenario: One click
- **WHEN** the user picks “Mesoamerican city”
- **THEN** the same plan shows pyramids in place of churches and houses without dormers and chimneys

#### Scenario: Old file
- **WHEN** the user opens a file saved before these settings
- **THEN** the city looks as it did

### Requirement: Horse heads on gables
The setting “Gables” SHALL offer carved boards that cross over both ends of a gable roof and end in heads of horses, for the whole city and for a single house.

#### Scenario: Choice
- **WHEN** the user chooses “Horse heads”
- **THEN** the gable roofs of the houses get them, and the great hall of wood gets large ones

### Requirement: Snow on mountains of the plan
Mountains of a plan from 130 m high SHALL carry snow on their peaks as far as the setting “Snow on the peaks” says. In hot lands they SHALL have none.

#### Scenario: Ridge behind the town
- **WHEN** a plan has a ridge 240 m high
- **THEN** the setting is shown, and at 0 the ridge has no snow

### Requirement: Share of ruins
The user SHALL set the share of houses in ruins and their state for the city and for a district, and the state of a single building. Ruins SHALL lie together; a larger share SHALL keep the ruins already there; churches and castles SHALL fall last. The choice for a building SHALL win over its district, and that over the city. A new style SHALL keep the ruins.

#### Scenario: One burnt district
- **WHEN** the city has no ruins and a district is set to all ruins, burnt down
- **THEN** only the houses of that district are burnt ruins

#### Scenario: A house that survived
- **WHEN** all houses are in ruins and one building is set to whole
- **THEN** that building stands whole
