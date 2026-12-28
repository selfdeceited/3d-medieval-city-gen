## ADDED Requirements
### Requirement: Style of temples
The system SHALL let the user choose the style of all temples of a city, one of them being a white-stone cathedral among tent-roofed churches. The card of a church or a cathedral SHALL let the user give this building a style of its own, and the project SHALL keep it.

#### Scenario: Only the cathedral is of stone
- **WHEN** the user chooses the white-stone cathedral with tent-roofed churches in a wooden city
- **THEN** the cathedral is of white stone, and the parish churches stay of logs

#### Scenario: One church
- **WHEN** the user chooses white stone in the card of one church
- **THEN** only this church changes
