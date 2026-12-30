import test from 'node:test'
import assert from 'node:assert/strict'
import { login } from '../src/api/auth'

test('login normalizes the identifier', async () => {
  assert.deepEqual(await login('Ada'), { id: 'ada', name: 'Ada' })
})
