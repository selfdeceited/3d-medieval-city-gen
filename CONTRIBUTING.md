# Contributing

Bug reports, ideas, better translations and code are all welcome.

**A bug.** Open an issue with a screenshot and the whole address of the page: it holds the plan of the city.

**A translation.** The texts of each language are in one file, for example `src/words/de.json`: English on the left, the translation on the right. The dictionaries were made by an AI, so a correction from a native speaker is worth a lot. A few rules:

- `{0}` and `{1}` are places for numbers and names, keep them.
- What follows `##` in the English text is a note and is not shown.
- Counted words have their forms separated by `|`: one and other, for Polish and Russian one, few and many.
- Names of streets such as `Tanner##street` may have up to three genders, also separated by `|`. The templates `{f} Street` and `{m} Lane` take the one they need.

`npx vitest run tests/core/words.test.ts` checks the files.

**Code.** Run `npm run check` and `npm test` before a pull request. A new text in the interface goes through `tr('…')` and needs a line in every dictionary. For anything large, open an issue first. The code of watabou's generator is under GPL-3.0: please do not copy from it or look into it for a solution.
