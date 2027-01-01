import { readFile } from 'node:fs/promises'
import { zipSync } from 'fflate'
import assert from 'node:assert/strict'

// User-selected test input. The shipping IDE never includes a starter project.
export async function importFixture(page) {
  await page.locator('.launch-map').waitFor()
  assert.equal(await page.locator('.cm-content').count(), 0)
  const entries = {}
  for (const path of [
    'src/components/LoginForm.tsx',
    'src/api/auth.ts',
    'src/lib/session.ts',
    'src/types/user.ts',
    'src/components/Button.tsx',
  ]) {
    entries[path] = new Uint8Array(await readFile('example/' + path))
  }
  await page.getByTitle('Open project (Ctrl O)').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Keep a copy in this browser').check()
  const picker = page.waitForEvent('filechooser')
  await dialog.getByText('Import ZIP', { exact: true }).click()
  await (
    await picker
  ).setFiles({ name: 'Flight.zip', mimeType: 'application/zip', buffer: Buffer.from(zipSync(entries)) })
  await page.locator('.project-id strong,.navigator .path-line').first().waitFor()
  await page.getByText('On device', { exact: true }).first().waitFor()
}
