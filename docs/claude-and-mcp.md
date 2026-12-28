# Claude and MCP

## Contents

- [Right in the editor](#right-in-the-editor)
- [From the terminal](#from-the-terminal)
- [Your own buildings and objects](#your-own-buildings-and-objects)
- [A city from sources](#a-city-from-sources)
- [Marks on the screen](#marks-on-the-screen)
- [Files and access](#files-and-access)

## Right in the editor

You need [Claude Code](https://claude.com/claude-code) on this same computer, started once and signed in to an account. There is nothing else to set up, and no API key is needed: the messages go through your subscription and use up its limit.

- Claude knows which city is open and what is selected, so “this house” and “here” work. To talk about a house, click it first.
- “Stop” stops the work; what has been done stays. A change can be undone with the word “undo”.
- The conversation continues when you go from the plan to 3D in the same tab.
- The open plan variant is saved to `drafts/` at the first message so that it can be changed.
- From this field Claude gets only the commands in the table below, except deleting cities and models. It has no files, command line or network. The field works only on this computer.

## From the terminal

The app itself serves as an MCP server: Claude sets conditions, receives cities with pictures, edits them and controls the open 3D page. No API key is needed; your Claude Code does the work.

1. Start the app: `npm start`.
2. Run `claude` in the project folder and confirm the server `city` (it is described in `.mcp.json`). From another folder: `claude mcp add --transport http city http://127.0.0.1:4173/mcp`. For `npm run dev`, set `CITY_MCP_URL=http://127.0.0.1:5173/mcp`.
3. Write in ordinary words:
   - “Make four variants of a port city for 6,000 inhabitants: a castle on a cape, a monastery across the river”;
   - “In the second variant, move the market closer to the harbour, and make the eastern district a craft one and denser”;
   - “Open it in 3D in the brick port style, in the evening, and show the market through the eyes of a passer-by”;
   - “Give the tavern by the square three floors and a blue roof”.

| Command | What it does |
|---|---|
| `make_towns` | up to six variants by conditions; the conditions can be taken from your own city or from one of the real ones |
| `look_at_towns` | picture, figures, unmet conditions, keys of places and districts; you can compare up to six cities or look at a part more closely |
| `change_town`, `undo_town` | edits of places, districts and the whole city, up to twenty edits at a time; undo |
| `list_towns`, `remove_town` | list and delete |
| `open_in_editor`, `editor_state` | open a city on the 3D page; what is on it now |
| `change_editor`, `undo_in_editor` | style, any setting, districts, houses, objects, separate streets and stairs, place of houses, plots of land, towers, time; undo |
| `look_at_screen` | what is on the screen now, 3D or plan, together with your marks and what is under them |
| `add_sources`, `look_at_sources`, `note_findings` | collect sources, study them, write down conclusions |
| `fit_map`, `compare_with_map` | tie a map to metres, lay the plan over it |
| `dress_town` | the look a city gets when opened in 3D |
| `make_model`, `change_model`, `look_at_models` | design a building or object from a description, fix separate details, look from three sides |
| `list_models`, `remove_model` | library of your own models and delete |
| `find_buildings`, `show_in_editor` | find buildings; point the camera and return a picture |

## Your own buildings and objects

Describe what is missing: “make an observatory with a copper dome instead of the house by the temple” or “design a little dragon lamp and replace all the lamps with it”. Claude assembles a model from simple parts, looks at it from three sides and puts it in the city. You can fix it the same way, by words: “make the dome blue and the telescope longer”.

- Models are kept in `drafts/models/` and are visible in the “Own models” section in all cities. There you can place them with a click, find them in the city and replace ordinary objects with them.
- Your own building goes onto a house plot (in the house card: “Own model instead of the house”) or onto free land.
- A saved city carries its models with it and opens on another computer. Program code is not stored in models and is not run.

## A city from sources

The paperclip next to the “What to change?” field attaches several sources to the conversation at once: maps, drawings, `.txt` and `.md` files, links. Files can be dragged onto the page, a picture or a long text pasted from the clipboard, and a link simply written in the message. Then ask: “make a city from these sources, two versions”.

- Claude checks the sources against each other and writes down what was taken from where, where they disagree and what it made up. This is shown on the plans page in the “Where things come from” section.
- It ties a map with a scale bar to metres, traces the shore and rivers from it, and lays the finished plan on top for comparison.
- Each version has its own concept and its own look in 3D.
- The sources are kept in `drafts/sources/` on this computer. Pictures and texts that Claude looks at go to Anthropic together with the conversation. The app opens links; internal network addresses are blocked.
- PDFs and pages that are assembled by a script are not read: attach a screenshot.

## Marks on the screen

Press the pencil next to the “What to change?” field (the M key when walking) and draw with the left button: each line, dot or circle gets a number. Then write, for example: “1 - here is a dead end, connect these streets like this. 2 - this staircase is not needed”. The plans page has the same pencil. A street can also be laid on the plan without Claude: “Add”, “Street”, several points.

## Files and access

Cities are kept in the `drafts/` folder, which does not go into git. A plan page opened by a city's link updates after Claude's edits, and Claude sees your mouse edits. The 3D commands need an open page; the city commands do not. If there are unsaved edits in 3D, another city will not open without your consent. The server answers only this computer, does not execute code sent to it and does not read other people's files.
