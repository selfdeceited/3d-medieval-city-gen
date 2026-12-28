# town-sources Specification

## Purpose

A city from several sources at once: pictures, maps, texts and links, with conclusions, georeferencing of maps and the look of each version.

## Requirements

### Requirement: Several sources
The system SHALL accept several pictures, texts and links into one conversation and keep them as one collection of sources.

#### Scenario: Different sources at once
- **WHEN** the user attaches two pictures, a text and a link and writes a request
- **THEN** Claude gets all four under numbers

#### Scenario: An unusable source
- **WHEN** a file or a link cannot be read
- **THEN** the page names the reason, and the other sources stay

### Requirement: Safe links
The system SHALL read links only from public addresses and SHALL NOT contact the internal network, including after a redirect.

#### Scenario: An internal address
- **WHEN** a link or a redirect leads to an internal address
- **THEN** it is not read, and the answer explains why

### Requirement: Conclusions from sources
The system SHALL keep conclusions with the numbers of sources and distinguish what is taken from a source, a guess and a contradiction.

#### Scenario: The sources disagree
- **WHEN** the sources differ
- **THEN** the conclusion is named a contradiction and is visible on the plan page

### Requirement: A map as a source
The system SHALL georeference a picture to the metres of the city and show the plan over it.

#### Scenario: Comparison
- **WHEN** a map is georeferenced and the city is built
- **THEN** the answer shows the map and the plan over it

### Requirement: A version remembers the look
The system SHALL keep the style together with the version of the city and apply it when the version is opened in 3D.

#### Scenario: Open a version
- **WHEN** a version with a style is opened by a link
- **THEN** the city looks in this style at once

### Requirement: The shore from a map
The system SHALL accept outlines of the sea and build the city on this shore.

#### Scenario: An own shore
- **WHEN** an outline of the sea is set in the conditions
- **THEN** the sea lies along this outline, and edits of the city do not change it
