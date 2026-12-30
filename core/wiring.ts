import ts from 'typescript'
import { relativePath, type Wire, type Change } from './model'
import { buttons, functions, type Language } from './language'

export function reaches(routes: Map<string, string[]>, start: string, end: string) {
  const seen = new Set<string>([start])
  for (const p of seen) {
    if (p === end) return true
    for (const x of routes.get(p) ?? []) seen.add(x)
  }
  return false
}
const fail = (msg: string): never => {
  throw new Error(msg)
}
// Only add nodes at syntax boundaries. Printing the entire file would discard local formatting.
export function propose(engine: Language, w: Wire): Change[] {
  const { source, name, target, input } = w
  if (target === source) throw Error('Choose a different file for the input.')
  const from = engine.file(source),
    to = engine.file(target)
  const graph = engine.graph(),
    routes = new Map<string, string[]>()
  for (const l of graph.links) {
    if (!routes.has(l.from)) routes.set(l.from, [])
    routes.get(l.from)!.push(l.to)
  }
  if (reaches(routes, source, target))
    throw Error('Circular dependency. This output already depends on the target.')
  for (const file of [from, to]) {
    const error = engine.diagnostics(file)[0]
    if (error)
      throw Error(
        'Resolve the existing error first. ' + ts.flattenDiagnosticMessageText(error.messageText, ' '),
      )
  }
  const selected = functions(from).get(name)
  if (!selected?.output || from.isDeclarationFile || to.isDeclarationFile)
    throw Error('Select a named function export with an implementation.')
  const fn = selected.fn
  if (
    fn.typeParameters ||
    fn.asteriskToken ||
    fn.parameters.some((p) => !ts.isIdentifier(p.name) || p.name.text === 'this' || p.dotDotDotToken)
  )
    throw Error('Generic, generator, rest and destructured signatures are not supported.')
  const checker = engine.program.getTypeChecker(),
    factory = ts.factory
  const before = to.text,
    nl = before.includes('\r\n') ? '\r\n' : '\n'
  const printer = ts.createPrinter({
    newLine: nl === '\n' ? ts.NewLineKind.LineFeed : ts.NewLineKind.CarriageReturnLineFeed,
  })
  const print = (node: ts.Node) => printer.printNode(ts.EmitHint.Unspecified, node, to)
  const edits: { at: number; text: string }[] = []
  const existing = to.statements.filter(ts.isImportDeclaration)
  const spec = relativePath(target, source)
  const symbol = checker
    .getSymbolsInScope(to, ts.SymbolFlags.Value | ts.SymbolFlags.Alias | ts.SymbolFlags.Type)
    .find((s) => s.name === name)
  let imported = false
  if (symbol) {
    const decl = symbol.declarations?.[0]
    imported =
      !!decl &&
      ts.isImportSpecifier(decl) &&
      !decl.isTypeOnly &&
      !decl.parent.parent.isTypeOnly &&
      checker.getAliasedSymbol(symbol).valueDeclaration?.getSourceFile() === from &&
      checker.getAliasedSymbol(symbol).name === name
    if (!imported) throw Error('Name collision. The target already declares ' + name + '.')
  }
  if (!imported) {
    const imp = factory.createImportDeclaration(
      undefined,
      factory.createImportClause(
        false,
        undefined,
        factory.createNamedImports([
          factory.createImportSpecifier(false, undefined, factory.createIdentifier(name)),
        ]),
      ),
      factory.createStringLiteral(spec, true),
    )
    const first = to.statements.find(
      (s) => !(ts.isExpressionStatement(s) && ts.isStringLiteral(s.expression)),
    )
    if (!first) throw Error('Choose a non-empty module as the target.')
    if (!ts.isExternalModule(to) && !existing.length)
      throw Error('Only ES module targets are supported.')
    const at = first.getStart(to)
    edits.push({ at, text: print(imp) + nl })
  } else if (input === '@import') throw Error('This import already exists.')
  if (input !== '@import') {
    const click = input === 'onClick'
    const host = click ? undefined : functions(to).get(input)?.fn
    const args: ts.Identifier[] = []
    if (!click && (!host || !host.body || !ts.isBlock(host.body)))
      throw Error('Choose a function with a block body.')
    if (host?.parameters.some((p) => p.name.getText() === name))
      throw Error('The output name is shadowed by a parameter.')
    for (const [i, p] of fn.parameters.entries()) {
      if (p.questionToken || p.initializer) {
        if (fn.parameters.slice(i + 1).some((l) => !l.questionToken && !l.initializer))
          fail('Optional arguments before required arguments are unsupported.')
        break
      }
      const arg = host?.parameters.find(
        (a) => ts.isIdentifier(a.name) && a.name.text === p.name.getText(),
      )
      const expected = checker.getTypeAtLocation(p)
      const need = p.name.getText() + ': ' + checker.typeToString(expected)
      if (!arg) throw Error('Missing argument ' + need + '. No matching parameter is in scope.')
      const actual = checker.getTypeAtLocation(arg)
      if (
        (actual.flags | expected.flags) & (ts.TypeFlags.Any | ts.TypeFlags.Unknown) ||
        !checker.isTypeAssignableTo(actual, expected)
      )
        throw Error(
          'Type mismatch. Expected ' + need + ', received ' + checker.typeToString(actual) + '.',
        )
      args.push(factory.createIdentifier(p.name.getText()))
    }
    const call = factory.createCallExpression(factory.createIdentifier(name), undefined, args)
    if (click) {
      const nodes = buttons(to)
      if (nodes.length !== 1) throw Error('onClick needs exactly one native <button> in the file.')
      const b = nodes[0]
      if (
        b.attributes.properties.some((a) => ts.isJsxSpreadAttribute(a) || a.name.getText() === 'onClick')
      )
        throw Error('This button already has onClick or a spread. Existing handlers are never replaced.')
      const arrow = factory.createArrowFunction(
        undefined,
        undefined,
        [],
        undefined,
        factory.createToken(ts.SyntaxKind.EqualsGreaterThanToken),
        call,
      )
      const attr = factory.createJsxAttribute(
        factory.createIdentifier('onClick'),
        factory.createJsxExpression(undefined, arrow),
      )
      edits.push({ at: b.attributes.end, text: ' ' + print(attr) })
    } else if (host?.body && ts.isBlock(host.body)) {
      const body = host.body
      const first = body.statements.find(
        (n) => !(ts.isExpressionStatement(n) && ts.isStringLiteral(n.expression)),
      )
      const at = first ? first.getStart(to) : body.getLastToken(to)!.getStart(to)
      const indent = before.slice(before.lastIndexOf('\n', at - 1) + 1, at).match(/^\s*/)?.[0] ?? ''
      edits.push({
        at,
        text:
          (first ? '' : nl + indent + '  ') +
          print(factory.createExpressionStatement(call)) +
          nl +
          indent,
      })
    }
  }
  let after = before
  for (const e of edits.sort((a, b) => b.at - a.at))
    after = after.slice(0, e.at) + e.text + after.slice(e.at)
  // Type-check a temporary snapshot, then restore even on failure. No project I/O.
  try {
    engine.edit({ [target]: after })
    const updated = engine.file(target)
    const error = engine.diagnostics(updated)[0]
    if (error) fail('Invalid change. ' + ts.flattenDiagnosticMessageText(error.messageText, ' '))
    const related = (links: typeof graph.links) =>
      links.filter(
        (l) =>
          l.from === target &&
          l.to === source &&
          l.name === name &&
          l.kind === (input === '@import' ? 'import' : 'call'),
      ).length
    if (related(engine.graph().links) !== related(graph.links) + 1)
      fail('Cannot verify the new binding. Check for a shadowed name or ambiguous import.')
  } finally {
    engine.edit({ [target]: before })
    engine.graph()
  }
  return [{ path: target, before, after }]
}
