import { describe, expect, it } from 'vitest'
import { applyAll, BatchError, type LooseEdit } from '../../src/plan/batch.ts'
import { readBrief } from '../../src/plan/brief.ts'
import { applyEdit, isSimple, settle, type Edit } from '../../src/plan/edit.ts'
import { buildPlan } from '../../src/plan/plan.ts'

const start = buildPlan(readBrief({ site: 'plain', seed: 4, population: 3000 })), [x, y] = start.anchors.market
const near = (dx: number, dy: number): [number, number] => [Math.round(x + dx), Math.round(y + dy)]
const simple: Edit[] = [
  { do: 'add', kind: 'hall', at: near(110, 40), hall: { size: [20, 26], turn: 0.2, name: 'Town hall' } },
  { do: 'add', kind: 'green', line: [near(-160, 20), near(-90, 20), near(-90, 90), near(-160, 90)] },
  { do: 'add', kind: 'hall', at: near(-60, -120), hall: { size: [18, 24], turn: 0 } },
  { do: 'set', key: 'hall:0', to: { size: [24, 30] } },
  { do: 'move', key: 'hall:1', at: near(-70, -125) },
  { do: 'move', key: 'green:0:2', at: near(-95, 80) },
]

describe('edits in a batch', () => {
  it('gives the same plan as the edits one by one', () => {
    expect(simple.every(isSimple)).toBe(true)
    const one = simple.reduce(applyEdit, start), all = applyAll(start, simple as LooseEdit[])
    expect(all.halls).toEqual(one.halls)
    expect(all.greens).toEqual(one.greens)
    expect(settle(all)).toEqual(settle(one))
    expect(all.districts).toEqual(one.districts)
  })
  it('names the edit that spoils the town, wherever it stands', () => {
    const wrong: LooseEdit = { do: 'add', kind: 'dock', at: near(0, 200) }
    for (const at of [0, 2, simple.length]) {
      const edits = [...(simple as LooseEdit[]).slice(0, at), wrong, ...(simple as LooseEdit[]).slice(at)]
      try { applyAll(start, edits); expect.unreachable() } catch (e) { expect(e).toBeInstanceOf(BatchError); expect((e as BatchError).index).toBe(at) }
    }
  })
  it('asks a built plan where words point to', () => {
    const p = applyAll(start, [{ do: 'add', kind: 'hall', at: near(110, 40) }, { do: 'add', kind: 'hall', at: { from: 'hall:0', side: 'e', metres: 60 } }])
    expect(p.brief.halls![1]!.at[0] - p.brief.halls![0]!.at[0]).toBeCloseTo(60, 0)
  })
})
