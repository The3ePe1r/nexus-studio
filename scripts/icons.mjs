import { Resvg } from '@resvg/resvg-js'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
const dir = 'dist/branding'
mkdirSync(dir, { recursive: true })
const svg = readFileSync('branding/nexus.svg')
const png = (width) => new Resvg(svg, { fitTo: { mode: 'width', value: width } }).render().asPng()
for (const size of [180, 192, 512]) writeFileSync(dir + '/icon-' + size + '.png', png(size))
const sizes = [16, 32, 48, 64, 128, 256]
const ico = Buffer.alloc(6 + 16 * sizes.length)
ico.writeUInt16LE(1, 2)
ico.writeUInt16LE(sizes.length, 4)
let offset = ico.length
const bits = sizes.map((s, i) => {
  const data = png(s)
  const start = 6 + i * 16
  ico[start] = ico[start + 1] = s % 256
  ico.writeUInt16LE(1, start + 4)
  ico.writeUInt16LE(32, start + 6)
  ico.writeUInt32LE(data.length, start + 8)
  ico.writeUInt32LE(offset, start + 12)
  offset += data.length
  return data
})
writeFileSync(dir + '/nexus.ico', Buffer.concat([ico, ...bits]))
const containers = Object.entries({
  icp4: 16,
  icp5: 32,
  icp6: 64,
  ic07: 128,
  ic08: 256,
  ic09: 512,
  ic10: 1024,
}).map(([code, s]) => {
  const data = png(s),
    head = Buffer.alloc(8)
  head.write(code)
  head.writeUInt32BE(data.length + 8, 4)
  return Buffer.concat([head, data])
})
const head = Buffer.alloc(8)
head.write('icns')
head.writeUInt32BE(
  containers.reduce((sum, b) => sum + b.length, 8),
  4,
)
writeFileSync(dir + '/nexus.icns', Buffer.concat([head, ...containers]))
