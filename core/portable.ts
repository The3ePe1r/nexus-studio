import { zipSync, strToU8 } from 'fflate'
import { accepted, validText, limits, permitted, type Project, type Sources } from './model'
type Upload = Pick<File, 'webkitRelativePath' | 'name' | 'size' | 'arrayBuffer'>
export async function importCopies(list: Upload[]): Promise<Project> {
  const files: Sources = Object.create(null)
  let skipped = 0,
    total = 0,
    count = 0
  const name = list[0]?.webkitRelativePath?.split('/')[0] || 'Imported files'
  for (const item of list) {
    const parts = item.webkitRelativePath ? item.webkitRelativePath.split('/').slice(1) : [item.name]
    const key = parts.join('/')
    if (
      parts.length > limits.depth ||
      parts.some((s) => !permitted(s)) ||
      !accepted(parts.at(-1) ?? '') ||
      Object.hasOwn(files, key) ||
      count >= limits.files ||
      item.size > limits.file ||
      total + item.size > limits.bytes
    ) {
      skipped++
      continue
    }
    try {
      const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(
        await item.arrayBuffer(),
      )
      if (!validText(text)) throw Error('Binary')
      files[key] = text
      total += item.size
      count++
    } catch {
      skipped++
    }
  }
  if (!count) throw Error('No supported text files selected.')
  return { files, name, skipped, key: 'copy:' + crypto.randomUUID(), sample: false }
}
export function archiveCopies(files: Sources) {
  const entries: Record<string, Uint8Array> = Object.create(null)
  for (const [key, text] of Object.entries(files)) {
    const parts = key.split('/')
    if (!accepted(parts.at(-1) ?? '') || !parts.every(permitted)) throw Error('Invalid export path')
    entries[key] = strToU8(text)
  }
  return zipSync(entries, { level: 0 })
}
