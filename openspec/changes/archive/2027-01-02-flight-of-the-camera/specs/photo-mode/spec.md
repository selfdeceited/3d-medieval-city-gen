## ADDED Requirements

### Requirement: Flight of the camera
In the photo mode the system SHALL let the camera fly by itself: around the city, along a street and a river, over the roofs, around large buildings and up from a square, one view after another until it is stopped. The camera SHALL NOT pass through buildings. With reduced motion it SHALL stand still at every view.

#### Scenario: Start of the flight
- **WHEN** the user presses “Flight”
- **THEN** the camera moves slowly, and after some seconds the next view follows

#### Scenario: Taking over
- **WHEN** the user drags the view during the flight
- **THEN** the flight ends at this place and the camera obeys the user
