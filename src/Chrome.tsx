import { useState, type ReactNode } from 'react'
import {
  Atom,
  File,
  FileJson,
  Hash,
  ChevronDown,
  ChevronRight,
  Folder,
  FolderOpen,
  ChevronsDownUp,
  Plus,
  Layers,
  Ellipsis,
  Box,
  BookOpen,
  SquareDashedMousePointer,
  Check,
  X,
} from 'lucide-react'
import { nameOf, type Sources } from '../core/model'
import type { Layout } from '../core/workspace'
export function Logo() {
  return (
    <svg width="30" height="30" viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <path d="M3 8 10 4V20L3 25Z" fill="#42dec4" />
      <path d="M3 8 10 4 29 24 22 28Z" fill="#79f5db" />
      <path d="M22 4 29 0V24L22 17Z" transform="translate(0 3) scale(1 .87)" fill="#22bea9" />
      <path d="M22 17 29 24 22 28Z" fill="#48dfbe" />
    </svg>
  )
}
export function Glyph({ path, size = 16 }: { path: string; size?: number }) {
  const ext = path.split('.').at(-1)?.toLowerCase()
  if (ext === 'tsx' || ext === 'jsx')
    return <Atom size={size + 2} color="var(--react)" strokeWidth={1.8} />
  if (ext === 'ts' || ext === 'js')
    return (
      <span
        className={'glyph ' + ext}
        style={{ width: size - 1, height: size - 1, fontSize: (size - 1) * 0.65 }}
      >
        {ext.toUpperCase()}
      </span>
    )
  if (ext === 'css') return <Hash color="#bb8aff" size={size + 1} strokeWidth={2.6} />
  if (ext === 'json') return <FileJson size={size} color="var(--yellow)" />
  if (ext === 'md') return <BookOpen size={size} color="var(--blue)" />
  return <File size={size} />
}
type NavProps = {
  project: string
  layout: Layout
  files: Sources
  changed: string[]
  open: (path: string, duplicate?: boolean) => void
  select: (i: number) => void
  manage: (i: number) => void
  create: () => void
}
export function Sidebar({ project, layout, files, changed, open, select, manage, create }: NavProps) {
  const [closed, setClosed] = useState<string[]>(['tests/'])
  const board = layout.boards[layout.index]
  const paths = Object.keys(files)
  function folder(key: string, label: string, depth: number): ReactNode {
    const collapsed = closed.includes(key)
    const inside = paths.filter((p) => p.startsWith(key))
    const dirs = [
      ...new Set(
        inside
          .map((p) => p.slice(key.length))
          .filter((p) => p.includes('/'))
          .map((p) => p.split('/')[0]),
      ),
    ].sort()
    return (
      <div key={key}>
        <button
          className={'file-row folder ' + (depth ? '' : 'root-row')}
          aria-expanded={!collapsed}
          style={{ paddingLeft: 9 + depth * 12 }}
          onClick={() => setClosed(collapsed ? closed.filter((x) => x !== key) : [...closed, key])}
        >
          {collapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
          {depth === 0 ? <Box size={17} /> : collapsed ? <Folder size={16} /> : <FolderOpen size={16} />}
          <span>{label}</span>
        </button>
        {!collapsed && (
          <div className="children">
            {dirs.map((s) => folder(key + s + '/', s, depth + 1))}
            {inside
              .filter((p) => !p.slice(key.length).includes('/'))
              .sort()
              .map((p) => {
                const isOpen = board.panes.some((n) => n.path === p)
                return (
                  <button
                    className={
                      'file-row ' +
                      (board.panes.find((n) => n.id === board.active)?.path === p ? 'selected' : '')
                    }
                    key={p}
                    title={p + ' · Shift-click for a second view'}
                    style={{ paddingLeft: 28 + (depth + 1) * 12 }}
                    onClick={(e) => open(p, e.shiftKey)}
                  >
                    <Glyph path={p} />
                    <span>{nameOf(p)}</span>
                    {(changed.includes(p) || isOpen) && (
                      <i className={changed.includes(p) ? 'dirty' : ''} />
                    )}
                  </button>
                )
              })}
          </div>
        )}
      </div>
    )
  }
  return (
    <aside>
      <div className="side-heading">
        Explorer
        <button
          title="Collapse folders"
          onClick={() =>
            setClosed([
              ...new Set(
                paths.flatMap((p) =>
                  p
                    .split('/')
                    .slice(0, -1)
                    .map(
                      (_, i) =>
                        p
                          .split('/')
                          .slice(0, i + 1)
                          .join('/') + '/',
                    ),
                ),
              ),
            ])
          }
        >
          <ChevronsDownUp size={15} />
        </button>
      </div>
      <div className="tree-scroll">{folder('', project, 0)}</div>
      <div className="workspaces">
        <div className="side-heading">
          Workspaces
          <button title="New workspace" onClick={create}>
            <Plus size={17} />
          </button>
        </div>
        {layout.boards.map((w, i) => (
          <div className={'workspace-row ' + (layout.index === i ? 'current' : '')} key={i}>
            <button onClick={() => select(i)}>
              {i === 0 ? <Layers size={16} /> : <SquareDashedMousePointer size={16} />}
              <span>{w.name}</span>
            </button>
            <button title={'Manage ' + w.name} onClick={() => manage(i)}>
              <Ellipsis size={15} />
            </button>
          </div>
        ))}
      </div>
    </aside>
  )
}
export function Dialog({
  title,
  children,
  close,
  wide = false,
}: {
  title: string
  children: ReactNode
  wide?: boolean
  close: () => void
}) {
  return (
    <div
      className="overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <div
        className={'dialog ' + (wide ? 'wide' : '')}
        role="dialog"
        aria-modal
        aria-label={title}
        onKeyDown={(e) => {
          if (e.key === 'Tab') {
            const list = Array.from(
              e.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled),input,select'),
            )
            if (e.target === list.at(-1) && !e.shiftKey) {
              list[0].focus()
              e.preventDefault()
            } else if (e.target === list[0] && e.shiftKey) {
              list.at(-1)?.focus()
              e.preventDefault()
            }
          }
        }}
      >
        <div className="dialog-heading">
          {title}
          <button title="Close" onClick={close}>
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}
export function Dropdown<T extends string>({
  items,
  current,
  onSelect,
}: {
  items: [T, string][]
  current: T
  onSelect: (k: T) => void
}) {
  return (
    <div className="dropdown">
      {items.map(([value, label]) => (
        <button key={value} onClick={() => onSelect(value)}>
          {label}
          {current === value && <Check size={14} />}
        </button>
      ))}
    </div>
  )
}
