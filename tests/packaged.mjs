import { _electron } from 'playwright'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import assert from 'node:assert/strict'
const executablePath = path.resolve(process.argv[2] || '')
const profile = await mkdtemp(path.join(tmpdir(), 'nexus-package-'))
let app
try {
  app = await _electron.launch({
    executablePath,
    chromiumSandbox: true,
    args: ['--user-data-dir=' + profile],
    timeout: 60_000,
  })
  const window = await app.firstWindow()
  await window.locator('.cm-content').first().waitFor({ timeout: 60_000 })
  await window.waitForFunction(() => document.querySelectorAll('.wire-label').length === 2, null, {
    timeout: 60_000,
  })
  assert.equal(await app.evaluate(({ app }) => app.isPackaged), true)
  console.log('Packaged desktop launched; the example editor and dependency graph are working.')
} finally {
  if (app) await app.close()
  await rm(profile, { recursive: true, force: true })
}
