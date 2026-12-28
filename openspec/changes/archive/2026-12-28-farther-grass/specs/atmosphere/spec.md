## ADDED Requirements

### Requirement: Grass into the distance
Where leafy plants are shown, grass SHALL reach at least 150 metres from the place the user looks at, dense near it and thinner further away, without a visible edge between the parts. Ferns SHALL grow below trees, and flowers and tall grasses in open meadows. Crops MUST stay free of flowers and ferns, and nothing SHALL grow on roads or squares. Laying new grass MUST NOT make a walk jerk.

#### Scenario: A look across a meadow
- **WHEN** the user stands in a meadow outside the walls with high graphics
- **THEN** grass and patches of flowers go on towards the walls, and no line shows where the dense grass ends

#### Scenario: In a wood
- **WHEN** the user walks below trees
- **THEN** ferns stand there in place of meadow flowers
