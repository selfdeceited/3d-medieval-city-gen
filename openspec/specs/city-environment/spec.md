# city-environment Specification

## Purpose

Describes everything that surrounds the buildings: fortifications, ground, water, roads, bridges, fields and vegetation, so that the city looks like a whole place.

## Requirements

### Requirement: Fortifications
The system SHALL build walls with battlements and passable gates on roads. Towers SHALL stand at the gates, on shores, at the ends and sharp corners of a wall, and between them at intervals; on a smooth bend the wall SHALL turn without a tower and without a break in the wall walk.

#### Scenario: A gate
- **WHEN** a gate is defined in a wall
- **THEN** a gatehouse stands at this place with a through passage as wide as the road

#### Scenario: A smooth bend
- **WHEN** the line of a wall turns in several short segments
- **THEN** the towers on it do not touch each other, and the battlements do not run into the towers

#### Scenario: A cramped castle yard
- **WHEN** there is little room between a castle and its wall
- **THEN** the towers of the wall are thinner than usual and stand outside the castle

### Requirement: Water and shore
The system SHALL show the sea and rivers below ground level, with a visible shore.

#### Scenario: A coastal city
- **WHEN** an export has a water layer and a river
- **THEN** the water lies below the land, and the river bed runs into the sea without a break

### Requirement: Roads, bridges and piers
The system SHALL show roads and squares, bridges over river beds and piers over water.

#### Scenario: An unbroken road
- **WHEN** a road crosses a river
- **THEN** it continues over a bridge, and the deck of the bridge is above the water level

### Requirement: Fields and vegetation
The system SHALL show fields with furrows, parks with trees and single trees around the city, and SHALL not put trees on buildings, roads, walls or water.

#### Scenario: Trees without intersections
- **WHEN** vegetation is on at any density
- **THEN** no tree stands inside the outline of a building, on a road, on a wall or in water

#### Scenario: An export without trees
- **WHEN** the tree layer of an export is empty
- **THEN** the system places trees itself in parks and outside the city

### Requirement: Adjustable terrain
The system SHALL let the user choose the form of the terrain (plain, hill, plateau, slope, mountain foot, valley), its height and side, the strength of hills, the height and steepness of the castle hill; buildings, walls, roads, bridges, objects and trees SHALL stand on the surface of the ground.

#### Scenario: A flat map
- **WHEN** a plain is chosen, and the strength of hills and the height of the castle hill are zero
- **THEN** all the land lies at one level

#### Scenario: Hills
- **WHEN** the strength of hills is above zero
- **THEN** the ground around the city is wavy, and no building hangs in the air or is sunk up to its roof

#### Scenario: A city at the foot of a mountain
- **WHEN** a mountain foot 180 m high is chosen
- **THEN** a mountain of about this height rises outside the city on one side, and the city itself stands on its gentle lower slope

#### Scenario: A castle on a hill
- **WHEN** a height of the castle hill is set
- **THEN** the citadel stands on a level top that many metres above its surroundings, with any form of terrain

#### Scenario: A city on a slope
- **WHEN** buildings stand on a steep slope
- **THEN** none hangs in the air or is sunk up to its roof, and the doors can be approached

#### Scenario: Water
- **WHEN** there is a river or a sea in the city
- **THEN** the water stays at its level with any terrain

### Requirement: Street network
The system SHALL find the streets of a city as passable gaps between buildings and tell them apart from closed yards, parks and open ground.

#### Scenario: A street and a yard
- **WHEN** a city is built
- **THEN** a narrow passage between houses that is connected to a road is paved, and a yard with no passage to it is not

### Requirement: Road surfaces
The system SHALL show main roads, streets, the square and dirt tracks with different textured surfaces, distinguishable both from above and from eye level, and SHALL let the user change the surface, the colour, the width of main roads, the kerb and the wear.

#### Scenario: Changing the surface
- **WHEN** the user chooses brick for streets
- **THEN** the streets become brick without the houses being rebuilt, and the other roads do not change

#### Scenario: Water
- **WHEN** a road comes to a river
- **THEN** no paving lies on the bottom of the river

### Requirement: Character of trees
The system SHALL allow choosing the trees: ordinary, palms, cypresses, bare.

#### Scenario: Palms
- **WHEN** palms are chosen
- **THEN** most of the deciduous trees are replaced by palms at the same places

