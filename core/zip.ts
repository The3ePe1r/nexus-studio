import { Inflate } from 'fflate'
import { limits, accepted, permitted, validText, type Project, type Sources } from './model'

// Only read ordinary, single-volume UTF-8 ZIP archives. Bound the central directory,
// compressed input and actual inflater output independently of archive metadata.
const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true })
const table = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let i = 0; i < 8; i++) n = (n >>> 1) ^ (n & 1 ? 0xedb88320 : 0)
  return n
})
function crc32(data: Uint8Array) {
  let n = -1
  for (const byte of data) n = (n >>> 8) ^ table[(n ^ byte) & 255]
  return (n ^ -1) >>> 0
}
function unpack(data: Uint8Array, size: number, method: number) {
  if (method === 0) return data
  const result = new Uint8Array(size)
  let written = 0
  const inflater = new Inflate((chunk) => {
    if (written + chunk.length > size) throw Error('ZIP entry exceeds its listed size.')
    result.set(chunk, written)
    written += chunk.length
  })
  for (let i = 0; i < data.length; i += 512)
    inflater.push(data.subarray(i, i + 512), i + 512 >= data.length)
  if (written !== size) throw Error('Incomplete ZIP entry.')
  return result
}
export const zipLimit = 16 * 1024 * 1024
export function readZip(bytes: Uint8Array, name: string): Project {
  if (bytes.length > zipLimit) throw Error('ZIP input is limited to 16 MiB.')
  const invalid = () => {
    throw Error('Damaged or unsupported ZIP. Choose a standard, unencrypted archive.')
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const u32 = (i: number) => view.getUint32(i, true),
    u16 = (i: number) => view.getUint16(i, true)
  let end = bytes.length - 22
  while (
    end >= Math.max(0, bytes.length - 65557) &&
    (u32(end) !== 0x06054b50 || end + 22 + u16(end + 20) !== bytes.length)
  )
    end--
  if (end < Math.max(0, bytes.length - 65557) || u32(end + 4) || u16(end + 8) !== u16(end + 10))
    invalid()
  const count = u16(end + 10),
    directory = u32(end + 16)
  if (directory + u32(end + 12) !== end || count > 10000) invalid()
  const files: Sources = Object.create(null)
  const seen = new Set<string>(),
    folders = new Set<string>()
  let offset = directory,
    skipped = 0,
    total = 0
  for (let i = 0; i < count; i++) {
    if (offset + 46 > end || u32(offset) !== 0x02014b50) invalid()
    const flags = u16(offset + 8),
      method = u16(offset + 10),
      crc = u32(offset + 16)
    const length = u32(offset + 20),
      size = u32(offset + 24),
      n = u16(offset + 28),
      local = u32(offset + 42)
    const mode = u32(offset + 38) >>> 16
    const key = decoder.decode(bytes.subarray(offset + 46, offset + 46 + n))
    offset += 46 + n + u16(offset + 30) + u16(offset + 32)
    if (
      offset > end ||
      local + 30 > directory ||
      u32(local) !== 0x04034b50 ||
      flags & 1 ||
      flags !== u16(local + 6) ||
      method !== u16(local + 8)
    )
      invalid()
    const start = local + 30 + u16(local + 26) + u16(local + 28)
    if (
      start + length > directory ||
      decoder.decode(bytes.subarray(local + 30, local + 30 + u16(local + 26))) !== key
    )
      invalid()
    const parts = key.split('/')
    if (key.startsWith('/') || parts.includes('..') || /[\\:\0]/.test(key))
      throw Error('Unsafe path in ZIP.')
    if (key.endsWith('/')) continue
    if (
      (mode & 0xf000) === 0xa000 ||
      parts.length > limits.depth ||
      !parts.every(permitted) ||
      !accepted(parts.at(-1)!) ||
      size > limits.file ||
      ![0, 8].includes(method)
    ) {
      skipped++
      continue
    }
    const normalized = key.normalize().toLowerCase()
    const parents = parts.slice(0, -1).map((_, i) =>
      parts
        .slice(0, i + 1)
        .join('/')
        .normalize()
        .toLowerCase(),
    )
    if (seen.has(normalized) || folders.has(normalized) || parents.some((p) => seen.has(p)))
      throw Error('Duplicate or conflicting paths in ZIP.')
    seen.add(normalized)
    parents.forEach((p) => folders.add(p))
    total += size
    if (total > limits.bytes || seen.size > limits.files)
      throw Error('ZIP exceeds the project limits of 12 MiB or 1,500 text files.')
    const raw = unpack(bytes.subarray(start, start + length), size, method)
    if (raw.length !== size || crc32(raw) !== crc) invalid()
    try {
      const text = decoder.decode(raw)
      if (!validText(text)) throw Error()
      files[key] = text
    } catch {
      skipped++
    }
  }
  if (offset !== end) invalid()
  if (!Object.keys(files).length) throw Error('No supported text files in this ZIP.')
  return {
    files,
    skipped,
    key: 'copy:' + crypto.randomUUID(),
    sample: false,
    name: name.replace(/\.zip$/i, '') || 'Imported ZIP',
  }
}
