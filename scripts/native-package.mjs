import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { version, main, description, license, homepage } = require('../package.json')
const app = 'release/native-app'
await rm(app, { recursive: true, force: true })
await mkdir(app, { recursive: true })
for (const file of ['dist', 'example', 'README.md', 'LICENSE']) {
  await cp(file, path.join(app, file), {
    recursive: true,
    filter: (source) =>
      !source.split(/[\\/]/).some((part) => part.startsWith('.') || part === 'node_modules'),
  })
}
await writeFile(
  path.join(app, 'package.json'),
  JSON.stringify(
    {
      name: 'nexus-studio',
      productName: 'Nexus Studio',
      desktopName: 'nexus-studio.desktop',
      author: 'The3ePe1r <The3ePe1r@users.noreply.github.com>',
      version,
      main,
      description,
      license,
      homepage,
    },
    null,
    2,
  ),
)
const { packages } = require('../package-lock.json')
let notices = ''
for (const [folder, pkg] of Object.entries(packages)) {
  if (!folder || pkg.dev) continue
  for (const file of await readdir(folder).catch(() => [])) {
    if (!/^(license|licence|notice|copyright|ofl)(\.|$)/i.test(file)) continue
    notices +=
      '\n\n' +
      folder +
      ' ' +
      pkg.version +
      ' / ' +
      file +
      '\n\n' +
      (await readFile(path.join(folder, file), 'utf8'))
  }
}
await writeFile(path.join(app, 'THIRD-PARTY-NOTICES.txt'), notices)
