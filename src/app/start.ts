import { SITE } from './home.ts'
import { begin } from './words.ts'

void begin(() => import('./main.ts'))
if (SITE) void import('./visits.ts').then(v => v.count(), () => { /* a blocker may stop it */ })
