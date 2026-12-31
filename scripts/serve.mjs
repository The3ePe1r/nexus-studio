import { createServer } from 'node:http'
import { createReadStream } from 'node:fs'
import { stat, realpath } from 'node:fs/promises'
import path from 'node:path'
const root = await realpath('release/product')
const mime = {
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.html': 'text/html',
  '.mp4': 'video/mp4',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json',
  '.txt': 'text/plain',
  '.zip': 'application/zip',
  '.gz': 'application/gzip',
}
const server = createServer(async (req, res) => {
  try {
    if (!['GET', 'HEAD'].includes(req.method)) return res.writeHead(405).end()
    const url = new URL(req.url, 'http://localhost')
    const name = decodeURIComponent(url.pathname)
    if (name === '/ide') return res.writeHead(301, { Location: '/ide/' }).end()
    const file = await realpath(path.join(root, name, name.endsWith('/') ? 'index.html' : ''))
    if (!file.startsWith(root + path.sep)) throw Error()
    const info = await stat(file)
    if (!info.isFile()) throw Error()
    const headers = {
      'Content-Type': mime[path.extname(file)] || 'application/octet-stream',
      'X-Content-Type-Options': 'nosniff',
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'no-cache',
      'Referrer-Policy': 'no-referrer',
    }
    let start = 0,
      end = info.size - 1,
      status = 200
    const match = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '')
    if (match) {
      start = Number(match[1])
      if (match[2]) end = Math.min(end, Number(match[2]))
      if (start > end) return res.writeHead(416, { 'Content-Range': 'bytes */' + info.size }).end()
      status = 206
      headers['Content-Range'] = 'bytes ' + start + '-' + end + '/' + info.size
    }
    if (name.startsWith('/downloads/'))
      headers['Content-Disposition'] = 'attachment; filename="' + path.basename(file) + '"'
    res.writeHead(status, { ...headers, 'Content-Length': end - start + 1 })
    if (req.method === 'HEAD') return res.end()
    const stream = createReadStream(file, { start, end })
    res.on('close', () => stream.destroy())
    stream.on('error', () => res.destroy())
    stream.pipe(res)
  } catch {
    res.writeHead(404).end('Not found')
  }
})
server.listen(
  Number(process.env.PORT || 3000),
  process.argv.includes('--preview') ? '0.0.0.0' : process.env.HOST || '127.0.0.1',
  () => console.log('Nexus Studio at port', server.address().port),
)
