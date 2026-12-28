# screen-marks Specification

## Purpose

Describes how the user draws marks over a city and how Claude sees the screen together with them.

## Requirements

### Requirement: Marks over the city
The 3D page and the page of an open plan SHALL give a pencil with which the user draws numbered marks. The marks SHALL stay in their place in the city when the view moves and SHALL NOT change the city itself.
#### Scenario: Two marks
- **WHEN** the user turns on the pencil and draws two lines in different places
- **THEN** they have the numbers 1 and 2, and the view stands still while drawing
#### Scenario: A new sheet
- **WHEN** a message with marks has been sent and the user draws again
- **THEN** the former marks disappear, and numbering starts from 1

### Requirement: The screen for Claude
The command `look_at_screen` SHALL return a picture of the open page with the marks, the coordinates of each mark in map metres and what is under it: streets, dead ends, stairs, houses, fences; on the plan also the keys of the district and of the nearest places.
#### Scenario: A line from a dead end
- **WHEN** a line begins at a dead end and ends on another street
- **THEN** the answer names the dead end, the second street and the points of the line
#### Scenario: Nothing is drawn
- **WHEN** there are no marks
- **THEN** the answer says so and still contains the picture

### Requirement: Towers and height
The system SHALL name the tower under a mark and the height of the ground in the circled place.

#### Scenario: A mark on a tower
- **WHEN** the user puts a dot on a tower
- **THEN** the description names the tower and its coordinates
