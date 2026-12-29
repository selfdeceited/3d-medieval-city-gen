## ADDED Requirements

### Requirement: Forms of hills
The system SHALL let every hill of the brief have a rounded, flat, sharp or crater top, steeper or gentler sides, crags and spurs, a stretch and a direction. A hill without these fields SHALL stay exactly as it was before they existed. Nobody SHALL build on sides that are too steep.

#### Scenario: Flat hill
- **WHEN** a hill of 60 m has a flat top
- **THEN** the land within a third of its radius is almost level and keeps the full height

### Requirement: Ridges
The system SHALL accept in the brief chains of hills or mountains, each a line of the crest with a width, a height, a form and a name, and SHALL offer a ready site under a mountain ridge. An empty list SHALL leave the site without its usual ridge.

#### Scenario: Ridge behind the city
- **WHEN** the site “Under a mountain ridge” is chosen
- **THEN** a chain of peaks runs along one side of the city, and houses keep to its foot
