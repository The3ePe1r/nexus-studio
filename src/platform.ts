import { fileParts, projectName } from '../core/creation'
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
      github?(challenge: string): Promise<void>
      open(): Promise<Project | null>
      createProject(name: string, first: string): Promise<Project | null>
      createFile(id: string, path: string): Promise<void>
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
let handles = new Map<string, FileSystemFileHandle>()
let directory: FileSystemDirectoryHandle | undefined
let sessionKey = ''
function requireFolder(key: string) {
  if (!directory || key !== sessionKey) throw Error('Project is no longer open.')
  return directory
}
async function absent(check: Promise<unknown>) {
  try {
    await check
  } catch (e) {
    if ((e as Error).name === 'NotFoundError') return
    throw e
  }
  throw Error('A file or folder with that name already exists.')
}
async function makeFile(dir: FileSystemDirectoryHandle, path: string) {
  const parts = fileParts(path)
  const leaf = parts.pop()!
  for (const name of parts) dir = await dir.getDirectoryHandle(name, { create: true })
  await absent(dir.getFileHandle(leaf))
  // getFileHandle(create) never truncates. Avoid opening a writer during creation.
  const file = await dir.getFileHandle(leaf, { create: true })
  if ((await file.getFile()).size !== 0) throw Error('File changed during creation. Reopen this folder.')
  return file
}
export function preference(key: string) {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
const fileText = async (h: FileSystemFileHandle) => {
  const f = await h.getFile()
  if (f.size > limits.file) throw Error('Size limit exceeded')
  const s = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(await f.arrayBuffer())
  if (!validText(s)) throw Error('Binary content')
  return s
}
const web: NonNullable<Window['studio']> = {
  async createProject(name, first) {
    projectName(name)
    if (first) fileParts(first)
    if (!window.showDirectoryPicker) throw Error('Folder access unavailable.')
    const parent = await window.showDirectoryPicker()
    await absent(parent.getDirectoryHandle(name))
    const dir = await parent.getDirectoryHandle(name, { create: true })
    for await (const _ of dir.values()) throw Error('This folder is no longer empty.')
    const next = new Map<string, FileSystemFileHandle>()
    if (first) next.set(first, await makeFile(dir, first))
    directory = dir
    handles = next
    sessionKey = 'web:' + dir.name + ':' + first
    return { key: sessionKey, name: dir.name, skipped: 0, files: first ? { [first]: '' } : {} }
  },
  async createFile(id, path) {
    const dir = requireFolder(id)
    if (handles.size >= limits.files) throw Error('File limit reached.')
    const file = await makeFile(dir, path)
    requireFolder(id)
    handles.set(path, file)
  },
  async open() {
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
    directory = dir
    sessionKey = 'web:' + dir.name + ':' + Object.keys(files).sort().join(',')
    handles = next
    return {
      files,
      key: sessionKey,
      name: dir.name,
      skipped,
    }
  },
  async read(id, path) {
    requireFolder(id)
    return fileText(handles.get(path)!)
  },
  async save(id, path, before, after) {
    if (!validText(after)) throw Error('Unsupported file content')
    if (new TextEncoder().encode(after).length > limits.file) throw Error('Size limit exceeded')
    if ((await web.read(id, path)) !== before)
      throw Error('External change. Compare with disk before saving.')
    requireFolder(id)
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
    const queue = new Map<
      number,
      { resolve: (r: any) => void; reject: (e: Error) => void; completion: boolean }
    >()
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
        // Completion results belong to the old editor snapshot and can be dropped
        // on a file-list change. Navigation and wiring still reject stale requests.
        queue.set(id, { resolve, reject, completion: request.type === 'complete' })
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
      for (const q of queue.values()) {
        if (q.completion) q.resolve([])
        else q.reject(Error('Project file list changed'))
      }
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
