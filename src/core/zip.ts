/** Writes a zip archive. Files go in as they are when squeezing does not pay, as with pictures. */

export interface Packed { name: string; data: Uint8Array<ArrayBuffer> }

const TABLE = Uint32Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c })
export function crc32(data: Uint8Array): number {
  let c = 0xffffffff
  for (const b of data) c = TABLE[(c ^ b) & 255]! ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

const squeeze = async (data: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> => new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer())

export async function zip(files: readonly Packed[], when = new Date()): Promise<Blob> {
  const parts: BlobPart[] = [], index: Uint8Array<ArrayBuffer>[] = [], time = (when.getHours() << 11) | (when.getMinutes() << 5) | (when.getSeconds() >> 1), day = ((when.getFullYear() - 1980) << 9) | ((when.getMonth() + 1) << 5) | when.getDate()
  let at = 0
  for (const { name, data } of files) {
    const title = new TextEncoder().encode(name), small = await squeeze(data), packed = small.length < data.length * 0.95, body = packed ? small : data
    /** The part of the header that is the same before the file and in the list at the end. 0x0800: the name is in UTF-8. */
    const common = (v: DataView, o: number) => { [20, 0x0800, packed ? 8 : 0, time, day].forEach((n, i) => v.setUint16(o + i * 2, n, true)); [crc32(data), body.length, data.length].forEach((n, i) => v.setUint32(o + 10 + i * 4, n, true)); v.setUint16(o + 22, title.length, true) }
    const head = new Uint8Array(30 + title.length), entry = new Uint8Array(46 + title.length), h = new DataView(head.buffer), e = new DataView(entry.buffer)
    h.setUint32(0, 0x04034b50, true); common(h, 4); head.set(title, 30)
    e.setUint32(0, 0x02014b50, true); e.setUint16(4, 20, true); common(e, 6); e.setUint32(42, at, true); entry.set(title, 46)
    parts.push(head, body); index.push(entry)
    at += head.length + body.length
  }
  const end = new DataView(new ArrayBuffer(22))
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true)
  end.setUint32(12, index.reduce((s, e) => s + e.length, 0), true); end.setUint32(16, at, true)
  return new Blob([...parts, ...index, end.buffer], { type: 'application/zip' })
}
