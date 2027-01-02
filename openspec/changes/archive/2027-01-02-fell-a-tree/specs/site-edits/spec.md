## ADDED Requirements

### Requirement: Single trees can be removed
The system SHALL let the user select a single tree or bush with a click and remove it without rebuilding the city. A removed tree SHALL stay away under other settings, in the saved file, in walks and in exports, until the user brings it back from its empty place or resets the edits.

#### Scenario: A tree hides a house
- **WHEN** the user clicks a tree and removes it
- **THEN** it disappears at once and nothing else changes

#### Scenario: The tree is wanted again
- **WHEN** the user clicks the place where it stood
- **THEN** the card offers to bring it back
