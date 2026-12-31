export type Sources = Record<string, string>
export type Project = { name: string; key: string; files: Sources; skipped: number; sample: boolean }
export const isScript = (path: string) => /\.[jt]sx?$/i.test(path)
export const nameOf = (p: string) => p.split('/').at(-1)!
export const folderOf = (p: string) => p.split('/').slice(0, -1).join('/')
export const ignored = new Set([
  'node_modules',
  'dist',
  'build',
  'out',
  'coverage',
  'target',
  'vendor',
  'venv',
  '__pycache__',
  'bower_components',
  'Pods',
  'DerivedData',
])
export const permitted = (s: string) =>
  !!s &&
  !s.startsWith('.') &&
  !ignored.has(s) &&
  !Object.hasOwn(Object.prototype, s) &&
  !/[\\/:\x00-\x1f]/.test(s) &&
  !/[. ]$/.test(s)
// Unknown extensions and extensionless scripts are allowed. Check bytes separately on every read.
const excluded =
  /\.(?:min\.(?:js|css)|map|lock|pem|p12|pfx|key|jks|kdbx|der|cer|crt|gpg|asc|pdf|png|jpe?g|gif|ico|icns|webp|avif|heic|bmp|tiff?|mp[34]|avi|mpe?g|mov|wav|ogg|webm|woff2?|ttf|otf|eot|class|pyc|o|a|wasm|bin|exe|dylib|so|dll|jar|zip|tar|gz|tgz|7z|rar|xz|bz2|db|sqlite3?|docx?|xlsx?|pptx?)$/i
const privateName =
  /^(?:id_(?:rsa|dsa|ed25519|ecdsa)|credentials(?:\.json)?|secrets?\.(?:yml|yaml|json)|(?:package-lock|npm-shrinkwrap)\.json|pnpm-lock\.yaml)$/i
export const accepted = (s: string) => permitted(s) && !excluded.test(s) && !privateName.test(s)
export const validText = (s: string) =>
  !/[\x00-\x08\x0e-\x1f\x7f]/.test(s) && !/^-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/m.test(s)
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
