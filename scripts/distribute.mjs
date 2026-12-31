import { packager } from '@electron/packager'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { cp, mkdir, mkdtemp, readFile, writeFile, readdir, rm, rename, stat } from 'node:fs/promises'
import path from 'node:path'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const { version, main, description, devDependencies } = require('../package.json')
const electronVersion = devDependencies.electron
const downloads = path.resolve('release/product/downloads')
const platforms = { macos: 'darwin', windows: 'win32', linux: 'linux' }
const products = Object.keys(platforms).flatMap((os) => ['x64', 'arm64'].map((arch) => os + '-' + arch))
const args = process.argv.slice(2)
const selected = args.length ? args : products
if (selected.some((name) => !products.includes(name))) throw Error('Unknown desktop target')
const runtime = process.env.ELECTRON_ZIP_DIR ? path.resolve(process.env.ELECTRON_ZIP_DIR) : undefined
const run = (name, args, cwd) => execFileSync(name, args, { cwd, stdio: 'inherit' })
const hash = async (file) => {
  const sum = createHash('sha256')
  for await (const chunk of createReadStream(file)) sum.update(chunk)
  return sum.digest('hex')
}
await mkdir(downloads, { recursive: true })
const staging = await mkdtemp(path.resolve('release/temp-'))
const app = path.join(staging, 'src')
try {
  await mkdir(app)
  for (const f of ['dist', 'example', 'README.md', 'LICENSE'])
    await cp(f, path.join(app, f), {
      recursive: true,
      filter: (s) => !s.split(path.sep).some((p) => p.startsWith('.') || p === 'node_modules'),
    })
  await writeFile(
    path.join(app, 'package.json'),
    JSON.stringify({
      name: 'nexus-studio',
      productName: 'Nexus Studio',
      author: 'Nexus Studio',
      version,
      main,
      description,
    }),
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
  for (const target of selected) {
    const [os, arch] = target.split('-'),
      platform = platforms[os]
    const mac = os === 'macos',
      linux = os === 'linux'
    if (runtime) {
      const file = 'electron-v' + electronVersion + '-' + platform + '-' + arch + '.zip'
      if (
        (await hash(path.join(runtime, file))) !==
        require('../node_modules/electron/checksums.json')[file]
      )
        throw Error('Electron checksum mismatch ' + file)
    }
    const [out] = await packager({
      dir: app,
      out: staging,
      name: 'Nexus Studio',
      executableName: linux ? 'nexus-studio' : 'Nexus Studio',
      appBundleId: 'studio.nexus.editor',
      appCategoryType: 'public.app-category.developer-tools',
      appVersion: version,
      platform,
      arch,
      icon: path.resolve('dist/branding/nexus'),
      electronVersion,
      electronZipDir: runtime,
      prune: false,
      asar: false,
      overwrite: true,
      ...(mac && process.platform === 'darwin' ? { osxSign: true } : {}),
    })
    const name = 'Nexus-Studio-' + target
    if (mac && process.platform !== 'darwin') {
      run(process.env.RCODESIGN || 'rcodesign', [
        'sign',
        '--config-file',
        '/dev/null',
        path.join(out, 'Nexus Studio.app'),
      ])
    }
    const filename = name + (linux ? '.tar.gz' : '.zip')
    const archive = path.join(staging, filename)
    if (mac) run('zip', ['-q', '-y', '-1', '-r', archive, 'Nexus Studio.app'], out)
    else {
      const bundle = path.join(staging, name)
      if (out !== bundle) await rename(out, bundle)
      if (linux) run('tar', ['-czf', archive, name], staging)
      else run('zip', ['-q', '-1', '-r', archive, name], staging)
      await rm(bundle, { recursive: true, force: true })
    }
    await rename(archive, path.join(downloads, filename))
    console.log('Built ' + filename)
    await rm(out, { recursive: true, force: true })
  }
  const files = (await readdir(downloads))
    .filter((n) => n.startsWith('Nexus-Studio-') && /\.(zip|tar\.gz)$/.test(n))
    .sort()
  const sums = []
  for (const f of files) {
    const full = path.join(downloads, f)
    if ((await stat(full)).size < 1e7) throw Error('Truncated release ' + f)
    sums.push((await hash(full)) + '  ' + f)
  }
  await writeFile(path.join(downloads, 'SHA256SUMS.txt'), sums.join('\n') + '\n')
} finally {
  await rm(staging, { recursive: true, force: true })
}
