## Why
The buttons of the 3D page stood in three places: under the title, along the bottom and at the right. The assistant took a wide strip even when nobody used it.

## What Changes
- One column at the right edge of the 3D page: back to the plan, the language with the settings, “View”, “Actions”.
- The buttons of “View” and “Actions” have pictures.
- The languages have flags.
- The assistant is folded into the lower right corner on both pages and opens by a click.

## Capabilities
### New Capabilities
### Modified Capabilities
- `scene-viewer`: the order of the controls
- `editor-chat`: the folded assistant
- `localization`: flags
- `hosted-site`: the note about Claude is folded too

## Impact
`src/app/city/Side.tsx` and its neighbours, `src/app/chat`, `src/app/ui/Tongue.tsx`, `src/app/ui/Flag.tsx`, dictionaries, browser checks.
