import { _electron } from 'playwright'
import { mkdtemp, rm, mkdir, writeFile } from 'node:fs/promises'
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
    args: [
      ...(process.platform === 'linux' && !process.env.DISPLAY
        ? ['--ozone-platform=headless', '--disable-gpu']
        : []),
      '--user-data-dir=' + profile,
    ],
    timeout: 60_000,
  })
  window = await app.firstWindow()
  window.on('console', (m) => {
    if (m.type() === 'error') console.error('Renderer:', m.text())
  })
  window.on('pageerror', (e) => console.error('Renderer exception:', e))
  assert.equal(await app.evaluate(({ app }) => app.isPackaged), true)
  await window.locator('.launch-map').waitFor({ timeout: 60_000 })
  assert.equal(await window.locator('.cm-content').count(), 0)
  const project = path.join(profile, 'workspace')
  await mkdir(project)
  await writeFile(
    path.join(project, 'main.ts'),
    "import {sum} from './math'\nexport const value = sum(1,2)\n",
  )
  await writeFile(path.join(project, 'math.ts'), 'export function sum(a:number,b:number){return a+b}\n')
  await app.evaluate(({ dialog }, dir) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [dir] })
  }, project)
  // Fit-to-view deliberately renders summaries at low zoom. Give the same
  // window space to all CI hosts, then use the real reset-zoom control.
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(1520, 960))
  await window.getByRole('button', { name: 'Open project', exact: true }).click()
  await window.locator('[data-pane="math.ts"]').waitFor({ timeout: 60_000 })
  await window.locator('button[title="Reset zoom"]').click({ timeout: 60_000 })
  await window.locator('.cm-content').first().waitFor({ timeout: 60_000 })
  await window.waitForFunction(() => document.querySelectorAll('.wire-label').length === 1, null, {
    timeout: 60_000,
  })
  console.log('Packaged app opened a clean home and resolved the imported dependency from disk.')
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
