## MODIFIED Requirements

### Requirement: Pages without a server
The build for a web host SHALL consist of plain files with which the generator, plan editing, the 3D city, photos, battle maps, export and files work. It MUST NOT send requests to a server of the app or to other sites. The only exception is the counter of visits, which the host itself serves.

#### Scenario: A visitor makes a city
- **WHEN** a visitor opens the plan page on a web host, changes a variant and opens it in 3D
- **THEN** all of it works, and only files of the site itself and the counter of its host were requested

## ADDED Requirements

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
