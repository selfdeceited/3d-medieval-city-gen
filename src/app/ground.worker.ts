import { pavementTiles } from '../build/environment/pavement.ts'
import { streetMask, type MaskBox, type StreetMask, type StreetSource } from '../core/streets.ts'

/** Slow ground work that can run beside the building of houses. Answers come in the order of the requests. */
export type GroundRequest = { type: 'tiles' } | { type: 'mask'; city: StreetSource; box: MaskBox; most: number }
export type GroundResponse = Uint8Array | StreetMask | { error: string }

/** The first message brings the port to the build worker; all work comes through it. */
self.onmessage = (first: MessageEvent<MessagePort>) => {
  const port = first.data
  const reply = (r: GroundResponse, transfer: Transferable[] = []) => port.postMessage(r, transfer)
  port.onmessage = (e: MessageEvent<GroundRequest>) => {
    const m = e.data
    try {
      if (m.type === 'tiles') { const t = pavementTiles(); reply(t, [t.buffer]) }
      else { const s = streetMask(m.city, m.box, m.most); reply(s, [s.zones.buffer, s.around.buffer]) }
    } catch (error) { reply({ error: (error as Error).message }) }
  }
}
