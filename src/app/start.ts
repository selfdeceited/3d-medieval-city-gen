import { SITE } from './home.ts'
import { begin } from './words.ts'

void begin(async () => (await import('./views.ts')).begin())
if (SITE) void import('./visits.ts').then(v => v.count(), () => { /* a blocker may stop it */ })