### Requirement: Tops of towers and masonry of walls
The system SHALL support a tented roof, a sharp spire, a dome and an open platform for city towers, and stone and brick for walls.

#### Scenario: Sharp spires
- **WHEN** the sharp spire is chosen
- **THEN** the towers of walls and gates get roofs noticeably higher than usual

### Requirement: Material of city walls
The system SHALL build city walls of stone, brick, logs or as a palisade.

#### Scenario: A palisade
- **WHEN** the user chooses a palisade
- **THEN** pointed logs with walkways on the inside stand between the towers, and the gates stay in their places

### Requirement: Trees of new styles
The system SHALL offer taiga with birches, pines, and blossoming cherries with bamboo, without changing the places of trees.

#### Scenario: Changing the trees
- **WHEN** the user chooses cherries and bamboo
- **THEN** the species change, and the number of trees and their places stay as before

### Requirement: Stairs on lanes
The system SHALL build steps on the stretches of the lanes of its own city that are steeper than a set incline, and SHALL NOT build them on cart roads and at crossings. It SHALL be possible to walk up the steps. The incline SHALL be adjustable, up to a city without stairs.

#### Scenario: A city on ridges
- **WHEN** your own city on steep slopes is open
- **THEN** steps are visible on the steep lanes, and during a walk one can go up and down them

#### Scenario: A level city
- **WHEN** a city on a plain is open
- **THEN** there are no stairs in it

#### Scenario: Without stairs
- **WHEN** the slider is set to its end position
- **THEN** all the stairs disappear

### Requirement: Foot of the castle hill
The system SHALL place the steep part of the castle hill on the free ground between the citadel and the nearest houses, and SHALL bring the rest of the height down gently together with the neighbouring districts. At a steepness of 100% the whole height SHALL stay on the free ground.

#### Scenario: The city rises with the castle
- **WHEN** the height of the castle hill is 40 m, and the steepness is medium
- **THEN** the nearest houses stand on the same hill, and the incline added under them is no more than 20%

#### Scenario: A rock
- **WHEN** the steepness is 100%
- **THEN** the ground under the houses stays at its former height

#### Scenario: An old file
- **WHEN** a city saved before this change is opened
- **THEN** the hill is built by the new rules

### Requirement: A wall over a river
The system SHALL show the passage of a wall across a river as arches with gratings under the same wall walk and battlements as the neighbouring wall, and between the towers of a wide river it SHALL show a chain with floating logs.

#### Scenario: Material
- **WHEN** log walls or a palisade are chosen
- **THEN** the passage for water is spanned by a beam, not by a stone arch

### Requirement: Incline of streets
The system SHALL lay the streets known to the map level across and, where possible, gentle along: it SHALL cut off bumps and fill holes no deeper than 4 m. At a crossing the streets SHALL have one height, and by water they SHALL stay at the height of the bank.

#### Scenario: A street along a slope
- **WHEN** a street runs across the slope of a mountain
- **THEN** both edges of the roadway lie at one height

#### Scenario: A stretch corrected by the user
- **WHEN** the user has raised the ground under a street
- **THEN** the street rises together with it

### Requirement: Slopes in the city
A slope in the city away from the streets SHALL look like the land around it, with grass, bare soil or sand, and SHALL NOT look paved. Only an almost upright bank SHALL have a stone facing. In the gaps beside a named street the paving SHALL end on a gentler slope than on the street itself.

#### Scenario: A yard above the street
- **WHEN** a yard lies several metres above the street and the bank between them is almost upright
- **THEN** a stone facing is visible between them

#### Scenario: A slope between houses
- **WHEN** houses stand on a steep hill and no street runs between them
- **THEN** the ground between them is grass or soil, without stones

### Requirement: Smooth joints of roads
Paving SHALL pass into a dirt track gradually, and there SHALL not be a seam between a street and a square.

#### Scenario: A way out of the city
- **WHEN** a road goes past the last houses
- **THEN** the stones thin out over several metres

#### Scenario: Two squares side by side
- **WHEN** there is a narrow paved gap between squares
- **THEN** it is paved like a square

### Requirement: A closed gatehouse
The structure at a gate SHALL be closed on all sides.

#### Scenario: A city gate
- **WHEN** the user looks at a gate from any side
- **THEN** no inner faces are visible through the wall and the roof

### Requirement: Ascent without sheer stairs
The ground around squares and level lots SHALL fall away gently, and a street between two close areas of different height SHALL rise evenly.

