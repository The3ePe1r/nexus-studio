import { useRef, useState, useEffect } from 'react'
import { FolderOpen, Files, FolderInput, FileArchive, Trash2, FolderPlus, HardDrive } from 'lucide-react'
import { Dialog } from './Chrome'
import { archiveCopies, importCopies } from '../core/portable'
import type { Sources } from '../core/model'

import { listCopies, loadCopy, removeCopy, type LocalProject } from './drafts'
import { zipLimit } from '../core/zip'

export function downloadCopies(files: Sources) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(
    new Blob([new Uint8Array(archiveCopies(files))], { type: 'application/zip' }),
  )
  link.download = 'Nexus-files.zip'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 60000)
}
async function importZip(file: File) {
  if (file.size > zipLimit) throw Error('ZIP input is limited to 16 MiB.')
  const bytes = await file.arrayBuffer()
  const worker = new Worker(new URL('./zip.worker.ts', import.meta.url), { type: 'module' })
  let timer: number | undefined
  try {
    return await new Promise<LocalProject>((resolve, reject) => {
      timer = window.setTimeout(() => reject(Error('ZIP took too long to unpack.')), 30000)
      worker.onmessage = ({ data }) => (data.error ? reject(Error(data.error)) : resolve(data.project))
      worker.onerror = () => reject(Error('ZIP reader unavailable. Import individual files instead.'))
      worker.postMessage({ bytes, name: file.name }, [bytes])
    })
  } finally {
    clearTimeout(timer)
    worker.terminate()
  }
}

