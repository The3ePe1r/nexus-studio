import { profiles } from './profiles.mjs'
import { libraryChecks } from './library.mjs'
import { freshProject, webFolder } from './creation.mjs'
import { importFixture } from './import-fixture.mjs'
import { phoneChecks } from './phone.mjs'
import { chromium, devices } from 'playwright'
import { once } from 'node:events'
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { readFile, mkdir, readdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { unzipSync, strFromU8 } from 'fflate'
const service = spawn(process.execPath, ['scripts/serve.mjs'], {
  env: { ...process.env, HOST: '127.0.0.1', PORT: '0' },
  stdio: ['ignore', 'pipe', 'inherit'],
})
let browser
const errors = []
function watch(page) {
  page.setDefaultTimeout(15000)
  page.on('pageerror', (e) => {
    console.error(e.stack)
    errors.push(e.message)
  })
  page.on('console', (m) => {
    if (m.type() === 'error') console.warn(m.text().slice(0, 220))
  })
  page.on('request', (r) => {
    if (/^https?:/.test(r.url()) && !r.url().startsWith(origin + '/')) errors.push(r.url())
  })
}
let origin
try {
  const [line] = await once(service.stdout, 'data')
  origin = 'http://127.0.0.1:' + Number(line.toString().trim().split(' ').at(-1))
  const executablePath =
    process.env.CHROMIUM || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined)
  browser = await chromium.launch({ executablePath, headless: true })
  const page = await browser.newPage({ viewport: { width: 1440, height: 940 } })
  watch(page)
  await mkdir('.local', { recursive: true })
  await page.goto(origin)
  const repo = 'https://github.com/The3ePe1r/nexus-studio'
  assert.equal(await page.locator('nav .source-link').getAttribute('href'), repo)
  assert.equal(
    await page.locator('.source-links a').last().getAttribute('href'),
    repo + '/blob/main/LICENSE',
  )
  const compact = await page.locator('#lite-zip').getAttribute('href')
  if (compact?.startsWith('./desktop/')) {
    const response = await fetch(new URL(compact, origin))
    assert.ok(response.ok)
    const zip = unzipSync(new Uint8Array(await response.arrayBuffer()))
    assert.ok(!Object.keys(zip).some((name) => name.includes('/example/')))
    assert.equal(strFromU8(zip['Nexus-Studio/LICENSE']), await readFile('LICENSE', 'utf8'))
  }
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(230)
  await page.screenshot({ path: '.local/landing-en.png' })
  await page.locator('#language').click()
  assert.equal(await page.locator('html').getAttribute('dir'), 'rtl')
  await page.reload()
  assert.match(await page.locator('h1').innerText(), /متصل/)
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path: '.local/landing-fa.png' })
  for (const width of [320, 375, 610, 700, 825, 871, 970, 1200, 1440]) {
    await page.setViewportSize({ width, height: 910 })
    for (let lang = 0; lang < 2; lang++) {
      assert.ok(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        'overflow at ' + width,
      )
      await page.locator('#language').click()
    }
  }
  await page.locator('#language').click()
  await page.locator('.demo').click()
  await page.waitForFunction(() => document.querySelector('video').currentTime > 0.08)
  await page.keyboard.press('Escape')
  await page.waitForFunction(() => document.querySelector('video').paused)
  await page.locator('[data-mode=board]').click()
  assert.equal(await page.locator('#feature-image').getAttribute('src'), 'assets/board.png')
  await page.locator('[data-zoom]').first().click()
  await page.locator('dialog[open] img').waitFor()
  await page.getByRole('button', { name: 'Close', exact: true }).click()
  await page.locator('summary').first().click()
  assert.equal(await page.locator('details[open]').count(), 1)
  const links = await page
    .locator('.platforms a[download]')
    .evaluateAll((items) => items.map((a) => a.href))
  const available = (await readdir('release/product/downloads')).filter((file) =>
    /\.(zip|tar\.gz)$/.test(file),
  )
  assert.equal(links.length, available.length)
  if (process.env.CHECK_RELEASE === '1') assert.equal(links.length, 6)
  for (const link of links) {
    const header = await fetch(link, { method: 'HEAD' })
    assert.equal(header.status, 200)
    assert.ok(Number(header.headers.get('content-length')) > 100000000)
    const bytes = await fetch(link, { headers: { Range: 'bytes=0-1' } })
    assert.equal(bytes.status, 206)
    const actual = Buffer.from(await bytes.arrayBuffer()).toString('hex')
    assert.equal(actual, link.endsWith('.zip') ? '504b' : '1f8b')
  }
  assert.equal((await fetch(origin + '/%2E%2E%2Fpackage.json')).status, 404)
  console.log(
    '✓ Landing, RTL, responsive widths, demo playback, feature panels, navigation, downloads:',
    links.length,
  )
  await page.goto(origin + '/ide/')
  await importFixture(page)
  await page.locator('.wire-label').nth(1).waitFor()
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await page.context().setOffline(true)
  await page.reload()
  await page.locator('.wire-label').nth(1).waitFor()
  await page.context().setOffline(false)
  console.log('✓ Installation of web shell and reload with TypeScript graph offline')
  await page.getByTitle('Open project (Ctrl O)').click()
  const sourcePicker = page.waitForEvent('filechooser')
  await page.getByText('Import files', { exact: true }).click()
  await (
    await sourcePicker
  ).setFiles([
    {
      name: 'hello.py',
      mimeType: 'text/plain',
      buffer: Buffer.from('class Greeter:\n    def greet(self): pass\n'),
    },
    { name: 'other.foo', mimeType: 'text/plain', buffer: Buffer.from('hello world') },
  ])
  const language = page.getByTitle('Change language mode (Ctrl Shift M)')
  await page.locator('[data-pane="hello.py"] .cm-content span').first().waitFor()
  assert.equal((await language.innerText()).split('\n').at(-1), 'Python')
  await page.getByRole('button', { name: 'Outline', exact: true }).click()
  await page.locator('.panel button').filter({ hasText: 'greet' }).last().click()
  await page.keyboard.press('Control+Shift+m')
  await page.getByLabel('Filter languages').fill('rust')
  await page.keyboard.press('Enter')
  await page.waitForFunction(() => document.querySelector('.status')?.innerText.includes('Rust'))
  await language.click()
  await page.getByText('Detect automatically', { exact: true }).click()
  assert.equal((await language.innerText()).split('\n').at(-1), 'Python')
  assert.match(await page.locator('.cm-content').innerText(), /def greet/)
  await page.locator('.file-row[aria-label="other.foo"]').click()
  assert.equal((await language.innerText()).split('\n').at(-1), 'Plain text')
  console.log('✓ Python highlighting and outline, keyboard language switch, plain text fallback')
  const phone = await browser.newPage({ ...devices['Pixel 5'], deviceScaleFactor: 1 })
  watch(phone)
  await phone.goto(origin)
  await phone.evaluate(() => document.fonts.ready)
  await phone.screenshot({ path: '.local/landing-phone.png' })
  await phone.locator('#menu').tap()
  await phone.locator('nav.visible').waitFor()
  await phone.locator('#menu').tap()
  assert.equal(await phone.locator('#get').getAttribute('href'), './ide/')
  await phone.locator('#get').tap()
  await importFixture(phone)
  await phone.locator('.pane.focus .cm-content').waitFor()
  await phone.locator('.pane.focus .symbol-button').waitFor()
  await phone.waitForTimeout(450)
  await phone.screenshot({ path: '.local/phone-editor.png' })
  await phone.locator('.compact-focus').tap()
  await phone.locator('.module').first().waitFor()
  await phone.locator('.compact-focus').tap()
  await phone.locator('.trace-button').tap()
  await phone.locator('.trace-node').first().waitFor()
  await phone.getByTitle('Close', { exact: true }).tap()
  await phone.getByTitle('Toggle sidebar (Ctrl B)').tap()
  await phone.locator('.navigator').waitFor()
  await phone.locator('.file-row[aria-label="src/api/auth.ts"]').tap()
  await phone.locator('[data-pane="src/api/auth.ts"].focus').waitFor()
  await phone.locator('.appbar .primary').tap()
  const choose = phone.waitForEvent('filechooser')
  await phone.getByText('Import files', { exact: true }).tap()
  const picker = await choose
  await picker.setFiles([
    { name: 'app.ts', mimeType: 'text/plain', buffer: Buffer.from('export const version = 1') },
  ])
  const content = phone.locator('.pane.focus .cm-content')
  await phone.locator('.pane.focus[data-pane="app.ts"]').waitFor()
  await content.tap()
  await phone.keyboard.press('Control+a')
  await phone.keyboard.insertText('export const version = 2')
  const download = phone.waitForEvent('download')
  await phone.getByText('Export ZIP', { exact: false }).tap()
  const archive = unzipSync(await readFile(await (await download).path()))
  assert.equal(strFromU8(archive['app.ts']), 'export const version = 2')
  console.log('✓ Mobile touch, focus/canvas, Trace, Explorer, import, edit and local ZIP export')
  await phoneChecks(browser, origin, watch)
  await freshProject(browser, origin, watch)
  await webFolder(browser, origin, watch)
  await libraryChecks(browser, origin, watch)
  await profiles(browser, origin, watch)
  assert.deepEqual(errors, [])
} finally {
  await browser?.close()
  service.kill()
}