#### Scenario: A city on a steep hill
- **WHEN** the terrain is raised to the limit
- **THEN** stairs of the plan steeper than 70% do not occur if the length of the lane allows it

### Requirement: Terrain of a city from a plan
For a city built from a plan, the hills SHALL be set by the plan. In 3D their height and the mountains beyond the city SHALL be changed, and there SHALL be a link to the plan next to them. A form of terrain chosen in an old file SHALL be kept.

#### Scenario: Your own city
- **WHEN** a city of your own generator and the “Terrain” section are open
- **THEN** instead of the list of terrains, a link to the plan, the choice of mountains beyond the city and the height of the plan's hills are visible

#### Scenario: A watabou city
- **WHEN** a city without a plan is open
- **THEN** the terrain is chosen from a list, as before

### Requirement: Plants that suit the place
The system SHALL show many species of trees, bushes and flowers, and the species SHALL suit the place: willows by the water, poplars and oaks along the roads, fruit trees in the yards, stands of one kind in the woods. The choice of a species MUST NOT change where the wild trees stand.

#### Scenario: By the river
- **WHEN** a city with a river is open and the trees are the usual ones
- **THEN** willows grow on its banks more often than elsewhere

### Requirement: Orchards and vineyards
A part of the fields SHALL grow fruit trees or vines in even rows, and the user SHALL be able to set this part from none to all. A larger part SHALL keep the orchards that are there already. The fruit SHALL suit the chosen character of trees. An orchard MUST NOT change the plan of the city.

#### Scenario: More orchards
- **WHEN** the user raises the share of orchards
- **THEN** more fields near the town turn into orchards and vineyards, and the former ones stay

#### Scenario: Orchards of the south
- **WHEN** palms or cypresses are chosen
- **THEN** oranges and olives grow in the orchards

#### Scenario: No orchards
- **WHEN** the share is zero
- **THEN** all the fields are ploughed

### Requirement: Light plants in the distance
The system SHALL draw plants far from the camera with models of few points and the same outline, and MUST keep the full models near the camera, in exported files and in the close view for a virtual table.

#### Scenario: Town with orchards
- **WHEN** the user looks at a whole town with thousands of fruit trees
- **THEN** the trees keep their shape and colour, and a frame takes no longer than in the same town without orchards by more than a tenth

#### Scenario: Export
- **WHEN** the user downloads the 3D model
- **THEN** every plant in the file has its full model

### Requirement: Nature of drawn maps
Inside a drawn map trees SHALL stand only where they were drawn, unless a house, a wall or water takes the place, and no trees SHALL be added by chance. Drawn palisades SHALL be of wood even where the town walls are of stone.

#### Scenario: A yard without trees
- **WHEN** a drawn map has a yard without a tree
- **THEN** no tree stands in that yard in 3D

### Requirement: Jetties, towers and plants of a drawn map
A drawn jetty with corners SHALL be a chain of straight ones level with each other over the water. Towers that stand apart from walls SHALL be towers of a fortress, and none SHALL double a tower of a wall. Bushes and dead trees SHALL stand where they were drawn, fields SHALL stay fields, and cliffs SHALL be bare rock.

#### Scenario: A jetty with a bend
- **WHEN** a jetty leads from the shore and turns along it
- **THEN** both parts are level planks over the water

### Requirement: Shapes of drawn towers
A tower of a drawn map that stands on no house SHALL have the drawn shape and size: round, square, five-sided or folded, with a roof or an open platform. What is drawn on an open platform SHALL stand on it. A roofed tower drawn over a tower of a wall SHALL take its place.

#### Scenario: A pentagon with a dome
- **WHEN** a dome is drawn on a five-sided tower
- **THEN** a five-sided tower with battlements stands there with a small dome on its platform

### Requirement: Garlands over streets
Pieces of rope with flags drawn one after another SHALL be one garland that hangs from wall to wall under the eaves and moves in the wind. Where no wall is within 11 metres of an end, that end SHALL hang on a pole.

#### Scenario: Between two houses
- **WHEN** three pieces are drawn across a street between two houses
- **THEN** one garland hangs from the wall of one house to the wall of the other

#### Scenario: A removed house
- **WHEN** the user removes a house that holds a garland
- **THEN** the garland hangs on the next wall or on a pole

### Requirement: Softness of paved edges
The system SHALL let the user set how far the edges of roads and streets, and those of squares, melt into what lies beside them: from a clean cut to a transition several metres wide. The usual value SHALL keep the former look.

