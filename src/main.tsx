import { useMemo, useState, useLayoutEffect, useEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import {
  FolderOpen,
  Download,
  FolderPlus,
  FilePlus2,
  House,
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
  folderOf,
  isScript,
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
import { platform, preference, useLanguage } from './platform'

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
import { smallScreen, usePhoneViewport } from './touch'
import { PhoneHeader, FileTabs, OpenViews, Keys, Dock, PhoneStatus } from './Mobile'
import './phone.css'
import './projects.css'
import { useAccount, AccountProvider, AccountButton, AccountDialog } from './Account'
import { Projects, NewFile, NewProject } from './Projects'
import { Recovery } from './Library'
import { BrowserOpen, downloadCopies, downloadFile, FileManager } from './Portable'
import { readModes, detect } from '../core/syntax'
import { SyntaxPicker } from './SyntaxPicker'
import { restoreSession, duplicateCopy, useDraft, type LocalProject as Project } from './drafts'
import { editCopy } from '../core/copies'

type Modal =
  | {
      type:
        | 'more'
        | 'recover'
        | 'account'
        | 'views'
        | 'spaces'
        | 'files'
        | 'newfile'
        | 'newproject'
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
const dims = (width: number) =>
  [
    innerWidth - width,
    innerHeight - (matchMedia(smallScreen).matches ? (innerHeight < 510 ? 170 : 220) : 127),
  ] as const
function Studio({
  project,
  replace,
  home,
}: {
  project: Project
  replace: (p: Project) => void
  home: () => void
}) {
  const pref = 'nexus.v1.' + project.key
  const cache = useRef<ViewCache>(new Map()).current
  const [lift, setLift] = useState('')
  const {
    current: { dark, reduced, font },
    change,
  } = useAccount()
  const setDark = (dark: boolean) => change({ dark })
  const setReduced = (reduced: boolean) => change({ reduced })
  const accounts = () => setModal({ type: 'account' })
  const [compact, setCompact] = useState(() => matchMedia(smallScreen).matches)
  const [side, setSide] = useState(
    () =>
      !matchMedia(smallScreen).matches && !(innerWidth < 1040 && matchMedia('(pointer:coarse)').matches),
  )
  const typing = usePhoneViewport(compact)
  const copies = project.key.startsWith('copy:')
  const [rememberCopy, setRememberCopy] = useState(!!project.remember)
  const persistLayout = !copies || rememberCopy
  useEffect(() => {
    const mq = matchMedia(smallScreen)
    const changed = () => {
      setCompact(mq.matches)
      setSide(!mq.matches && innerWidth >= 1040)
      if (mq.matches) setFocus(phoneActive.current)
    }
    mq.addEventListener('change', changed)
    return () => mq.removeEventListener('change', changed)
  }, [])
  const [files, setFiles] = useState<Sources>(project.files),
    [saved, setSaved] = useState<Sources>(project.files)
  const firstView = useRef<boolean | null>(null)
  if (firstView.current === null) firstView.current = !preference(pref) && Object.keys(files).length > 1
  const [layout, setLayout] = useState<Layout>(
    () =>
      restore(preference(pref), files) ??
      initial(files, ...dims(side && !compact ? navigatorWidth + gutter : 0)),
  )
  const [modal, setModal] = useState<Modal | null>(null)
  const [menu, setMenu] = useState('')
  const [focus, setFocus] = useState(() => {
    const w = layout.boards[layout.index]
    return compact && !w.phoneCanvas && w.panes.some((p) => p.id === w.active && !p.collapsed)
      ? w.active
      : ''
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
  useLayoutEffect(() => {
    if (compact && session.phoneCanvas !== !focus) update({ phoneCanvas: !focus })
  }, [compact, focus, layout.index])

  const [modes, setModes] = useState(() => readModes(preference(pref + '.modes'), project.files))
  const emptyProject = !Object.keys(files).length
  const current = panes.find((p) => p.id === active)
  const phoneActive = useRef('')
  phoneActive.current = current && !current.collapsed ? active : ''
  useEffect(() => {
    if (!typing) return
    const reveal = () => requestAnimationFrame(() => editors.current.get(active)?.reveal())
    window.visualViewport?.addEventListener('resize', reveal)
    reveal()
    return () => window.visualViewport?.removeEventListener('resize', reveal)
  }, [typing, active])
  const fileNames = Object.keys(files).join('\n')
  const folders = useMemo(() => indexFolders(Object.keys(files)), [fileNames])
  const [explorer, setExplorer] = useState(() =>
    readExplorer(preference(pref + '.explorer'), folders, current?.path),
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
      if (persistLayout) localStorage.setItem(pref + '.explorer', JSON.stringify(explorer))
    } catch {
      setNotice('Unable to save Explorer position.')
    }
  }, [explorer, persistLayout])
  const draft = useDraft({ ...project, remember: rememberCopy }, files)
  useEffect(() => {
    if (draft.error) setNotice(draft.error)
  }, [draft.error])
  const changed = [...new Set([...Object.keys(files), ...Object.keys(saved)])].filter(
    (p) => files[p] !== saved[p],
  )
  const atRisk = copies && rememberCopy ? !draft.protected : changed.length > 0
  const recover = () => setModal({ type: 'recover' })
  const keep = () => {
    setRememberCopy(true)
    close()
  }
  const marked = draft.protected ? [] : changed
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
  // Only frame immediate, resolved neighbours on the first analysis. Respect any
  // navigation, edits or camera changes that happened while the worker was starting.
  useEffect(() => {
    if (!firstView.current || busy) return
    firstView.current = false
    if (
      !current ||
      !session.autoFit ||
      layout.boards.length !== 1 ||
      files !== project.files ||
      panes.length !== 1
    )
      return
    const peers = [
      ...new Set(
        graph.links
          .filter(
            (l) =>
              l.kind === 'import' &&
              l.from === current.path &&
              l.to !== current.path &&
              Object.hasOwn(files, l.to) &&
              isScript(l.to),
          )
          .map((l) => l.to),
      ),
    ].slice(0, 2)
    if (!peers.length) return
    const entry = { ...current, w: 461, h: 449, x: 0, y: peers.length === 1 ? 0 : 63 }
    const nodes = [
      entry,
      ...peers.map((path, i) => ({
        ...filePane(path, files[path], { x: 625, y: i * 337 }),
        w: 410,
        h: i ? 240 : 283,
      })),
    ]
    update({ panes: nodes, ...fit(nodes, ...dims(sideWidth)) })
  }, [graph, busy])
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
  // Coalesce pointer events without losing the last position on project switch or exit.
  const pending = useRef<Layout | null>(null)
  const timer = useRef<number | undefined>(undefined)
  function flushLayout() {
    window.clearTimeout(timer.current)
    timer.current = undefined
    if (!pending.current) return
    try {
      if (persistLayout) localStorage.setItem(pref, JSON.stringify(pending.current))
    } catch {
      note('Unable to persist the workspace. Check local storage.')
    }
    pending.current = null
  }
  useLayoutEffect(() => {
    window.addEventListener('pagehide', flushLayout)
    window.addEventListener('beforeunload', flushLayout)
    return () => {
      window.removeEventListener('pagehide', flushLayout)
      window.removeEventListener('beforeunload', flushLayout)
      flushLayout()
    }
  }, [pref, persistLayout])
  useLayoutEffect(() => {
    pending.current = layout
    timer.current ??= window.setTimeout(flushLayout, 180)
  }, [layout, persistLayout])
  useLayoutEffect(() => {
    platform.dirty(!!changed.length)
    function guard(e: BeforeUnloadEvent) {
      if (atRisk && !window.studio) {
        e.preventDefault()
        e.returnValue = true
      }
    }
    window.addEventListener('beforeunload', guard)
    return () => window.removeEventListener('beforeunload', guard)
  }, [changed.length, atRisk])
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
    if (compact && (existing || session.autoFit)) {
      update({
        active: p.id,
        panes: existing ? panes.map((n) => (n.id === p.id ? next : n)) : [...panes, next],
        autoFit: session.autoFit,
      })
    }
    const layoutFit = fit([...panes, next], width, height)
    if (!compact || (!existing && !session.autoFit))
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
          ?.jump(line, offset === undefined ? undefined : editorOffset(files[path], offset), !compact),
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
      !(rememberCopy && !draft.error) &&
      changed.includes(target.path) &&
      panes.filter((p) => p.path === target.path).length === 1
    ) {
      setModal({ type: 'discard', path: id })
      return
    }
    const after = closeView(session, id)
    update(after)
    setFocus(
      compact && focus && after.panes?.some((p) => p.id === after.active && !p.collapsed)
        ? (after.active ?? '')
        : '',
    )
    close()
  }
  function reopen() {
    if (!session.closed?.length) return note('No recently closed views in this workspace.')
    const next = reopenView(session, ...dims(sideWidth))
    setFocus(compact ? (next.active ?? '') : '')
    close()
    update(next)
  }
  function trace() {
    if (current) setModal({ type: 'related' })
    else note('Open a file to trace its dependencies.')
  }
  function changeFiles(from: string | null, to: string | null) {
    if (!copies && from !== null) throw Error('Only browser copies can be renamed or deleted.')
    const next = editCopy(files, layout, from, to)
    const board = next.layout.boards[next.layout.index]
    if (to && from === null) {
      if (!copies) setSaved((s) => ({ ...s, [to]: '' }))
      const added = board.panes.find((p) => p.id === board.active)!
      if (!board.autoFit || !compact) {
        board.autoFit = false
        board.zoom = 1
        board.center = { x: added.x + added.w / 2, y: added.y + added.h / 2 + 30 }
      }
    }
    setFiles(next.files)
    setLayout(next.layout)
    setFocus(
      (compact || focus) && board.panes.some((p) => p.id === board.active && !p.collapsed)
        ? board.active
        : '',
    )
    setHistory({ paths: [], at: -1 })
    setUndo([])
    const stars = explorer.stars.flatMap((p) => (p !== from ? [p] : to ? [to] : []))
    changeExplorer({ path: to ? folderOf(to) : '', stars })
    if (compact) setSide(false)
    if (from && Object.hasOwn(modes, from)) {
      const nextModes = { ...modes }
      if (to) nextModes[to] = nextModes[from]
      delete nextModes[from]
      setModes(nextModes)
      try {
        if (persistLayout) localStorage.setItem(pref + '.modes', JSON.stringify(nextModes))
      } catch {
        note('Unable to persist language modes.')
      }
    }
    close()
  }
  function exportCopies() {
    if (emptyProject) {
      note('Create a file to export this project.')
      return
    }
    try {
      downloadCopies(files, project.name)
    } catch (e) {
      note(message(e))
      return
    }
    if (copies && !rememberCopy) setSaved(files)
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
      note(
        copies
          ? rememberCopy
            ? 'Wiring applied to this project'
            : 'Wiring applied · Keep on device or export ZIP'
          : 'Applied to editor · ' + (compact ? 'Tap Save all to save' : 'Ctrl S to save'),
      )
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
      note(copies ? 'Wiring undone in this copy' : 'Wiring undone · Save to update disk')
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
  function newFile(folder = '') {
    setModal({ type: 'newfile', path: folder })
  }
  async function createFile(path: string) {
    if (!copies) await platform.createFile(project.key, path)
    changeFiles(null, path)
  }
  async function changeProject(action: 'open' | 'new' | 'home' | 'folder' = 'open', force = false) {
    if (atRisk && !force) {
      setModal({ type: 'open', path: action })
      return
    }
    if (action === 'home') {
      flushLayout()
      platform.dirty(false)
      home()
      return
    }
    if (action === 'new') {
      setModal({ type: 'newproject' })
      return
    }
    if (!window.studio && action === 'open') {
      setModal({ type: 'browser' })
      return
    }
    close()
    flushLayout()
    setOpening(true)
    try {
      const next = await platform.open()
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
      compact &&
        !selected.phoneCanvas &&
        selected.panes.some((p) => p.id === selected.active && !p.collapsed)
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
  const nextProject = modalPath === 'home' || modalPath === 'new' ? modalPath : 'open'
  // A device save in progress is neither a conflict nor a request to discard.
  useEffect(() => {
    if (modal?.type === 'open' && draft.protected) void changeProject(nextProject)
  }, [modal, draft.protected])
  const modalIndex = modal && 'index' in modal ? modal.index : undefined
  const toggleFocus = () => {
    if (current) {
      if (compact) setSide(false)
      if (current.collapsed) open(current.path)
      setFocus(focus ? '' : current.id)
    }
  }
  function downloadCurrent() {
    if (current) downloadFile(nameOf(current.path), files[current.path])
    close()
  }
  const fileActions: [string, string, () => void][] = []
  if (current) {
    const find = () => {
      close()
      if (!focus) tabTo(active)
      requestAnimationFrame(() => editors.current.get(active)?.key('find'))
    }
    fileActions.push(['Find and replace in file', 'Ctrl F', find])
    if (isScript(current.path)) {
      const inspect = (type: 'definition' | 'references') => {
        close()
        void navigate({ type, path: current.path, pos: activeCursor.pos })
      }
      fileActions.push(
        ['Go to definition', 'F12', () => inspect('definition')],
        ['Find references', 'Shift F12', () => inspect('references')],
      )
    }
  }
  const commands: [string, string, () => void][] = [
    ...fileActions,
    ['New file', 'Ctrl N', () => newFile()],
    ['New project', '', () => changeProject('new')],
    ['Project home', '', () => changeProject('home')],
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
    ['Accounts and profiles', '', accounts],
    ['Settings and shortcuts', '', () => setModal({ type: 'settings' })],
  ]
  if (!window.studio && current) commands.push(['Download current file', '', downloadCurrent])
  if (copies) {
    commands.push(['Manage files', '', () => setModal({ type: 'files' })])
    if (!rememberCopy) commands.push(['Keep on device', '', keep])
    if (draft.error) commands.push(['Save as copy', '', recover])
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey,
        k = e.key.toLowerCase()
      if (opening) return
      if (k === 'escape') {
        if (
          !modal &&
          (e.target as Element)?.closest?.(
            '.folder-filter,.cm-panel,.cm-editor:has(.cm-panel),.cm-editor:has(.cm-tooltip-autocomplete)',
          )
        )
          return
        if (modal) return
        if (compact && side) setSide(false)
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
        else if (k === 'n') run(() => (e.shiftKey ? manage() : newFile()))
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
  function tabTo(id: string) {
    const target = panes.find((p) => p.id === id)
    close()
    setSide(false)
    if (!target) {
      locate()
      return
    }
    if (target.collapsed)
      update({ active: id, panes: panes.map((p) => (p.id === id ? { ...p, collapsed: false } : p)) })
    else activate(id)
    setFocus(id)
  }
  const swipe = useRef<{ x: number; y: number; at: number; edge: boolean } | null>(null)
  const toggleSide = () => {
    changeExplorer({ collapsed: false })
    setSide(!side)
  }
  const conflict = Object.keys(conflicts)[0]
  return (
    <div
      className={
        'studio ' +
        (dark ? 'dark' : 'light') +
        (reduced ? ' reduced' : '') +
        (compact ? ' phone' : '') +
        (typing ? ' typing' : '')
      }
      style={{ '--editor-size': font + 'px' } as React.CSSProperties}
    >
      {compact ? (
        <PhoneHeader
          add={() => newFile()}
          project={project.name}
          workspace={session.name}
          spaces={() => setModal({ type: 'spaces' })}
          search={() => setModal({ type: 'search' })}
          open={() => changeProject()}
          more={() => setModal({ type: 'more' })}
        />
      ) : (
        <header className="appbar">
          <button className="brand" title="Project home" onClick={() => changeProject('home')}>
            <Logo />
            Nexus Studio
          </button>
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
          <button title="New file (Ctrl N)" onClick={() => newFile()}>
            <FilePlus2 size={18} />
          </button>
          <button title="New project" onClick={() => changeProject('new')}>
            <FolderPlus size={18} />
          </button>
          {copies && (
            <button title="Manage files" onClick={() => setModal({ type: 'files' })}>
              <Plus size={19} />
            </button>
          )}
          <button title="Undo wiring (Ctrl Alt Z)" disabled={!undo.length} onClick={undoLast}>
            <Undo2 size={18} />
          </button>
          <button title="Toggle theme" onClick={() => setDark(!dark)}>
            {dark ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          <AccountButton show={accounts} />
          <button title="Settings and shortcuts" onClick={() => setModal({ type: 'settings' })}>
            <Settings2 size={18} />
          </button>
          <b />
          <button className="primary" title="Open project (Ctrl O)" onClick={() => changeProject()}>
            <FolderOpen size={16} />
            Open project
          </button>
        </header>
      )}
      <main>
        <div className="stage">
          {compact ? (
            !panes.length ? null : focus ? (
              <FileTabs
                board={session}
                changed={marked}
                select={tabTo}
                closeTab={removePane}
                show={() => setModal({ type: 'views' })}
              />
            ) : (
              <div className="canvas-title">
                <span>{paths.length} files</span>
                <button onClick={trace}>{wireCount} connections</button>
                <span className="spacer" />
                <button onClick={auto}>Auto layout</button>
              </div>
            )
          ) : (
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
              <button
                disabled={!panes.length}
                className="auto"
                title="Arrange all windows"
                onClick={auto}
              >
                <LayoutGrid size={15} />
                Auto layout
              </button>
            </div>
          )}
          <div
            className="stage-area"
            onTouchStartCapture={(e) => {
              const t = e.touches[0]
              const allowed =
                compact &&
                focus &&
                !typing &&
                !side &&
                e.touches.length === 1 &&
                (e.target as Element).closest('.editor-host')
              swipe.current = allowed
                ? { x: t.clientX, y: t.clientY, at: Date.now(), edge: t.clientX < 36 }
                : null
            }}
            onTouchCancel={() => {
              swipe.current = null
            }}
            onTouchEndCapture={(e) => {
              const p = swipe.current
              swipe.current = null
              if (!p || Date.now() - p.at > 550 || e.touches.length) return
              const t = e.changedTouches[0],
                dx = t.clientX - p.x
              if (Math.abs(dx) < 62 || Math.abs(dx) < 2 * Math.abs(t.clientY - p.y)) return
              if (p.edge && dx > 0) {
                locate()
                return
              }
              const target = panes[panes.findIndex((v) => v.id === active) + (dx > 0 ? -1 : 1)]
              if (target) tabTo(target.id)
            }}
          >
            {side && compact && !explorer.collapsed && (
              <button
                className="side-shade"
                aria-label="Close Explorer"
                onClick={() => setSide(false)}
              />
            )}
            {side && (
              <Explorer
                add={newFile}
                project={project.name}
                layout={layout}
                index={folders}
                state={compact ? { ...explorer, dock: 'left' } : explorer}
                update={changeExplorer}
                reveal={reveal}
                onLift={setLift}
                changed={marked}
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
              add={() => newFile()}
              browse={locate}
              compact={compact}
              key={layout.index}
              lift={lift}
              modes={modes}
              cache={cache}
              note={note}
              board={session}
              update={update}
              graph={graph}
              files={files}
              changed={marked}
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
      {compact && emptyProject ? (
        <div className="blank-status">
          <button onClick={() => changeProject('home')}>
            <House size={18} />
            Projects
          </button>
          <span className="spacer" />
          <HardDrive size={16} />
          {draft.error ? (
            <button className="error" onClick={recover}>
              Draft failed
            </button>
          ) : copies && !rememberCopy ? (
            <button onClick={keep}>Keep on device</button>
          ) : (
            draft.status || 'Local folder'
          )}
        </div>
      ) : compact ? (
        <>
          <PhoneStatus
            draft={draft.status}
            storage={draft.error ? recover : copies && !rememberCopy ? keep : undefined}
            current={current}
            syntax={current ? (modes[current.path] ?? detect(current.path, files[current.path])) : ''}
            line={activeCursor.line}
            col={activeCursor.col}
            working={busy}
            issues={problems.length}
            diagnostics={() => setModal({ type: 'problems' })}
            copies={copies}
            dirty={marked.length}
            save={saveAll}
            view={() => setModal({ type: 'views' })}
            pick={() => setModal({ type: 'syntax' })}
          />
          {typing && !modal ? (
            <Keys
              press={(k) => editors.current.get(active)?.key(k)}
              more={() => {
                ;(document.activeElement as HTMLElement)?.blur()
                setModal({ type: 'more' })
              }}
            />
          ) : (
            <Dock
              files={toggleSide}
              side={side}
              editor={() => tabTo(active)}
              canvas={() => {
                if (session.autoFit) fitView()
                setFocus('')
                setSide(false)
              }}
              focus={focus}
              current={current}
              wire={() => wire()}
              trace={trace}
            />
          )}
        </>
      ) : (
        <footer className="status">
          {branch ? (
            <button title="Read local Git branch again" onClick={() => readBranch()}>
              <GitBranch size={14} />
              {branch}
            </button>
          ) : (
            <span>
              <HardDrive size={14} />
              {copies ? draft.status || 'Temporary copy' : 'Local project'}
            </span>
          )}
          <b />
          <button title="Problems" onClick={() => setModal({ type: 'problems' })}>
            <CircleX size={14} />
            {graph.issues.length}
            <AlertTriangle size={13} />
            {graph.links.filter((l) => l.error === 'Circular dependency' && l.kind === 'import').length}
          </button>
          {draft.error && (
            <button className="error" onClick={recover}>
              Save as copy
            </button>
          )}
          {copies && !rememberCopy && (
            <button className="accent" onClick={keep}>
              Keep on device
            </button>
          )}
          {copies ? (
            <button disabled={emptyProject} onClick={exportCopies}>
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
      )}
      {modal?.type === 'views' && (
        <OpenViews
          board={session}
          changed={marked}
          select={tabTo}
          closeTab={removePane}
          close={close}
          reopen={reopen}
        />
      )}
      {modal?.type === 'spaces' && (
        <Dialog title="Workspaces" close={close}>
          {layout.boards.map((w, i) => (
            <div className="view-row" key={i}>
              <button
                className={'result ' + (i === layout.index ? 'chosen' : '')}
                onClick={() => choose(i)}
              >
                <Layers size={17} />
                <span>{w.name}</span>
                <small>{w.panes.length} views</small>
              </button>
              <button title={'Manage ' + w.name} onClick={() => manage(i)}>
                <Settings2 size={17} />
              </button>
            </div>
          ))}
          <button className="result accent" onClick={() => manage()}>
            <Plus size={18} />
            New workspace
          </button>
        </Dialog>
      )}
      {modal?.type === 'more' && (
        <Dialog title="Workspace actions" close={close}>
          <AccountButton full show={accounts} />
          <div className="quick-tools">
            <button
              onClick={() => {
                close()
                travel(-1)
              }}
              disabled={history.at <= 0}
            >
              <ChevronLeft />
              Back
            </button>
            <button
              onClick={() => {
                close()
                travel(1)
              }}
              disabled={history.at >= history.paths.length - 1}
            >
              Next
              <ChevronRight />
            </button>
            <button onClick={() => setDark(!dark)}>
              {dark ? <Sun /> : <Moon />}
              {dark ? 'Light' : 'Dark'}
            </button>
          </div>
          <div className="quick-tools">
            <button onClick={() => changeProject('home')}>
              <House />
              Projects
            </button>
            <button onClick={() => changeProject('new')}>
              <FolderPlus />
              New project
            </button>
            <button onClick={() => newFile()}>
              <FilePlus2 />
              New file
            </button>
          </div>
          {copies && !rememberCopy && (
            <button className="result accent" onClick={keep}>
              <HardDrive size={18} />
              Keep on device
            </button>
          )}
          {draft.error && (
            <button className="result error" onClick={recover}>
              <AlertTriangle size={18} />
              Save as copy
            </button>
          )}
          {current && !window.studio && (
            <button className="result" onClick={downloadCurrent}>
              <Download size={18} />
              Download current file
            </button>
          )}
          {fileActions.map(([label, , run]) => (
            <button key={label} className="result" onClick={run}>
              <Search size={17} />
              {label}
            </button>
          ))}
          <button className="result" onClick={() => setModal({ type: 'views' })}>
            <Layers size={18} />
            Open views <small>{panes.length}</small>
          </button>
          <button className="result" onClick={() => setModal({ type: 'problems' })}>
            <AlertTriangle size={18} />
            Problems <small>{problems.length}</small>
          </button>
          {!!undo.length && (
            <button
              className="result"
              onClick={() => {
                close()
                undoLast()
              }}
            >
              <Undo2 size={18} />
              Undo wiring
            </button>
          )}
          {current && (
            <button className="result" onClick={() => open(current.path, 1, true)}>
              <Plus size={18} />
              Open second view
            </button>
          )}
          {!!session.closed?.length && (
            <button className="result" onClick={reopen}>
              <History size={18} />
              Reopen closed view
            </button>
          )}
          {copies && (
            <button className="result" onClick={() => setModal({ type: 'files' })}>
              <Plus size={18} />
              Manage files
            </button>
          )}
          <button
            className="result"
            onClick={() => {
              exportCopies()
              close()
            }}
          >
            <Save size={18} />
            {copies ? 'Export project ZIP' : 'Download a ZIP copy'}
          </button>
          <label className="filter-field">
            Show connections
            <select
              onChange={(e) => update({ filter: e.target.value as Board['filter'] })}
              value={session.filter}
            >
              <option value="all">All</option>
              <option value="selected">Active file</option>
              <option value="off">None</option>
            </select>
          </label>
          <button className="result" onClick={() => setModal({ type: 'settings' })}>
            <Settings2 size={18} />
            Settings and shortcuts
          </button>
        </Dialog>
      )}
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
              if (persistLayout) localStorage.setItem(pref + '.modes', JSON.stringify(next))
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
            const b = s.boards[s.index]
            setFocus(compact && b.panes.some((p) => p.id === b.active && !p.collapsed) ? b.active : '')
            close()
          }}
        />
      )}
      {modal?.type === 'discard' && (
        <Dialog title="Unsaved file" close={close}>
          <p className="note">
            Closing this view keeps your changes in memory. Reopen the file to continue editing, or use
            {copies ? 'Export ZIP.' : 'Save all.'}
          </p>
          <footer>
            <button onClick={close}>Cancel</button>
            <button className="primary" onClick={() => removePane(modalPath, true)}>
              Close view
            </button>
          </footer>
        </Dialog>
      )}
      {modal?.type === 'newfile' && (
        <NewFile
          files={files}
          copies={copies}
          project={project.name}
          folder={modalPath}
          close={close}
          create={createFile}
        />
      )}
      {modal?.type === 'newproject' && <NewProject close={close} load={replace} />}
      {modal?.type === 'files' && copies && (
        <FileManager files={files} current={current?.path} change={changeFiles} close={close} />
      )}
      {modal?.type === 'browser' && (
        <BrowserOpen
          close={close}
          create={() => setModal({ type: 'newproject' })}
          folder={() => changeProject('folder', true)}
          activeKey={project.key}
          load={async (pending) => {
            close()
            setOpening(true)
            try {
              replace(await pending)
            } catch (e) {
              note(message(e))
            } finally {
              setOpening(false)
            }
          }}
        />
      )}
      {modal?.type === 'recover' && draft.error && (
        <Recovery
          name={project.name}
          reason={draft.error}
          close={close}
          backup={emptyProject ? undefined : exportCopies}
          save={async (name) => {
            flushLayout()
            const next = await duplicateCopy({ ...project, files }, name)
            replace(next)
          }}
        />
      )}
      {modal?.type === 'open' && rememberCopy && !draft.error && (
        <Dialog title="Saving project…" close={close}>
          <p className="note">Waiting for local storage before switching projects.</p>
        </Dialog>
      )}
      {modal?.type === 'open' && (!rememberCopy || !!draft.error) && (
        <Dialog title="Discard unsaved changes?" close={close}>
          <p className="note">Changes have not been saved. Opening another project may discard them.</p>
          <footer>
            {draft.error ? (
              <button onClick={recover}>Save as copy</button>
            ) : (
              <button onClick={close}>Cancel</button>
            )}
            <button className="danger" onClick={() => changeProject(nextProject, true)}>
              Discard and continue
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
      {modal?.type === 'account' && <AccountDialog close={close} />}
      {modal?.type === 'settings' && (
        <Dialog title="Studio settings" close={close}>
          <AccountButton full show={accounts} />
          <p className="motto">Code is connected. Your editor should be too.</p>
          <button className="result" onClick={() => setDark(!dark)}>
            {dark ? 'Use light theme' : 'Use dark theme'}
          </button>
          <label className="result motion-setting">
            <input type="checkbox" checked={reduced} onChange={(e) => setReduced(e.target.checked)} />
            Reduce motion
          </label>
          <button className="result" onClick={() => changeProject('home')}>
            Project home
          </button>
          <button className="result" onClick={() => changeProject('new')}>
            New project
          </button>
          {platform.branch && (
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
  const [state, set] = useState<{ project: Project; id: number } | null>()
  const replace = (p: Project) => set({ project: p, id: Date.now() })
  function home() {
    try {
      sessionStorage.removeItem('nexus.resume.v1')
    } catch {}
    set(null)
  }
  useEffect(() => {
    restoreSession().then((draft) => (draft ? replace(draft) : set(null)))
  }, [])
  if (state === undefined)
    return (
      <div className="loading">
        <Logo />
        Nexus Studio
      </div>
    )
  if (!state) return <Projects load={replace} />
  return <Studio key={state.id} project={state.project} replace={replace} home={home} />
}
createRoot(document.getElementById('root')!).render(
  <AccountProvider>
    <App />
  </AccountProvider>,
)
