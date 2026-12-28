# plan-references Specification

## Purpose

Checks that the rules of the generator give cities that resemble real ones, and are not merely plausible to the eye.

## Requirements

### Requirement: Model cities
The system SHALL contain briefs modelled on at least eight historical cities from different cultures and geographical conditions, taken no later than the 16th century, and they SHALL hold only information about the site and growth, without outlines or coordinates of the real city.

#### Scenario: Different conditions
- **WHEN** the list of models is open
- **THEN** it has a river city, a sea city, a hilly city and an oasis or mountain city from at least four cultures

#### Scenario: Time
- **WHEN** any model is open
- **THEN** it states what time it belongs to, and this is no later than about the year 1600

### Requirement: Comparison
The system SHALL compare plans built from a model with the real city by the same dimensionless numbers and SHALL show differences on a par with similarities.

#### Scenario: Spread of variants
- **WHEN** several variants are built from a model
- **THEN** for each number the value of the city, the spread of the variants and whether the city falls within it are visible

#### Scenario: Source
- **WHEN** a number is taken from history or a map
- **THEN** its source and reliability are stated

### Requirement: Blind check
The system SHALL contain cities whose briefs were written before the first comparison and for which the rules were not tuned; the result of the first comparison SHALL be recorded without changes and SHALL be kept, even if the city is later replaced.

#### Scenario: New cities
- **WHEN** the comparison is open
- **THEN** each blind check shows its first result

#### Scenario: City replaced
- **WHEN** a city is removed from the models
- **THEN** its first result remains in the record of the earlier check