#### Scenario: A soft square
- **WHEN** the user raises the softness of square edges to the maximum
- **THEN** the stones thin out over a few metres, the kerb disappears, and nothing is rebuilt

### Requirement: Paving of a single square
The system SHALL let the user give one square its own surface, colour and softness of the edge, and choose whether roads run over it. Every field SHALL return to the general value on its own, and the project SHALL keep the changes.

#### Scenario: Planks on one square
- **WHEN** the user clicks a square and chooses planks
- **THEN** only this square becomes a deck of planks, without a rebuild

#### Scenario: Roads run over it
- **WHEN** the user turns on roads over a square
- **THEN** the roads are seen across it, with no bare soil between the two

#### Scenario: One square on another
- **WHEN** the user clicks where two squares lie on each other
- **THEN** the card of the upper one opens

### Requirement: Kinds of fences
The system SHALL draw fences as planks, pickets, wattle, rails, hedges, low stone walls or iron railings: as on the map, or one kind for the whole city, or none, with a height and roundness of corners for all.

#### Scenario: Hedges everywhere
- **WHEN** the user chooses hedges for the city
- **THEN** all fences become hedges except those that have a kind of their own

### Requirement: Battlements and thickness of walls
The system SHALL offer square, swallowtail, pointed and rounded battlements and a thickness for all walls of the city.

#### Scenario: Swallowtail battlements
- **WHEN** the user chooses swallowtail battlements
- **THEN** walls, gates and open towers carry them

### Requirement: Paving of a single road
The system SHALL let the user give one road or street its own surface, colour and softness of the edge along its whole length, together with the pavement beside it. Every field SHALL return to the general value on its own, and the project SHALL keep the changes. Streets laid by the user SHALL count as well.

#### Scenario: An earthen street
- **WHEN** the user clicks a street and chooses earth
- **THEN** only this street becomes earth, up to the houses, without a rebuild

#### Scenario: A road over a square
- **WHEN** the user clicks a road where it runs over a square
- **THEN** the card of the road opens

#### Scenario: A street is taken away
- **WHEN** the user removes a street that they laid
- **THEN** the other streets keep their surfaces

### Requirement: Towers have an outline
Towers of the wall and of the gates SHALL be round, square or narrowing upwards, by an option that ready styles set. A square tower SHALL stand along the wall it belongs to. A file saved without the option SHALL keep round towers.

#### Scenario: Square towers
- **WHEN** the user picks square towers
- **THEN** every tower of the wall and of the gates has four sides along the wall

### Requirement: Kinds of bridges
The system SHALL build bridges of stone, of brick, with shops, of planks on posts, under a roof, as a high timber arc or on ropes: one kind for all roads and one for footbridges, or mixed by what the town is built of. Every bridge SHALL accept a kind of its own. Shops SHALL stand only on a bridge with room for them.

#### Scenario: A timber town
- **WHEN** the kind is mixed and the houses are of logs
- **THEN** most bridges are of timber

#### Scenario: One covered bridge
- **WHEN** the user clicks a bridge and chooses the covered kind
- **THEN** this bridge gets a roof and the others stay as they are

#### Scenario: An old file
- **WHEN** a file without kinds of bridges is opened
- **THEN** its road bridges are of stone and its footbridges of planks

### Requirement: Houses on a bridge
Shops on a bridge SHALL be houses of the same models as in the town: with its walls, roofs, windows, signs and shop fronts, up to three floors high. They SHALL leave the carts their way and one place in the middle of a long bridge open.

#### Scenario: Another style
- **WHEN** the user picks another style in a city whose bridge has shops
- **THEN** the houses on the bridge change with the houses of the town

### Requirement: No spruces among cherries and bamboo
With the trees “Cherries and bamboo” the conifers SHALL be pines, in the town and outside it.

#### Scenario: Woods around a Japanese city
- **WHEN** the city is in the Japanese style
- **THEN** no spruce grows on its land

### Requirement: Fallen city walls
The user SHALL set the share of fallen city walls. A fallen stretch SHALL have a broken edge, one or two breaches and fallen stones; its towers SHALL be broken off; gates SHALL stay. The walls of a castle SHALL fall only at the full share.

#### Scenario: Half of the walls
- **WHEN** the share is one half
- **THEN** some stretches have breaches, the others and the walls of the castle stand whole
