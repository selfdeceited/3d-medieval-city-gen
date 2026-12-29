## ADDED Requirements

### Requirement: Compact town in a draft
An open draft of fewer than 8,000 inhabitants without a drawn border SHALL offer the “Compact small town” box. Its land and market SHALL stay, and the castle and the centres SHALL move nearer to the market or away from it. A castle on a hill, harbours and what was drawn by hand SHALL keep their places. When something has no place, the draft SHALL stay as it was, with an explanation.

#### Scenario: A loose town becomes compact
- **WHEN** the user turns the box on in a draft of 1,500 inhabitants
- **THEN** the town takes less than 65% of its land, and its castle stands nearer to the market

#### Scenario: Undo
- **WHEN** the user undoes this
- **THEN** the draft is the same as before
