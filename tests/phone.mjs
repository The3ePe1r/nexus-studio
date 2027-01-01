import { importFixture } from './import-fixture.mjs'
import { devices } from 'playwright'
import { zipSync, strToU8, unzipSync, strFromU8 } from 'fflate'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

// Use actual browser pointer streams so a synthetic click can't pass a gesture test.
export async function phoneChecks(browser, origin, watch) {
  const context = await browser.newContext({ ...devices['Pixel 5'], deviceScaleFactor: 1 })
  const p = await context.newPage()
  watch(p)
  const session = await context.newCDPSession(p)
  const touch = (type, ...points) =>
    session.send('Input.dispatchTouchEvent', {
      type: 'touch' + type,
      touchPoints: points.map(([x, y], id) => ({ x, y, id: id + 1 })),
    })
  const btn = (name) => p.getByRole('button', { name, exact: true })
  const edit = p.locator('.pane.focus .cm-content')
  const more = () => p.getByTitle('More actions').tap()
  const open = () => p.getByTitle('Open project (Ctrl O)').tap()
  const onDevice = () => p.getByText('On device', { exact: true }).waitFor()
  const write = async (page, code) => {
    await page.locator('.pane.focus .cm-content').tap()
    await page.keyboard.press('Control+a')
    await page.keyboard.insertText(code)
    await page.getByTitle('Dismiss keyboard').tap()
  }
  try {
    await p.goto(origin + '/ide/')
    await importFixture(p)
    await p.locator('.mobile-tab').nth(2).waitFor()
    await p.locator('.symbol-button').waitFor()
    await touch('Start', [300, 380])
    await touch('Move', [210, 380])
    await touch('Move', [100, 380])
    await touch('End')
    await p.locator('.pane.focus[data-pane="src/api/auth.ts"]').waitFor()
    await btn('Switch to src/components/LoginForm.tsx').tap()
    await btn('Canvas').tap()
    const zoom = p.locator('.percent')
    await zoom.waitFor()
    await p.locator('.file-node').filter({ hasText: 'auth.ts' }).tap()
    await p.locator('.pane.focus[data-pane="src/api/auth.ts"]').waitFor()
    await btn('Switch to src/components/LoginForm.tsx').tap()
    await btn('Canvas').tap()
    await zoom.waitFor()
    const start = parseInt(await zoom.innerText())
    await touch('Start', [155, 368])
    await touch('Start', [155, 368], [235, 368])
    await touch('Move', [100, 368], [290, 368])
    await touch('Move', [60, 368], [330, 368])
    await touch('End')
    await p.waitForFunction(
      (n) => parseInt(document.querySelector('.percent')?.innerText) > n * 2,
      start,
    )
    await p.reload()
    await zoom.waitFor()
    assert.ok(parseInt(await zoom.innerText()) > start * 2)
    await btn('Editor').tap()
    for (const [width, height] of [
      [320, 568],
      [390, 844],
      [844, 390],
      [820, 1180],
      [412, 915],
    ]) {
      await p.setViewportSize({ width, height })
      await p.locator('.phone-nav').waitFor()
      const fits = await p.evaluate(() =>
        ['.phone-head', '.phone-nav', '.file-tabs', '.phone-status'].every((selector) => {
          const node = document.querySelector(selector),
            r = node.getBoundingClientRect()
          return (
            node.scrollWidth <= node.clientWidth + 1 &&
            r.right <= innerWidth + 1 &&
            r.bottom <= innerHeight + 1
          )
        }),
      )
      assert.ok(fits, 'Phone chrome must fit ' + width + '×' + height)
    }
    console.log('✓ Swipe, two-finger pinch and compact controls across portrait and landscape')
    await p.locator('.cm-content').getByText('login', { exact: true }).last().tap()
    await p.getByTitle('Editor actions').tap()
    await btn('Go to definition').tap()
    await p.locator('.pane.focus[data-pane="src/api/auth.ts"]').waitFor()
    await more()
    await btn('Find and replace in file').tap()
    await p.locator('.cm-search input[name="search"]').fill('Alex')
    await p.locator('.cm-search input[name="replace"]').fill('Taylor')
    await p.locator('.cm-search button[name="replaceAll"]').tap()
    await p.waitForFunction(() => document.querySelector('.cm-content')?.innerText.includes('Taylor'))
    await p.locator('.cm-search button[name="close"]').tap()
    await edit.tap()
    await p.getByRole('button', { name: 'Undo', exact: true }).tap()
    await p.getByTitle('Dismiss keyboard').tap()
    assert.match(await edit.innerText(), /Alex/)
    console.log('✓ Touch definition lookup, file search, replace and undo')
    await open()
    await p.getByLabel('Keep a copy in this browser').check()
    const picker = p.waitForEvent('filechooser')
    await btn('Import ZIP').tap()
    const contents = {
      'src/main.ts': strToU8('export function start() {}\n'),
      'src/util.ts': strToU8('export function log() {}\n'),
    }
    await (
      await picker
    ).setFiles({ name: 'Demo.zip', mimeType: 'application/zip', buffer: Buffer.from(zipSync(contents)) })
    await p.locator('.pane.focus[data-pane="src/main.ts"]').waitFor()
    await onDevice()
    await edit.tap()
    await p.keyboard.press('Control+End')
    await p.locator('.phone-keys').getByText('[]', { exact: true }).tap()
    assert.match(await edit.innerText(), /\[\]/)
    await p.getByRole('button', { name: 'Undo', exact: true }).tap()
    assert.doesNotMatch(await edit.innerText(), /\[\]/)
    await p.getByTitle('Dismiss keyboard').tap()
    await p.locator('.symbol-button').waitFor()
    await btn('Wire').tap()
    await p.getByLabel('Output', { exact: true }).selectOption({ label: 'log · src/util.ts' })
    await p.getByLabel('Input', { exact: true }).selectOption({ label: 'start() · src/main.ts' })
    await btn('Review diff').tap()
    await p.locator('.diff .add').first().waitFor()
    assert.doesNotMatch(await edit.innerText(), /log\(/)
    await btn('Apply changes').tap()
    await p.waitForFunction(() => document.querySelector('.cm-content')?.innerText.includes('log()'))
    await more()
    await btn('Undo wiring').tap()
    assert.doesNotMatch(await edit.innerText(), /log\(/)
    console.log('✓ Code keys and live TypeScript wiring with diff, approval and undo')
    const manage = async () => {
      await more()
      await btn('Manage files').tap()
    }
    await manage()
    await p.getByPlaceholder('src/utils/format.ts').fill('lib/test.py')
    await btn('Create file').tap()
    await p.locator('[data-pane="lib/test.py"].focus').waitFor()
    await write(p, 'print(42)')
    await onDevice()
    await p.reload()
    await p.locator('[data-pane="lib/test.py"].focus').waitFor()
    assert.equal((await edit.innerText()).trim(), 'print(42)')
    await manage()
    await p.locator('.dialog select').selectOption('lib/test.py')
    await p.getByPlaceholder('src/utils/format.ts').fill('lib/new.py')
    await btn('Rename file').tap()
    await p.locator('[data-pane="lib/new.py"].focus').waitFor()
    await onDevice()
    const download = p.waitForEvent('download')
    await btn('Export ZIP').tap()
    const archive = unzipSync(await readFile(await (await download).path()))
    assert.equal(strFromU8(archive['lib/new.py']), 'print(42)')
    assert.ok(!archive['lib/test.py'])
    await manage()
    await p.locator('.dialog select').selectOption('lib/new.py')
    await btn('Delete').tap()
    await btn('Confirm delete').tap()
    await p.locator('[data-pane="src/main.ts"].focus').waitFor()
    await onDevice()
    console.log('✓ ZIP import, new nested file, resume, move, export and confirmed delete')
    const second = await context.newPage()
    watch(second)
    await second.goto(origin + '/ide/')
    await second.getByTitle('Open project (Ctrl O)').tap()
    await second.locator('.saved-project .result').filter({ hasText: 'Demo' }).tap()
    await second.locator('.pane.focus[data-pane="src/main.ts"]').waitFor()
    await write(p, 'export const verified = 100')
    await onDevice()
    await write(second, 'export const stale = 20')
    await second.getByText('Draft failed', { exact: true }).waitFor()
    await second.getByText('Draft failed', { exact: true }).tap()
    await second.getByRole('dialog').getByLabel('Project name').fill('Recovered')
    await second.getByRole('dialog').getByRole('button', { name: 'Save as copy' }).tap()
    await second.locator('.project-id strong').getByText('Recovered').waitFor()
    await second.reload()
    assert.equal(
      (await second.locator('.pane.focus .cm-content').innerText()).trim(),
      'export const stale = 20',
    )
    await second.close()
    await p.reload()
    await edit.waitFor()
    assert.equal((await edit.innerText()).trim(), 'export const verified = 100')
    await open()
    await btn('New project').tap()
    await p.getByPlaceholder('My project').fill('Blank')
    await p.locator('.creation select').selectOption('memory')
    await btn('Create project').tap()
    await p.locator('.project-id strong').getByText('Blank').waitFor()
    await open()
    await btn('Remove Recovered').tap()
    await btn('Remove').tap()
    await btn('Remove Demo').tap()
    await btn('Remove').tap()
    await btn('Remove Flight').tap()
    await btn('Remove').tap()
    await p.locator('.saved-project').waitFor({ state: 'hidden' })
    await p.reload()
    await p.locator('.launch-map').waitFor()
    await open()
    assert.equal(await p.locator('.saved-project').count(), 0)
    console.log(
      '✓ Cross-tab recovery into a separate copy, new project, removal and temporary copy privacy',
    )
  } catch (e) {
    console.error('Phone state:', (await p.locator('body').innerText()).slice(-470))
    await p.screenshot({ path: '.local/mobile-failure.png' })
    throw e
  } finally {
    await context.close()
  }
}
