import { LanguageDescription as Description, type LanguageSupport } from '@codemirror/language'
import { languages } from '@codemirror/language-data'
import { nameOf } from './model'

export const plain = 'Plain text'
export const catalog = [
  ...languages,
  Description.of({
    name: 'Svelte',
    extensions: ['svelte'],
    load: async () => (await import('@replit/codemirror-lang-svelte')).svelte(),
  }),
].sort((a, b) => a.name.localeCompare(b.name))
const named = new Map(catalog.map((d) => [d.name, d]))
export function syntax(name: string) {
  return named.get(name)
}
const extra: Record<string, string> = {
  astro: 'HTML',
  razor: 'HTML',
  cshtml: 'HTML',
  ejs: 'HTML',
  erb: 'HTML',
  hbs: 'HTML',
  njk: 'Jinja',
  twig: 'Jinja',
  mjs: 'JavaScript',
  cjs: 'JavaScript',
  mts: 'TypeScript',
  cts: 'TypeScript',
  mdx: 'Markdown',
  mdoc: 'Markdown',
  jsonc: 'JSON',
  json5: 'JSON',
  webmanifest: 'JSON',
  ipynb: 'JSON',
  gradle: 'Groovy',
  kts: 'Kotlin',
  pyw: 'Python',
  pyi: 'Python',
  rake: 'Ruby',
  gemspec: 'Ruby',
  bash: 'Shell',
  zsh: 'Shell',
  fish: 'Shell',
  vue: 'Vue',
  proto: 'ProtoBuf',
  xaml: 'XML',
  svg: 'XML',
  plist: 'XML',
  csproj: 'XML',
  fsproj: 'XML',
  axaml: 'XML',
  rs: 'Rust',
  sbt: 'Scala',
  cu: 'C++',
  cuh: 'C++',
  sass: 'Sass',
  sh: 'Shell',
  sql: 'SQL',
  yml: 'YAML',
}
const interpreter: Record<string, string> = {
  python: 'Python',
  pypy: 'Python',
  bash: 'Shell',
  sh: 'Shell',
  dash: 'Shell',
  ksh: 'Shell',
  zsh: 'Shell',
  node: 'JavaScript',
  deno: 'TypeScript',
  bun: 'TypeScript',
  ruby: 'Ruby',
  perl: 'Perl',
  php: 'PHP',
  lua: 'Lua',
  swift: 'Swift',
  rscript: 'R',
  pwsh: 'PowerShell',
}
export function detect(path: string, text = '') {
  const file = nameOf(path)
  if (/^(?:Dockerfile|Containerfile)(?:\..*)?$/i.test(file)) return 'Dockerfile'
  if (/^(?:Gemfile|Rakefile|Podfile|Fastfile)$/.test(file)) return 'Ruby'
  if (/\.component\.html$/i.test(file)) return 'Angular Template'
  if (/\.blade\.php$/i.test(file)) return 'PHP'
  const ext = file.split('.').at(-1)!.toLowerCase()
  if (file.includes('.') && Object.hasOwn(extra, ext) && extra[ext]) return extra[ext]
  const desc =
    Description.matchFilename(languages, file) ?? Description.matchFilename(catalog, file.toLowerCase())
  if (desc) return desc.name
  const first = text.slice(0, 180).split('\n')[0]
  const cmd = /^#!\s*(?:\S*\/)?(?:env\s+(?:-S\s+)?)?([a-z]+)/i.exec(first)?.[1]?.toLowerCase()
  return cmd && Object.hasOwn(interpreter, cmd) ? interpreter[cmd] : plain
}
export function readModes(raw: string | null, files: Record<string, string>): Record<string, string> {
  try {
    return Object.fromEntries(
      Object.entries(JSON.parse(raw ?? '{}') as Record<string, string>).filter(
        ([path, name]) => Object.hasOwn(files, path) && (name === plain || named.has(name)),
      ),
    )
  } catch {
    return {}
  }
}
export type Entry = { name: string; line: number; kind: string }
const types = new Map(
  Object.entries({
    FunctionDefinition: 'function',
    FunctionDeclaration: 'function',
    FunctionItem: 'function',
    FunctionDecl: 'function',
    MethodDeclaration: 'method',
    MethodDecl: 'method',
    MethodDefinition: 'method',
    ClassDeclaration: 'class',
    ClassDefinition: 'class',
    ClassSpecifier: 'class',
    StructItem: 'struct',
    TypeSpec: 'type',
    EnumItem: 'enum',
    InterfaceDeclaration: 'interface',
    TraitItem: 'trait',
    TypeAliasItem: 'type',
    OpenTag: 'element',
    SelfClosingTag: 'element',
  }),
)
// Walk declaration nodes only. A tag or function is a navigation target, never evidence of a wire.
export function outline(support: LanguageSupport, text: string) {
  const entries: Entry[] = []
  let offset = 0,
    line = 1
  support.language.parser.parse(text).iterate({
    enter(ref) {
      const kind = types.get(ref.name)
      if (!kind || entries.length >= 200) return
      const node = ref.node
      const id =
        node.getChild('FunctionDeclarator')?.getChild('Identifier') ??
        [
          'VariableName',
          'TypeIdentifier',
          'BoundIdentifier',
          'Definition',
          'DefName',
          'VariableDefinition',
          'PropertyDefinition',
          'Name',
          'TagName',
          'Identifier',
        ]
          .map((name) => node.getChild(name))
          .find(Boolean)
      if (!id) return
      while (offset < id.from) if (text.charCodeAt(offset++) === 10) line++
      entries.push({ kind, line, name: text.slice(id.from, id.to) })
    },
  })
  return entries
}
