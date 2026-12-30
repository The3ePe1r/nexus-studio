import test from 'node:test'
import assert from 'node:assert/strict'
import { inspectJSON } from '../core/json'
import { resolveLocal } from '../core/model'
test('JSON panel handles syntax and basic local schemas without remote loading', () => {
  const path = 'model/data.json'
  const check = (s: string) =>
    inspectJSON(path, {
      [path]: s,
      'schema.json': JSON.stringify({
        type: 'object',
        properties: { id: { type: 'integer' } },
        required: ['id'],
      }),
    })
  assert.ok(check('{"id":}').error)
  assert.match(check('{"$schema":"../schema.json"}').error!, /requires id/)
  assert.match(check('{"$schema":"../schema.json","id":"name"}').error!, /must be integer/)
  assert.match(check('{"$schema":"../schema.json","id":2}').status!, /passed/)
  assert.match(check('{"$schema":"https://example.com/schema.json"}').status!, /unavailable/)
})
test('local Markdown links and module specifiers resolve only inside the project', () => {
  const paths = new Set(['src/auth.ts', 'src/user/index.tsx'])
  assert.equal(resolveLocal('doc/page.md', '../src/auth.ts', paths), 'src/auth.ts')
  assert.equal(resolveLocal('src/main.ts', './user', paths), 'src/user/index.tsx')
  assert.equal(resolveLocal('src/main.ts', '../../src/auth.ts', paths), undefined)
  assert.equal(resolveLocal('src/main.ts', 'https://example.com', paths), undefined)
})
