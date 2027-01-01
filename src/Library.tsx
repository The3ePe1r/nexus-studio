import { useState } from 'react'
import { Copy, FileArchive, Pencil, Trash2, Ellipsis, Search, HardDrive, X } from 'lucide-react'
import { FolderArt } from './FolderArt'
import { Dialog } from './Chrome'
import { downloadCopies } from './Portable'
import { readSummary, removeCopy, renameCopy, duplicateCopy, type Summary } from './drafts'

const count = (n: number) => n + (n === 1 ? ' file' : ' files')
const date = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
export function Library({
  items,
  open,
  manage,
}: {
  items: Summary[]
  open: (item: Summary) => void
  manage: (item: Summary) => void
}) {
  const [query, setQuery] = useState('')
  const visible = items.filter((item) => item.name.toLowerCase().includes(query.toLowerCase().trim()))
  return (
    <section className="local-recent">
      <header>
        <HardDrive size={17} />
        On this device <span>{items.length}</span>
        <div className="spacer" />
        {(items.length > 3 || query) && (
          <label className="library-search">
            <Search size={16} />
            <input
              value={query}
              aria-label="Search saved projects"
              placeholder="Search"
              onChange={(e) => setQuery(e.target.value)}
            />
            {query && (
              <button title="Clear search" onClick={() => setQuery('')}>
                <X size={15} />
              </button>
            )}
          </label>
        )}
      </header>
      <div className="library-grid">
        {visible.map((item) => (
          <div key={item.key} className="project-tile">
            <button className="recent-item" onClick={() => open(item)} title={item.name}>
              <FolderArt name={item.name} />
              <strong dir="auto">{item.name}</strong>
              <small>
                {count(item.count)}
                <span> · {date.format(item.at)}</span>
              </small>
            </button>
            <button
              className="tile-menu"
              aria-label={'Manage ' + item.name}
              onClick={() => manage(item)}
            >
              <Ellipsis size={19} />
            </button>
          </div>
        ))}
        {!visible.length && (
          <p role="status" className="note">
            No matching projects.
          </p>
        )}
      </div>
    </section>
  )
}

type Mode = 'actions' | 'Rename' | 'Duplicate' | 'Remove'
export function ProjectActions({ item, close }: { item: Summary; close: () => void }) {
  const [mode, setMode] = useState<Mode>('actions')
  const [value, setValue] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const title = mode === 'actions' ? 'Project options' : mode + ' project'
  function choose(next: Mode) {
    setMode(next)
    setValue(next === 'Duplicate' ? item.name.slice(0, 95) + ' copy' : item.name)
    setError('')
  }
  async function apply() {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      if (mode === 'Remove') await removeCopy(item)
      else if (mode === 'Rename') await renameCopy(item, value.trim())
      else {
        const source = await readSummary(item)
        if (mode === 'Duplicate') await duplicateCopy(source, value.trim())
        else downloadCopies(source.files, source.name)
      }
      close()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to update the project.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <Dialog
      title={title}
      close={() => {
        if (!busy) close()
      }}
    >
      <div className="project-detail">
        <FolderArt name={item.name} />
        <div>
          <strong dir="auto">{item.name}</strong>
          <small>
            {count(item.count)} · {date.format(item.at)}
          </small>
        </div>
      </div>
      {mode === 'actions' ? (
        <>
          <button className="result" autoFocus disabled={busy} onClick={() => choose('Rename')}>
            <Pencil size={17} />
            Rename
          </button>
          <button className="result" disabled={busy} onClick={() => choose('Duplicate')}>
            <Copy size={17} />
            Duplicate
          </button>
          <button className="result" disabled={busy || !item.count} onClick={apply}>
            <FileArchive size={17} />
            Export ZIP
          </button>
          <button className="result error" disabled={busy} onClick={() => choose('Remove')}>
            <Trash2 size={17} />
            Remove from device
          </button>
        </>
      ) : (
        <form
          className="creation"
          onSubmit={(e) => {
            e.preventDefault()
            void apply()
          }}
        >
          {mode === 'Remove' ? (
            <p className="note">
              Remove this project and all its files from this browser? This cannot be undone. Original
              files on disk stay untouched.
            </p>
          ) : (
            <label>
              Project name
              <input
                autoFocus
                autoComplete="off"
                spellCheck={false}
                maxLength={100}
                value={value}
                onChange={(e) => setValue(e.target.value)}
                onFocus={(e) => e.currentTarget.select()}
              />
            </label>
          )}
          <footer>
            <button type="button" disabled={busy} onClick={() => choose('actions')}>
              Cancel
            </button>
            <button
              className={mode === 'Remove' ? 'danger' : 'primary'}
              disabled={busy || (mode !== 'Remove' && (!value.trim() || value.trim() === item.name))}
            >
              {mode === 'Remove' ? 'Confirm removal' : mode}
            </button>
          </footer>
        </form>
      )}
      {error && (
        <p className="note error" role="alert">
          {error}
        </p>
      )}
    </Dialog>
  )
}

// A conflicting tab can keep its buffers under a new ID without touching the newer revision.
export function Recovery({
  name,
  reason,
  save,
  backup,
  close,
}: {
  name: string
  reason: string
  save: (name: string) => Promise<void>
  backup?: () => void
  close: () => void
}) {
  const [value, setValue] = useState(name.slice(0, 89) + ' recovered')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  return (
    <Dialog
      title="Keep your edits"
      close={() => {
        if (!busy) close()
      }}
    >
      <p className="note">{reason}</p>
      <p className="note">
        Save the files in this tab as a separate project. The other copy stays unchanged.
      </p>
      <form
        className="creation"
        onSubmit={async (e) => {
          e.preventDefault()
          if (busy) return
          setBusy(true)
          try {
            await save(value.trim())
          } catch (e) {
            setError(e instanceof Error ? e.message : 'Storage unavailable.')
            setBusy(false)
          }
        }}
      >
        <label>
          Project name
          <input value={value} maxLength={100} onChange={(e) => setValue(e.target.value)} />
        </label>
        {error && (
          <p className="note error" role="alert">
            {error}
          </p>
        )}
        <footer>
          {backup && (
            <button type="button" disabled={busy} onClick={backup}>
              Export ZIP
            </button>
          )}
          <button className="primary" disabled={busy || !value.trim()}>
            Save as copy
          </button>
        </footer>
      </form>
    </Dialog>
  )
}
