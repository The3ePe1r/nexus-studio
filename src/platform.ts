import { useEffect, useRef, useState } from 'react'
import {
  isScript,
  accepted,
  validText,
  limits,
  permitted,
  type Project,
  type Sources,
  type Request,
  type Graph,
} from '../core/model'
declare global {
  interface Window {
    studio?: {
      open(sample: boolean): Promise<Project | null>
      branch?(id: string): Promise<string | null>
      read(id: string, path: string): Promise<string>
      save(id: string, path: string, before: string, after: string): Promise<void>
      dirty(value: boolean): void
    }
    showDirectoryPicker?(): Promise<FileSystemDirectoryHandle>
  }
  interface FileSystemDirectoryHandle {
    values(): AsyncIterableIterator<FileSystemDirectoryHandle | FileSystemFileHandle>
  }
}
const example = import.meta.glob<string>(
  ['../example/**/*.{tsx,ts,css,json,md}', '!../example/node_modules/**'],
  { query: '?raw', import: 'default', eager: true },
)
let handles = new Map<string, FileSystemFileHandle>()
const sampleKey = 'orbit.web.v1'
const initial = Object.fromEntries(
  Object.entries(example).map(([k, v]) => [k.substring('../example/'.length), v]),
)
export function preference(key: string) {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
const sampleFiles = (): Sources => {
  try {
    const data = JSON.parse(preference(sampleKey) ?? 'null')
    if (data && Object.keys(initial).every((key) => typeof data[key] === 'string'))
      return Object.fromEntries(Object.keys(initial).map((key) => [key, data[key]]))
  } catch {
    /* Corrupt or blocked storage must not prevent opening the editor. */
  }
  return initial
}
const fileText = async (h: FileSystemFileHandle) => {
  const f = await h.getFile()
  if (f.size > limits.file) throw Error('Size limit exceeded')
  const s = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(await f.arrayBuffer())
  if (!validText(s)) throw Error('Binary content')
  return s
}
const web: NonNullable<Window['studio']> = {
  async open(sample) {
    if (sample)
      return { files: sampleFiles(), key: sampleKey, name: 'orbit-web', sample: true, skipped: 0 }
    if (!window.showDirectoryPicker)
      throw Error(
        'To open folders, use the Nexus Studio desktop app or a Chromium browser with local file access.',
      )
    const dir = await window.showDirectoryPicker(),
      files: Sources = {}
    const next = new Map<string, FileSystemFileHandle>()
    let total = 0,
      skipped = 0
    async function walk(h: FileSystemDirectoryHandle, prefix = '', depth = 0) {
      for await (const entry of h.values()) {
        const k = prefix + entry.name
        if (!permitted(entry.name)) continue
        if (next.size >= limits.files || total >= limits.bytes) {
          skipped++
          break
        }
        if (entry.kind === 'directory' && depth < limits.depth) await walk(entry, k + '/', depth + 1)
        else if (entry.kind === 'file' && accepted(entry.name)) {
          try {
            const t = await fileText(entry)
            total += new TextEncoder().encode(t).length
            if (total > limits.bytes) {
              skipped++
              break
            }
            files[k] = t
            next.set(k, entry)
          } catch {
            skipped++
          }
        }
      }
    }
    await walk(dir)
    if (!next.size) throw Error('No supported text files in this folder.')
    handles = next
    return {
      files,
      key: 'web:' + dir.name + ':' + Object.keys(files).sort().join(','),
      name: dir.name,
      sample: false,
      skipped,
    }
  },
  async read(id, path) {
    return id === sampleKey ? sampleFiles()[path] : fileText(handles.get(path)!)
  },
  async save(id, path, before, after) {
    if (!validText(after)) throw Error('Unsupported file content')
    if (new TextEncoder().encode(after).length > limits.file) throw Error('Size limit exceeded')
    if ((await web.read(id, path)) !== before)
      throw Error('External change. Compare with disk before saving.')
    if (id === sampleKey) {
      localStorage.setItem(sampleKey, JSON.stringify({ ...sampleFiles(), [path]: after }))
      return
    }
    const out = await handles.get(path)!.createWritable()
    try {
      await out.write(after)
      if ((await web.read(id, path)) !== before) throw Error('External change.')
      await out.close()
    } catch (e) {
      await out.abort()
      throw e
    }
  },
  dirty() {},
}
export const platform = window.studio ?? web
export const blank: Graph = { links: [], symbols: {}, issues: [] }
export function useLanguage(files: Sources) {
  const [graph, setGraph] = useState<Graph>(blank)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(true)
  const rpc = useRef<{ ask: <T>(r: Request) => Promise<T>; flush: () => void }>(null)
  const latest = useRef(files)
  latest.current = files
  useEffect(() => {
    setGraph(blank)
    setError('')
    if (!Object.keys(latest.current).some(isScript)) {
      rpc.current = null
      setBusy(false)
      return
    }
    const worker = new Worker(new URL('./intelligence.worker.ts', import.meta.url), { type: 'module' })
    let sent: Sources = {},
      n = 0,
      ticket = 0,
      alive = true
    const queue = new Map<number, { resolve: (r: any) => void; reject: (e: Error) => void }>()
    worker.onmessage = ({ data: { id, error, result } }) => {
      const cb = queue.get(id)
      queue.delete(id)
      if (error) cb?.reject(new Error(error))
      else cb?.resolve(result)
    }
    worker.onerror = (e) => {
      setError(e.message || 'Language worker failed')
      setBusy(false)
      for (const q of queue.values()) q.reject(Error('Language worker offline'))
      queue.clear()
    }
    function ask<T>(request: Request) {
      return new Promise<T>((resolve, reject) => {
        const id = ++n
        queue.set(id, { resolve, reject })
        worker.postMessage({ id, request })
      })
    }
    function flush() {
      const snapshot = latest.current
      // Link resolution needs non-script names, never their potentially large bodies.
      const changes = Object.fromEntries(
        Object.entries(snapshot)
          .filter(([k, v]) => !n || (isScript(k) && sent[k] !== v))
          .map(([k, v]) => [k, isScript(k) ? v : '']),
      )
      if (n && Object.keys(changes).length === 0) return
      const id = ++ticket
      setBusy(true)
      ask<Graph>({ type: n ? 'edit' : 'init', files: changes })
        .then((g) => {
          if (alive && id === ticket) {
            setGraph(g)
            setBusy(false)
            setError('')
          }
        })
        .catch((e) => {
          if (alive) {
            setError(e.message)
            setBusy(false)
          }
        })
      sent = snapshot
    }
    rpc.current = { ask, flush }
    flush()
    return () => {
      alive = false
      rpc.current = null
      worker.terminate()
      for (const q of queue.values()) q.reject(Error('Project file list changed'))
      queue.clear()
    }
  }, [Object.keys(files).join('\n')])
  useEffect(() => {
    const t = setTimeout(() => rpc.current?.flush(), 180)
    return () => clearTimeout(t)
  }, [files])
  function query<T>(r: Request) {
    if (!rpc.current) return Promise.reject<T>(Error('Open a JS or TS file for language analysis.'))
    rpc.current.flush()
    return rpc.current.ask<T>(r)
  }
  return { graph, query, busy, error }
}
