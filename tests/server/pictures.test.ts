import { afterEach, describe, expect, it, vi } from 'vitest'
import { launch } from '../../src/server/browser.ts'
import { picture } from '../../src/server/pictures.ts'

vi.mock('../../src/server/browser.ts', () => ({ launch: vi.fn(), NoBrowserError: class extends Error {} }))
const { NoBrowserError } = await import('../../src/server/browser.ts')
const shot = Buffer.from('jpeg'), frame = [{ svg: '<svg/>', title: '' }]
/** A browser whose page can be drawn, or one that somebody has closed. */
const browser = (alive: boolean) => ({ newPage: alive ? async () => ({ setContent: async () => {}, screenshot: async () => shot, close: async () => {} }) : async () => { throw new Error('closed') }, close: async () => {} }) as never

describe('the picture of a plan', () => {
  const said = vi.spyOn(console, 'error').mockImplementation(() => {})
  afterEach(() => { vi.mocked(launch).mockReset(); said.mockClear() })
  it('is drawn once more by a fresh browser when the first one fails', async () => {
    vi.mocked(launch).mockResolvedValueOnce(browser(false)).mockResolvedValueOnce(browser(true))
    expect(await picture(frame)).toBe(shot)
    expect(launch).toHaveBeenCalledTimes(2)
    // The good browser is kept.
    expect(await picture(frame)).toBe(shot)
    expect(launch).toHaveBeenCalledTimes(2)
    vi.mocked(launch).mockResolvedValue(browser(false))
  })
})
describe('without a browser', () => {
  it('there is no second try, and after two failures there is no picture', async () => {
    vi.resetModules()
    const { picture: fresh } = await import('../../src/server/pictures.ts')
    vi.mocked(launch).mockRejectedValue(new NoBrowserError('none'))
    expect(await fresh(frame)).toBeNull()
    expect(launch).toHaveBeenCalledTimes(1)
    vi.mocked(launch).mockReset().mockImplementation(async () => browser(false))
    expect(await fresh(frame)).toBeNull()
    expect(launch).toHaveBeenCalledTimes(2)
  })
})
