## ADDED Requirements
### Requirement: Editing suburbs and villages
On the plan page one SHALL be able to draw a suburb by points and to place a village by a click. A suburb SHALL be moved as a whole or by its points, named and removed; a village SHALL be moved, named, given a number of houses and removed. The first drawn suburb SHALL write down the suburbs the city already has as outlines, so that they stay. A suburb that came by itself SHALL offer to give all suburbs outlines.

#### Scenario: The first own suburb
- **WHEN** a suburb is drawn in a city whose suburbs came by themselves
- **THEN** the new suburb appears and the earlier ones remain in their places

#### Scenario: More houses in a village
- **WHEN** the number of houses of a village is raised
- **THEN** the village grows along its road, and the city does not change
