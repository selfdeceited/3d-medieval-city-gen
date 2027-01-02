## ADDED Requirements
### Requirement: Share of ruins
The user SHALL set the share of houses in ruins and their state for the city and for a district, and the state of a single building. Ruins SHALL lie together; a larger share SHALL keep the ruins already there; churches and castles SHALL fall last. The choice for a building SHALL win over its district, and that over the city. A new style SHALL keep the ruins.

#### Scenario: One burnt district
- **WHEN** the city has no ruins and a district is set to all ruins, burnt down
- **THEN** only the houses of that district are burnt ruins

#### Scenario: A house that survived
- **WHEN** all houses are in ruins and one building is set to whole
- **THEN** that building stands whole
