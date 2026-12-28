## MODIFIED Requirements

### Requirement: Choice of the language
A page SHALL take the language named in its address, otherwise the one chosen before, otherwise the first language of the browser that is available, otherwise English. Both pages SHALL offer a list of the languages, each called by its own name, with the flag of the chosen one, and the choice MUST be kept for the next visit.

#### Scenario: A browser with several languages
- **WHEN** a browser that asks for Dutch and then for European Portuguese opens the page for the first time
- **THEN** the page is in Portuguese

#### Scenario: Another language is chosen
- **WHEN** a user chooses French on the plan page and then opens the 3D page
- **THEN** both pages are in French
