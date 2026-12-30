import { _electron } from 'playwright'
import { readFile, writeFile, mkdir, cp, mkdtemp, rm } from 'node:fs/promises'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'
await mkdir('.local', { recursive: true })
const base = await mkdtemp(path.resolve('.local/run-'))
const project = path.join(base, 'orbit-fixture')
await cp('example', project, { recursive: true })
const binary = process.env.NEXUS_BINARY
const app = await _electron.launch({
  chromiumSandbox: true,
  ...(binary ? { executablePath: path.resolve(binary) } : {}),
  args: [
    ...(process.env.DISPLAY ? [] : ['--ozone-platform=headless', '--disable-gpu']),
    '--user-data-dir=' + path.join(base, 'profile'),
    ...(binary ? [] : ['.']),
  ],
})
let page
const errors = []
try {
  page = await app.firstWindow()
  page.setDefaultTimeout(20000)
  page.on('pageerror', (e) => {
    errors.push(e)
    console.error(e)
  })
  page.on('console', (m) => {
    if (m.type() === 'error') console.error(m.text())
  })
  // Only the OS chooser is substituted. IPC, project access, analysis and UI are production code.
  await app.evaluate(({ BrowserWindow, dialog }, dir) => {
    BrowserWindow.getAllWindows()[0].setBounds({ x: 0, y: 0, width: 1440, height: 900 })
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [dir] })
  }, project)
  const click = async (title) => page.getByTitle(title, { exact: true }).first().click()
  const button = (label) => page.getByRole('button', { name: label, exact: true }).first()
  const pane = (path) => page.locator('[data-pane="' + path + '"]')
  const disk = (p) => readFile(path.join(project, p), 'utf8')
  const waitGraph = async (count) =>
    page.waitForFunction((count) => document.querySelectorAll('.wire-label').length === count, count)
  const form = 'src/components/LoginForm.tsx',
    target = 'src/components/Button.tsx'
  const original = await disk(target)
  await waitGraph(2)
  await page.locator('.cm-content').first().waitFor()
  await page.mouse.move(1, 1)
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(300)
  await page.screenshot({ path: '.local/studio.png' })
  await click('Toggle theme')
  await page.mouse.move(1, 1)
  await page.waitForTimeout(500)
  await page.screenshot({ path: '.local/light.png' })
  await click('Toggle theme')
  const browser = page.locator('.navigator')
  const tile = (key) => button('Browse ' + key)
  assert.equal(await browser.locator('.folder-tile').count(), 4)
  assert.equal(await tile('src/components').locator('small').innerText(), '2')
  await tile('src/components').hover()
  assert.equal(await browser.locator('.file-row.linked').count(), 2)
  await tile('src/components').click()
  assert.equal(await browser.locator('.file-row').count(), 2)
  await page.keyboard.press('Backspace')
  await tile('src/lib').waitFor()
  await click('Filter files (/)')
  await page.getByLabel('Filter files').fill('AUTH')
  assert.equal(await browser.locator('.file-row').count(), 1)
  await page.keyboard.press('Escape')
  await page.keyboard.press('Control+Shift+e')
  await browser.locator('.current-folder').filter({ hasText: 'components' }).waitFor()
  await click('Parent folder (Backspace)')
  await click('Tree view')
  await click('Collapse folders')
  assert.equal(await browser.locator('.file-row.folder[aria-expanded=true]').count(), 0)
  await page.keyboard.press('Control+Shift+e')
  await browser.locator('.selected').waitFor()
  await click('Folder view')
  await click('Parent folder (Backspace)')
  async function dragPanel(x, y) {
    const handle = await browser.locator('.folder-handle').boundingBox()
    await page.mouse.move(handle.x + 48, handle.y + 16)
    await page.mouse.down()
    await page.mouse.move(x + 48, y + 16, { steps: 10 })
    await page.mouse.up()
  }
  await dragPanel(418, 145)
  await page.locator('.navigator[data-dock="free"]').waitFor()
  await page.waitForTimeout(300)
  assert.ok(Math.abs((await browser.boundingBox()).x - 418) < 2)
  await dragPanel(1172, 126)
  await page.locator('.navigator[data-dock="right"]').waitFor()
  await page.waitForTimeout(300)
  const right = await browser.boundingBox()
  const canvas = await page.locator('.canvas').boundingBox()
  assert.ok(canvas.x + canvas.width <= right.x)
  for (const window of await page.locator('.pane').all()) {
    const rect = await window.boundingBox()
    assert.ok(rect.x + rect.width < right.x)
  }
  await click('Minimize Explorer')
  await browser.locator('.folder-body').waitFor({ state: 'hidden' })
  await click('Expand Explorer')
  await click('Dock left')
  await page.locator('.navigator[data-dock="left"]').waitFor()
  await page.waitForTimeout(250)
  console.log('✓ Explorer folders, hover, filtering, tree, keyboard, free drag, docking and minimizing')
  for (let i = 0; i < 4; i++) await page.keyboard.press('Control+-')
  await page.locator('.summary').first().waitFor()
  for (let i = 0; i < 4; i++) await page.keyboard.press('Control+-')
  await page.locator('.module').first().waitFor()
  await click('Fit to view')
  await page.locator('.cm-content').first().waitFor()
  await page.keyboard.press('Control+k')
  await page.getByLabel('Search', { exact: true }).fill('handleLogin')
  await page.locator('.results .result').first().waitFor()
  await page.keyboard.press('Escape')
  console.log('✓ Semantic zoom, fit and global search')
  console.log('✓ Launched Electron, loaded the sample and resolved two wires')
  await click('Open project (Ctrl O)')
  await page.getByText('orbit-fixture', { exact: true }).waitFor()
  await waitGraph(2)
  await page.locator('.wire-label').first().click()
  await page.getByText('Resolved', { exact: true }).first().waitFor()
  await page.keyboard.press('Escape')
  const edit = async (p, text) => {
    await pane(p).locator('.cm-content').first().click()
    await page.keyboard.press('Control+a')
    await page.keyboard.insertText(text)
  }
  const save = async (p, expected) => {
    const dirty = pane(p).locator('.dirty-save')
    await dirty.waitFor({ state: 'visible' })
    await page.keyboard.press('Control+s')
    await dirty.waitFor({ state: 'detached' })
    assert.equal(await disk(p), expected)
  }
  const before = await disk(form)
  const edited = before
    .split('\n')
    .filter((l) => !l.includes('saveSession'))
    .join('\n')
  await edit(form, edited)
  await waitGraph(1)
  assert.equal(await disk(form), before)
  await save(form, edited)
  await edit(form, before)
  await waitGraph(2)
  await save(form, before)
  console.log('✓ Manual imports, graph refresh, explicit save and exact disk contents')
  await click('New workspace')
  await page.getByLabel('Workspace name').fill('Wire test')
  await page.getByLabel('Copy current layout').uncheck()
  await button('Create').click()
  const file = async (name) => page.locator('.file-row').filter({ hasText: name }).first().click()
  await file('Button.tsx')
  await file('auth.ts')
  await click('Fit to view')
  const dragWire = async () => {
    const output = page.getByRole('button', { name: 'Output · auth.ts', exact: true }).first()
    const input = page.getByRole('button', { name: 'Input · Button.tsx', exact: true }).first()
    await output.dragTo(input, { steps: 24 })
    await page.getByRole('dialog', { name: 'Live Wiring' }).waitFor()
  }
  await dragWire()
  const out = page.getByLabel('Output', { exact: true })
  const sessionValue = await out
    .locator('option')
    .filter({ hasText: 'saveSession' })
    .getAttribute('value')
  await out.selectOption(sessionValue)
  await button('Review diff').click()
  await page.getByText('Connection rejected').waitFor()
  assert.match(await page.getByRole('alert').innerText(), /Missing argument/)
  assert.equal(await disk(target), original)
  await page.keyboard.press('Escape')
  console.log('✓ Invalid wiring rejected without writing')
  await dragWire()
  await button('Review diff').click()
  await button('Apply changes').waitFor()
  const diff = await page.locator('.diff').innerText()
  assert.match(diff, /import \{ login \}/)
  assert.match(diff, /onClick=\{\(\) => login\(\)\}/)
  assert.equal(await disk(target), original)
  await page.screenshot({ path: '.local/review.png' })
  await button('Apply changes').click()
  await waitGraph(1)
  assert.equal(await disk(target), original)
  await page.keyboard.press('Control+s')
  await page.getByText('Saved Button.tsx', { exact: true }).waitFor()
  assert.match(await disk(target), /onClick=\{\(\) => login\(\)\}/)
  execFileSync(process.execPath, ['node_modules/typescript/bin/tsc', '-p', project], {
    stdio: 'inherit',
  })
  execFileSync(
    process.execPath,
    ['--import', 'tsx', '--test', path.join(project, 'tests/auth.test.ts')],
    { stdio: 'inherit' },
  )
  console.log('✓ Port drag, AST diff, apply, save, type check and sample test')
  await click('Undo wiring (Ctrl Alt Z)')
  await waitGraph(0)
  await page.keyboard.press('Control+s')
  await page.waitForFunction(
    (p) => document.querySelector('[data-pane="' + p + '"] .dirty-save') === null,
    target,
  )
  assert.equal(await disk(target), original)
  const head = pane(target).locator('.pane-head')
  const box = await head.boundingBox()
  await page.mouse.move(box.x + 80, box.y + 18)
  await page.mouse.down()
  await page.mouse.move(box.x + 110, box.y + 72, { steps: 8 })
  await page.mouse.up()
  const moved = await head.boundingBox()
  assert.ok(moved.y > box.y + 30)
  await tile('src/lib').click()
  await click('Dock right')
  await click('Settings and shortcuts')
  await button('Open sample project').click()
  await page.getByText('Sample project', { exact: true }).waitFor()
  await waitGraph(2)
  await click('Open project (Ctrl O)')
  await page.locator('.board-name').filter({ hasText: 'Wire test' }).waitFor()
  await page.getByText('All saved', { exact: true }).waitFor()
  await page
    .locator('.navigator[data-dock="right"] .current-folder')
    .filter({ hasText: 'lib' })
    .waitFor()
  await click('Dock left')
  await click('Parent folder (Backspace)')
  await page.waitForTimeout(300)
  const restored = await head.boundingBox()
  assert.ok(Math.abs(restored.y - moved.y) < 1)
  console.log('✓ Undo, disk restoration, drag and persistent project layout')
  await file('Button.tsx')
  await page.keyboard.press('Control+Backslash')
  await page
    .locator('[data-pane="' + target + '"]')
    .nth(1)
    .waitFor()
  await edit(target, original + '// shared')
  await page.waitForFunction(
    (p) =>
      Array.from(document.querySelectorAll('[data-pane="' + p + '"] .cm-content')).filter((c) =>
        c.innerText.includes('shared'),
      ).length === 2,
    target,
  )
  await writeFile(path.join(project, target), original + '// external')
  await page.keyboard.press('Control+s')
  await page.getByRole('dialog', { name: 'External change' }).waitFor()
  assert.equal(await disk(target), original + '// external')
  await button('Discard edits and reload').click()
  await page.getByText('All saved', { exact: true }).waitFor()
  console.log('✓ Split view synchronization, external conflict, reload')
  await click('Toggle theme')
  await click('Project root')
  await file('package.json')
  await page.getByText('Valid JSON', { exact: true }).waitFor()
  await file('styles.css')
  await page.locator('.grid-preview').first().waitFor()
  await file('README.md')
  await page.locator('.markdown h1').waitFor()
  await page.locator('.pane.active').getByTitle('Focus file', { exact: true }).click()
  await page.locator('.pane.focus').waitFor()
  await page.keyboard.press('Escape')
  await page.locator('.pane.focus').waitFor({ state: 'hidden' })
  assert.deepEqual(errors, [])
  console.log('✓ Light theme, JSON, CSS, Markdown and focus mode')
} catch (e) {
  if (page) {
    await page.screenshot({ path: '.local/error.png' }).catch(() => {})
    console.error((await page.locator('body').innerText()).slice(-900))
  }
  throw e
} finally {
  await app
    .evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().forEach((w) => w.destroy()))
    .catch(() => {})
  await app.close().catch(() => {})
  await rm(base, { recursive: true, force: true })
}
