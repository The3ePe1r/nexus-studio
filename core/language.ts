import ts from 'typescript'
import {
  isScript,
  resolveLocal,
  type Sources,
  type Graph,
  type Link,
  type Query,
  type Issue,
  type SymbolInfo,
  type Wire,
} from './model'
import { propose, reaches } from './wiring'

const message = (d: ts.Diagnostic) => ts.flattenDiagnosticMessageText(d.messageText, ' ')
export const lineAt = (f: ts.SourceFile, offset: number) =>
  f.getLineAndCharacterOfPosition(offset).line + 1
export const isExported = (n: ts.FunctionDeclaration | ts.VariableStatement) =>
  !!n.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword) &&
  !n.modifiers.some((m) => m.kind === ts.SyntaxKind.DefaultKeyword)
export function functions(f: ts.SourceFile) {
  const result = new Map<
    string,
    { fn: ts.FunctionDeclaration | ts.ArrowFunction | ts.FunctionExpression; output: boolean }
  >()
  for (const n of f.statements) {
    if (ts.isFunctionDeclaration(n) && n.name && n.body)
      result.set(n.name.text, { fn: n, output: isExported(n) })
    if (ts.isVariableStatement(n))
      for (const d of n.declarationList.declarations) {
        if (
          ts.isIdentifier(d.name) &&
          d.initializer &&
          (ts.isArrowFunction(d.initializer) || ts.isFunctionExpression(d.initializer))
        )
          result.set(d.name.text, { fn: d.initializer, output: isExported(n) })
      }
  }
  return result
}
export function buttons(f: ts.SourceFile) {
  const result: (ts.JsxOpeningElement | ts.JsxSelfClosingElement)[] = []
  function visit(n: ts.Node) {
    if (
      (ts.isJsxOpeningElement(n) || ts.isJsxSelfClosingElement(n)) &&
      n.tagName.getText(f) === 'button'
    )
      result.push(n)
    ts.forEachChild(n, visit)
  }
  visit(f)
  return result
}
type FileAnalysis = { symbols: SymbolInfo[]; links: Link[]; issues: Issue[] }
export class Language {
  readonly service: ts.LanguageService
  readonly paths: Set<string>
  private rev = 0
  private versions = new Map<string, number>()
  private snapshots = new Map<string, ts.IScriptSnapshot>()
  private cache = new Map<string, FileAnalysis>()
  private dirty = new Set<string>()
  constructor(
    readonly files: Sources,
    libs: Sources = {},
  ) {
    this.paths = new Set(Object.keys(files))
    for (const [path, text] of Object.entries({ ...libs, ...files })) {
      if (!isScript(path)) continue
      this.snapshots.set('/' + path, ts.ScriptSnapshot.fromString(text))
      this.dirty.add(path)
    }
    const opts: ts.CompilerOptions = {
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.Preserve,
      module: ts.ModuleKind.ESNext,
      moduleResolution: ts.ModuleResolutionKind.Bundler,
      allowJs: true,
      checkJs: true,
      strict: true,
      allowImportingTsExtensions: true,
      types: [],
      skipLibCheck: true,
      noEmit: true,
    }
    this.service = ts.createLanguageService({
      getProjectVersion: () => String(this.rev),
      getCompilationSettings: () => opts,
      getCurrentDirectory: () => '/',
      getDefaultLibFileName: () => '/lib.es5.d.ts',
      getScriptFileNames: () => Array.from(this.snapshots.keys()),
      getScriptSnapshot: (p) => this.snapshots.get(p),
      getScriptVersion: (p) => String(this.versions.get(p) ?? 0),
      fileExists: (p) => this.snapshots.has(p),
      readFile: (p) => {
        const s = this.snapshots.get(p)
        return s?.getText(0, s.getLength())
      },
    })
  }
  get program() {
    return this.service.getProgram()!
  }
  file(path: string) {
    const f = this.program.getSourceFile('/' + path)
    if (!f || !this.paths.has(path))
      throw Error('Only JavaScript and TypeScript source files are supported.')
    return f
  }
  edit(files: Sources) {
    for (const [path, text] of Object.entries(files)) {
      if (!this.paths.has(path)) throw Error('Unknown file')
      if (this.files[path] === text) continue
      this.files[path] = text
      if (!isScript(path)) continue
      const id = '/' + path
      this.rev++
      this.versions.set(id, (this.versions.get(id) ?? 0) + 1)
      this.snapshots.set(id, ts.ScriptSnapshot.fromString(text))
      this.dirty.add(path)
    }
  }
  diagnostics(file: ts.SourceFile) {
    return [
      ...this.program.getSyntacticDiagnostics(file),
      ...this.program.getSemanticDiagnostics(file),
    ].filter((d) => d.code !== 7026 && !(d.code === 2307 && !message(d).includes("module '.")))
  }
  private analyze(path: string): FileAnalysis {
    const file = this.file(path),
      checker = this.program.getTypeChecker()
    const links: Link[] = [],
      symbols: SymbolInfo[] = []
    const issues = this.diagnostics(file).map((d) => ({
      path,
      line: lineAt(file, d.start ?? 0),
      message: 'TS' + d.code + ' · ' + message(d),
    }))
    const position = (node: ts.Node) => ({
      line: lineAt(file, node.getStart(file)),
      offset: node.getStart(file),
    })
    for (const [name, { fn, output }] of functions(file)) {
      const sig = checker.getSignatureFromDeclaration(fn)
      symbols.push({
        name,
        kind: /^[A-Z]/.test(name) ? 'component' : 'function',
        signature: sig ? checker.signatureToString(sig) : '',
        ...position(fn),
        output,
        input: !!fn.body && ts.isBlock(fn.body),
      })
    }
    for (const b of buttons(file))
      symbols.push({
        name: 'onClick',
        kind: 'event',
        signature: '<button>',
        ...position(b),
        input: true,
        output: false,
      })
    for (const node of file.statements) {
      if (
        (ts.isClassDeclaration(node) ||
          ts.isInterfaceDeclaration(node) ||
          ts.isTypeAliasDeclaration(node)) &&
        node.name
      )
        symbols.push({
          name: node.name.text,
          kind: ts.isClassDeclaration(node) ? 'class' : 'type',
          signature: '',
          ...position(node),
          output: false,
          input: false,
        })
      if (!ts.isImportDeclaration(node) || !ts.isStringLiteral(node.moduleSpecifier)) continue
      const spec = node.moduleSpecifier.text,
        to = resolveLocal(path, spec, this.paths)
      if (!to) continue
      const bind = node.importClause?.namedBindings
      const names = bind && ts.isNamedImports(bind) ? bind.elements.map((e) => e.name) : []
      if (node.importClause?.name) names.push(node.importClause.name)
      if (!names.length)
        links.push({
          from: path,
          to,
          name: spec,
          kind: 'import',
          line: position(node).line,
          definition: 1,
        })
      for (const id of names) {
        const sym = checker.getSymbolAtLocation(id)
        const def = sym && checker.getAliasedSymbol(sym).declarations?.[0]
        links.push({
          from: path,
          to,
          name: id.text,
          kind: 'import',
          line: position(node).line,
          definition: def ? lineAt(def.getSourceFile(), def.getStart()) : 1,
        })
      }
    }
    function visit(n: ts.Node) {
      const expr = ts.isCallExpression(n)
        ? n.expression
        : ts.isJsxOpeningElement(n) || ts.isJsxSelfClosingElement(n)
          ? n.tagName
          : null
      if (expr && (ts.isIdentifier(expr) || ts.isPropertyAccessExpression(expr))) {
        let sym = checker.getSymbolAtLocation(expr)
        if (sym && sym.flags & ts.SymbolFlags.Alias) sym = checker.getAliasedSymbol(sym)
        const def = sym?.valueDeclaration
        if (def) {
          const src = def.getSourceFile(),
            to = src.fileName.slice(1)
          if (to !== path && links.some((l) => l.to === to))
            links.push({
              from: path,
              to,
              name: expr.getText(file),
              kind: ts.isCallExpression(n) ? 'call' : 'component',
              line: position(expr).line,
              definition: lineAt(src, def.getStart()),
            })
        }
      }
      ts.forEachChild(n, visit)
    }
    visit(file)
    return { links, symbols, issues }
  }
  graph(): Graph {
    const reverse = new Map<string, Set<string>>()
    for (const [path, info] of this.cache)
      for (const l of info.links) {
        if (!reverse.has(l.to)) reverse.set(l.to, new Set())
        reverse.get(l.to)!.add(path)
      }
    for (const path of this.dirty) for (const user of reverse.get(path) ?? []) this.dirty.add(user)
    for (const path of this.dirty)
      if (this.paths.has(path) && isScript(path)) {
        try {
          this.cache.set(path, this.analyze(path))
        } catch (e) {
          this.cache.set(path, {
            links: [],
            symbols: [],
            issues: [{ path, line: 1, message: 'Analysis failed: ' + String(e) }],
          })
        }
      }
    this.dirty.clear()
    const graph: Graph = { links: [], symbols: {}, issues: [] }
    for (const [path, info] of this.cache) {
      graph.symbols[path] = info.symbols
      graph.issues.push(...info.issues)
      graph.links.push(
        ...info.links.map((l) => ({ ...l, error: info.issues.find((i) => i.line === l.line)?.message })),
      )
    }
    const routes = new Map<string, string[]>()
    for (const l of graph.links) {
      if (!routes.has(l.from)) routes.set(l.from, [])
      routes.get(l.from)!.push(l.to)
    }
    for (const l of graph.links) if (reaches(routes, l.to, l.from)) l.error = 'Circular dependency'
    return graph
  }
  wire(w: Wire) {
    return propose(this, w)
  }
  query(q: Query) {
    const p = '/' + q.path
    if (q.type === 'complete')
      return (
        this.service
          .getCompletionsAtPosition(p, q.pos, {})
          ?.entries.slice(0, 2000)
          .map((e) => e.name) ?? []
      )
    const items =
      q.type === 'definition'
        ? this.service.getDefinitionAtPosition(p, q.pos)
        : this.service.getReferencesAtPosition(p, q.pos)
    return (items ?? [])
      .filter((i) => this.paths.has(i.fileName.slice(1)))
      .map((i) => ({
        path: i.fileName.slice(1),
        line: lineAt(this.file(i.fileName.slice(1)), i.textSpan.start),
        offset: i.textSpan.start,
      }))
  }
}
