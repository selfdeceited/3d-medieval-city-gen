import { describe, expect, it } from 'vitest'
import { rejectForeign, rejectSite } from '../../src/server/guard.ts'

describe('bridge access', () => {
  const ok = { host: '127.0.0.1:5173', origin: 'http://127.0.0.1:5173', 'content-type': 'application/json' }
  it('serves its own page', () => {
    expect(rejectForeign(ok)).toBeNull()
    expect(rejectForeign({ ...ok, host: 'localhost:4173', origin: 'http://localhost:4173' })).toBeNull()
  })
  it('refuses other sites, rebinding and simple requests', () => {
    expect(rejectForeign({ ...ok, origin: 'https://example.com' })).not.toBeNull()
    expect(rejectForeign({ ...ok, host: 'evil.example', origin: 'http://evil.example' })).not.toBeNull()
    expect(rejectForeign({ ...ok, 'content-type': 'text/plain' })).not.toBeNull()
    // Pictures and scripts of other sites come without Origin.
    expect(rejectSite({ host: ok.host, 'sec-fetch-site': 'cross-site' })).not.toBeNull()
    expect(rejectSite({ host: ok.host })).toBeNull()
  })
})
