import { tr } from '../core/lang.ts'
import { chromium, type Browser } from 'playwright-core'

export class NoBrowserError extends Error {}

/** The user's own browser engine, hidden. */
export async function launch(): Promise<Browser> {
  for (const channel of ['msedge', 'chrome'])
    try { return await chromium.launch({ channel, headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }) } catch { /* try the next browser */ }
  throw new NoBrowserError(tr('Microsoft Edge or Google Chrome was not found: a city from the generator cannot be fetched without them.'))
}
