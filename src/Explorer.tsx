import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from 'react'
import {
  ArrowUp,
  FilePlus2,
  Box,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  Crosshair,
  FolderTree,
  GripVertical,
  LayoutGrid,
  ListTree,
  Minus,
  PanelLeft,
  PanelRight,
  Search,
  Star,
  X,
} from 'lucide-react'
import {
  constrain,
  gutter,
  indexFolders,
  landing,
  navigatorWidth,
  type ExplorerState,
} from '../core/explorer'
import { nameOf, folderOf } from '../core/model'
import type { Layout, Point } from '../core/workspace'
import { Glyph, Workspaces } from './Chrome'
import { FolderArt } from './FolderArt'
import { fileDragType } from '../core/navigation'
import './explorer.css'

type Props = {
  project: string
  layout: Layout
  index: ReturnType<typeof indexFolders>
  state: ExplorerState
  update: (patch: Partial<ExplorerState>) => void
  changed: string[]
  open: (path: string, duplicate?: boolean) => void
  select: (i: number) => void
  manage: (i: number) => void
  add: (folder: string) => void
  create: () => void
  reveal: number
  onLift: (path: string) => void
}

export function Explorer({
  project,
  index,
  state,
  update,
  layout,
  changed,
  open,
  select,
  manage,
  add,
  create,
  reveal,
  onLift,
}: Props) {
  const shell = useRef<HTMLElement>(null),
    list = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ w: innerWidth, h: innerHeight - 127 })
  const [measured, setMeasured] = useState(0)
  const [drag, setDrag] = useState<Point | null>(null)
  const [query, setQuery] = useState('')
  const [filtering, setFiltering] = useState(false)
  const [highlight, setHighlight] = useState('')
  const [starred, setStarred] = useState(false)
  const { path, tree, collapsed, dock, point, stars } = state
  const board = layout.boards[layout.index]
  const active = board.panes.find((p) => p.id === board.active)?.path
  const opened = new Set(board.panes.map((p) => p.path))
  const [expanded, setExpanded] = useState(
    () =>
      new Set(
        Array.from(index.keys()).filter((k) => k && [...opened].some((p) => p.startsWith(k + '/'))),
      ),
  )
  const directory = index.get(path)!
  const top = tree ? '' : path
  const section = index.get(top)!
  const filter = query.trim().toLowerCase()
  const pool = starred ? stars : section.descendants
  const items = filter ? pool.filter((p) => p.toLowerCase().includes(filter)) : pool
  const limit = collapsed ? 38 : Math.max(0, Math.min(dock === 'free' ? 605 : 760, size.h - 2 * gutter))
  const panelH = measured ? Math.min(measured, limit) : limit
  const at =
    dock === 'free'
      ? constrain(point, size.w, size.h, panelH)
      : { x: dock === 'left' ? gutter : size.w - gutter - navigatorWidth, y: gutter }
  const location = drag ?? at
  const target = drag && landing(drag.x, size.w)

  useLayoutEffect(() => {
    const area = shell.current!.parentElement!
    const ob = new ResizeObserver(([entry]) =>
      setSize({ w: entry.contentRect.width, h: entry.contentRect.height }),
    )
    const box = new ResizeObserver(([entry]) => setMeasured(entry.contentRect.height))
    box.observe(shell.current!)
    ob.observe(area)
    return () => {
      ob.disconnect()
      box.disconnect()
    }
  }, [])
  useLayoutEffect(() => {
    list.current?.scrollTo(0, 0)
    setHighlight('')
  }, [path, tree, query, starred])
  function go(next: string) {
    setStarred(false)
    setQuery('')
    setFiltering(false)
    update({ path: next })
    if (next !== path)
      requestAnimationFrame(() => {
        if (document.activeElement === document.body) list.current?.focus({ preventScroll: true })
      })
  }
  function locate() {
    if (!active) return
    if (tree)
      setExpanded(
        (old) =>
          new Set([...old, ...Array.from(index.keys()).filter((k) => k && active.startsWith(k + '/'))]),
      )
    go(folderOf(active))
    requestAnimationFrame(() => {
      const file = list.current?.querySelector<HTMLButtonElement>('.selected')
      file?.focus({ preventScroll: true })
      file?.scrollIntoView({ block: 'nearest' })
    })
  }
  const previousReveal = useRef(0)
  useEffect(() => {
    if (reveal && reveal !== previousReveal.current) locate()
    previousReveal.current = reveal
  }, [reveal])
  function move(e: PointerEvent<HTMLDivElement>) {
    if (e.button !== 0) return
    e.preventDefault()
    const handle = e.currentTarget,
      id = e.pointerId
    handle.setPointerCapture(id)
    let position: Point | undefined
    const change = (ev: globalThis.PointerEvent) => {
      const x = ev.clientX - e.clientX,
        y = ev.clientY - e.clientY
      if (!position && Math.hypot(x, y) < 4) return
      position = constrain({ x: at.x + x, y: at.y + y }, size.w, size.h, panelH)
      setDrag(position)
    }
    const done = (ev: globalThis.PointerEvent) => {
      handle.removeEventListener('pointermove', change)
      handle.removeEventListener('lostpointercapture', done)
      handle.removeEventListener('pointerup', done)
      setDrag(null)
      if (position && ev.type === 'pointerup') {
        update({ point: position, dock: landing(position.x, size.w) })
      }
    }
    handle.addEventListener('pointermove', change)
    handle.addEventListener('pointerup', done)
    handle.addEventListener('lostpointercapture', done)
  }
  function keyboard(e: KeyboardEvent<HTMLElement>) {
    if (e.metaKey || e.altKey || e.ctrlKey) return
    if (e.key === 'Escape' && filtering) {
      setFiltering(false)
      setQuery('')
      return
    }
    if (e.target instanceof HTMLInputElement) {
      if (e.key === 'Enter' || e.key === 'ArrowDown') {
        e.preventDefault()
        const first = list.current?.querySelector<HTMLButtonElement>('.file-row:not(.folder)')
        if (e.key === 'Enter') first?.click()
        else first?.focus()
      }
      return
    }
    if (e.key === 'Backspace' && !tree && path) {
      e.preventDefault()
      go(folderOf(path))
      return
    }
    if (e.key === '/') {
      e.preventDefault()
      setFiltering(true)
      return
    }
    if (!e.key.startsWith('Arrow')) return
    const controls = Array.from(
      list.current?.querySelectorAll<HTMLButtonElement>('button:not(.favorite-toggle)') ?? [],
    )
    if (!controls.length) return
    const i = controls.indexOf(e.target as HTMLButtonElement)
    const tile = (e.target as HTMLElement).classList.contains('folder-tile')
    const delta = (
      { ArrowDown: tile ? 2 : 1, ArrowUp: tile ? -2 : -1, ArrowLeft: -1, ArrowRight: 1 } as Record<
        string,
        number
      >
    )[e.key]
    e.preventDefault()
    controls[Math.max(0, Math.min(controls.length - 1, i + delta))]?.focus()
  }
  function fileRow(p: string, showPath = false) {
    const parent = folderOf(p),
      folder = parent === top ? '' : parent
    const saved = stars.includes(p)
    const matching = highlight && p.startsWith(highlight + '/')
    return (
      <div key={p} className={'file-wrap' + (saved ? ' saved' : '')}>
        <button
          draggable
          onDragStart={(e) => {
            e.dataTransfer.setData(fileDragType, p)
            e.dataTransfer.effectAllowed = 'copy'
            onLift(p)
          }}
          onDragEnd={() => onLift('')}
          className={'file-row' + (active === p ? ' selected' : '') + (matching ? ' linked' : '')}
          aria-label={p}
          aria-current={active === p ? 'true' : undefined}
          title={p + ' · Drag to place a new view · Shift-click for a second view'}
          onClick={(e) => open(p, e.shiftKey)}
        >
          <Glyph path={p} />
          <span className="file-name">{nameOf(p)}</span>
          <span className="spacer" />
          {showPath && folder && <small>{nameOf(folder)}</small>}
          {(opened.has(p) || changed.includes(p)) && (
            <i
              className={changed.includes(p) ? 'dirty' : ''}
              aria-label={changed.includes(p) ? 'Unsaved' : 'Open'}
            />
          )}
        </button>
        <button
          className="favorite-toggle"
          title={(saved ? 'Unstar ' : 'Star ') + p}
          aria-pressed={saved}
          onClick={() => update({ stars: saved ? stars.filter((f) => f !== p) : [...stars, p] })}
        >
          <Star size={13} fill={saved ? 'currentColor' : 'none'} />
        </button>
      </div>
    )
  }
  function branch(key: string): ReactNode {
    const dir = index.get(key)!
    return (
      <>
        {dir.children.map((k) => {
          const shown = expanded.has(k)
          return (
            <div key={k}>
              <button
                className="file-row folder"
                aria-expanded={shown}
                title={k}
                onClick={() => {
                  const next = new Set(expanded)
                  if (shown) next.delete(k)
                  else next.add(k)
                  setExpanded(next)
                }}
              >
                {shown ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                <FolderArt name={nameOf(k)} small />
                <span className="file-name">{nameOf(k)}</span>
                <small>{index.get(k)!.descendants.length}</small>
              </button>
              {shown && <div className="subtree">{branch(k)}</div>}
            </div>
          )
        })}
        {dir.files.map((p) => fileRow(p))}
      </>
    )
  }
  const parts = top ? top.split('/') : []
  const side = dock === 'left' ? 'right' : 'left'
  return (
    <>
      {target && target !== 'free' && <div className={'dock-guide ' + target} />}
      <aside
        aria-label="Project explorer"
        data-dock={dock}
        className={'navigator ' + (drag ? 'moving ' : '') + (collapsed ? 'folded' : '')}
        ref={shell}
        style={{ width: navigatorWidth, left: location.x, top: location.y, maxHeight: limit }}
        onKeyDown={keyboard}
      >
        <div className="folder-window">
          <div className="folder-bar">
            <svg
              viewBox="0 0 248 38"
              preserveAspectRatio="none"
              className="folder-lip"
              aria-hidden="true"
            >
              <path d="M.5 38V13Q.5 .5 13 .5H112Q119 .5 124 7L139 26Q142 30 149 30H236Q245 30 247.5 38" />
            </svg>
            <div
              className="folder-handle"
              onPointerDown={move}
              title="Drag Explorer to float or dock at either edge"
            >
              <GripVertical size={15} />
              <span>{collapsed ? project : 'Explorer'}</span>
            </div>
            <div className="folder-actions">
              {!collapsed && (
                <button
                  title={tree ? 'Folder view' : 'Tree view'}
                  onClick={() => {
                    setStarred(false)
                    update({ tree: !tree })
                    setQuery('')
                    setFiltering(false)
                  }}
                >
                  {tree ? <LayoutGrid size={15} /> : <ListTree size={16} />}
                </button>
              )}
              <button title={'Dock ' + side} onClick={() => update({ dock: side })}>
                {side === 'left' ? <PanelLeft size={15} /> : <PanelRight size={15} />}
              </button>
              <button
                title={collapsed ? 'Expand Explorer' : 'Minimize Explorer'}
                onClick={() => update({ collapsed: !collapsed })}
              >
                {collapsed ? <ChevronDown size={16} /> : <Minus size={16} />}
              </button>
            </div>
          </div>
          {!collapsed && (
            <div className="folder-body">
              <div className="path-line">
                {filtering ? (
                  <div className="folder-filter">
                    <Search size={14} />
                    <input
                      autoFocus
                      aria-label="Filter files"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder={'Filter ' + (nameOf(top) || project) + '…'}
                    />
                    <button
                      title="Close filter"
                      onClick={() => {
                        setFiltering(false)
                        setQuery('')
                      }}
                    >
                      <X size={14} />
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="crumbs" title={[project, ...parts].join(' / ')}>
                      <button
                        className="project-root"
                        title="Project root"
                        onClick={() => {
                          go('')
                          update({ tree: false })
                        }}
                      >
                        <Box size={16} />
                        {parts.length < 2 && <span>{project}</span>}
                      </button>
                      {parts.length > 1 && (
                        <>
                          <ChevronRight size={12} />
                          <button title={folderOf(top)} onClick={() => go(folderOf(top))}>
                            <span>{parts.length === 2 ? parts.at(-2) : '…'}</span>
                          </button>
                        </>
                      )}
                      {!!parts.length && (
                        <>
                          <ChevronRight size={12} />
                          <span className="current-folder">{nameOf(top)}</span>
                        </>
                      )}
                    </div>
                    {tree ? (
                      <button title="Collapse folders" onClick={() => setExpanded(new Set())}>
                        <ChevronsDownUp size={15} />
                      </button>
                    ) : (
                      top && (
                        <button
                          className="up-folder"
                          title="Parent folder (Backspace)"
                          onClick={() => go(folderOf(top))}
                        >
                          <ArrowUp size={15} />
                        </button>
                      )
                    )}
                    <button title="New file here" onClick={() => add(top)}>
                      <FilePlus2 size={16} />
                    </button>
                    <button title="Filter files (/)" onClick={() => setFiltering(true)}>
                      <Search size={15} />
                    </button>
                  </>
                )}
              </div>
              <div className="explorer-scroll" ref={list} tabIndex={-1}>
                {!starred && !tree && !filter && directory.children.length > 0 && (
                  <div className="folder-grid" key={path}>
                    {directory.children.map((k) => {
                      const label = nameOf(k),
                        count = index.get(k)!.descendants.length
                      return (
                        <button
                          className="folder-tile"
                          key={k}
                          aria-label={'Browse ' + k}
                          title={k + ' · ' + count + (count === 1 ? ' file' : ' files')}
                          onMouseEnter={() => setHighlight(k)}
                          onMouseLeave={() => setHighlight('')}
                          onClick={() => go(k)}
                        >
                          <span className="tile-icon">
                            <FolderArt name={label} />
                            <small>{count}</small>
                          </span>
                          <span className="tile-name">{label}</span>
                        </button>
                      )
                    })}
                  </div>
                )}
                <div className="folder-label">
                  {tree && !filter && !starred ? <FolderTree size={14} /> : null}
                  {starred ? 'Starred' : filter ? 'Matches' : tree ? 'Project tree' : 'Files'}{' '}
                  <span>{items.length}</span>
                  <button
                    className="favorites"
                    aria-pressed={starred}
                    title={starred ? 'Show all files' : 'Show starred files'}
                    onClick={() => setStarred(!starred)}
                  >
                    <Star size={14} fill={starred ? 'currentColor' : 'none'} />
                  </button>
                  <button title="Reveal active file (Ctrl Shift E)" disabled={!active} onClick={locate}>
                    <Crosshair size={15} />
                  </button>
                </div>
                <div className="explorer-files" key={path + tree + starred}>
                  {!starred && tree && !filter ? branch('') : items.map((p) => fileRow(p, true))}
                  {!items.length && (
                    <div className="no-files">
                      {filter
                        ? 'No matching files'
                        : starred
                          ? 'Hover over a file and select the star to keep it here.'
                          : 'No supported files'}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
        {!collapsed && <Workspaces layout={layout} select={select} manage={manage} create={create} />}
      </aside>
    </>
  )
}
