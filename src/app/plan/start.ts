import { SITE } from '../home.ts'
import { begin } from '../words.ts'

void begin(() => import('./page.tsx'))
if (SITE) void import('../visits.ts').then(v => v.count(), () => { /* a blocker may stop it */ })
