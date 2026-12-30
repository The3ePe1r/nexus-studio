export type Sources = Record<string, string>
export type Project = { name: string; key: string; files: Sources; skipped: number; sample: boolean }
export const isScript = (path: string) => /\.[jt]sx?$/i.test(path)
export const nameOf = (p: string) => p.split('/').at(-1)!
export const folderOf = (p: string) => p.split('/').slice(0, -1).join('/')
export const ignored = new Set(['node_modules', 'dist', 'build', 'out', 'coverage', 'target', 'vendor'])
export const permitted = (s: string) =>
  !!s && !s.startsWith('.') && !ignored.has(s) && !/[\\/:\x00-\x1f]/.test(s) && !/[. ]$/.test(s)
export const accepted = (s: string) =>
  permitted(s) &&
  /\.(tsx?|jsx?|json|css|md|markdown)$/i.test(s) &&
  !/(?:\.min\.js|package-lock\.json)$/i.test(s)
export const limits = { files: 1500, bytes: 12 * 1024 * 1024, file: 512 * 1024, depth: 24 }
export type SymbolInfo = {
  name: string
  line: number
  kind: string
  signature: string
  output: boolean
  input: boolean
  offset: number
}
export type Issue = { path: string; line: number; message: string }
export type Link = {
  from: string
  to: string
  name: string
  kind: 'import' | 'call' | 'component'
  line: number
  definition: number
  error?: string
}
export type Graph = { symbols: Record<string, SymbolInfo[]>; links: Link[]; issues: Issue[] }
export type Wire = { source: string; name: string; target: string; input: string }
export type Change = { path: string; before: string; after: string }
export type Location = { path: string; line: number; offset: number }
export type Query = { type: 'definition' | 'references' | 'complete'; path: string; pos: number }
export type Request =
  | { type: 'init'; files: Sources }
  | { type: 'edit'; files: Sources }
  | { type: 'wire'; wire: Wire }
  | Query
export function resolveLocal(from: string, spec: string, paths: Set<string>) {
  if (!spec.startsWith('.')) return
  const parts = from.split('/').slice(0, -1)
  for (const segment of spec.split('/')) {
    if (segment === '..') {
      if (!parts.length) return
      parts.pop()
    } else if (segment && segment !== '.') parts.push(segment)
  }
  const path = parts.join('/')
  const candidates = [path, path.replace(/\.jsx?$/, '')]
  for (const base of candidates)
    for (const ext of [
      '',
      '.ts',
      '.tsx',
      '.js',
      '.jsx',
      '/index.ts',
      '/index.tsx',
      '/index.js',
      '/index.jsx',
    ])
      if (paths.has(base + ext)) return base + ext
}
export function relativePath(from: string, to: string) {
  const a = from.split('/').slice(0, -1),
    b = to.split('/')
  while (a.length && a[0] === b[0]) {
    a.shift()
    b.shift()
  }
  return (a.length ? '../'.repeat(a.length) : './') + b.join('/').replace(/\.[jt]sx?$/, '')
}
