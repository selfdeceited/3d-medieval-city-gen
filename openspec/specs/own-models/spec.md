# own-models Specification

## Purpose

Own buildings and things: Claude assembles them from a description out of simple parts; they are kept in a common library, placed in a city and saved together with it.

## Requirements

### Requirement: Description of a model
The system SHALL accept a model as data: a name, a kind (thing or building) and a list of parts, and SHALL NOT execute sent code.

#### Scenario: A bad part
- **WHEN** a part has no size or its size is outside the limits
- **THEN** the model is not saved, and the answer names the number of the part and the reason

#### Scenario: A part hangs in the air
- **WHEN** a part touches neither the ground nor other parts
- **THEN** the model is saved, and the answer names this part

### Requirement: Picture of a model
The system SHALL return a picture of a model from two sides next to a human figure, even without an open page.

#### Scenario: A new model
- **WHEN** Claude makes a model
- **THEN** the answer has the number, the dimensions and the picture, and in the chat the user sees the same picture

### Requirement: Library
The system SHALL keep models between cities and runs, change separate parts and bring back the previous version.

#### Scenario: Another city
- **WHEN** another city is open
- **THEN** a model from the library can be placed in it too

#### Scenario: Editing a model
- **WHEN** a part of a model is changed while the model stands in the open city
- **THEN** the city shows the new version

### Requirement: A model in a city
The system SHALL place an own model as a thing, as a building on free ground, instead of a house on its plot, and instead of an ordinary thing throughout the city.

#### Scenario: A building by a street
- **WHEN** a building is placed at a point where a street goes or a house stands
- **THEN** it is set on the nearest free place or the answer names what is in the way

#### Scenario: Instead of a house
- **WHEN** a house is given an own model
- **THEN** it stands on the plot of the house facing the street, and a reset brings the former house back

#### Scenario: Instead of all lamps
- **WHEN** an ordinary thing is replaced with an own model
- **THEN** the model stands everywhere that thing stood

### Requirement: City file
The system SHALL save the used models in the file of the city.

#### Scenario: Another computer
- **WHEN** the file is opened where the library is empty
- **THEN** the city looks the same

### Requirement: Own models on the page
The system SHALL show own models in the lists of things and in the card of a house and let the user place them without Claude.

#### Scenario: Placing by hand
- **WHEN** the user chooses an own model and clicks a place
- **THEN** it is set there
