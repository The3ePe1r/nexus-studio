import { devices } from 'playwright'
import assert from 'node:assert/strict'

// Fresh profile. No path, test layout, storage or mobile viewport comes from the app.
export async function freshProject(browser, origin, watch) {
  const page = await browser.newPage({ ...devices['iPhone 13'], deviceScaleFactor: 1 })
  watch(page)
  const btn = (name) => page.getByRole('button', { name, exact: true }).first()
  const input = (name) => page.getByLabel(name, { exact: true })
  const home = page.locator('.launch-map')
  const editor = page.locator('.pane.focus .cm-content')
  try {
    await page.goto(origin + '/ide/')
    await home.waitFor()
    assert.equal(await page.locator('.cm-content').count(), 0)
    for (const [width, height] of [
      [320, 568],
      [568, 320],
      [667, 375],
      [844, 390],
      [390, 844],
    ]) {
      await page.setViewportSize({ width, height })
      await page.waitForFunction(
        () =>
          document.querySelector('.projects')?.clientHeight === innerHeight &&
          document.querySelector('.start-create')?.getBoundingClientRect().width > 0,
      )
      const visible = await home.evaluate((node) =>
        Array.from(node.querySelectorAll('button')).every((b) => {
          const r = b.getBoundingClientRect()
          return (
            r.left >= 0 &&
            r.right <= innerWidth + 1 &&
            r.top >= 0 &&
            r.bottom <= innerHeight + 1 &&
            b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
          )
        }),
      )
      assert.ok(visible, 'Every home action should be tappable at ' + width + '×' + height)
    }
    await btn('New project').tap()
    await input('Project name').fill('Notebook')
    await btn('Create project').tap()
    await page.locator('.empty button.primary').tap()
    await input('File path').fill('../untitled')
    await btn('Create file').tap()
    await page.getByRole('alert').waitFor()
    await input('File path').fill('lib/main.ts')
    await btn('.py').tap()
    assert.equal(await input('File path').inputValue(), 'lib/main.py')
    await btn('Create file').tap()
    await editor.tap()
    await page.keyboard.insertText('print(123)')
    await page.getByTitle('Dismiss keyboard').tap()
    await page.getByText('On device', { exact: true }).waitFor()
    await btn('Files').tap()
    await page.getByTitle('New file here').tap()
    assert.equal(await input('File path').inputValue(), 'lib/')
    await input('File path').fill('lib/answer.txt')
    await btn('Create file').tap()
    await page.locator('.pane.focus[data-pane="lib/answer.txt"]').waitFor()
    await page.getByText('On device', { exact: true }).waitFor()
    await page.reload()
    await btn('Switch to lib/main.py').tap()
    assert.match(await editor.innerText(), /print\(123\)/)
    await btn('New file').tap()
    await input('File path').fill('lib/main.ts')
    await btn('.py').tap()
    assert.equal(await input('File path').inputValue(), 'lib/main.py')
    await btn('Create file').tap()
    await page.getByRole('alert').waitFor()
    await page.getByTitle('Close', { exact: true }).tap()
    await page.getByTitle('More actions').tap()
    await btn('Projects').tap()
    await home.waitFor()
    await page.locator('.recent-item').filter({ hasText: 'Notebook' }).tap()
    await editor.waitFor()
    assert.match(await editor.innerText(), /print\(123\)/)
    console.log(
      '✓ New mobile project from scratch, touch targets, folder-relative creation, recovery and home',
    )
  } catch (e) {
    await page.screenshot({ path: '.local/creation-failure.png' })
    throw e
  } finally {
    await page.close()
  }
}

// Use real origin-private FileSystemDirectoryHandles with a test-only picker.
export async function webFolder(browser, origin, watch) {
  const page = await browser.newPage({ viewport: { width: 1150, height: 770 } })
  watch(page)
  try {
    await page.addInitScript(() => {
      window.showDirectoryPicker = () => navigator.storage.getDirectory()
    })
    await page.goto(origin + '/ide/')
    await page.locator('.start-create').click()
    await page.getByLabel('Project name', { exact: true }).fill('WebFolder')
    await page.getByLabel('First file', { exact: true }).fill('src/boot.js')
    await page.locator('.creation select').selectOption('folder')
    await page.getByText('Create project', { exact: true }).click()
    await page.locator('[data-pane="src/boot.js"] .cm-content').click()
    await page.keyboard.insertText('export const loaded = true')
    await page.keyboard.press('Control+s')
    await page.locator('.dirty-save').waitFor({ state: 'detached' })
    await page.getByTitle('New file (Ctrl N)').click()
    await page.getByLabel('File path', { exact: true }).fill('data/nested/info.txt')
    await page.getByText('Create file', { exact: true }).click()
    await page.locator('[data-pane="data/nested/info.txt"]').waitFor()
    const values = await page.evaluate(async () => {
      const project = await (await navigator.storage.getDirectory()).getDirectoryHandle('WebFolder')
      const src = await project.getDirectoryHandle('src')
      const nested = await (await project.getDirectoryHandle('data')).getDirectoryHandle('nested')
      const get = async (dir, key) => (await (await dir.getFileHandle(key)).getFile()).text()
      return [await get(src, 'boot.js'), await get(nested, 'info.txt')]
    })
    assert.deepEqual(values, ['export const loaded = true', ''])
    await page.getByTitle('Project home').first().click()
    await page.locator('.start-create').click()
    await page.getByLabel('Project name', { exact: true }).fill('WebFolder')
    await page.locator('.creation select').selectOption('folder')
    await page.getByText('Create project', { exact: true }).click()
    await page.getByRole('alert').waitFor()
    console.log('✓ File System Access project, nested files, actual save and collision check')
  } finally {
    await page.close()
  }
}
