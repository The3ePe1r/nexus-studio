import { useState, useLayoutEffect, useEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import {
  FolderOpen,
  GitBranch,
  PanelLeft,
  ChevronLeft,
  ChevronRight,
  Search,
  Sun,
  Moon,
  Settings2,
  Layers,
  ChevronDown,
  HardDrive,
  Check,
  Undo2,
  Save,
  Keyboard,
  AlertTriangle,
  CircleX,
  LayoutGrid,
  Workflow,
  History,
  Plus,
} from 'lucide-react'
import '@fontsource-variable/inter/index.css'
import '@fontsource-variable/jetbrains-mono/index.css'
import './style.css'
import {
  type Project,
  type Change,
  type Sources,
  type Location,
  type Query,
  type Link,
  nameOf,
} from '../core/model'
import { SearchBox, SpaceForm } from './Commands'
import { restore, initial, batch, arrange, fit, clamp, type Board, type Layout } from '../core/workspace'
import { Explorer } from './Explorer'
import {
  indexFolders,
  readExplorer,
  reserve,
  navigatorWidth,
  gutter,
  type ExplorerState,
} from '../core/explorer'
import { Logo, Glyph, Dialog, Dropdown } from './Chrome'
import { Canvas } from './Canvas'
import { Connections, Wiring, Diff } from './Review'
import type { EditorHandle, ViewCache } from './Editor'
import { platform, useLanguage } from './platform'

import { Trace } from './Trace'
import {
  closeView,
  reopenView,
  traceBoard,
  editorOffset,
  filePane,
  reviseBoard,
} from '../core/navigation'
import './motion.css'
import './mobile.css'
import { BrowserOpen, downloadCopies } from './Portable'
import { readModes, detect } from '../core/syntax'
import { SyntaxPicker } from './SyntaxPicker'
import { importCopies } from '../core/portable'

type Modal =
  | {
      type:
        | 'browser'
        | 'search'
        | 'settings'
        | 'syntax'
        | 'problems'
        | 'workspace'
        | 'related'
        | 'open'
        | 'discard'
        | 'reload'
      index?: number
      path?: string
    }
  | { type: 'wire'; from?: string; to?: string }
  | { type: 'links'; links: Link[] }
  | { type: 'refs'; items: Location[] }
type Place = { id: string; line: number; col: number; pos: number }
const message = (e: unknown) => (e instanceof Error ? e.message : String(e))
const dims = (width: number) => [innerWidth - width, innerHeight - 127] as const
function Studio({ project, replace }: { project: Project; replace: (p: Project) => void }) {
  const pref = 'nexus.v1.' + project.key
  const cache = useRef<ViewCache>(new Map()).current
  const [lift, setLift] = useState('')
  const [reduced, setReduced] = useState(() => localStorage.getItem('motion') === 'reduced')
  useEffect(() => {
    localStorage.setItem('motion', reduced ? 'reduced' : 'full')
  }, [reduced])
  const [compact, setCompact] = useState(() => innerWidth < 760)
  const [side, setSide] = useState(() => innerWidth >= 760)
  const copies = project.key.startsWith('copy:')
  useEffect(() => {
    const mq = matchMedia('(max-width:759px)')
    const changed = () => {
      setCompact(mq.matches)
      setSide(!mq.matches)
    }
    mq.addEventListener('change', changed)
    return () => mq.removeEventListener('change', changed)
  }, [])
  const [dark, setDark] = useState(() => localStorage.getItem('theme') !== 'light')
  const [files, setFiles] = useState<Sources>(project.files),
    [saved, setSaved] = useState<Sources>(project.files)
  const [layout, setLayout] = useState<Layout>(
    () =>
      restore(localStorage.getItem(pref), files) ??
      initial(files, ...dims(compact ? 0 : navigatorWidth + gutter), project.sample),
  )
  const [modal, setModal] = useState<Modal | null>(null)
  const [menu, setMenu] = useState('')
  const [focus, setFocus] = useState(() => {
    const w = layout.boards[layout.index]
    return compact && w.panes.some((p) => p.id === w.active && !p.collapsed) ? w.active : ''
  })
  const [undo, setUndo] = useState<Change[][]>([])
  const [history, setHistory] = useState<{ paths: string[]; at: number }>({ paths: [], at: -1 })
  const [notice, setNotice] = useState(
    project.skipped ? project.skipped + ' files or folders skipped. Check workspace limits.' : '',
  )
  const [conflicts, setConflicts] = useState<Sources>({})
  const [cursor, setCursor] = useState<Place>({ id: '', line: 1, col: 1, pos: 0 })
  const [branch, setBranch] = useState('')
  const [opening, setOpening] = useState(false)
  const { graph, query, busy, error } = useLanguage(files)
  const editors = useRef(new Map<string, EditorHandle>())
  const session = layout.boards[layout.index]
  const { panes, active, zoom } = session
  const [modes, setModes] = useState(() =>
    readModes(localStorage.getItem(pref + '.modes'), project.files),
  )
  const current = panes.find((p) => p.id === active)
  const [folders] = useState(() => indexFolders(Object.keys(project.files)))
  const [explorer, setExplorer] = useState(() =>
    readExplorer(localStorage.getItem(pref + '.explorer'), folders, current?.path),
  )
  const [reveal, setReveal] = useState(0)
  useEffect(() => {
    if (!side) setReveal(0)
  }, [side])
  const sideWidth = side && !compact ? reserve(explorer) : 0
  const changeExplorer = (patch: Partial<ExplorerState>) =>
    setExplorer((prev) => ({ ...prev, ...patch }))
  function locate() {
    setSide(true)
    changeExplorer({ collapsed: false })
    setReveal((n) => n + 1)
  }
  useLayoutEffect(() => {
    try {
      localStorage.setItem(pref + '.explorer', JSON.stringify(explorer))
    } catch {
      setNotice('Unable to save Explorer position.')
    }
  }, [explorer])
  const changed = Object.keys(files).filter((p) => files[p] !== saved[p])
  const paths = [...new Set(panes.map((p) => p.path))]
  const wireCount = new Set(
    graph.links
      .filter((l) => paths.includes(l.from) && paths.includes(l.to))
      .map((l) => JSON.stringify([l.from, l.to])),
  ).size
  const close = () => setModal(null)
  const wire = (from?: string, to?: string) => {
    if (from && to && from === to) {
      note('Invalid connection. Choose a different target file.')
      return
    }
    if (from && !graph.symbols[from]?.some((s) => s.output)) {
      note('Select a named function export.')
      return
    }
    setModal({ type: 'wire', from, to })
  }
  const update = (patch: Partial<Board>) =>
    setLayout((s) => ({
      ...s,
      boards: s.boards.map((w, i) => (i === s.index ? reviseBoard(w, patch) : w)),
    }))
  useLayoutEffect(() => {
    function resize() {
      if (session.autoFit) update(fit(panes, ...dims(sideWidth)))
    }
    resize()
    window.addEventListener('resize', resize)
    return () => window.removeEventListener('resize', resize)
  }, [sideWidth, session.autoFit, layout.index])
  const fitView = () => update(fit(panes, ...dims(sideWidth)))
  const auto = () => {
    const p = arrange(panes)
    update({ panes: p, ...fit(p, ...dims(sideWidth)) })
  }
  const note = (s: string) => setNotice(s)
  const activeCursor = cursor.id === active ? cursor : { line: current?.line ?? 1, col: 1, pos: 0 }
  useEffect(() => {
    if (!notice) return
    const t = setTimeout(() => note(''), 4000)
    return () => clearTimeout(t)
  }, [notice])
  useEffect(() => {
    localStorage.setItem('theme', dark ? 'dark' : 'light')
  }, [dark])
  // Coalesce pointer events without losing the last position on project switch or exit.
  const pending = useRef<Layout | null>(null)
  const timer = useRef<number | undefined>(undefined)
  function flushLayout() {
    window.clearTimeout(timer.current)
    timer.current = undefined
    if (!pending.current) return
    try {
      localStorage.setItem(pref, JSON.stringify(pending.current))
    } catch {
      note('Unable to persist the workspace. Check local storage.')
    }
    pending.current = null
  }
  useLayoutEffect(() => {
    window.addEventListener('beforeunload', flushLayout)
    return () => {
      window.removeEventListener('beforeunload', flushLayout)
      flushLayout()
    }
  }, [pref])
  useLayoutEffect(() => {
    pending.current = layout
    timer.current ??= window.setTimeout(flushLayout, 180)
  }, [layout])
  useLayoutEffect(() => {
    platform.dirty(!!changed.length)
    function guard(e: BeforeUnloadEvent) {
      if (changed.length && !window.studio) {
        e.preventDefault()
        e.returnValue = true
      }
    }
    window.addEventListener('beforeunload', guard)
    return () => window.removeEventListener('beforeunload', guard)
  }, [changed.length])
  useEffect(() => {
    if (!menu) return
    const clear = () => setMenu('')
    window.addEventListener('pointerdown', clear)
    return () => window.removeEventListener('pointerdown', clear)
  }, [menu])
  const checking = useRef(false)
  const fileList = copies ? '' : paths.join('\n')
  useEffect(() => {
    let stale = false
    async function check() {
      if (checking.current || document.hidden || opening) return
      checking.current = true
      try {
        const found: Sources = {}
        for (const path of paths) {
          if (stale) return
          try {
            const disk = await platform.read(project.key, path)
            if (disk !== saved[path]) found[path] = disk
          } catch {
            found[path] = ''
          }
        }
        if (!stale) setConflicts(found)
      } finally {
        checking.current = false
      }
    }
    if (copies) return
    const timer = setInterval(check, 3500)
    window.addEventListener('focus', check)
    return () => {
      stale = true
      clearInterval(timer)
      window.removeEventListener('focus', check)
    }
  }, [saved, fileList, opening])
  function remember(path: string) {
    setHistory((h) =>
      h.paths[h.at] === path ? h : { paths: [...h.paths.slice(0, h.at + 1), path], at: h.at + 1 },
    )
  }
  useEffect(() => {
    if (current) remember(current.path)
  }, [current?.path])
  function activate(id: string) {
    if (id !== active) update({ active: id })
  }
  function open(path: string, line?: number, duplicate = false, offset?: number) {
    close()
    if (!Object.hasOwn(files, path)) return
    const existing =
      !duplicate && (current?.path === path ? current : panes.find((p) => p.path === path))
    const [width, height] = dims(sideWidth)
    const p = existing || filePane(path, files[path], session.center)
    if (!existing) {
      p.x -= p.w / 2
      p.y -= p.h / 2 + 34
      if (panes.length) {
        const base = current ?? panes.at(-1)!
        p.x = base.x + base.w + 156
        p.y = base.y
        const overlaps = () =>
          panes.some(
            (n) =>
              n.x < p.x + p.w + 20 &&
              p.x < n.x + n.w + 20 &&
              p.y < n.y + n.h + 20 &&
              n.y < p.y + p.h + 20,
          )
        if (overlaps()) {
          p.x = base.x
          p.y = base.y + base.h + 48
        }
        while (overlaps()) p.y += p.h + 45
      }
      setFocus('')
    } else if (focus) setFocus(p.id)
    if (compact) {
      setSide(false)
      setFocus(p.id)
    }
    const next = { ...p, collapsed: false, line: line ?? p.line }
    const visible =
      (Math.abs(session.center.x - p.x - p.w / 2) + p.w / 2) * zoom < width / 2 &&
      (Math.abs(session.center.y - p.y - p.h / 2) + p.h / 2) * zoom < height / 2
    const layoutFit = fit([...panes, next], width, height)
    update({
      active: p.id,
      panes: existing ? panes.map((n) => (n.id === p.id ? next : n)) : [...panes, next],
      ...(!existing && layoutFit.zoom >= 0.71
        ? layoutFit
        : !visible || zoom < 0.7
          ? { center: { x: p.x + p.w / 2, y: p.y + p.h / 2 + 20 }, zoom: clamp(zoom, 0.82, 1.15) }
          : {}),
    })
    if (line)
      requestAnimationFrame(() =>
        editors.current
          .get(p.id)
          ?.jump(line, offset === undefined ? undefined : editorOffset(files[path], offset)),
      )
  }
  async function readBranch() {
    const name = await platform.branch?.(project.key)
    setBranch(name ?? '')
    close()
    note(name ? 'Git · ' + name : 'No readable .git/HEAD at this project root.')
  }
  function travel(step: number) {
    const at = history.at + step
    if (history.paths[at]) {
      setHistory({ ...history, at })
      open(history.paths[at])
    }
  }
  function removePane(id: string, confirmed = false) {
    const target = panes.find((p) => p.id === id)!
    if (
      !confirmed &&
      changed.includes(target.path) &&
      panes.filter((p) => p.path === target.path).length === 1
    ) {
      setModal({ type: 'discard', path: id })
      return
    }
    update(closeView(session, id))
    setFocus('')
    close()
  }
  function reopen() {
    if (!session.closed?.length) return note('No recently closed views in this workspace.')
    setFocus('')
    update(reopenView(session, ...dims(sideWidth)))
  }
  function trace() {
    if (current) setModal({ type: 'related' })
    else note('Open a file to trace its dependencies.')
  }
  function exportCopies() {
    downloadCopies(files)
    note('ZIP requested · Check your downloads. Originals are unchanged.')
  }
  function saveAll() {
    if (copies) return exportCopies()
    changed.forEach((p) => save(p))
  }
  async function save(path: string) {
    if (copies) return exportCopies()
    if (files[path] === saved[path]) {
      note('No unsaved changes')
      return
    }
    try {
      await platform.save(project.key, path, saved[path], files[path])
      setSaved((s) => ({ ...s, [path]: files[path] }))
      note('Saved ' + nameOf(path))
    } catch (e) {
      note(message(e))
      try {
        const text = await platform.read(project.key, path)
        if (text !== saved[path]) {
          setConflicts((c) => ({ ...c, [path]: text }))
          setModal({ type: 'reload', path })
        }
      } catch {
        note('File inaccessible. Your unsaved buffer is still available.')
      }
    }
  }
  function edit(p: string, text: string) {
    setFiles((f) => ({ ...f, [p]: text }))
  }
  function apply(changes: Change[]) {
    try {
      setFiles(batch(files, changes))
      setUndo([...undo, changes])
      open(changes[0].path, 1)
      note('Applied to editor · Ctrl S to save')
    } catch (e) {
      note(message(e))
    }
  }
  function undoLast() {
    if (!undo.length) return
    try {
      const group = undo.at(-1)!
      setFiles(batch(files, group, true))
      setUndo(undo.slice(0, -1))
      open(group[0].path)
      note('Wiring undone · Save to update disk')
    } catch (e) {
      note(message(e))
    }
  }
  async function navigate(q: Query) {
    try {
      const items = await query<Location[]>(q)
      if (!items.length) {
        note('No local results at this position')
        return
      }
      if (q.type === 'definition') open(items[0].path, items[0].line, false, items[0].offset)
      else setModal({ type: 'refs', items })
    } catch (e) {
      note(message(e))
    }
  }
  async function changeProject(sample = false, force = false, direct = false) {
    if (changed.length && !force) {
      setModal({ type: 'open', index: sample ? 1 : 0 })
      return
    }
    if (!window.studio && !sample && !direct) {
      setModal({ type: 'browser' })
      return
    }
    close()
    flushLayout()
    setOpening(true)
    try {
      const next = await platform.open(sample)
      if (next) replace(next)
    } catch (e) {
      if ((e as Error).name !== 'AbortError') note(message(e))
    } finally {
      setOpening(false)
    }
  }
  const choose = (index: number) => {
    if (compact) setSide(false)
    const selected = layout.boards[index]
    setLayout({ ...layout, index })
    setFocus(
      compact && selected.panes.some((p) => p.id === selected.active && !p.collapsed)
        ? selected.active
        : '',
    )
    setMenu('')
    close()
  }
  const manage = (index?: number) => setModal({ type: 'workspace', index })
  useLayoutEffect(() => {
    if (modal && !document.activeElement?.closest('.dialog'))
      document.querySelector<HTMLElement>('.dialog button')?.focus()
  }, [modal])
  const modalPath = modal && 'path' in modal ? (modal.path ?? '') : ''
  const modalIndex = modal && 'index' in modal ? modal.index : undefined
  const toggleFocus = () => {
    if (current) {
      if (compact) setSide(false)
      if (current.collapsed) open(current.path)
      setFocus(focus ? '' : current.id)
    }
  }
  const commands: [string, string, () => void][] = [
    ['Open project', 'Ctrl O', () => changeProject()],
    ['Reveal active file', 'Ctrl Shift E', locate],
    ['Create connection', 'Ctrl Shift L', () => wire()],
    ['Undo wiring', 'Ctrl Alt Z', undoLast],
    ['New workspace', 'Ctrl Shift N', () => manage()],
    ['Change language mode', 'Ctrl Shift M', () => current && setModal({ type: 'syntax' })],
    ['Focus file', 'Ctrl Enter', toggleFocus],
    ['Open second view', 'Ctrl \\', () => current && open(current.path, activeCursor.line, true)],
    ['Trace dependencies and related files', 'Ctrl R', trace],
    ['Reopen closed view', 'Ctrl Shift T', reopen],
    ['Fit to view', 'Ctrl 0', fitView],
    ['Auto layout', '', auto],
    [copies ? 'Export ZIP' : 'Save all', 'Ctrl Shift S', () => saveAll()],
    ['Settings and shortcuts', '', () => setModal({ type: 'settings' })],
  ]
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey,
        k = e.key.toLowerCase()
      if (opening) return
      if (k === 'escape') {
        if (!modal && (e.target as Element)?.closest?.('.folder-filter')) return
        if (modal) close()
        else if (menu) setMenu('')
        else if (focus) setFocus('')
        else (document.activeElement as HTMLElement)?.blur()
        return
      }
      if (modal) {
        if (mod && ['r', 'w', 'o', 's'].includes(k)) e.preventDefault()
        return
      }
      const editing = (e.target as Element)?.closest?.('input,textarea,select,[contenteditable=true]')
      const run = (fn: () => void) => {
        e.preventDefault()
        e.stopPropagation()
        fn()
      }
      if (mod) {
        if (k === 'k' || k === 'p' || (k === 'f' && e.shiftKey)) run(() => setModal({ type: 'search' }))
        else if (k === 'o') run(() => changeProject())
        else if (k === 'b') run(() => setSide(!side))
        else if (k === 'e' && e.shiftKey) run(locate)
        else if (k === 's') run(() => (e.shiftKey ? saveAll() : current && save(current.path)))
        else if (
          k === 'z' &&
          (e.altKey ||
            (!e.shiftKey &&
              undo.at(-1)?.some((c) => c.path === current?.path && c.after === files[c.path])))
        )
          run(undoLast)
        else if (k === 'm' && e.shiftKey && current) run(() => setModal({ type: 'syntax' }))
        else if (k === 'l' && e.shiftKey) run(() => wire())
        else if (k === 'n' && e.shiftKey) run(() => manage())
        else if (k === 'enter') run(toggleFocus)
        else if (k === 'r') run(trace)
        else if (k === 't' && e.shiftKey) run(reopen)
        else if (k === '\\' && current) run(() => open(current.path, activeCursor.line, true))
        else if (k === '0') run(fitView)
        else if (k === '=' || k === '+' || k === '-')
          run(() => update({ zoom: clamp(zoom * (k === '-' ? 1 / 1.15 : 1.15), 0.14, 2.1) }))
        else if (k === 'w' && current) run(() => removePane(current.id))
      } else if (e.altKey && (k === 'arrowleft' || k === 'arrowright'))
        run(() => travel(k === 'arrowleft' ? -1 : 1))
      else if (!editing && k === 'f2' && current) run(() => editors.current.get(current.id)?.focus())
      else if (!editing && k.startsWith('arrow') && !(e.target as Element)?.closest?.('.navigator'))
        run(() => {
          const x = (k === 'arrowleft' ? -1 : k === 'arrowright' ? 1 : 0) * 32,
            y = (k === 'arrowup' ? -1 : k === 'arrowdown' ? 1 : 0) * 32
          if (e.shiftKey && current)
            update({
              panes: panes.map((n) =>
                n === current || (current.group && current.group === n.group)
                  ? { ...n, x: n.x + x, y: n.y + y }
                  : n,
              ),
            })
          else update({ center: { x: session.center.x + x, y: session.center.y + y } })
        })
    }
    window.addEventListener('keydown', key, true)
    return () => window.removeEventListener('keydown', key, true)
  })
  const problems = [
    ...graph.issues,
    ...graph.links
      .filter((l) => l.error === 'Circular dependency' && l.kind === 'import')
      .map((l) => ({ path: l.from, line: l.line, message: 'Circular dependency · ' + l.to })),
  ]
  const conflict = Object.keys(conflicts)[0]
  return (
    <div className={'studio ' + (dark ? 'dark' : 'light') + (reduced ? ' reduced' : '')}>
      <header className="appbar">
        <div className="brand">
          <Logo />
          Nexus Studio
        </div>
        <button title="Toggle sidebar (Ctrl B)" onClick={() => setSide(!side)}>
          <PanelLeft size={17} />
        </button>
        <div className="nav-travel">
          <button title="Previous file" disabled={history.at <= 0} onClick={() => travel(-1)}>
            <ChevronLeft size={18} />
          </button>
          <button
            title="Next file"
            disabled={history.at >= history.paths.length - 1}
            onClick={() => travel(1)}
          >
            <ChevronRight size={18} />
          </button>
        </div>
        <button className="search" onClick={() => setModal({ type: 'search' })}>
          <Search size={16} />
          Search files or commands
          <span className="spacer" />
          <kbd>Ctrl K</kbd>
        </button>
        <span className="spacer" />
        <button title="Undo wiring (Ctrl Alt Z)" disabled={!undo.length} onClick={undoLast}>
          <Undo2 size={18} />
        </button>
        <button title="Toggle theme" onClick={() => setDark(!dark)}>
          {dark ? <Sun size={18} /> : <Moon size={18} />}
        </button>
        <button title="Settings and shortcuts" onClick={() => setModal({ type: 'settings' })}>
          <Settings2 size={18} />
        </button>
        <b />
        <button className="primary" title="Open project (Ctrl O)" onClick={() => changeProject()}>
          <FolderOpen size={16} />
          Open project
        </button>
      </header>
      <main>
        <div className="stage">
          <div className="stage-title">
            <div className="relative">
              <button
                className="board-name"
                onClick={() => setMenu(menu === 'boards' ? '' : 'boards')}
                onPointerDown={(e) => e.stopPropagation()}
              >
                <Layers size={17} />
                {session.name}
                <ChevronDown size={14} />
              </button>
              {menu === 'boards' && (
                <div className="dropdown" onPointerDown={(e) => e.stopPropagation()}>
                  {layout.boards.map((w, i) => (
                    <button key={i} onClick={() => choose(i)}>
                      {w.name}
                      {i === layout.index && <Check size={14} />}
                    </button>
                  ))}
                  <button
                    onClick={() => {
                      setMenu('')
                      manage()
                    }}
                  >
                    <Plus size={14} />
                    New workspace
                  </button>
                </div>
              )}
            </div>
            <b />
            <span>{paths.length} files</span>
            <i />{' '}
            <button title="Find related files" onClick={trace}>
              {wireCount} connections
            </button>
            <span className="spacer" />
            <div className="relative" onPointerDown={(e) => e.stopPropagation()}>
              <button
                className="wiring-mode"
                onClick={() => setMenu(menu === 'filters' ? '' : 'filters')}
              >
                <span className={session.filter === 'off' || error ? 'paused' : ''} />
                {session.filter === 'all'
                  ? 'Live Wiring'
                  : session.filter === 'selected'
                    ? 'Selected wires'
                    : 'Wires hidden'}
                <ChevronDown size={14} />
              </button>
              {menu === 'filters' && (
                <Dropdown
                  items={[
                    ['all', 'All connections'],
                    ['selected', 'Selected file'],
                    ['off', 'Hide wires'],
                  ]}
                  current={session.filter}
                  onSelect={(filter) => {
                    update({ filter })
                    setMenu('')
                  }}
                />
              )}
            </div>
            <b />
            {!!session.closed?.length && (
              <button title="Reopen closed view (Ctrl Shift T)" onClick={reopen}>
                <History size={16} />
              </button>
            )}
            <button
              className="trace-button"
              title="Trace dependencies (Ctrl R)"
              disabled={!current}
              onClick={trace}
            >
              <Workflow size={16} />
              Trace
            </button>
            {compact && current && (
              <button
                className="compact-focus"
                title={focus ? 'Show canvas' : 'Focus active file'}
                onClick={toggleFocus}
              >
                {focus ? <LayoutGrid size={17} /> : <PanelLeft size={17} />}
              </button>
            )}
            <button className="auto" title="Arrange all windows" onClick={auto}>
              <LayoutGrid size={15} />
              Auto layout
            </button>
          </div>
          <div className="stage-area">
            {side && compact && !explorer.collapsed && (
              <button
                className="side-shade"
                aria-label="Close Explorer"
                onClick={() => setSide(false)}
              />
            )}
            {side && (
              <Explorer
                project={project.name}
                layout={layout}
                index={folders}
                state={compact ? { ...explorer, dock: 'left' } : explorer}
                update={changeExplorer}
                reveal={reveal}
                onLift={setLift}
                changed={changed}
                open={(p, d) => open(p, undefined, d)}
                select={choose}
                manage={manage}
                create={() => manage()}
              />
            )}
            {!!sideWidth && (
              <div
                className="navigator-space"
                style={{ width: sideWidth, order: explorer.dock === 'right' ? 1 : 0 }}
              />
            )}
            <Canvas
              key={layout.index}
              lift={lift}
              modes={modes}
              cache={cache}
              note={note}
              board={session}
              update={update}
              graph={graph}
              files={files}
              changed={changed}
              dark={dark}
              edit={edit}
              save={save}
              open={open}
              activate={activate}
              close={removePane}
              focus={focus}
              setFocus={setFocus}
              wire={wire}
              inspect={(links) => setModal({ type: 'links', links })}
              editors={editors}
              cursor={(id, line, col, pos) => setCursor({ id, line, col, pos })}
              query={query}
              navigate={navigate}
            />
          </div>
          {(notice || conflict || error) && (
            <div className="toast" role="status">
              {notice || error || 'External change · ' + nameOf(conflict)}
              {!notice && conflict && (
                <button onClick={() => setModal({ type: 'reload', path: conflict })}>Compare</button>
              )}
            </div>
          )}
        </div>
      </main>
      <footer className="status">
        {branch ? (
          <button title="Read local Git branch again" onClick={() => readBranch()}>
            <GitBranch size={14} />
            {branch}
          </button>
        ) : (
          <span>
            <HardDrive size={14} />
            {copies ? 'Imported copies' : project.sample ? 'Sample project' : 'Local project'}
          </span>
        )}
        <b />
        <button title="Problems" onClick={() => setModal({ type: 'problems' })}>
          <CircleX size={14} />
          {graph.issues.length}
          <AlertTriangle size={13} />
          {graph.links.filter((l) => l.error === 'Circular dependency' && l.kind === 'import').length}
        </button>
        {copies ? (
          <button onClick={exportCopies}>
            <Save size={14} />
            Export ZIP · {Object.keys(files).length} files
          </button>
        ) : changed.length > 0 ? (
          <button onClick={() => saveAll()}>
            <Save size={13} />
            {changed.length} unsaved · Save all
          </button>
        ) : (
          <span>
            <Check size={14} />
            {busy ? 'Analyzing…' : 'All saved'}
          </span>
        )}
        <span className="spacer" />
        {current && (
          <>
            <span>
              Ln {activeCursor.line}, Col {activeCursor.col}
            </span>
            <span>Spaces: 2</span>
            <span>UTF-8</span>
            <span>
              <button
                title="Change language mode (Ctrl Shift M)"
                onClick={() => setModal({ type: 'syntax' })}
              >
                <Glyph path={current.path} size={13} />
                {modes[current.path] ?? detect(current.path, files[current.path])}
              </button>
            </span>
          </>
        )}
        <b />
        <button title="Keyboard shortcuts" onClick={() => setModal({ type: 'settings' })}>
          <Keyboard size={16} />
        </button>
      </footer>
      {opening && <div className="overlay">Opening project…</div>}
      {modal?.type === 'syntax' && current && (
        <SyntaxPicker
          auto={detect(current.path, files[current.path])}
          selected={modes[current.path]}
          close={close}
          choose={(name) => {
            const next = { ...modes }
            if (name) next[current.path] = name
            else delete next[current.path]
            setModes(next)
            try {
              localStorage.setItem(pref + '.modes', JSON.stringify(next))
            } catch {
              note('Language mode is temporary. Storage unavailable.')
            }
            close()
          }}
        />
      )}
      {modal?.type === 'wire' && (
        <Wiring
          from={modal.from}
          to={modal.to}
          graph={graph}
          files={files}
          analyze={(wire) => query({ type: 'wire', wire })}
          apply={apply}
          close={close}
        />
      )}
      {modal?.type === 'links' && <Connections links={modal.links} open={open} close={close} />}
      {modal?.type === 'search' && (
        <SearchBox files={files} open={open} close={close} commands={commands} />
      )}
      {modal?.type === 'workspace' && (
        <SpaceForm
          index={modalIndex}
          layout={layout}
          close={close}
          submit={(s) => {
            setLayout(s)
            if (compact) setSide(false)
            setFocus('')
            close()
          }}
        />
      )}
      {modal?.type === 'discard' && (
        <Dialog title="Unsaved file" close={close}>
          <p className="note">
            Closing this view keeps your changes in memory. Reopen the file to continue editing, or use
            Save all.
          </p>
          <footer>
            <button onClick={close}>Cancel</button>
            <button className="primary" onClick={() => removePane(modalPath, true)}>
              Close view
            </button>
          </footer>
        </Dialog>
      )}
      {modal?.type === 'browser' && (
        <BrowserOpen
          close={close}
          folder={() => changeProject(false, true, true)}
          select={async (list) => {
            close()
            setOpening(true)
            try {
              replace(await importCopies(list))
            } catch (e) {
              note(message(e))
            } finally {
              setOpening(false)
            }
          }}
        />
      )}
      {modal?.type === 'open' && (
        <Dialog title="Discard unsaved changes?" close={close}>
          <p className="note">
            {changed.length} files have unsaved edits. Opening another project will discard them.
          </p>
          <footer>
            <button onClick={close}>Cancel</button>
            <button className="danger" onClick={() => changeProject(!!modalIndex, true)}>
              Discard and open
            </button>
          </footer>
        </Dialog>
      )}
      {modal?.type === 'reload' && (
        <Dialog title="External change" close={close} wide>
          <p className="note">{modalPath} · Your editor (red) and disk (green)</p>
          <Diff before={files[modalPath]} after={conflicts[modalPath] ?? saved[modalPath]} />
          <footer>
            <button onClick={close}>Keep editing</button>
            <button
              className="danger"
              onClick={async () => {
                try {
                  const text = await platform.read(project.key, modalPath)
                  if (text !== conflicts[modalPath]) {
                    setConflicts({ ...conflicts, [modalPath]: text })
                    return
                  }
                  edit(modalPath, text)
                  setSaved({ ...saved, [modalPath]: text })
                  setConflicts({})
                  close()
                } catch {
                  note('Cannot reload a missing file')
                  close()
                }
              }}
            >
              Discard edits and reload
            </button>
          </footer>
        </Dialog>
      )}
      {modal?.type === 'related' && current && (
        <Trace
          graph={graph}
          start={current.path}
          close={close}
          open={open}
          create={(path, near) => {
            const next = traceBoard(
              path,
              near,
              layout.boards.map((b) => b.name),
              ...dims(sideWidth),
            )
            setLayout({ boards: [...layout.boards, next], index: layout.boards.length })
            if (compact) setSide(false)
            setFocus('')
            close()
          }}
        />
      )}
      {modal?.type === 'problems' && (
        <Dialog title="Local diagnostics" close={close}>
          {problems.length === 0 && <p className="note">No local JS or TS issues detected.</p>}
          {problems.map((r, i) => (
            <button className="result" key={i} onClick={() => open(r.path, r.line)}>
              {r.path}:{r.line} · {r.message}
            </button>
          ))}
        </Dialog>
      )}
      {modal?.type === 'refs' && (
        <Dialog title="References" close={close}>
          {modal.items.map((r, i) => (
            <button className="result" key={i} onClick={() => open(r.path, r.line, false, r.offset)}>
              <Glyph path={r.path} />
              {r.path}:{r.line}
            </button>
          ))}
        </Dialog>
      )}
      {modal?.type === 'settings' && (
        <Dialog title="Studio settings" close={close}>
          <p className="motto">Code is connected. Your editor should be too.</p>
          <button className="result" onClick={() => setDark(!dark)}>
            {dark ? 'Use light theme' : 'Use dark theme'}
          </button>
          <label className="result motion-setting">
            <input type="checkbox" checked={reduced} onChange={(e) => setReduced(e.target.checked)} />
            Reduce motion
          </label>
          <button className="result" onClick={() => changeProject(true)}>
            Open sample project
          </button>
          {platform.branch && !project.sample && (
            <button className="result" onClick={readBranch}>
              <GitBranch size={15} />
              Read Git branch from .git/HEAD
            </button>
          )}
          <h4>Keyboard shortcuts</h4>
          {/Mac|iPhone|iPad/.test(navigator.platform) && (
            <p className="note">Use ⌘ Command in place of Ctrl.</p>
          )}
          {[
            ['Search files and code', 'Ctrl K'],
            ...commands,
            [copies ? 'Export ZIP of copies' : 'Save file', 'Ctrl S'],
            ['Go to definition', 'F12'],
            ['Find references', 'Shift F12'],
            ['Edit active file', 'F2'],
            ['Move window', 'Shift + arrows'],
            ['Pan canvas', 'Arrows / H'],
            ['Select tool', 'V'],
            ['Close view', 'Ctrl W'],
          ].map(
            ([label, key]) =>
              key && (
                <div className="shortcut" key={String(label)}>
                  {String(label)}
                  <kbd>{String(key)}</kbd>
                </div>
              ),
          )}
        </Dialog>
      )}
    </div>
  )
}
function App() {
  const [state, set] = useState<{ project: Project; id: number }>(),
    [error, setError] = useState('')
  const replace = (p: Project) => set({ project: p, id: Date.now() })
  useEffect(() => {
    platform
      .open(true)
      .then((p) => p && replace(p))
      .catch((e) => setError(message(e)))
  }, [])
  if (!state)
    return (
      <div className="loading">
        <Logo />
        {error || 'Nexus Studio'}
      </div>
    )
  return <Studio key={state.id} project={state.project} replace={replace} />
}
createRoot(document.getElementById('root')!).render(<App />)
