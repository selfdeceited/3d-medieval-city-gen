## ADDED Requirements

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
