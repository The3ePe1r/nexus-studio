import { lite } from './lite.mjs'
import { cp, mkdir, readdir, readFile, writeFile, stat, copyFile, rm } from 'node:fs/promises'
import { createHash } from 'node:crypto'
const out = 'release/product'
const app = out + '/ide'
await mkdir(out + '/downloads', { recursive: true })
await cp('landing', out, { recursive: true })
const availability = {}
for (const name of await readdir(out + '/downloads')) {
  if (/^Nexus-Studio-(macos|linux|windows)-(x64|arm64)\.(zip|tar\.gz)$/.test(name))
    availability[name] = (await stat(out + '/downloads/' + name)).size
}
await rm(out + '/desktop', { recursive: true, force: true })
const compact = await lite(out)
await writeFile(
  out + '/availability.js',
  'window.downloads=' +
    JSON.stringify(availability) +
    ';window.compactRelease=' +
    JSON.stringify(compact),
)
for (const [name, from] of [
  ['inter.woff2', 'node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2'],
  [
    'vazir.woff2',
    'node_modules/@fontsource-variable/vazirmatn/files/vazirmatn-arabic-wght-normal.woff2',
  ],
  ['inter-license.txt', 'node_modules/@fontsource-variable/inter/LICENSE'],
  ['vazir-license.txt', 'node_modules/@fontsource-variable/vazirmatn/LICENSE'],
  ['nexus.svg', 'branding/nexus.svg'],
])
  await copyFile(from, out + '/assets/' + name)
await rm(app, { force: true, recursive: true })
await cp('dist', app, { recursive: true, filter: (path) => !/(\.cjs|\.ico|\.icns|\.map)$/.test(path) })
await writeFile(
  app + '/app.webmanifest',
  JSON.stringify({
    name: 'Nexus Studio',
    short_name: 'Nexus',
    start_url: './',
    scope: './',
    display: 'standalone',
    background_color: '#101115',
    theme_color: '#14161b',
    icons: [192, 512].map((size) => ({
      src: './branding/icon-' + size + '.png',
      sizes: size + 'x' + size,
      type: 'image/png',
    })),
  }),
)
const index = (await readFile(app + '/index.html', 'utf8')).replace(
  '</head>',
  `<link rel="manifest" href="./app.webmanifest">
<meta name="theme-color" content="#14161b">
<link rel="apple-touch-icon" href="./branding/icon-180.png">
<link rel="icon" href="./branding/icon-192.png">
<script src="./install.js" defer></script></head>`,
)
await writeFile(app + '/index.html', index)
await writeFile(
  app + '/install.js',
  `if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{})`,
)
const precache = []
const hash = createHash('sha256')
for (const path of (await readdir(app, { recursive: true })).sort()) {
  if (!(await stat(app + '/' + path)).isFile()) continue
  precache.push('./' + path.replaceAll('\\', '/'))
  hash.update(await readFile(app + '/' + path))
}
// The entry document names static imports. Lazy language chunks are cached on first use.
const shell = precache.filter(
  (path) =>
    !path.endsWith('.js') ||
    path === './install.js' ||
    path.includes('/intelligence.worker-') ||
    path.includes('/zip.worker-') ||
    index.includes(path),
)
const worker = await readFile('scripts/offline.js', 'utf8')
const key = hash.update(worker).digest('hex').slice(0, 16)
await writeFile(
  app + '/sw.js',
  'const build="' +
    key +
    '",assets=' +
    JSON.stringify(precache) +
    ',shell=' +
    JSON.stringify(shell) +
    ';\n' +
    worker,
)
console.log(
  'Built landing and IDE at ' + out + ', ' + Object.keys(availability).length + ' desktop downloads',
)
