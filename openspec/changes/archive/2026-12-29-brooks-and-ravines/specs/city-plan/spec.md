## ADDED Requirements

### Requirement: Ravines
The system SHALL accept in the brief ravines, each a line with a width, a depth and an optional stream at the bottom. Houses, lots and walls' towers SHALL keep out of their sides. A main road SHALL cross a ravine on a straight bridge. A ravine with a stream SHALL reach down to the level of the water.

#### Scenario: Ravine through the town
- **WHEN** a ravine 12 m deep lies between the market and a gate
- **THEN** no house stands in it, and the main road goes over it on a bridge

### Requirement: Oxbow lakes and backwaters
The system SHALL accept in the brief oxbow lakes, crescents of still water that roads and houses go around, and backwaters, bays that open into the nearest river and have no current. A backwater with no river in reach SHALL be reported with the reason.

#### Scenario: Backwater far from a river
- **WHEN** a backwater is asked for 500 m from the only river
- **THEN** the plan is built without it and says that the river is too far away

### Requirement: Banks and small rivers
The system SHALL let a river have steep banks of a given height, and SHALL offer ready sites with a winding river that has left oxbow lakes and backwaters behind, and with ravines above a stream.

#### Scenario: Winding river
- **WHEN** the site “Winding river with oxbow lakes” is chosen
- **THEN** the river bends beside the city, and still water lies in its former bends