export function BrowserOpen({
  close,
  folder,
  load,
  activeKey,
}: {
  close: () => void
  folder: () => void
  load: (project: Promise<LocalProject>) => void
  activeKey: string
}) {
  const input = useRef<HTMLInputElement>(null)
  const zip = useRef<HTMLInputElement>(null)
  const [remember, setRemember] = useState(false)
  const [creating, setCreating] = useState(false)
  const [name, setName] = useState('')
  const [recent, setRecent] = useState<Awaited<ReturnType<typeof listCopies>>>([])
  const [discard, setDiscard] = useState('')
  const [error, setError] = useState('')
  useEffect(() => {
    listCopies()
      .then(setRecent)
      .catch(() => setError('Local drafts unavailable. Export ZIP before leaving.'))
  }, [])
  function browse(directory: boolean) {
    const node = input.current!
    node.webkitdirectory = directory
    node.value = ''
    node.click()
  }
  function start(imported: Promise<LocalProject>) {
    load(imported.then((p) => ({ ...p, remember })))
  }
  const preference = (
    <label className="remember-copy">
      <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
      Keep a copy in this browser
    </label>
  )
  return (
    <Dialog title={creating ? 'New project' : 'Open in your browser'} close={close}>
      {creating ? (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (name.trim())
              start(
                Promise.resolve({
                  name: name.trim(),
                  files: { 'src/main.ts': '' },
                  sample: false,
                  key: 'copy:' + crypto.randomUUID(),
                  skipped: 0,
                }),
              )
          }}
        >
          <label>
            Project name
            <input
              autoFocus
              maxLength={70}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="My project"
            />
          </label>
          <p className="note">
            Start with an empty src/main.ts. You can rename it or add files in Manage files.
          </p>
          {preference}
          <footer>
            <button type="button" onClick={() => setCreating(false)}>
              Back
            </button>
            <button disabled={!name.trim()} className="primary">
              Create project
            </button>
          </footer>
        </form>
      ) : (
        <>
          {window.showDirectoryPicker && (
            <>
              <button className="result" onClick={folder}>
                <FolderOpen size={19} />
                Open project folder
              </button>
              <p className="note">Edit in place with permission to save to this folder.</p>
            </>
          )}
          <h4>Work on local copies</h4>
          <button className="result" onClick={() => setCreating(true)}>
            <FolderPlus size={19} />
            New project
          </button>
          <button className="result" onClick={() => zip.current?.click()}>
            <FileArchive size={19} />
            Import ZIP
          </button>
          <button className="result" onClick={() => browse(false)}>
            <Files size={19} />
            Import files
          </button>
          {'webkitdirectory' in HTMLInputElement.prototype && (
            <button className="result" onClick={() => browse(true)}>
              <FolderInput size={19} />
              Import a folder
            </button>
          )}
          <input
            ref={input}
            type="file"
            multiple
            hidden
            onChange={(e) => {
              if (e.target.files?.length) start(importCopies(Array.from(e.target.files)))
            }}
          />
          <input
            ref={zip}
            type="file"
            accept=".zip,application/zip"
            hidden
            onChange={(e) => {
              if (e.target.files?.length) start(importZip(e.target.files[0]))
            }}
          />
          {preference}
          <p className="note">
            {remember
              ? 'Auto-save code on this device and resume after refresh. Clearing site data removes these copies.'
              : 'Temporary copy. Export ZIP before leaving.'}{' '}
            Originals stay unchanged. Only supported text files are included.
          </p>
          {!!recent.length && <h4>On this device</h4>}
          {recent.map((item) => (
            <div key={item.key} className="saved-project">
              {discard === item.key ? (
                <>
                  <span>Remove {item.name} from this browser?</span>
                  <button onClick={() => setDiscard('')}>Cancel</button>
                  <button
                    className="error"
                    onClick={async () => {
                      try {
                        await removeCopy(item)
                        setRecent(recent.filter((r) => r.key !== item.key))
                        setDiscard('')
                      } catch {
                        setError('Copy changed or unavailable. Reopen this dialog to refresh.')
                      }
                    }}
                  >
                    Remove
                  </button>
                </>
              ) : (
                <>
                  <button
                    className="result"
                    disabled={activeKey === item.key}
                    onClick={() => load(loadCopy(item.key))}
                  >
                    <HardDrive size={17} />
                    <span>{item.name}</span>
                    <small>{activeKey === item.key ? 'Open' : item.count + ' files'}</small>
                  </button>
                  {activeKey !== item.key && (
                    <button aria-label={'Remove ' + item.name} onClick={() => setDiscard(item.key)}>
                      <Trash2 size={17} />
                    </button>
                  )}
                </>
              )}
            </div>
          ))}
        </>
      )}
      {error && (
        <p role="alert" className="note error">
          {error}
        </p>
      )}
    </Dialog>
  )
}
export function FileManager({
  files,
  current,
  change,
  close,
}: {
  files: Sources
  current?: string
  change: (from: string | null, to: string | null) => void
  close: () => void
}) {
  const [from, setFrom] = useState('')
  const [path, setPath] = useState('')
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState('')
  function apply() {
    try {
      change(from || null, deleting ? null : path.trim())
    } catch (e) {
      setError((e as Error).message)
    }
  }
  return (
    <Dialog title="Manage files" close={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          apply()
        }}
      >
        <label>
          File
          <select
            value={from}
            onChange={(e) => {
              setFrom(e.target.value)
              setPath(e.target.value)
              setError('')
              setDeleting(false)
            }}
          >
            <option value="">Create a new file</option>
            {Object.keys(files)
              .sort()
              .map((p) => (
                <option key={p} value={p}>
                  {p}
                  {current === p ? ' · active' : ''}
                </option>
              ))}
          </select>
        </label>
        {deleting ? (
          <p className="note error">
            Delete {from} and its open views from this copy? This cannot be undone.
          </p>
        ) : (
          <label>
            File path
            <input
              autoFocus
              value={path}
              placeholder="src/utils/format.ts"
              onChange={(e) => {
                setPath(e.target.value)
                setError('')
              }}
            />
          </label>
        )}
        <p className="note">
          Use / for folders. Only the browser copy changes. Imports need manual updates.
        </p>
        {error && (
          <p role="alert" className="note error">
            {error}
          </p>
        )}
        <footer>
          {!!from && (
            <button type="button" className="error" onClick={() => setDeleting(!deleting)}>
              {deleting ? 'Cancel' : 'Delete'}
            </button>
          )}
          <button
            type="submit"
            className="primary"
            disabled={!deleting && (!path.trim() || path.trim() === from)}
          >
            {deleting ? 'Confirm delete' : from ? 'Rename file' : 'Create file'}
          </button>
        </footer>
      </form>
    </Dialog>
  )
}
