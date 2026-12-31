import { cp, rename, readFile, writeFile, readdir, mkdir, mkdtemp, rm } from 'node:fs/promises'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'

if (process.platform !== 'linux' || process.arch !== 'x64')
  throw Error('This portable target requires a Linux x64 build host.')
const require = createRequire(import.meta.url)
const electron = path.dirname(require('electron'))
const name = 'Nexus-Studio-linux-x64'
await mkdir('release', { recursive: true })
const staging = await mkdtemp(path.resolve('release/build-'))
const target = path.join(staging, name)
const app = path.join(target, 'resources/app')
try {
  await cp(electron, target, { recursive: true, filter: (f) => path.basename(f) !== 'default_app.asar' })
  await rename(path.join(target, 'electron'), path.join(target, 'nexus-studio'))
  await mkdir(app, { recursive: true })
  for (const f of ['dist', 'example', 'README.md', 'LICENSE'])
    await cp(f, path.join(app, f), {
      recursive: true,
      filter: (s) => !s.split(path.sep).some((p) => p.startsWith('.') || p === 'node_modules'),
    })
  const { version, main, description } = JSON.parse(await readFile('package.json', 'utf8'))
  await writeFile(
    path.join(app, 'package.json'),
    JSON.stringify({ name: 'nexus-studio', productName: 'Nexus Studio', version, main, description }),
  )
  const { packages } = JSON.parse(await readFile('package-lock.json', 'utf8'))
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
  await writeFile(path.join(target, 'THIRD-PARTY-NOTICES.txt'), notices)
  const archive = path.resolve('release', name + '.tar.gz')
  execFileSync('tar', ['-czf', archive, '-C', staging, name])
  console.log(archive)
} finally {
  await rm(staging, { recursive: true, force: true })
}
