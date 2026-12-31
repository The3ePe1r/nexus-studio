import { useEffect, useRef, useState } from 'react'
import type { Project, Sources } from '../core/model'

export type LocalProject = Project & { remember?: boolean; revision?: number }
type Summary = { key: string; name: string; at: number; count: number; revision: number }
const resume = 'nexus.resume.v1'
let connection: Promise<IDBDatabase> | undefined
function database() {
  return (connection ??= new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('nexus-local-projects', 1)
    req.onupgradeneeded = () => {
      req.result.createObjectStore('list', { keyPath: 'key' })
      req.result.createObjectStore('files', { keyPath: 'key' })
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  }))
}
function read<T>(req: IDBRequest) {
  return new Promise<T>((resolve, reject) => {
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}
export async function listCopies() {
  const db = await database()
  const all = await read<Summary[]>(db.transaction('list').objectStore('list').getAll())
  return all.sort((a, b) => b.at - a.at)
}
export async function loadCopy(key: string) {
  const db = await database()
  const p = await read<LocalProject | undefined>(db.transaction('files').objectStore('files').get(key))
  if (!p) throw Error('Local copy no longer available.')
  return p
}
export async function restoreSession() {
  if (window.studio) return
  try {
    const key = sessionStorage.getItem(resume)
    if (key?.startsWith('copy:')) return await loadCopy(key)
  } catch {
    /* Storage can be disabled or cleared between visits. */
  }
}
async function commit(key: string, revision: number, project?: LocalProject) {
  const db = await database()
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(['files', 'list'], 'readwrite')
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(tx.error ?? Error('Copy was changed in another tab.'))
    const list = tx.objectStore('list'),
      files = tx.objectStore('files')
    const req = list.get(key)
    req.onsuccess = () => {
      if ((req.result?.revision ?? 0) !== revision) {
        tx.abort()
        return
      }
      if (!project) {
        files.delete(key)
        list.delete(key)
        return
      }
      files.put({ ...project, revision: revision + 1 })
      list.put({
        key,
        revision: revision + 1,
        at: Date.now(),
        name: project.name,
        count: Object.keys(project.files).length,
      })
    }
  })
}
export async function removeCopy(p: Summary) {
  await commit(p.key, p.revision)
  for (const suffix of ['', '.explorer', '.modes']) localStorage.removeItem('nexus.v1.' + p.key + suffix)
}
export function useDraft(project: LocalProject, files: Sources) {
  const enabled = project.remember && !window.studio && project.key.startsWith('copy:')
  const [stored, setStored] = useState<Sources | undefined>(project.revision ? project.files : undefined)
  const [error, setError] = useState('')
  const revision = useRef(project.revision ?? 0)
  const pending = useRef<Sources | undefined>(undefined)
  const writing = useRef(false)
  useEffect(() => {
    if (window.studio) return
    try {
      if (enabled) sessionStorage.setItem(resume, project.key)
      else sessionStorage.removeItem(resume)
    } catch {
      /* Saved copies can also be reopened from the project dialog. */
    }
  }, [project.key])
  useEffect(() => {
    if (!enabled || files === stored || error) return
    pending.current = files
    async function flush() {
      if (writing.current) return
      writing.current = true
      try {
        while (pending.current) {
          const next = pending.current
          pending.current = undefined
          await commit(project.key, revision.current, { ...project, files: next })
          revision.current++
          setStored(next)
        }
      } catch (e) {
        setError(
          (e instanceof Error && e.name === 'Error' ? e.message : 'Local storage unavailable.') +
            ' Export ZIP to keep your edits.',
        )
      } finally {
        writing.current = false
      }
    }
    const timer = window.setTimeout(flush, 150)
    function hide() {
      if (document.hidden) void flush()
    }
    document.addEventListener('visibilitychange', hide)
    window.addEventListener('pagehide', flush)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', hide)
      window.removeEventListener('pagehide', flush)
    }
  }, [files, error])
  return {
    protected: !!enabled && stored === files,
    status: !enabled ? '' : error ? 'Draft failed' : stored === files ? 'On device' : 'Saving…',
    error,
  }
}
