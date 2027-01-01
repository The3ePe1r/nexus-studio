import { test } from 'node:test'
import assert from 'node:assert/strict'
import { settings, cloudSettings, reconcile } from '../core/preferences'
const local = { dark: true, reduced: false, font: 14 }
const base = { ...local, revision: 1 }
test('sync serializes only display settings and rejects malformed server data', () => {
  const state = {
    ...base,
    name: 'Do not upload',
    files: { 'app.ts': 'local' },
    password: 'private',
    layout: {},
  }
  assert.deepEqual(settings(state), local)
  assert.deepEqual(cloudSettings(state), base)
  for (const font of [11, 99, 12.5, NaN]) assert.throws(() => settings({ ...state, font }))
  assert.throws(() => cloudSettings({ ...state, revision: 0 }))
})
test('settings sync asks before merging competing changes or recreating remote settings', () => {
  const other = { ...base, dark: false, revision: 2 }
  const edited = { ...local, font: 17 }
  assert.equal(reconcile(local, null), 'push')
  assert.equal(reconcile(local, base), 'equal')
  assert.equal(reconcile(local, other), 'choose')
  assert.equal(reconcile(local, other, base), 'pull')
  assert.equal(reconcile(edited, base, base), 'push')
  assert.equal(reconcile(edited, other, base), 'choose')
  assert.equal(reconcile(edited, null, base), 'deleted')
})
import { providerUrl, accountCallback } from '../core/service'
test('desktop OAuth opens only the configured provider and fixed callback', () => {
  const config = {
    origin: 'https://abcdefghijklmnopqrst.supabase.co',
    publishableKey: 'sb_publishable_test',
  }
  const url = new URL(providerUrl('a'.repeat(43), config))
  assert.equal(url.origin, config.origin)
  assert.equal(url.pathname, '/auth/v1/authorize')
  assert.equal(url.searchParams.get('provider'), 'github')
  assert.equal(url.searchParams.get('redirect_to'), accountCallback)
  assert.equal(url.searchParams.get('code_challenge_method'), 's256')
  assert.throws(() => providerUrl('https://example.org', config))
  assert.throws(() => providerUrl('x'.repeat(43), { ...config, origin: 'https://untrusted.test' }))
})
