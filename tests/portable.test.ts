import { test } from 'node:test'
import assert from 'node:assert/strict'
import { importCopies, archiveCopies } from '../core/portable'
import { unzipSync, strFromU8 } from 'fflate'
function fixture(webkitRelativePath: string, text: string) {
  const file = new File([text], webkitRelativePath.split('/').at(-1)!)
  return { webkitRelativePath, name: file.name, size: file.size, arrayBuffer: () => file.arrayBuffer() }
}
test('mobile file copies preserve paths, reject escapes, exclude unsupported content and export only edits in memory', async () => {
  const original = fixture('app/src/a.ts', '// تست\r\n')
  const project = await importCopies([
    original,
    fixture('app/.secret.ts', ''),
    fixture('app/.git/name.ts', ''),
    fixture('app/../a.ts', ''),
    fixture('app/node_modules/index.js', ''),
    fixture('app/main.js', '\0'),
    fixture('app/src/a.ts', 'ignored'),
  ])
  assert.deepEqual(Object.keys(project.files), ['src/a.ts'])
  assert.equal(project.files['src/a.ts'], '// تست\r\n')
  assert.equal(project.skipped, 6)
  project.files['src/a.ts'] += 'let a = 3'
  const archive = unzipSync(archiveCopies(project.files))
  assert.equal(strFromU8(archive['src/a.ts']), project.files['src/a.ts'])
  assert.equal(new TextDecoder().decode(await original.arrayBuffer()), '// تست\r\n')
  assert.throws(() => archiveCopies({ '../escape.ts': 'no' }))
  await assert.rejects(importCopies([fixture('app/photo.jpg', 'x')]))
})
