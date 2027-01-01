import { accepted, limits, permitted, type Sources } from './model'

// Use one portable subset for files that may later be exported or moved across systems.
function segment(part: string) {
  return (
    permitted(part) &&
    !/[?*"<>|]/.test(part) &&
    !/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(part) &&
    new TextEncoder().encode(part).length <= 255
  )
}
export function projectName(name: string) {
  if (typeof name !== 'string' || !segment(name) || name.trim() !== name)
    throw Error('Use a folder name without slashes or reserved characters.')
  return name
}
export function fileParts(path: string) {
  if (typeof path !== 'string') throw Error('Invalid path.')
  const parts = path.split('/')
  if (parts.length > limits.depth || !parts.every(segment) || !accepted(parts.at(-1)!))
    throw Error('Choose a supported relative path, such as src/index.ts.')
  return parts
}
export function checkNew(files: Sources, path: string, from: string | null = null) {
  fileParts(path)
  const keys = Object.keys(files)
  const next = path.normalize().toLowerCase()
  if (
    keys.some((p) => {
      if (p === from) return false
      const key = p.normalize().toLowerCase()
      return next === key || next.startsWith(key + '/') || key.startsWith(next + '/')
    })
  )
    throw Error('This file or folder already exists.')
  if (from === null && keys.length >= limits.files) throw Error('File limit reached.')
}
