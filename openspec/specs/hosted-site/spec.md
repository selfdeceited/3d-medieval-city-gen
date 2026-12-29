# hosted-site Specification

## Purpose

What the pages do on a web host, where no server of the app is behind them, and how they tell what is missing there.

## Requirements

### Requirement: Pages without a server
The build for a web host SHALL consist of plain files with which the generator, plan editing, the 3D city, photos, battle maps, export and files work. It MUST NOT send requests to a server of the app or to other sites. The only exception is the counter of visits, which the host itself serves.

#### Scenario: A visitor makes a city
- **WHEN** a visitor opens the plan page on a web host, changes a variant and opens it in 3D
- **THEN** all of it works, and only files of the site itself and the counter of its host were requested

### Requirement: What is missing is explained
Where the app at home has the field for Claude, the same button in the corner SHALL tell that Claude works in the app at home and lead to the instruction. It MUST NOT show controls that need a server.

#### Scenario: Watabou's generator
- **WHEN** a visitor opens the section about watabou's generator
- **THEN** there are no forms for a number or a link, but the way through a JSON file and the examples are there

#### Scenario: An address from another computer
- **WHEN** an address with the number of a town saved at home is opened on the site
- **THEN** the page says that this city is not in this browser

### Requirement: Kept in the browser
Drafts and own models SHALL be kept in the browser of the visitor, and the page SHALL say so.

#### Scenario: A second visit
- **WHEN** a visitor names a variant and comes back later in the same browser
- **THEN** the draft is on the sheet of drafts

### Requirement: Visits are counted without plans
The pages on the web host SHALL count visits. What is counted MUST NOT contain the part of the address with the plan, the city or names. The app at home MUST NOT count anything.

#### Scenario: A named plan
- **WHEN** a visitor names a variant and its plan stands in the address
- **THEN** the counter gets only the address of the page without the plan and the name

#### Scenario: At home
- **WHEN** the app is built for home
- **THEN** the counter is not in the build

### Requirement: A shared link has a picture
Both pages SHALL name a title, a description and a picture for services that show a preview of a link.

#### Scenario: A link in a messenger
- **WHEN** somebody sends the address of the site
- **THEN** the preview shows the title, the description and a picture of a city

### Requirement: Sources are linked
The system SHALL link the watabou generator and Canvas of Kings where their maps are opened, and state there and in the licences that it is not connected with them.

#### Scenario: Opening the import window
- **WHEN** the user opens the window of a new city
- **THEN** both links and the statement are visible
