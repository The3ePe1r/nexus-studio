import { test } from 'node:test'
import assert from 'node:assert/strict'
import { routes } from '../core/graph'
import { board, createPane, restore, level } from '../core/workspace'
import { indexFolders, readExplorer } from '../core/explorer'
import {
  neighbors,
  traceBoard,
  reviseBoard,
  dropPosition,
  dropView,
  filePane,
  closeView,
  reopenView,
  sourceOffset,
  editorOffset,
} from '../core/navigation'
import type { Graph, Link } from '../core/model'

const edge = (from: string, to: string, kind: Link['kind'] = 'import'): Link => ({
  from,
  to,
  kind,
  name: 'f',
  line: kind === 'call' ? 14 : 2,
  definition: 3,
})
const graph: Graph = {
  symbols: {},
  issues: [],
  links: [
    edge('a.ts', 'b.ts'),
    edge('a.ts', 'b.ts', 'call'),
    edge('c.ts', 'b.ts'),
    edge('b.ts', 'a.ts'),
    edge('b.ts', 'd.ts'),
    edge('z.ts', 'c.ts'),
  ],
}

test('dependency trace groups sites per direction and keeps both sides of cycles', () => {
  const near = neighbors(graph, 'b.ts')
  assert.deepEqual(
    near.users.map((n) => n.path),
    ['a.ts', 'c.ts'],
  )
  assert.deepEqual(
    near.users[0].links.map((l) => l.line),
    [2, 14],
  )
  assert.deepEqual(
    near.dependencies.map((n) => n.path),
    ['a.ts', 'd.ts'],
  )
  const trace = traceBoard('b.ts', near, ['Trace · b'], 1400, 850)
  assert.equal(trace.name, 'Trace · b 2')
  assert.equal(trace.active, trace.panes[0].id)
  assert.deepEqual(
    trace.panes.map((p) => p.path),
    ['b.ts', 'a.ts', 'c.ts', 'd.ts'],
  )
  assert.equal(new Set(trace.panes.map((p) => p.id)).size, 4)
  assert.deepEqual(neighbors(graph, 'lonely.ts'), { users: [], dependencies: [] })
})
test('actual routes allocate distinct ports for callers and imports on a shared edge', () => {
  const b = createPane('b.ts', 600, 100)
  const view = board('demo', [b, createPane('c.ts', 0, 600), createPane('a.ts', 0, 0)], 1200, 900)
  const links = routes(view, graph)
  const ports = links.map((r) => (r.a === b ? r.start : r.end))
  assert.equal(ports.length, 3)
  assert.equal(new Set(ports.map((v) => v.y)).size, 3)
  assert.ok(ports.every((v) => v.x === b.x && v.y > b.y && v.y < b.y + b.h))
  assert.ok(
    links.find((r) => r.a.path === 'c.ts')!.end.y > links.find((r) => r.a.path === 'a.ts')!.end.y,
  )
})
test('drop coordinates invert zoom and pan with grid snap and leave other views untouched', () => {
  const a = createPane('a.ts')
  const view = { ...board('A', [a], 1000, 800), center: { x: 50, y: -40 }, zoom: 0.5, snap: true }
  const pos = dropPosition(view, { x: 590, y: 335 }, 1000, 800)
  assert.deepEqual(pos, { x: 192, y: -192 })
  const b = filePane('a.ts', 'hello', pos)
  const updated = dropView(view, b, 1000, 800)
  assert.notEqual(a.id, b.id)
  assert.equal(updated.active, b.id)
  assert.deepEqual(updated.panes, [a, b])
  assert.equal(view.panes.length, 1)
  assert.equal(level(updated.zoom!), 'code')
  assert.equal(filePane('a.json', '{}', pos).panel, true)
})
test('reopen restores geometry by view ID, persists the stack and excludes removed project files', () => {
  const a = createPane('a.ts'),
    b = createPane('b.ts', 500, 450)
  const view = board('demo', [a, b], 1400, 900)
  const one = { ...view, ...closeView(view, a.id) }
  const two = { ...one, ...closeView(one, b.id) }
  const saved = JSON.stringify({ index: 0, boards: [two] })
  const restored = restore(saved, { 'a.ts': 'ok' })!.boards[0]
  assert.deepEqual(restored.closed, [a])
  assert.equal(restored.active, '')
  assert.deepEqual(reopenView(restored, 1200, 800).panes, [{ ...a, collapsed: false }])
  assert.deepEqual(reopenView(two, 1200, 800).panes, [{ ...b, collapsed: false }])
  assert.deepEqual(reopenView(view, 1200, 800), {})
  assert.deepEqual(closeView(view, 'missing'), {})
})
test('starred files are deduplicated and scoped to the current project index', () => {
  const prefs = JSON.stringify({ stars: ['a.ts', '../x.ts', 'gone.ts', 'a.ts', 'sub/b.ts'] })
  assert.deepEqual(readExplorer(prefs, indexFolders(['a.ts', 'sub/b.ts'])).stars, ['a.ts', 'sub/b.ts'])
  assert.deepEqual(readExplorer('{"stars":5}', indexFolders([])).stars, [])
})
test('TypeScript offsets and CodeMirror offsets agree across CRLF, LF, and UTF-16', () => {
  const text = '💡\r\nfoo\nbar\r\n\r\nf()'
  const doc = text.replace(/\r\n/g, '\n')
  for (let pos = 0; pos <= doc.length; pos++) {
    const off = sourceOffset(text, pos)
    assert.equal(text.slice(0, off).replace(/\r\n/g, '\n'), doc.slice(0, pos))
    assert.equal(editorOffset(text, off), pos)
  }
  assert.equal(sourceOffset(text, doc.indexOf('f()')), text.indexOf('f()'))
})

test('legacy cloned workspaces get independent view IDs while preserving their active panes', () => {
  const view = board('demo', [createPane('a.ts')], 900, 700)
  const migrated = restore(JSON.stringify({ boards: [view, { ...view, name: 'copy' }], index: 1 }), {
    'a.ts': '',
  })!
  const [first, second] = migrated.boards
  assert.equal(first.active, view.active)
  assert.notEqual(first.active, second.active)
  assert.equal(second.active, second.panes[0].id)
})

test('restoring duplicate IDs keeps both file windows addressable', () => {
  const first = createPane('a.ts')
  const view = board('demo', [first, { ...first, path: 'b.ts' }], 1000, 800)
  const { panes, active } = restore(JSON.stringify({ boards: [view], index: 0 }), {
    'a.ts': '',
    'b.ts': '',
  })!.boards[0]
  assert.deepEqual(
    panes.map((p) => p.path),
    ['a.ts', 'b.ts'],
  )
  assert.equal(active, first.id)
  assert.notEqual(panes[0].id, panes[1].id)
})

test('closing a temporary view returns to the previous active view, independent of pane order', () => {
  const a = createPane('a.ts'),
    b = createPane('a.ts'),
    c = createPane('c.ts')
  const view = board('demo', [a, b, c], 1200, 800)
  const dropped = reviseBoard(view, dropView(view, createPane('d.ts'), 1200, 800))
  const next = reviseBoard(dropped, closeView(dropped, dropped.active))
  assert.equal(next.active, a.id)
  const other = reviseBoard(reviseBoard(next, { active: b.id }), { active: c.id })
  assert.equal(reviseBoard(other, closeView(other, c.id)).active, b.id)
  assert.deepEqual(other.panes, [a, b, c])
})
