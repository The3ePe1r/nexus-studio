import { useState } from 'react'
import { Command } from 'lucide-react'
import { nameOf, type Sources } from '../core/model'
import { board, clamp, type Layout } from '../core/workspace'
import { Glyph, Dialog } from './Chrome'
export function SearchBox({
  files,
  open,
  close,
  commands,
}: {
  files: Sources
  open: (p: string, l?: number) => void
  close: () => void
  commands: [string, string, () => void][]
}) {
  const [q, setQ] = useState(''),
    [selected, setSelected] = useState(0)
  const term = q.trim().toLowerCase()
  const items = Object.keys(files)
    .filter((p) => p.toLowerCase().includes(term))
    .map((p) => ({ p, title: p, hint: '', action: () => open(p) }))
  items.push(
    ...commands
      .filter(([label]) => label.toLowerCase().includes(term))
      .map(([title, hint, fn]) => ({
        p: '',
        title,
        hint,
        action: () => {
          close()
          fn()
        },
      })),
  )
  if (term)
    for (const [p, s] of Object.entries(files)) {
      if (items.length >= 120) break
      if (!s.toLowerCase().includes(term)) continue
      s.split('\n').some((l, i) => {
        if (l.toLowerCase().includes(term))
          items.push({
            p,
            title: l.trim().slice(0, 120),
            hint: nameOf(p) + ':' + (i + 1),
            action: () => open(p, i + 1),
          })
        return items.length >= 120
      })
    }
  return (
    <Dialog close={close} title="Search project" wide>
      <input
        autoFocus
        aria-label="Search"
        placeholder="Search files, code and commands…"
        value={q}
        onChange={(e) => {
          setQ(e.target.value)
          setSelected(0)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') items[selected]?.action()
          if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && items.length) {
            e.preventDefault()
            const i = clamp(selected + (e.key === 'ArrowDown' ? 1 : -1), 0, items.length - 1)
            setSelected(i)
            document.getElementById('r' + i)?.scrollIntoView({ block: 'nearest' })
          }
        }}
      />
      <div className="results">
        {items.map((item, i) => (
          <button
            id={'r' + i}
            key={i}
            className={'result ' + (i === selected ? 'chosen' : '')}
            onClick={item.action}
          >
            {item.p ? <Glyph path={item.p} /> : <Command size={15} />}
            <span>{item.title}</span>
            <small>{item.hint}</small>
          </button>
        ))}
        {!items.length && <p>No results</p>}
      </div>
    </Dialog>
  )
}
function cloneBoard(original: Layout['boards'][number], name: string) {
  const ids = new Map(original.panes.map((p) => [p.id, crypto.randomUUID()]))
  return {
    ...original,
    name,
    panes: original.panes.map((p) => ({ ...p, id: ids.get(p.id)! })),
    active: ids.get(original.active) ?? '',
    closed: [],
    recent: [],
  }
}
export function SpaceForm({
  layout,
  index,
  submit,
  close,
}: {
  layout: Layout
  index?: number
  submit: (s: Layout) => void
  close: () => void
}) {
  const [name, setName] = useState(index === undefined ? '' : layout.boards[index].name)
  const [copy, setCopy] = useState(true),
    [remove, setRemove] = useState(false)
  function save() {
    if (!name.trim()) return
    if (index !== undefined)
      submit({
        ...layout,
        boards: layout.boards.map((w, i) => (i === index ? { ...w, name: name.trim() } : w)),
      })
    else
      submit({
        index: layout.boards.length,
        boards: [
          ...layout.boards,
          copy
            ? cloneBoard(layout.boards[layout.index], name.trim())
            : board(name.trim(), [], innerWidth, innerHeight),
        ],
      })
  }
  return (
    <Dialog title={index === undefined ? 'New workspace' : 'Manage workspace'} close={close}>
      <input
        aria-label="Workspace name"
        placeholder="Workspace name"
        autoFocus
        maxLength={40}
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') save()
        }}
      />
      {index === undefined && (
        <label className="checkbox">
          <input type="checkbox" checked={copy} onChange={(e) => setCopy(e.target.checked)} />
          Copy current layout
        </label>
      )}
      <footer>
        {index !== undefined && layout.boards.length > 1 && (
          <button
            className="danger"
            onClick={() =>
              remove
                ? submit({ index: 0, boards: layout.boards.filter((_, i) => i !== index) })
                : setRemove(true)
            }
          >
            {remove ? 'Confirm deletion' : 'Delete workspace'}
          </button>
        )}
        <span className="spacer" />
        <button onClick={close}>Cancel</button>
        <button disabled={!name.trim()} className="primary" onClick={save}>
          {index === undefined ? 'Create' : 'Save'}
        </button>
      </footer>
    </Dialog>
  )
}
