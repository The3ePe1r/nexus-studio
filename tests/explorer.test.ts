import { test } from 'node:test'
import assert from 'node:assert/strict'
import { indexFolders, readExplorer, constrain, landing, reserve } from '../core/explorer'
const index = indexFolders([
  'src/ui/view10.ts',
  'src/ui/view2.ts',
  'src/ui2/view2.ts',
  'src/a.ts',
  'README.md',
  'tests/view.test.ts',
])
test('folder contents preserve each path and count descendants without prefix collisions', () => {
  assert.deepEqual(index.get('')?.children, ['src', 'tests'])
  assert.deepEqual(index.get('src')?.files, ['src/a.ts'])
  assert.deepEqual(index.get('src')?.children, ['src/ui', 'src/ui2'])
  assert.deepEqual(index.get('src/ui')?.descendants, ['src/ui/view2.ts', 'src/ui/view10.ts'])
  assert.equal(index.get('src')?.descendants.length, 4)
  assert.equal(index.get('')?.descendants.length, 6)
  assert.deepEqual(indexFolders([]).get(''), { children: [], files: [], descendants: [] })
})
test('folder navigation restores only existing directories and safe coordinates', () => {
  const fallback = readExplorer(null, index, 'src/a.ts')
  assert.equal(fallback.path, 'src')
  assert.equal(readExplorer(null, index, 'README.md').path, '')
  assert.deepEqual(readExplorer('{', index, 'src/a.ts'), fallback)
  assert.deepEqual(
    readExplorer('{"path":"../other","dock":"whatever","point":{"x":3}}', index, 'src/a.ts'),
    fallback,
  )
  const saved = { ...fallback, dock: 'right', path: 'src/ui', tree: true }
  assert.deepEqual(readExplorer(JSON.stringify(saved), index), saved)
})
test('a docked explorer reserves space and a floating one stays within resized bounds', () => {
  const state = readExplorer(null, index)
  assert.equal(reserve(state), 264)
  assert.equal(reserve({ ...state, collapsed: true }), 0)
  assert.equal(reserve({ ...state, dock: 'free' }), 0)
  assert.deepEqual(constrain({ x: 1420, y: 55 }, 1024, 500, 481), { x: 776, y: 19 })
  assert.deepEqual(constrain({ x: -10, y: -80 }, 1024, 500, 481), { x: 0, y: 0 })
  assert.deepEqual(
    [15, 110, 771].map((x) => landing(x, 1024)),
    ['left', 'free', 'right'],
  )
})
