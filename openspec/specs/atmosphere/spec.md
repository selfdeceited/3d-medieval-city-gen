# atmosphere Specification

## Purpose

Weather, wind, living water with a current and a tide, the passing of time and the choice of graphics quality.

## Requirements

### Requirement: Weather
The system SHALL let the user choose the weather (clear, cloudy, rain, thunderstorm, fog, snow) and its strength without rebuilding the city.

#### Scenario: Rain
- **WHEN** rain is chosen
- **THEN** the sky is covered with clouds, the sun is weaker, drops fall, and roofs and pavement get darker and shine

#### Scenario: Snow
- **WHEN** snow is chosen
- **THEN** flakes fall, and roofs, ground and trees turn white from above

#### Scenario: Fog in the overview
- **WHEN** fog is chosen and the whole city is in view
- **THEN** the city can still be made out

### Requirement: Wind
The system SHALL sway trees, flags, laundry and boats and drive clouds and smoke according to the set strength and direction of the wind.

#### Scenario: Calm
- **WHEN** the strength of the wind is zero
- **THEN** the trees stand still and the flags hang

### Requirement: Water
The system SHALL show the current of rivers, waves and foam at the shore and SHALL let the user change the speed of the current, the water level and the range of the tide.

#### Scenario: Current to the sea
- **WHEN** a river flows into the sea
- **THEN** it flows towards the sea

#### Scenario: Tide
- **WHEN** a city with a sea has a tide range set and the time of day changes
- **THEN** the water rises and falls, the boats rise with it, and the land is not flooded

#### Scenario: A city without a sea
- **WHEN** a city has only a river
- **THEN** there is no tide setting

### Requirement: Graphics quality
The system SHALL let the user choose simple, normal or high graphics and separate effects, and SHALL remember the choice on this computer, not in the project.

#### Scenario: High graphics
- **WHEN** the user chooses high graphics
- **THEN** leafy plants, shading in corners, glow and reflections in water appear, and the choice is kept after the page is loaded again

#### Scenario: Reduced motion
- **WHEN** reduced motion is turned on in the operating system
- **THEN** motion and flashes are off by default

### Requirement: Passing of time
The system SHALL move the time of day by itself if the user wishes.

#### Scenario: Time runs
- **WHEN** the user starts the time
- **THEN** the sun, the shadows and the tide change by themselves until the time is stopped

### Requirement: Mill wheels
The wheels of water mills SHALL turn with the current of the river. When motion is off in the graphics settings, they MUST stand still.

#### Scenario: Fast current
- **WHEN** the user makes the current stronger
- **THEN** the wheels turn faster

### Requirement: Drawn filters
The system SHALL have the filters “Paper” and “Old engraving”, which outline the edges of objects in ink regardless of the light, and SHALL let the user set the strength of the outline and the old edges of the sheet.

#### Scenario: Strength of the outline
- **WHEN** the user increases “Outline”
- **THEN** the lines along the edges of houses, roofs, walls and shores get darker

#### Scenario: A clean sheet
- **WHEN** the user turns off “Old edges”
- **THEN** the drawing reaches the edge of the picture

### Requirement: Leafy plants
On the high graphics level, or when the user turns them on, trees and bushes near the camera SHALL have twigs, leaves and bark, and grass SHALL grow where the ground is green. Exported files, the view for a virtual table and drawn picture styles MUST keep the simple trees.

#### Scenario: Walking by an orchard
- **WHEN** the user walks through an orchard with high graphics
- **THEN** the trees have leaves and fruits among them, and grass stands between the rows but not on the road

#### Scenario: Normal graphics
- **WHEN** the user chooses normal graphics
- **THEN** all trees are simple models and there is no grass

#### Scenario: Winter
- **WHEN** it snows
- **THEN** snow lies on the leaves and the grass is gone under it

### Requirement: Grass into the distance
Where leafy plants are shown, grass SHALL reach at least 150 metres from the place the user looks at, dense near it and thinner further away, without a visible edge between the parts. Ferns SHALL grow below trees, and flowers and tall grasses in open meadows. Crops MUST stay free of flowers and ferns, and nothing SHALL grow on roads or squares. Laying new grass MUST NOT make a walk jerk.

#### Scenario: A look across a meadow
- **WHEN** the user stands in a meadow outside the walls with high graphics
- **THEN** grass and patches of flowers go on towards the walls, and no line shows where the dense grass ends

#### Scenario: In a wood
- **WHEN** the user walks below trees
- **THEN** ferns stand there in place of meadow flowers

### Requirement: Foam at piers
Where a river runs, water SHALL foam at the piers of bridges, at the piers of water gates and at mills, with a trail down the stream that moves with the current. The foam SHALL follow the level of the water and the speed of the rivers, and SHALL not be a part of exported models.

#### Scenario: A stone bridge
- **WHEN** a bridge with several arches stands in a wide river
- **THEN** each of its piers has a trail of foam on the side where the water goes

#### Scenario: Still water
- **WHEN** the speed of the rivers is set to zero
- **THEN** there is no such foam

### Requirement: Light of the lighthouse
At night every lighthouse SHALL send out light of the kind the user picks: two beams that turn around the lamp and leave a bright trail on the water, a flickering fire, or a steady light. The beams SHALL stand still when motion is off, and SHALL be absent by day, in flat pictures and in exported models.

#### Scenario: Night at the harbour
- **WHEN** the hour is midnight and a breakwater ends in a lighthouse
- **THEN** two opposite beams turn around its lamp, and the lamp flashes when a beam passes the viewer

### Requirement: Light in the windows
At night lit windows SHALL differ in brightness and SHALL flicker a little, each in its own time. Open shop fronts SHALL glow weaker than windows. With movement switched off the light SHALL stand still.

#### Scenario: A street at night
- **WHEN** the user looks at houses at night with movement on
- **THEN** the light of the windows trembles slightly and not all at once

#### Scenario: A row of shops
- **WHEN** the user looks at a shop front at night
- **THEN** the goods on the counter and the bars of the front can be told apart

### Requirement: Bare plants in the snow
In snowy weather the system SHALL show broad-leaved trees, bushes, orchards and vineyards without leaves, with branches in the outline of their crowns, and SHALL leave evergreen plants as they are. With other weather the leaves SHALL return. Neither SHALL rebuild the city.

#### Scenario: Snow falls
- **WHEN** the user chooses snow as the weather
- **THEN** oaks, apple trees and vines stand bare and spruces stay green

#### Scenario: The snow is gone
- **WHEN** the user returns to clear weather
- **THEN** every tree stands at its old place with leaves
