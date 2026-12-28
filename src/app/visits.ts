import { inject } from '@vercel/analytics'

/** Addresses of the app hold whole plans and the names people gave them. Only the page itself is counted. */
export const bare = (url: string): string => url.replace(/[?#].*$/, '')

/** Counts visits with Vercel Web Analytics, without cookies. Only the pages on the web host load this. */
export const count = (): void => inject({ mode: 'production', beforeSend: e => ({ ...e, url: bare(e.url) }) })
