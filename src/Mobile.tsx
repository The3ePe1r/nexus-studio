import { useLayoutEffect, useRef } from 'react'
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Code2,
  FolderOpen,
  FilePlus2,
  Layers,
  Search,
  Ellipsis,
  Cable,
  Workflow,
  X,
  Undo2,
  Redo2,
  CornerDownRight,
  KeyboardOff,
  LayoutGrid,
  FolderTree,
  Check,
  Save,
  FileArchive,
} from 'lucide-react'
import { Dialog, Glyph, Logo } from './Chrome'
import { nameOf } from '../core/model'
import type { Board, Pane } from '../core/workspace'

type TabsProps = {
  board: Board
  changed: string[]
  select: (id: string) => void
  closeTab: (id: string) => void
}
export function FileTabs({ board, changed, select, closeTab, show }: TabsProps & { show: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const strip = ref.current!,
      el = strip.querySelector<HTMLElement>('.active')
    if (!el) return
    if (
      el.offsetLeft < strip.scrollLeft ||
      el.offsetLeft + el.offsetWidth > strip.scrollLeft + strip.clientWidth
    )
      strip.scrollLeft = el.offsetLeft - (strip.clientWidth - el.offsetWidth) / 2
  }, [board.active])
  return (
    <div className="file-tabs" onMouseDown={(e) => e.preventDefault()}>
      <div ref={ref} className="file-strip">
        {board.panes.map((p) => (
          <div key={p.id} className={'mobile-tab ' + (board.active === p.id ? 'active' : '')}>
            <button
              aria-pressed={p.id === board.active}
              aria-label={'Switch to ' + p.path}
              onClick={() => select(p.id)}
            >
              <Glyph path={p.path} />
              <span>{nameOf(p.path)}</span>
              {changed.includes(p.path) && <i />}
            </button>
            {board.active === p.id && (
              <button aria-label={'Close ' + nameOf(p.path)} onClick={() => closeTab(p.id)}>
                <X size={15} />
              </button>
            )}
          </div>
        ))}
      </div>
      <button className="tab-count" title="Open views" onClick={show}>
        <span>{board.panes.length}</span>
      </button>
    </div>
  )
}
export function OpenViews({
  board,
  changed,
  select,
  closeTab,
  close,
  reopen,
}: TabsProps & { close: () => void; reopen: () => void }) {
  return (
    <Dialog close={close} title="Open views">
      {board.panes.map((p) => (
        <div key={p.id} className="view-row">
          <button
            className={'result ' + (p.id === board.active ? 'chosen' : '')}
            onClick={() => select(p.id)}
          >
            <Glyph path={p.path} />
            <span>{p.path}</span>
            {changed.includes(p.path) && <small>Edited</small>}
          </button>
          <button aria-label={'Close ' + p.path} onClick={() => closeTab(p.id)}>
            <X size={17} />
          </button>
        </div>
      ))}
      {!!board.closed?.length && (
        <button className="result" onClick={reopen}>
          <Undo2 size={16} />
          Reopen closed view
        </button>
      )}
    </Dialog>
  )
}
type HeaderProps = {
  add: () => void
  project: string
  workspace: string
  spaces: () => void
  search: () => void
  open: () => void
  more: () => void
}
export function PhoneHeader({ add, project, workspace, spaces, search, open, more }: HeaderProps) {
  return (
    <header className="appbar phone-head">
      <button className="project-id" title="Switch workspace" onClick={spaces}>
        <Logo />
        <span>
          <strong>{project}</strong>
          <small>{workspace}</small>
        </span>
        <ChevronDown size={15} />
      </button>
      <span className="spacer" />
      <button className="phone-add" title="New file (Ctrl N)" aria-label="New file" onClick={add}>
        <FilePlus2 size={20} />
      </button>
      <button title="Search files or commands" onClick={search}>
        <Search size={20} />
      </button>
      <button className="primary" title="Open project (Ctrl O)" onClick={open}>
        <FolderOpen size={20} />
      </button>
      <button title="More actions" onClick={more}>
        <Ellipsis size={22} />
      </button>
    </header>
  )
}
type DockProps = {
  files: () => void
  side: boolean
  editor: () => void
  canvas: () => void
  focus: string
  trace: () => void
  wire: () => void
  current?: Pane
}
export function Dock({ side, focus, files, editor, canvas, trace, wire, current }: DockProps) {
  return (
    <nav className="phone-nav" aria-label="Studio">
      <button aria-pressed={side} title="Toggle sidebar (Ctrl B)" onClick={files}>
        <FolderTree />
        Files
      </button>
      <button aria-pressed={!side && !!focus} className={!focus ? 'compact-focus' : ''} onClick={editor}>
        <Code2 />
        Editor
      </button>
      <button aria-pressed={!side && !focus} className={focus ? 'compact-focus' : ''} onClick={canvas}>
        <LayoutGrid />
        Canvas
      </button>
      <button disabled={!current} className="trace-button" onClick={trace}>
        <Workflow />
        Trace
      </button>
      <button onClick={wire}>
        <Cable />
        Wire
      </button>
    </nav>
  )
}
export function Keys({ press, more }: { press: (key: string) => void; more: () => void }) {
  const keys = [
    ['undo', 'Undo', Undo2],
    ['redo', 'Redo', Redo2],
    ['left', 'Move left', ChevronLeft],
    ['right', 'Move right', ChevronRight],
    ['indent', 'Indent', CornerDownRight],
  ] as const
  return (
    <div className="phone-keys" onMouseDown={(e) => e.preventDefault()}>
      <div>
        {keys.map(([k, label, Icon]) => (
          <button key={k} aria-label={label} onClick={() => press(k)}>
            <Icon size={18} />
          </button>
        ))}
        {[
          '()',
          '{}',
          '[]',
          '=>',
          ';',
          '<>',
          '""',
          "''",
          '``',
          '=',
          ':',
          '/',
          '!',
          '_',
          '|',
          '&',
          '?',
          '+',
          '-',
        ].map((k) => (
          <button key={k} onClick={() => press(k)}>
            {k}
          </button>
        ))}
        <button onClick={() => press('outdent')}>Outdent</button>
      </div>
      <button title="Editor actions" onClick={more}>
        <Ellipsis size={19} />
      </button>
      <button
        title="Dismiss keyboard"
        onClick={() => {
          if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
        }}
      >
        <KeyboardOff size={20} />
      </button>
    </div>
  )
}
export function PhoneStatus({
  draft,
  storage,
  current,
  syntax,
  line,
  col,
  copies,
  dirty,
  save,
  pick,
  view,
  issues,
  diagnostics,
  working,
}: {
  draft: string
  storage?: () => void
  current?: Pane
  syntax: string
  line: number
  col: number
  copies: boolean
  dirty: number
  save: () => void
  pick: () => void
  view: () => void
  issues: number
  diagnostics: () => void
  working: boolean
}) {
  return (
    <div className="phone-status" onMouseDown={(e) => e.preventDefault()}>
      {current && (
        <button title="Change language mode (Ctrl Shift M)" onClick={pick}>
          {syntax}
        </button>
      )}
      {storage ? (
        <button className={'storage-status ' + (draft ? 'error' : 'accent')} onClick={storage}>
          {draft || 'Keep on device'}
        </button>
      ) : (
        current && <span>{draft || 'Ln ' + line + ', Col ' + col}</span>
      )}
      {issues > 0 && (
        <button className="error" onClick={diagnostics}>
          {issues} issues
        </button>
      )}
      <span className="spacer" />
      {!current && (
        <button onClick={view}>
          <Layers size={15} />
          Views
        </button>
      )}
      <button className={dirty ? 'accent' : ''} disabled={!copies && !dirty} onClick={save}>
        {copies ? <FileArchive size={16} /> : dirty ? <Save size={16} /> : <Check size={15} />}
        {copies ? 'Export ZIP' : dirty ? 'Save all' : working ? 'Analyzing' : 'Saved'}
      </button>
    </div>
  )
}
