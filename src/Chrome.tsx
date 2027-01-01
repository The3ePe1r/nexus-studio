import { useLayoutEffect, useRef, type ReactNode } from 'react'
import {
  Atom,
  File,
  FileJson,
  Hash,
  Plus,
  Layers,
  Ellipsis,
  BookOpen,
  SquareDashedMousePointer,
  Check,
  X,
} from 'lucide-react'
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
  const palette: Record<string, string> = {
    py: 'var(--yellow)',
    rs: 'var(--orange)',
    go: 'var(--cyan)',
    vue: 'var(--accent)',
    html: 'var(--orange)',
    dart: 'var(--react)',
    java: 'var(--pink)',
    php: 'var(--purple)',
    kt: 'var(--violet-wire)',
    swift: 'var(--orange)',
    rb: 'var(--red)',
    sql: 'var(--blue)',
    c: 'var(--blue)',
    cpp: 'var(--blue)',
    cs: 'var(--purple)',
    sh: 'var(--green)',
    yaml: 'var(--red)',
    yml: 'var(--red)',
    toml: 'var(--yellow)',
  }
  if (ext && Object.hasOwn(palette, ext))
    return (
      <span
        className="lang-glyph"
        style={{
          width: size,
          height: size,
          fontSize: size * (ext.length > 3 ? 0.28 : ext.length === 3 ? 0.38 : 0.47),
          color: palette[ext],
        }}
      >
        {ext.toUpperCase()}
      </span>
    )
  if (ext === 'css') return <Hash color="#bb8aff" size={size + 1} strokeWidth={2.6} />
  if (ext === 'json') return <FileJson size={size} color="var(--yellow)" />
  if (ext === 'md') return <BookOpen size={size} color="var(--blue)" />
  return <File size={size} />
}
export function Workspaces({
  layout,
  select,
  manage,
  create,
}: {
  layout: Layout
  select: (i: number) => void
  manage: (i: number) => void
  create: () => void
}) {
  const list = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    list.current?.querySelector('.current')?.scrollIntoView({ block: 'nearest' })
  }, [layout.index])
  return (
    <div className="workspaces" ref={list}>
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
  const overlay = useRef<HTMLDivElement>(null)
  // Async validation can disable the focused button, leaving focus on the body.
  useLayoutEffect(() => {
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented && !e.isComposing) {
        e.preventDefault()
        close()
      }
    }
    document.addEventListener('keydown', escape)
    return () => document.removeEventListener('keydown', escape)
  }, [close])
  useLayoutEffect(() => {
    const root = overlay.current!
    const siblings = Array.from(root.parentElement!.children).filter(
      (el): el is HTMLElement => el instanceof HTMLElement && el !== root && !el.inert,
    )
    for (const el of siblings) el.inert = true
    if (!root.contains(document.activeElement))
      root.querySelector('button')?.focus({ preventScroll: true })
    return () => {
      for (const el of siblings) el.inert = false
    }
  }, [])
  return (
    <div
      ref={overlay}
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
              e.currentTarget.querySelectorAll<HTMLElement>(
                'button:not(:disabled),input:not([type=hidden]):not(:disabled),select:not(:disabled)',
              ),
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
