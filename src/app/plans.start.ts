import { awaken } from './words.ts'

awaken(() => import('./plans.worker.ts'))
