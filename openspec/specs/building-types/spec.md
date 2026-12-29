# building-types Specification

## Purpose

Describes the businesses and public buildings of a city: what kinds there are, where they stand and how they differ from dwelling houses.

## Requirements

### Requirement: Building types
Besides dwelling houses, the system SHALL build workshops (smithy, carpentry, pottery, weaver and dyer, tannery, brewery, mill), shops (bakery, butcher, grocer, tailor, apothecary) and public buildings (tavern, hospital, school, town hall, warehouse, bathhouse, stables, guardhouse).

#### Scenario: Variety by default
- **WHEN** a city of 480 buildings is built with the default settings
- **THEN** it has a hospital, a school, a town hall, a tavern and at least twelve different types of workshops, shops and public buildings

### Requirement: Recognizability
The system SHALL give each type its own model details by which it can be told apart from a dwelling house and from other types.

#### Scenario: Change of use
- **WHEN** one and the same house is given different types
- **THEN** each type gives its own model, and it stands on the same footprint

### Requirement: Plausible placement
The system SHALL choose places with regard to location, area and access to a street: the town hall at the main square, guardhouses and stables at the gates, mills on the outskirts, shops more often in the centre.

#### Scenario: Shops and the centre
- **WHEN** a city is built with the default settings
- **THEN** the share of shops among the houses of the central half is greater than among those of the outer half

### Requirement: Control of the shares
The system SHALL allow changing the shares of workshops, shops and public buildings, down to zero, without reshuffling the other houses.

#### Scenario: A city without shops
- **WHEN** the user sets the share of shops to zero
- **THEN** the shops become dwelling houses, and the other buildings do not change

### Requirement: Finding a building
The system SHALL show how many buildings of each type the city has and move the camera to the chosen one.

#### Scenario: Find the hospital
- **WHEN** the user chooses the hospital in the list
- **THEN** the camera moves to the hospital, and it is highlighted

### Requirement: Buildings and the character of a district
The system SHALL take the character of a district into account: more workshops in craft districts, shops in merchant ones, warehouses in port ones. In a craft district a few crafts SHALL prevail.

#### Scenario: A craft district and a rich district
- **WHEN** a city of the app's own generator is opened with the default settings
- **THEN** the share of workshops in craft districts is several times greater than in rich ones

### Requirement: Looks of the cathedral and the castle
The system SHALL build at least four looks of a cathedral and four looks of a castle in each style. The city SHALL choose the look by its number and style, and the user SHALL be able to set it for the city or for one building.

#### Scenario: Different cities
- **WHEN** cities with different seeds are opened
- **THEN** their cathedrals and castles can be of different looks

#### Scenario: Choosing a look
- **WHEN** a look of the cathedral is chosen in the buildings section
- **THEN** the cathedral is rebuilt in this look

#### Scenario: A narrow plot
- **WHEN** a plot is too narrow for the chosen look
- **THEN** the nearest suitable look is built

### Requirement: Shop fronts of a style
The city SHALL have one of five kinds of shop fronts: striped awnings, plain cloth over arched openings, sails on poles, wooden hoods, or short curtains under a tiled hood. The signs SHALL follow the kind. Every ready style SHALL choose a kind that suits it, and the user SHALL be able to change it.

#### Scenario: A desert city
- **WHEN** the user chooses the desert city
- **THEN** shops have pointed openings under sails on poles, and signs are painted on the walls

### Requirement: Trades built of local materials
Where next to nothing is built of wood, trades and poor districts SHALL NOT use boards or straw. Where nearly all roofs are flat, trades SHALL have flat roofs too.

#### Scenario: Warehouse on the white islands
- **WHEN** a warehouse stands in the style of the white islands
- **THEN** it is plastered and has a flat roof
