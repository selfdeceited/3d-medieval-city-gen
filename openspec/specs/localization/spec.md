# localization Specification

## Purpose

The languages of the pages: which there are, how one is chosen, and what is translated, names of streets and towns included.

## Requirements

### Requirement: Nine languages
The pages SHALL be available in English, Russian, German, French, Spanish, Brazilian Portuguese, Polish, Simplified Chinese and Japanese. English MUST be the default. Every text that a user sees SHALL be in the chosen language, including those from workers and from the server.

#### Scenario: A language is opened
- **WHEN** a page is opened in any of the nine languages
- **THEN** its texts and title are in this language, numbers are written as this language writes them, and no text sticks out of its button

#### Scenario: A message of the server
- **WHEN** the server refuses something while the page is in Japanese
- **THEN** the page shows the reason in Japanese, with the names and numbers in it

### Requirement: Choice of the language
A page SHALL take the language named in its address, otherwise the one chosen before, otherwise the first language of the browser that is available, otherwise English. Both pages SHALL offer a list of the languages, each called by its own name, with the flag of the chosen one, and the choice MUST be kept for the next visit.

#### Scenario: A browser with several languages
- **WHEN** a browser that asks for Dutch and then for European Portuguese opens the page for the first time
- **THEN** the page is in Portuguese

#### Scenario: Another language is chosen
- **WHEN** a user chooses French on the plan page and then opens the 3D page
- **THEN** both pages are in French

### Requirement: Made-up names
Names that the app makes up for streets, districts and towns SHALL follow the grammar of the language: gender, word order and joining of words. Names given by a user or by the file of a city MUST NOT be translated.

#### Scenario: The same street in several languages
- **WHEN** a city with a street of tanners is opened in English, German, French and Polish
- **THEN** the street is called Tanner Street, Gerberstraße, Rue des Tanneurs and Ulica Garbarska

### Requirement: Complete dictionaries
Every dictionary MUST have every text of the code with the same placeholders and with all plural forms of its language.

#### Scenario: A text is forgotten
- **WHEN** a new text appears in the code without a translation
- **THEN** the unit tests fail and name the text and the language

### Requirement: Settings of the program under the gear
On both pages the gear in the bar SHALL show the flag of the chosen language and open a sheet with the list of languages, the help on mouse and keys, and the links of the project. On the 3D page the graphics SHALL be there too. Esc or a click elsewhere SHALL close the sheet and MUST NOT close the card of a chosen house.

#### Scenario: Another language
- **WHEN** a person who does not read the page opens the sheet behind the flag
- **THEN** the languages are listed there by their own names
