import { useEffect, useMemo, useRef, useState } from 'react'
import {
  FilePlus2,
  Plus,
  FolderOpen,
  FileArchive,
  Files,
  Sun,
  Moon,
  Folder,
  ChevronRight,
  Check,
  CloudOff,
  Laptop,
} from 'lucide-react'
import { projectName, checkNew } from '../core/creation'
import type { Sources } from '../core/model'
import { importCopies } from '../core/portable'
import { BrowserOpen, importZip } from './Portable'
import { Library, ProjectActions } from './Library'
import { listCopies, loadCopy, type Summary, type LocalProject } from './drafts'
import { platform } from './platform'
import { useAccount, AccountButton, AccountDialog } from './Account'
import { Dialog, Logo, Glyph } from './Chrome'
import { smallScreen, usePhoneViewport } from './touch'

const message = (err: unknown) =>
  err instanceof Error
    ? err.message.replace(/^Error invoking remote method '[^']+': Error: /, '')
    : String(err)
type Load = (project: LocalProject) => void
// Keep the input editable for arbitrary names, including extensionless files.
function PathField({
  label,
  value,
  change,
  files,
  required = true,
}: {
  label: string
  value: string
  change: (text: string) => void
  files?: Sources
  required?: boolean
}) {
  const input = useRef<HTMLInputElement>(null)
  const suffixes = useMemo(() => {
    const counts = new Map<string, number>()
    for (const path of Object.keys(files ?? {})) {
      const ext = path.match(/\.[a-z0-9]{1,6}$/i)?.[0].toLowerCase()
      if (ext) counts.set(ext, (counts.get(ext) ?? 0) + 1)
    }
    const ranked = Array.from(counts.keys()).sort((a, b) => counts.get(b)! - counts.get(a)!)
    return [
      ...new Set([...ranked.slice(0, 4), '.ts', '.tsx', '.js', '.py', '.html', '.css', '.json', '.md']),
    ].slice(0, 10)
  }, [files])
  const cut = value.lastIndexOf('/') + 1
  const name = value.slice(cut)
  const ext = name.match(/\.[a-z0-9]*$/i)?.[0] ?? ''
  function choose(suffix: string) {
    const base = name.slice(0, name.length - ext.length)
    const next = value.slice(0, cut) + (base || 'untitled') + suffix
    change(next)
    input.current?.focus()
    requestAnimationFrame(() => {
      const el = input.current
      if (el?.value === next)
        el.setSelectionRange(base ? next.length : cut, base ? next.length : cut + 8)
    })
  }
  return (
    <>
      <label>
        {label}
        {!required && <small>Optional</small>}
        <input
          ref={input}
          autoFocus={required}
          aria-label={label}
          placeholder="src/main.ts"
          value={value}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          onChange={(e) => change(e.target.value)}
        />
      </label>
      <div
        className="suffixes"
        role="group"
        aria-label="File extensions"
        onMouseDown={(e) => e.preventDefault()}
      >
        {suffixes.map((suffix) => (
          <button
            key={suffix}
            type="button"
            aria-pressed={ext.toLowerCase() === suffix}
            onClick={() => choose(suffix)}
          >
            {suffix}
          </button>
        ))}
      </div>
    </>
  )
}
export function NewProject({
  close,
  load,
  fileFirst = false,
}: {
  close: () => void
  load: Load
  fileFirst?: boolean
}) {
  const [name, setName] = useState('')
  const [first, setFirst] = useState('')
  const [where, setWhere] = useState(window.studio ? 'folder' : 'local')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const file = first.trim()
  const title =
    name.trim() ||
    (fileFirst
      ? file
          .split('/')
          .at(-1)
          ?.replace(/\.[^.]*$/, '') || ''
      : '')
  async function create() {
    if (busy) return
    setError('')
    try {
      projectName(title)
      if (file) checkNew({}, file)
      setBusy(true)
      if (where === 'folder') {
        const project = await platform.createProject(title, file)
        if (project) load(project)
      } else {
        if (where === 'local') await listCopies()
        load({
          key: 'copy:' + crypto.randomUUID(),
          files: file ? { [file]: '' } : {},
          name: title,
          skipped: 0,
          remember: where === 'local',
        })
      }
    } catch (e) {
      if ((e as Error).name !== 'AbortError')
        setError(
          where === 'local' &&
            ['SecurityError', 'InvalidStateError', 'QuotaExceededError'].includes((e as Error).name)
            ? 'Storage unavailable. Choose a temporary project.'
            : message(e),
        )
    } finally {
      setBusy(false)
    }
  }
  const field = (
    <PathField
      label="First file"
      required={fileFirst}
      value={first}
      change={(text) => {
        setFirst(text)
        setError('')
      }}
    />
  )
  return (
    <Dialog
      title={fileFirst ? 'New file' : 'New project'}
      close={() => {
        if (!busy) close()
      }}
    >
      <form
        className="creation"
        onSubmit={(e) => {
          e.preventDefault()
          void create()
        }}
      >
        {fileFirst && field}
        <label>
          Project name
          <input
            autoFocus={!fileFirst}
            aria-label="Project name"
            maxLength={100}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={fileFirst && title ? title : 'My project'}
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
          />
        </label>
        {!fileFirst && field}
        {!window.studio && (
          <label>
            Save to
            <select
              value={where}
              onChange={(e) => {
                setWhere(e.target.value)
                setError('')
              }}
            >
              <option value="local">This browser · autosave</option>
              {!!window.showDirectoryPicker && <option value="folder">Folder on this device</option>}
              <option value="memory">Temporary session · export ZIP</option>
            </select>
          </label>
        )}
        <p className="note">
          {where === 'folder'
            ? 'Choose a parent folder next. Nexus will create a new folder inside it.'
            : where === 'local'
              ? 'Stored in this browser on this device. Clearing site data removes the project.'
              : 'Export ZIP before closing this tab to keep your work.'}
        </p>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <footer>
          <button type="button" disabled={busy} onClick={close}>
            Cancel
          </button>
          <button className="primary" disabled={!title || busy || (fileFirst && !file)}>
            {busy ? 'Creating…' : fileFirst ? 'Create file' : 'Create project'}
          </button>
        </footer>
      </form>
    </Dialog>
  )
}
export function NewFile({
  files,
  folder,
  project,
  close,
  create,
  copies,
}: {
  files: Sources
  folder: string
  project: string
  close: () => void
  create: (path: string) => Promise<void>
  copies: boolean
}) {
  const [path, setPath] = useState(folder ? folder + '/' : '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const file = path.trim()
  async function submit() {
    if (busy) return
    try {
      checkNew(files, file)
      setBusy(true)
      await create(file)
    } catch (e) {
      setError(message(e))
      setBusy(false)
    }
  }
  return (
    <Dialog
      title="New file"
      close={() => {
        if (!busy) close()
      }}
    >
      <form
        className="creation"
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
      >
        <div className="target-folder">
          <Folder size={17} />
          <span>{project}</span>
          <ChevronRight size={14} />
          <Glyph path={file} />
          <span>{file || '…'}</span>
        </div>
        <PathField
          label="File path"
          files={files}
          value={path}
          change={(text) => {
            setPath(text)
            setError('')
          }}
        />
        <p className="note">
          Use / to create subfolders.{' '}
          {copies ? 'This changes the browser copy.' : 'The new file will be created on disk.'}
        </p>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <footer>
          <button type="button" disabled={busy} onClick={close}>
            Cancel
          </button>
          <button className="primary" disabled={!file || file.endsWith('/') || busy}>
            {busy ? 'Creating…' : 'Create file'}
          </button>
        </footer>
      </form>
    </Dialog>
  )
}

// The open folder is also the primary action on the project canvas.
export function StudioFolder() {
  return (
    <svg className="studio-folder" viewBox="0 0 220 180" aria-hidden="true">
      <defs>
        <linearGradient id="back" x2="0.2" y2="1">
          <stop stopColor="#69f0dc" />
          <stop offset="1" stopColor="#087c7e" />
        </linearGradient>
        <linearGradient id="front" x1="0.15" x2=".85" y2="1">
          <stop stopColor="#a0ffeb" />
          <stop offset=".46" stopColor="#56e0c5" />
          <stop offset="1" stopColor="#12a99f" />
        </linearGradient>
        <linearGradient id="face" x2=".3" y2="1">
          <stop stopColor="#efffff" />
          <stop offset="1" stopColor="#88c6db" />
        </linearGradient>
      </defs>
      <g transform="rotate(-6 110 90)">
        <path
          d="M22 133V42Q22 30 34 30H77C88 30 88 43 101 43H182Q194 43 194 55V139Q194 151 182 151H39Z"
          fill="url(#back)"
          stroke="#baffef"
        />
        <g className="leaf-one" transform="rotate(13 146 108)">
          <rect x="73" y="24" width="106" height="114" rx="10" fill="#9d91fc" stroke="#cfcbff" />
          <path d="M137 38h24m-26 8h20" stroke="#e1dcff" strokeWidth="4" strokeLinecap="round" />
        </g>
        <g className="leaf-two" transform="rotate(-6 97 91)">
          <rect x="43" y="21" width="104" height="113" rx="10" fill="url(#face)" stroke="#fff" />
          <path
            d="M67 36l-7 6 7 6m14-12 7 6-7 6m-5-14-5 16"
            stroke="#32727b"
            strokeWidth="3"
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path d="M60 59h35m8 0h18m-61 9h52" stroke="#7ab3bc" strokeWidth="4" strokeLinecap="round" />
        </g>
        <path
          d="M17 81Q15 70 28 70H92C106 70 105 58 121 58H192Q206 58 204 72L193 145Q191 157 177 157H44Q30 157 28 145Z"
          fill="url(#front)"
          stroke="#a9ffee"
          strokeWidth="1.5"
        />
        <path d="M29 81H92" stroke="#fff" strokeWidth="3" strokeLinecap="round" opacity=".55" />
        <g transform="translate(89 91) scale(1.33)" fill="#075956">
          <path d="M3 8 10 4 29 24 22 28Z" />
          <path d="M3 8 10 16 3 22ZM22 7 29 3V24L22 17Z" opacity=".65" />
        </g>
      </g>
    </svg>
  )
}

export function Projects({ load }: { load: Load }) {
  const {
    current: { dark, reduced },
    change: adjust,
  } = useAccount()
  const [dialog, setDialog] = useState<'' | 'project' | 'file' | 'open' | 'account'>('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [recent, setRecent] = useState<Summary[]>([])
  const [selected, select] = useState<Summary | null>(null)
  const [phone, setPhone] = useState(() => matchMedia(smallScreen).matches)
  const zip = useRef<HTMLInputElement>(null),
    files = useRef<HTMLInputElement>(null)
  const desktop = !!window.studio
  usePhoneViewport(phone)
  function refresh() {
    if (!desktop)
      listCopies()
        .then(setRecent)
        .catch(() => setError('Browser storage is disabled. You can still work in a temporary project.'))
  }
  useEffect(() => {
    refresh()
    window.addEventListener('focus', refresh)
    const media = matchMedia(smallScreen)
    function change() {
      setPhone(media.matches)
    }
    media.addEventListener('change', change)
    return () => {
      media.removeEventListener('change', change)
      window.removeEventListener('focus', refresh)
    }
  }, [desktop])
  const close = () => setDialog('')
  async function start(p: Promise<LocalProject | null>) {
    setError('')
    setBusy(true)
    close()
    try {
      const item = await p
      if (item) load(item)
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setError(message(e))
    } finally {
      setBusy(false)
    }
  }
  function open() {
    if (desktop) void start(platform.open())
    else setDialog('open')
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (busy || selected) return
      if (dialog || !(e.ctrlKey || e.metaKey)) return
      if (e.key.toLowerCase() === 'n') {
        e.preventDefault()
        setDialog(e.shiftKey ? 'project' : 'file')
      }
      if (e.key.toLowerCase() === 'o') {
        e.preventDefault()
        open()
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  return (
    <div
      className={
        'studio projects ' +
        (phone ? 'phone ' : '') +
        (dark ? 'dark' : 'light') +
        (desktop ? ' native' : '') +
        (reduced ? ' reduced' : '')
      }
    >
      <header className="project-bar" inert={busy}>
        <Logo />
        <strong>Nexus Studio</strong>
        <i />
        <span>Projects</span>
        <div className="spacer" />
        <AccountButton show={() => setDialog('account')} />
        <button title="Toggle theme" onClick={() => adjust({ dark: !dark })}>
          {dark ? <Sun /> : <Moon />}
        </button>
      </header>
      <main className="project-scroll" inert={busy}>
        <div className={recent.length ? 'start-body has-projects' : 'start-body'}>
          <div className="launch-map">
            <svg
              className="start-links"
              viewBox="0 0 840 336"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <path className="l-open" d={desktop ? 'M201 172H350' : 'M198 94C303 94 259 162 356 162'} />
              <path className="l-file" d={desktop ? 'M640 172H490' : 'M642 94C537 94 581 162 484 162'} />
              {!desktop && (
                <>
                  <path className="l-import" d="M198 242C303 242 259 179 356 179" />
                  <path className="l-zip" d="M642 242C537 242 581 179 484 179" />
                </>
              )}
            </svg>
            <div className="start-center">
              <button
                className="start-create"
                aria-label="New project"
                onClick={() => setDialog('project')}
              >
                <StudioFolder />
                <span>
                  <Plus size={19} />
                  New project
                </span>
              </button>
            </div>
            <button className="start-node l-open" title="Open project (Ctrl O)" onClick={open}>
              <i>
                <FolderOpen />
              </i>
              Open project
            </button>
            <button className="start-node l-file" onClick={() => setDialog('file')}>
              <i>
                <FilePlus2 />
              </i>
              New file
            </button>
            {!desktop && (
              <>
                <button className="start-node l-import" onClick={() => files.current?.click()}>
                  <i>
                    <Files />
                  </i>
                  Import files
                </button>
                <button className="start-node l-zip" onClick={() => zip.current?.click()}>
                  <i>
                    <FileArchive />
                  </i>
                  Import ZIP
                </button>
                <input
                  hidden
                  ref={zip}
                  type="file"
                  accept=".zip,application/zip"
                  onChange={(e) => {
                    const file = e.target.files?.[0]
                    if (file) void start(importZip(file))
                    e.target.value = ''
                  }}
                />
                <input
                  hidden
                  ref={files}
                  multiple
                  type="file"
                  onChange={(e) => {
                    if (e.target.files?.length) void start(importCopies(Array.from(e.target.files)))
                    e.target.value = ''
                  }}
                />
              </>
            )}
          </div>
          {error && (
            <p role="alert" className="start-error">
              {error}
            </p>
          )}
          {!!recent.length && (
            <Library items={recent} open={(item) => start(loadCopy(item.key))} manage={select} />
          )}
        </div>
      </main>
      <footer className="project-foot">
        {desktop ? <Laptop size={15} /> : <CloudOff size={15} />}
        {desktop ? 'Desktop' : 'Local workspace'}
        <span className="spacer" />
        <Check size={14} />
        No account required
      </footer>
      {selected && (
        <ProjectActions
          item={selected}
          close={() => {
            select(null)
            refresh()
          }}
        />
      )}
      {dialog === 'account' && <AccountDialog close={close} />}
      {dialog === 'open' && (
        <BrowserOpen
          activeKey=""
          close={close}
          folder={() => start(platform.open())}
          load={start}
          create={() => setDialog('project')}
        />
      )}
      {(dialog === 'project' || dialog === 'file') && (
        <NewProject close={close} fileFirst={dialog === 'file'} load={load} />
      )}
      {busy && <div className="overlay">Opening project…</div>}
    </div>
  )
}
