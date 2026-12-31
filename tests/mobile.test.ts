import test from 'node:test'
import assert from 'node:assert/strict'
import { zipSync, strToU8 } from 'fflate'
import { pinch } from '../core/gesture'
import { editCopy } from '../core/copies'
import { readZip, zipLimit } from '../core/zip'
import { archiveCopies } from '../core/portable'
import { initial, restore } from '../core/workspace'
import { limits } from '../core/model'

test('two fingers zoom around a moving midpoint and respect camera limits', () => {
  const camera = { zoom: 0.5, center: { x: 400, y: -100 } }
  const origin = { x: 120, y: 220 }
  const zoom = pinch(
    camera,
    origin,
    [
      { x: 60, y: 120 },
      { x: 160, y: 120 },
    ],
    [
      { x: 80, y: 150 },
      { x: 280, y: 150 },
    ],
  )
  assert.deepEqual(zoom, { zoom: 1, center: { x: 320, y: -230 } })
  for (const [x, z] of [
    [0, 0.14],
    [5000, 2.1],
  ]) {
    const zero = { x: 0, y: 0 }
    const result = pinch(camera, zero, [zero, { x: 10, y: 0 }], [zero, { x, y: 0 }])
    assert.equal(result.zoom, z)
    assert.ok(Number.isFinite(result.center.x))
  }
})
test('browser ZIP round trip preserves text, paths, BOM, Unicode and CRLF', () => {
  const files = {
    'main.ts': '\ufeffexport const answer = 42\r\n',
    'docs/سلام.md': '# سلام',
    'empty.py': '',
  }
  const project = readZip(archiveCopies(files), 'Orbit.zip')
  assert.equal(project.name, 'Orbit')
  assert.deepEqual({ ...project.files }, files)
  const zipped = zipSync({
    'foo.js': strToU8('hello'.repeat(30000)),
    'secret.key': strToU8('secret'),
    'node_modules/x.js': strToU8('bad'),
    'binary.xyz': Uint8Array.of(0, 254),
    'ignored.ts': new Uint8Array(limits.file + 1),
  })
  const result = readZip(zipped, 'test.zip')
  assert.deepEqual({ ...result.files }, { 'foo.js': 'hello'.repeat(30000) })
  assert.equal(result.skipped, 4)
})
test('rejects unsafe, corrupt, truncated, oversized and conflicting ZIPs', () => {
  for (const bad of [
    '../foo.ts',
    'src/../../a',
    'C:/outside.js',
    '/root',
    'src\\x.ts',
    'Main.ts',
    'main.ts/nested',
  ]) {
    const zip = zipSync({ 'main.ts': strToU8('ok'), [bad]: strToU8('x') })
    assert.throws(() => readZip(zip, 'test.zip'))
  }
  const archive = archiveCopies({ 'a.ts': 'const yes = 1' })
  assert.throws(() => readZip(archive.subarray(0, -2), 'short.zip'))
  archive[34] ^= 1
  assert.throws(() => readZip(archive, 'broken.zip'))
  const small = zipSync({ 'big.ts': strToU8('a'.repeat(40000)) })
  const view = new DataView(small.buffer)
  view.setUint32(view.getUint32(small.length - 6, true) + 24, 1, true)
  assert.throws(() => readZip(small, 'lie.zip'), /listed size/)
  assert.throws(() => readZip(new Uint8Array(zipLimit + 1), 'huge.zip'))
})
test('create, move and delete across workspaces without altering original code or losing views', () => {
  const files = { 'src/main.ts': 'import "./lib"', 'src/lib.ts': 'export {}' }
  const layout = initial(files, 800, 550)
  layout.boards.push(structuredClone(layout.boards[0]))
  layout.boards[1].closed = [{ ...layout.boards[0].panes[0], id: 'closed' }]
  assert.equal(editCopy(files, layout, 'src/main.ts', null).layout.boards[0].panes[0].path, 'src/lib.ts')
  const moved = editCopy(files, layout, 'src/main.ts', 'pages/app.ts')
  assert.equal(moved.files['pages/app.ts'], files['src/main.ts'])
  assert.equal(moved.layout.boards[1].closed?.[0].path, 'pages/app.ts')
  assert.equal(layout.boards[0].panes[0].path, 'src/main.ts')
  const added = editCopy(moved.files, moved.layout, null, 'tests/one.ts')
  assert.equal(added.layout.boards[0].panes.at(-1)?.path, 'tests/one.ts')
  const deleted = editCopy(added.files, added.layout, 'pages/app.ts', null)
  assert.equal(deleted.layout.boards[1].closed?.length, 0)
  assert.equal(deleted.layout.boards[0].panes.length, 1)
  assert.deepEqual(
    restore(JSON.stringify(deleted.layout), deleted.files),
    JSON.parse(JSON.stringify(deleted.layout)),
  )
  for (const path of [
    'src',
    '../x',
    'a/b/.env',
    'a/constructor',
    '__proto__',
    'src/lib.ts/a',
    'src/LIB.ts',
    'folder//file.ts',
    'node_modules/test.js',
    'credentials.json',
  ]) {
    assert.throws(() => editCopy(files, layout, null, path))
  }
  assert.throws(() => editCopy({ 'a.ts': '' }, layout, 'a.ts', null))
})
