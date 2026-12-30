import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Language } from '../core/language'
import { batch, initial, restore, level, arrange, modules } from '../core/workspace'
import { ProjectRoot } from '../desktop/project'
import { createRequire } from 'node:module'
const req = createRequire(import.meta.url)
const libs = Object.fromEntries(
  ['lib.es5.d.ts', 'lib.es2015.promise.d.ts', 'lib.dom.d.ts'].map((p) => [
    p,
    readFileSync(req.resolve('typescript/lib/' + p), 'utf8'),
  ]),
)
test('React sample, navigation, validation, apply, graph and undo', async () => {
  const { files } = await (await ProjectRoot.select('example')).scan(true)
  const e = new Language({ ...files }, libs)
  const source = 'src/api/auth.ts',
    target = 'src/components/Button.tsx',
    form = 'src/components/LoginForm.tsx'
  const g = e.graph()
  assert.deepEqual(g.issues, [])
  assert.equal(g.links.filter((l) => l.kind === 'call' && l.from === form).length, 2)
  const pos = files[form].indexOf("login('Alex'") + 1
  assert.equal((e.query({ type: 'definition', path: form, pos })[0] as { path: string }).path, source)
  assert.ok(e.query({ type: 'references', path: form, pos }).length >= 3)
  const w = { source, name: 'login', target, input: 'onClick' }
  assert.throws(
    () => e.wire({ ...w, source: 'src/lib/session.ts', name: 'saveSession' }),
    /Missing argument/,
  )
  assert.throws(() => e.wire({ ...w, target: form }), /already has/)
  const patch = e.wire(w)
  assert.equal(e.files[target], files[target])
  const changed = batch(files, patch)
  assert.match(changed[target], /onClick=\{\(\) => login\(\)\}/)
  e.edit(changed)
  assert.ok(e.graph().links.some((l) => l.kind === 'call' && l.from === target))
  e.edit(batch(changed, patch, true))
  assert.deepEqual(
    e.graph().links.filter((l) => l.from === target),
    [],
  )
  e.edit({ [target]: 'export function invalid( {' })
  assert.ok(e.graph().issues.length)
  assert.throws(() => e.wire(w), /existing error/)
})
test('parameter types, aliases, cycles, direct calls, stale preview and import', () => {
  const source = 'a.ts',
    target = 'b.ts',
    w = { source, target, name: 'save', input: 'run' }
  const e = new Language({
    [source]: 'export function save(id:number){}',
    [target]: 'export function run(id:string){}',
  })
  assert.throws(() => e.wire(w), /Type mismatch/)
  e.edit({ [target]: 'export function run(id:number){}' })
  assert.match(e.wire(w)[0].after, /save\(id\)/)
  assert.doesNotMatch(e.wire({ ...w, input: '@import' })[0].after, /save\(id\)/)
  const patch = e.wire(w)
  e.edit({
    [source]: "import {run} from './b';export function save(id:number){}",
    [target]: "import {save as s} from './a';export function run(id:number){s(id)}",
  })
  assert.throws(() => e.wire(w), /Circular/)
  assert.ok(e.graph().links.some((l) => l.kind === 'call' && l.error === 'Circular dependency'))
  assert.throws(() => batch(e.files, patch), /buffer changed/)
})
test('JavaScript and atomic multi-buffer undo', () => {
  const e = new Language({ 'a.js': 'export const start = () => 1', 'b.js': 'export function go() {}' })
  const patch = e.wire({ source: 'a.js', target: 'b.js', name: 'start', input: 'go' })
  const all = [...patch, { path: 'a.js', before: e.files['a.js'], after: '// edit' }]
  const changed = batch(e.files, all)
  assert.deepEqual(batch(changed, all, true), e.files)
  assert.throws(() => batch({ ...changed, 'a.js': 'newer' }, all, true))
  assert.equal(changed['b.js'], patch[0].after)
})
test('layout persists positions, prunes missing files and models zoom levels', () => {
  const files = { 'a.ts': '', 'b.ts': '' }
  const layout = initial(files, 1180, 800)
  const p = layout.boards[0].panes[0]
  layout.boards[0].panes = arrange([p, { ...p, id: crypto.randomUUID(), path: 'b.ts' }])
  assert.equal(modules(layout.boards[0].panes).length, 1)
  assert.deepEqual(restore(JSON.stringify(layout), files), layout)
  assert.equal(restore(JSON.stringify(layout), { 'a.ts': '' })!.boards[0].panes.length, 1)
  assert.deepEqual([0.2, 0.6, 1].map(level), ['modules', 'files', 'code'])
})
test('wiring preserves CRLF, directives, comments and imports without duplicating them', () => {
  const source = 'lib/job.ts',
    target = 'views/index.ts'
  const text = "'use client'\r\n// retained\r\nexport function run() {\r\n  // entry\r\n}\r\n"
  const e = new Language({ [source]: 'export function job() {}', [target]: text })
  const w = { source, target, name: 'job', input: 'run' }
  const imp = e.wire({ ...w, input: '@import' })[0].after
  assert.ok(imp.startsWith("'use client'\r\n"))
  assert.ok(imp.includes('// retained'))
  assert.ok(!imp.replaceAll('\r\n', '').includes('\n'))
  e.edit({ [target]: imp })
  const body = e.wire(w)[0].after
  assert.equal(body.split('import').length, 2)
  assert.ok(body.includes('// entry'))
  assert.throws(() => e.wire({ ...w, input: '@import' }), /already exists/)
})
test('shadowed calls, unresolved references and unsupported targets fail closed', () => {
  const source = 'a.ts',
    target = 'b.ts'
  const e = new Language({
    [source]: 'export function go(){}',
    [target]: 'export function run(go: string) {}',
  })
  const w = { source, target, name: 'go', input: 'run' }
  assert.throws(() => e.wire(w), /shadowed/)
  e.edit({ [target]: "import { abs } from './missing';export function run(){}" })
  assert.ok(e.graph().issues.length)
  assert.throws(() => e.wire(w), /existing error/)
  e.edit({ [target]: 'export const run = () => 1' })
  assert.throws(() => e.wire(w), /block body/)
})

test('wire routing respects selection, visibility and real import edges', async () => {
  const { routes } = await import('../core/graph')
  const { board, createPane } = await import('../core/workspace')
  const files = {
    'a.ts': "import { f } from './b'; f()",
    'b.ts': 'export function f() {}',
    'c.ts': 'export const x = 0',
  }
  const engine = new Language(files)
  const panes = Object.keys(files).map((p, i) => createPane(p, i * 600, 0))
  const layout = board('Test', panes, 1400, 800)
  const graph = engine.graph()
  assert.equal(routes(layout, graph)[0].links.length, 2)
  layout.filter = 'selected'
  layout.active = panes[2].id
  assert.equal(routes(layout, graph).length, 0)
  layout.filter = 'off'
  layout.active = panes[0].id
  assert.equal(routes(layout, graph).length, 0)
  engine.edit({ 'a.ts': 'export const a = 1' })
  layout.filter = 'all'
  assert.equal(routes(layout, engine.graph()).length, 0)
})
