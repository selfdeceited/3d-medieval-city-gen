## ADDED Requirements

### Requirement: Roofs keep to their street
The city options SHALL set whether houses turn their gables or their eaves to the street, or stand as their outline asks. Most houses SHALL follow; a house whose outline is too long for it SHALL keep its ridge along its length. A file saved without this option SHALL keep its roofs.

#### Scenario: Gables to the street
- **WHEN** the user picks gables to the street
- **THEN** most pitched roofs show a gable over the front door

#### Scenario: An old file
- **WHEN** a project without the option is opened
- **THEN** its roofs lie as before

### Requirement: Houses follow the customs of their land
The city options SHALL set the shares of houses with a yard inside, vaults, stairs outside, a cellar floor under the living rooms, side galleries and a family tower, and the share of ground floor windows. A custom SHALL be left out where the house or the street has no room for it. Ready styles SHALL use the customs of their land.

#### Scenario: Desert
- **WHEN** the desert style is applied
- **THEN** many large houses are built around an open yard and few windows look at the street from the ground floor

#### Scenario: Wooden city
- **WHEN** the wooden style is applied
- **THEN** many houses stand on a cellar floor with a roofed flight of steps

#### Scenario: Stairs and things
- **WHEN** a house has stairs outside
- **THEN** no barrels, crates or other things stand on them
