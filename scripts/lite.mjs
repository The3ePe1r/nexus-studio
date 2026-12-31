// Small cross-platform download. The user chooses when to install and start the pinned runtime.
import { readFile, writeFile, mkdir, readdir, stat } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { zipSync, strToU8 } from 'fflate'
const json = (v) => strToU8(JSON.stringify(v, null, 2) + '\n')
export async function lite(out) {
  const pkg = JSON.parse(await readFile('package.json', 'utf8'))
  const { packages } = JSON.parse(await readFile('package-lock.json', 'utf8'))
  const app = {
    name: pkg.name,
    version: pkg.version,
    private: true,
    productName: 'Nexus Studio',
    main: pkg.main,
    engines: pkg.engines,
    scripts: { start: 'electron .' },
    dependencies: { electron: pkg.devDependencies.electron },
  }
  const locked = { '': app }
  function include(name, parent = '') {
    const parts = parent.split('/node_modules/').filter(Boolean)
    let path
    do {
      path = [...parts, 'node_modules/' + name].join('/')
      if (packages[path]) break
      if (!parts.length) throw Error('Missing locked dependency ' + name)
      parts.pop()
    } while (true)
    if (locked[path]) return
    const entry = (locked[path] = { ...packages[path] })
    delete entry.dev
    for (const child of Object.keys({ ...entry.dependencies, ...entry.optionalDependencies }))
      include(child, path)
  }
  include('electron')
  const payload = {
    'package.json': json(app),
    'package-lock.json': json({
      name: app.name,
      version: app.version,
      lockfileVersion: 3,
      requires: true,
      packages: locked,
    }),
  }
  for (const dir of ['dist', 'example']) {
    for (const child of (await readdir(dir, { recursive: true })).sort()) {
      const path = dir + '/' + child.replaceAll('\\', '/')
      if (
        path.split('/').some((part) => part.startsWith('.') || part === 'node_modules') ||
        !(await stat(path)).isFile()
      )
        continue
      if (dir === 'example' && !/\.(?:tsx?|css|md|json)$/.test(path)) continue
      payload[path] = await readFile(path)
    }
  }
  let notices = ''
  for (const [folder, dep] of Object.entries(packages)) {
    if (!folder || dep.dev) continue
    for (const name of (await readdir(folder).catch(() => [])).sort()) {
      if (/^(license|licence|notice|copyright|ofl)(\.|$)/i.test(name))
        notices +=
          '\n\n' +
          folder +
          ' ' +
          dep.version +
          ' / ' +
          name +
          '\n' +
          (await readFile(folder + '/' + name, 'utf8'))
    }
  }
  payload['THIRD-PARTY-NOTICES.txt'] = strToU8(notices)
  const license = await readFile('LICENSE').catch(() => null)
  if (license) payload.LICENSE = license
  payload['START-HERE.txt'] = strToU8(
    'Nexus Studio ' +
      app.version +
      '  |  Windows, Linux and macOS  |  x64 and ARM64\n\nRequires Node.js 24 and npm. Open a terminal in this folder.\nRun npm ci --ignore-scripts to install the locked dependencies.\nRun npm start to download Electron ' +
      app.dependencies.electron +
      ' on first use and start the app.\nInternet access is needed for setup. No local project is uploaded.\n',
  )
  const zip = zipSync({ 'Nexus-Studio': payload }, { level: 6, mtime: new Date(2000, 0, 1) })
  const sha = createHash('sha256').update(zip).digest('hex')
  const name = 'Nexus-Studio-' + pkg.version + '-' + sha.slice(0, 12) + '.zip'
  await mkdir(out + '/desktop', { recursive: true })
  await writeFile(out + '/desktop/' + name, zip)
  await writeFile(out + '/desktop/SHA256SUMS.txt', sha + '  ' + name + '\n')
  let href = './desktop/' + name
  if (process.env.SUPABASE_RELEASE_URL) {
    const base = new URL(process.env.SUPABASE_RELEASE_URL)
    if (!/^https:\/\/[a-z0-9]+\.supabase\.co\/storage\/v1\/object\/public\/[\w./-]+\/$/.test(base.href))
      throw Error('Expected public Supabase Storage prefix')
    const url = new URL(name, base)
    const result = await fetch(url, { redirect: 'error' })
    if (
      !result.ok ||
      createHash('sha256')
        .update(new Uint8Array(await result.arrayBuffer()))
        .digest('hex') !== sha
    )
      throw Error('Unverified Supabase release')
    href = url.href
  }
  return { href, bytes: zip.length, sha }
}
