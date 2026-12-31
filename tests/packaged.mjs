import { _electron } from 'playwright'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import assert from 'node:assert/strict'
const executablePath = path.resolve(process.argv[2] || '')
const profile = await mkdtemp(path.join(tmpdir(), 'nexus-package-'))
let app, window
try {
  app = await _electron.launch({
    executablePath,
    chromiumSandbox: true,
    args: ['--user-data-dir=' + profile],
    timeout: 60_000,
  })
  window = await app.firstWindow()
  window.on('console', (m) => {
    if (m.type() === 'error') console.error('Renderer:', m.text())
  })
  window.on('pageerror', (e) => console.error('Renderer exception:', e))
  assert.equal(await app.evaluate(({ app }) => app.isPackaged), true)
  // Fit-to-view deliberately renders summaries at low zoom. Give the same
  // window space to all CI hosts, then use the real reset-zoom control.
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(1520, 960))
  await window.locator('button[title="Reset zoom"]').click({ timeout: 60_000 })
  await window.locator('.cm-content').first().waitFor({ timeout: 60_000 })
  await window.waitForFunction(() => document.querySelectorAll('.wire-label').length === 2, null, {
    timeout: 60_000,
  })
  console.log('Packaged desktop launched; the example editor and dependency graph are working.')
} catch (error) {
  if (window) {
    console.error('Window:', window.url())
    console.error('Content:', (await window.locator('body').innerText()).slice(0, 4000))
    console.error('Viewport:', await window.evaluate(() => [innerWidth, innerHeight, devicePixelRatio]))
  }
  throw error
} finally {
  if (app) await app.close()
  await rm(profile, { recursive: true, force: true })
}
