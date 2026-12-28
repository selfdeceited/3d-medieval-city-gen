## Why

People should be able to try the app from a link. Its server drives Claude, MCP and a hidden browser, none of which can or should run for strangers on a web host.

## What Changes

- `npm run site` builds the pages as plain files. They need no server and send nothing anywhere.
- What only the server can do is not offered there; a line tells how to start the app at home instead.
- Settings for Vercel, and checks on GitHub for every push and pull request.
- README and guide in English, with moving pictures filmed from the app.

## Capabilities

### New Capabilities
- `hosted-site`: what the pages do on a web host without a server.

### Modified Capabilities

## Impact

`vite.config.ts`, new `src/app/home.ts` and `src/app/ui/Links.tsx`, `vercel.json`, `.github`, `tools/site-check.mjs`, `tools/gifs.mjs`, documents. One new development dependency, `gifenc` (MIT).
