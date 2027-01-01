import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { strFromU8, unzipSync } from 'fflate'
import { devices } from 'playwright'

// Do not type before enabling persistence. Previously this stalled until another edit.
export async function libraryChecks(browser, origin, watch) {
  const p = await browser.newPage({ ...devices['iPhone 13'], deviceScaleFactor: 1 })
  watch(p)
  const btn = (name) => p.getByRole('button', { name, exact: true })
  const menu = p.getByRole('dialog')
  const editor = p.locator('.pane.focus .cm-content')
  const showMore = () => p.getByTitle('More actions').tap()
  const stored = () => p.getByText('On device', { exact: true }).waitFor()
  const actions = async (project, action) => {
    await btn('Manage ' + project).tap()
    await menu.getByRole('button', { name: action, exact: true }).tap()
  }
  const renameOrCopy = async (name, action, next) => {
    await actions(name, action)
    await menu.getByLabel('Project name').fill(next)
    await menu.getByRole('button', { name: action, exact: true }).tap()
    await btn('Manage ' + next).waitFor()
  }
  const original = '# برنامه\r\n\r\n🌊\r\n'
  try {
    await p.goto(origin + '/ide/')
    const picker = p.waitForEvent('filechooser')
    await btn('Import files').tap()
    await (
      await picker
    ).setFiles({ name: 'notes.md', mimeType: 'text/plain', buffer: Buffer.from(original) })
    await editor.waitFor()
    await showMore()
    await menu.getByRole('button', { name: 'Keep on device' }).tap()
    await stored()
    await p.reload()
    await stored()
    assert.match(await editor.innerText(), /برنامه/)
    await showMore()
    const raw = p.waitForEvent('download')
    await btn('Download current file').tap()
    const file = await raw
    assert.equal(file.suggestedFilename(), 'notes.md')
    assert.equal(await readFile(await file.path(), 'utf8'), original)
    await showMore()
    await btn('Projects').tap()
    await renameOrCopy('Imported files', 'Rename', 'Aurora')
    await renameOrCopy('Aurora', 'Duplicate', 'Polar')
    const backup = p.waitForEvent('download')
    await actions('Polar', 'Export ZIP')
    const zip = await backup
    assert.equal(zip.suggestedFilename(), 'Polar.zip')
    assert.equal(strFromU8(unzipSync(await readFile(await zip.path()))['notes.md']), original)
    await p.locator('.recent-item[title="Polar"]').tap()
    await editor.tap()
    await p.keyboard.press('Control+a')
    await p.keyboard.insertText('Second draft')
    await p.getByTitle('Dismiss keyboard').tap()
    await stored()
    await showMore()
    await btn('Projects').tap()
    await p.locator('.recent-item[title="Aurora"]').tap()
    assert.match(await editor.innerText(), /برنامه/)
    await showMore()
    await btn('Projects').tap()
    await renameOrCopy('Aurora', 'Duplicate', 'Comet')
    await renameOrCopy('Comet', 'Duplicate', 'مسیر جدید')
    const search = p.getByLabel('Search saved projects')
    await search.fill('مسیر')
    assert.equal(await p.locator('.recent-item').count(), 1)
    await p.getByTitle('Clear search').tap()
    await actions('مسیر جدید', 'Remove from device')
    await btn('Cancel').tap()
    await btn('Remove from device').tap()
    await btn('Confirm removal').tap()
    await btn('Manage مسیر جدید').waitFor({ state: 'detached' })
    await p.reload()
    await btn('Manage Aurora').waitFor()
    assert.equal(await p.locator('.recent-item').count(), 3)
    console.log(
      '✓ Opt-in after import, unedited CRLF download, rename, independent copy, ZIP, search and removal',
    )
  } catch (e) {
    console.error((await p.locator('body').innerText()).slice(-390))
    await p.screenshot({ path: '.local/library-failure.png' })
    throw e
  } finally {
    await p.close()
  }
}
