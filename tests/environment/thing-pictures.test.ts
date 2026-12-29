import { expect, test } from 'vitest'
import { iconOf } from '../../src/build/things/icon.ts'
import { THING_KINDS } from '../../src/core/things.ts'

test('every kind of object has a picture of its own on a clear background', () => {
  const size = 40, seen = new Map<string, string>()
  for (const kind of THING_KINDS) {
    const dots = iconOf(kind, 0, size)
    let shown = 0, clear = 0
    for (let i = 3; i < dots.length; i += 4) { if (dots[i]! > 100) shown++; else if (!dots[i]) clear++ }
    expect(shown, `${kind}: too little to see`).toBeGreaterThan(20)
    expect(clear, `${kind}: no background left`).toBeGreaterThan(100)
    const key = dots.join()
    expect(seen.get(key), `${kind} looks the same as another kind`).toBeUndefined()
    seen.set(key, kind)
  }
})
