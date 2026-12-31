import { readZip } from '../core/zip'

self.onmessage = ({ data }: { data: { bytes: ArrayBuffer; name: string } }) => {
  try {
    self.postMessage({ project: readZip(new Uint8Array(data.bytes), data.name) })
  } catch (e) {
    self.postMessage({ error: e instanceof Error ? e.message : 'Could not open this ZIP.' })
  }
}
