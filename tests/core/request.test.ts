import { describe, expect, it } from 'vitest'
import { checkRequest, cityLink, parseLink } from '../../src/core/request.ts'

describe('city request', () => {
  it('round-trips through the permalink', () => {
    const r = { seed: 31337, size: 'large' as const, features: ['walls', 'river'] as ('walls' | 'river')[], name: 'Старый Брод', sea: 0.5 }
    expect(parseLink(cityLink(r))).toEqual(r)
  })
  it('reads links as the generator writes them', () => {
    expect(parseLink('https://watabou.github.io/city-generator/?seed=777&tags=fortress,plaza,temple,walls,coast,greens,medium&sea=0'))
      .toEqual({ seed: 777, size: 'medium', features: ['walls', 'citadel', 'plaza', 'temple', 'coast', 'greens'], sea: 0 })
    expect(parseLink('https://watabou.github.io/city-generator/?size=15&seed=5&citadel=1&walls=0').features).toEqual(['citadel'])
  })
  it.each([
    'https://example.com/city-generator/?seed=1', 'http://watabou.github.io/city-generator/?seed=1', 'https://watabou.github.io.evil.com/city-generator/?seed=1',
    'https://watabou.github.io/village-generator/?seed=1', 'https://watabou.github.io/city-generator/', 'file:///etc/passwd', 'seed=1', '',
  ])('rejects %s', link => { expect(() => parseLink(link)).toThrow() })
  it('drops unknown fields and unsafe names', () => {
    const r = checkRequest({ seed: 5, size: 'small', features: ['walls', 'slums', 'x&y=1'], name: '<b>&seed=9#', extra: 1 })
    expect(r).toEqual({ seed: 5, size: 'small', features: ['walls'], name: 'bseed9' })
    expect(new URL(cityLink(r)).searchParams.get('seed')).toBe('5')
  })
  it.each([[{}], [null], [{ seed: 1.5, size: 'small' }], [{ seed: 0, size: 'small' }], [{ seed: 1, size: 'huge' }]])('rejects %j', v => { expect(() => checkRequest(v)).toThrow() })
})
