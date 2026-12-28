## Context

The generator, the scene and the drafts already work in the browser. Claude, MCP, own models and watabou's generator need the local server.

## Decisions

- **One code, two builds.** A constant set by the build (`SITE`) leaves out calls to the server. Asking at run time whether a server answers was rejected: it costs requests and shows errors on a web host.
- **The site does not talk to an app at home.** Browsers ask a permission before a public page may reach the local network, and an open local server would be a risk. Whoever wants Claude opens the page of the app at home.
- **Vercel builds from the repository by itself.** GitHub only checks. So no key of the host lies in the repository.
- **Checks of the real page run in CI with a software renderer.** They are few: both pages, a draft, an example, no request to any server.

## Risks / Trade-offs

- Drafts on the site live in one browser → the page says so, and a city can be saved as a file.
- The free plan of Vercel is for personal, non-commercial use → the files work on any other host too.
