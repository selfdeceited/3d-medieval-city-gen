# photo-mode Specification

## Purpose

A full-screen mode for taking pictures and calmly viewing a city: a clean frame, a fixed camera, viewpoints and music.

## Requirements

### Requirement: A clean frame
The system SHALL give a full-screen photo mode without panels, cards and hints, where of the scene settings only the time, the weather and the picture filter remain, and the controls disappear when the mouse does not move.

#### Scenario: Entering
- **WHEN** the user presses “Photo mode”
- **THEN** the city takes up the whole screen, and only the time, weather, filter, picture, viewpoint, music and exit are visible

#### Scenario: The mouse is still
- **WHEN** the user does not move the mouse for a few seconds
- **THEN** only the city remains on the screen, and the controls come back when the mouse moves

#### Scenario: Leaving
- **WHEN** the user presses Esc or “Exit”
- **THEN** full screen and photo mode close, and the panels come back

#### Scenario: Full screen is forbidden
- **WHEN** the browser does not allow full screen
- **THEN** photo mode works in the window

### Requirement: Viewpoint
The system SHALL let the user fix the camera, save a viewpoint, return to it and delete it, both in the overview and at eye level.

#### Scenario: A fixed camera
- **WHEN** the camera is fixed and the user drags the mouse, turns the wheel or changes the time and weather
- **THEN** the view angle does not change

#### Scenario: Return
- **WHEN** the user has moved the camera and chooses a saved viewpoint
- **THEN** the camera returns to the same view angle and is fixed

### Requirement: Music
In photo mode the system SHALL play calm music without a noticeable loop and SHALL remember if the user has turned it off.

#### Scenario: Music turned off
- **WHEN** the user turns the music off and later enters photo mode again
- **THEN** the music does not play

### Requirement: Picture of the frame
The system SHALL save the frame of photo mode as a PNG file without the controls, with the chosen filter and at least 3840 pixels on the long side, if the video card allows it.

#### Scenario: A picture on paper
- **WHEN** the user chooses the “Paper” filter and presses “Save picture”
- **THEN** the file holds the same view as on the screen, with outlines and paper

### Requirement: Lights far away
In the photo mode windows, lamps and small objects SHALL be drawn up to the horizon, and the usual distance SHALL return with the end of the mode.

#### Scenario: The whole city at night
- **WHEN** the user opens the photo mode at night with the whole city in view
- **THEN** windows are lit all over the city

### Requirement: Flight of the camera
In the photo mode the system SHALL let the camera fly by itself: around the city, along a street and a river, over the roofs, around large buildings and up from a square, one view after another until it is stopped. The camera SHALL NOT pass through buildings. With reduced motion it SHALL stand still at every view.

#### Scenario: Start of the flight
- **WHEN** the user presses “Flight”
- **THEN** the camera moves slowly, and after some seconds the next view follows

#### Scenario: Taking over
- **WHEN** the user drags the view during the flight
- **THEN** the flight ends at this place and the camera obeys the user
