## ADDED Requirements
### Requirement: Leafy plants
On the high graphics level, or when the user turns them on, trees and bushes near the camera SHALL have twigs, leaves and bark, and grass SHALL grow where the ground is green. Exported files, the view for a virtual table and drawn picture styles MUST keep the simple trees.

#### Scenario: Walking by an orchard
- **WHEN** the user walks through an orchard with high graphics
- **THEN** the trees have leaves and fruits among them, and grass stands between the rows but not on the road

#### Scenario: Normal graphics
- **WHEN** the user chooses normal graphics
- **THEN** all trees are simple models and there is no grass

#### Scenario: Winter
- **WHEN** it snows
- **THEN** snow lies on the leaves and the grass is gone under it

## MODIFIED Requirements
### Requirement: Graphics quality
The system SHALL let the user choose simple, normal or high graphics and separate effects, and SHALL remember the choice on this computer, not in the project.

#### Scenario: High graphics
- **WHEN** the user chooses high graphics
- **THEN** leafy plants, shading in corners, glow and reflections in water appear, and the choice is kept after the page is loaded again

#### Scenario: Reduced motion
- **WHEN** reduced motion is turned on in the operating system
- **THEN** motion and flashes are off by default
