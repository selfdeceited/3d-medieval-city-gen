## Why
The site is open to everyone, and its author wants to know whether people come. A shared link to it also shows no picture.

## What Changes
- The pages on the web host count visits with Vercel Web Analytics (`@vercel/analytics`).
- Only the address of the page is counted: plans and names in the address are cut off.
- The app at home counts nothing.
- A shared link shows a title, a description and a picture.

## Capabilities
### New Capabilities
### Modified Capabilities
- `hosted-site`: visits are counted, a shared link has a picture

## Impact
`src/app/visits.ts`, both start files, `index.html`, `plan.html`, `vercel.json`, `tools/site-check.mjs`.
