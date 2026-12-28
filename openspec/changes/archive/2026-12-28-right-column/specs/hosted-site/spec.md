## MODIFIED Requirements

### Requirement: What is missing is explained
Where the app at home has the field for Claude, the same button in the corner SHALL tell that Claude works in the app at home and lead to the instruction. It MUST NOT show controls that need a server.

#### Scenario: Watabou's generator
- **WHEN** a visitor opens the section about watabou's generator
- **THEN** there are no forms for a number or a link, but the way through a JSON file and the examples are there

#### Scenario: An address from another computer
- **WHEN** an address with the number of a town saved at home is opened on the site
- **THEN** the page says that this city is not in this browser
