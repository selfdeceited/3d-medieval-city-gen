# scene-export Specification

## Purpose

Allows taking a finished city out of the app as a 3D model for Blender, game engines and other programs.

## Requirements

### Requirement: Model export
The system SHALL export the city with its current settings and edits to a GLB file, where buildings, fortifications, bridges, trees, things, ground and water are split into named groups.

#### Scenario: Opening in another program
- **WHEN** the user exports a city to GLB
- **THEN** the file passes the glTF 2.0 format check without errors and contains named groups

### Requirement: Ground in the model
The file SHALL contain the relief with a picture of roads, squares and fields. The picture MUST NOT depend on the weather or the time of day.

#### Scenario: Export at night in rain
- **WHEN** it is night and raining on the page, and the user exports the city
- **THEN** the ground in the file is dry and evenly lit

### Requirement: The page does not freeze
During the export the system SHALL show that the model is being assembled, and after saving report the size of the file.

#### Scenario: A large city
- **WHEN** the user exports a city of 30,000 inhabitants
- **THEN** the page responds to actions, and after saving the size of the file is visible

### Requirement: A scene for Foundry VTT
The system SHALL save an area from the “Battle map” mode as an archive that holds a picture, a scene file for import into Foundry VTT and instructions. The grid cell size, the field and the rotation MUST match those chosen on the page.

#### Scenario: Saving an area
- **WHEN** the user has chosen a field of 40×30 cells of 1.5 m and pressed “Foundry scene”
- **THEN** an archive is saved in which the scene has the size of the picture and a cell of 5 feet, and refers to the picture by the path from the instructions

### Requirement: Walls and doors of the scene
The scene SHALL contain walls along the outlines of houses, large buildings, towers and city walls, taking the user's edits into account. Courtyards and gate passages MUST stay open. The doors of houses SHALL be closed doors in their places, and the city gates open ones. Fences SHALL block movement and SHALL NOT block sight.

#### Scenario: A castle with a courtyard
- **WHEN** a castle is within the area
- **THEN** its walls, towers and the buildings in the courtyard are closed, and the courtyard and the passage in the gate are free

#### Scenario: A demolished house
- **WHEN** the user demolished a house and saved the scene
- **THEN** there are no walls in the place of this house

### Requirement: Light and labels of the scene
The map of the scene SHALL be drawn in daylight at any hour, and the darkness of the scene SHALL correspond to the hour on the page. The lamps of the city SHALL become light sources that burn only in darkness, and workshops, shops and public buildings SHALL become notes with names. Doors, lamps and labels SHALL be turned off separately.

#### Scenario: A night scene
- **WHEN** it is night on the page and the user saves a scene
- **THEN** the picture is light, the scene is dark, and the lamps are in their places

#### Scenario: Without labels
- **WHEN** the user has cleared the “Labels” checkbox
- **THEN** the scene has no labels

### Requirement: Labels of streets and districts
Together with the labels of places, the scene for Foundry SHALL contain one label for each named street and each district that are noticeable on the chosen field.

#### Scenario: A street crosses the field
- **WHEN** at least 24 m of a named street is visible on the field
- **THEN** a label with its name stands in the middle of the visible part

### Requirement: Filter in the scene for Foundry
The system SHALL draw the picture of the scene for Foundry VTT with the filter chosen on the battle map.

#### Scenario: A scene on paper
- **WHEN** the “Paper” filter is chosen on the map and the user presses “Foundry scene”
- **THEN** the picture in the archive is drawn on paper, and the walls, doors and light stay in their places

### Requirement: Ruins in the scene for Foundry
Walls of ruins and of fallen city walls SHALL follow the model: breaches and gaps SHALL stay open, and a ruin SHALL get neither a door nor a note.

#### Scenario: A burnt house on the battle map
- **WHEN** a frame with a burnt house is exported
- **THEN** only its standing walls are walls in Foundry, and a token walks in through a gap
