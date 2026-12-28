## Why

The app spoke only Russian. It is going public, so people have to be able to use it in their own language, and a visitor who has none of the offered ones should get English.

## What Changes

- The texts in the code are English. Eight dictionaries translate them: Russian, German, French, Spanish, Brazilian Portuguese, Polish, Simplified Chinese and Japanese.
- The page takes the language of the browser. A list on both pages changes it, and the choice is kept.
- Names that the generator makes up for streets, districts and towns are composed by the rules of the language.
- The server, MCP and the texts meant for Claude speak English; the page translates the messages of the server that it shows.
- **BREAKING**: names of streets and districts that were made up before are English unless another language is chosen. Names that a user gave stay as they are.

## Capabilities

### New Capabilities
- `localization`: the languages of the pages, how one is chosen, and what is translated.

### Modified Capabilities

## Impact

All modules with texts in `src`, a new `src/core/lang.ts`, `src/app/words.ts` and `src/words/*.json`, all tests that expect texts. No new dependencies. Saved cities and drafts open as before.
