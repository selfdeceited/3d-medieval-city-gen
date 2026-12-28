## ADDED Requirements
### Requirement: Light plants in the distance
The system SHALL draw plants far from the camera with models of few points and the same outline, and MUST keep the full models near the camera, in exported files and in the close view for a virtual table.

#### Scenario: Town with orchards
- **WHEN** the user looks at a whole town with thousands of fruit trees
- **THEN** the trees keep their shape and colour, and a frame takes no longer than in the same town without orchards by more than a tenth

#### Scenario: Export
- **WHEN** the user downloads the 3D model
- **THEN** every plant in the file has its full model
