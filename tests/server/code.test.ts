import { mkdtemp, rm, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { codeStamp } from '../../src/server/code.ts'

it('the mark of the code changes with the files of the generator', async () => {
  const f = await mkdtemp(join(tmpdir(), 'code-'))
  try {
    await writeFile(join(f, 'a.ts'), '1')
    await utimes(join(f, 'a.ts'), 1000, 1000)
    const was = await codeStamp([f])
    expect(await codeStamp([f])).toBe(was)
    await utimes(join(f, 'a.ts'), 1000, 1007)
    const now = await codeStamp([f])
    expect(now).not.toBe(was)
    await writeFile(join(f, 'b.ts'), '1')
    expect(await codeStamp([f])).not.toBe(now)
  } finally { await rm(f, { recursive: true }) }
})
