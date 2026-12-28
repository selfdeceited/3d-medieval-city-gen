## Context

About 1,850 texts live in the modules of the page, the workers and the server. Many modules read their texts at load time, for example the tables of presets and object kinds.

## Goals / Non-Goals

**Goals:** nine languages with one source of truth; made-up names that sound right; no text without a translation.

**Non-Goals:** right-to-left languages; translating names that users gave; a server that speaks other languages.

## Decisions

- **English text is the key.** `tr('Open in 3D')` reads well in the code and needs no invented identifiers. A note after `##` tells equal words apart: `tr('Move##object')`. Identifiers like `panel.open3d` were rejected: the code would no longer say what the page says.
- **The language is loaded before the modules with texts.** The entry of each page and worker loads the dictionary first and then imports the rest. Another language means loading the page anew.
- **Own functions of 40 lines instead of a library.** They need placeholders, plural forms by `Intl.PluralRules` and genders for names. A library would add weight without the last part.
- **Names have grammatical genders.** A dictionary gives a word in up to three forms and templates such as `ulica {f}` ask for one.
- **The server speaks English.** One server may serve pages in several languages. The page finds the message in its dictionary, also with names and numbers inside.

## Risks / Trade-offs

- The dictionaries were translated by a model and not by native speakers → a test checks completeness, placeholders and forms, and a dictionary is a plain file that anybody can correct.
- A new text needs eight translations → the test names the missing ones.
