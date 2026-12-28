## Decisions
- The counter is a module of its own, loaded after the page starts and only when `SITE` is set, so the build for home does not contain it.
- `beforeSend` cuts everything from `?` or `#`. The counter itself does not count `replaceState`, so changes of the plan are not visits.
- `Referrer-Policy: strict-origin`: the counter's request would otherwise carry the full address in its header.
