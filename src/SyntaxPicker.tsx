import { useEffect, useState } from 'react'
import { Check, Code2 } from 'lucide-react'
import { catalog, plain } from '../core/syntax'
import { Dialog } from './Chrome'
type Props = { auto: string; selected?: string; choose: (name: string) => void; close: () => void }
export function SyntaxPicker({ auto, selected, choose, close }: Props) {
  const [query, setQuery] = useState('')
  const [index, setIndex] = useState(0)
  const q = query.trim().toLowerCase().replace(/^\./, '')
  const options = [
    { name: '', label: 'Detect automatically', detail: auto, terms: ['auto'] },
    { name: plain, label: plain, detail: 'No highlighting', terms: ['text', 'txt'] },
    ...catalog.map((d) => ({
      name: d.name,
      label: d.name,
      detail: d.extensions
        .slice(0, 4)
        .map((s) => '.' + s)
        .join(' '),
      terms: [...d.alias, ...d.extensions],
    })),
  ].filter((o) => !q || [o.label, ...o.terms].some((t) => t.toLowerCase().includes(q)))
  if (q) options.sort((a, b) => Number(b.terms.includes(q)) - Number(a.terms.includes(q)))
  useEffect(() => {
    document.querySelector('.syntax-list .chosen')?.scrollIntoView({ block: 'nearest' })
  }, [index, query])
  return (
    <Dialog title="Language mode" close={close}>
      <input
        aria-label="Filter languages"
        autoFocus
        placeholder="Search by name or extension…"
        value={query}
        onChange={(e) => {
          setIndex(0)
          setQuery(e.target.value)
        }}
        onKeyDown={(e) => {
          if (!options.length) return
          if (e.key === 'Enter') choose(options[index].name)
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault()
            setIndex((index + options.length + (e.key === 'ArrowDown' ? 1 : -1)) % options.length)
          }
        }}
      />
      <div className="results syntax-list">
        {options.map((o, i) => (
          <button
            key={o.name}
            className={'result ' + (index === i ? 'chosen' : '')}
            onClick={() => choose(o.name)}
            aria-pressed={o.name === (selected ?? '')}
          >
            {o.name === (selected ?? '') ? <Check className="accent" size={15} /> : <Code2 size={15} />}
            <span>{o.label}</span>
            <small>{o.detail}</small>
          </button>
        ))}
        {!options.length && (
          <p className="note">No matching mode. Clear the filter to select plain text.</p>
        )}
      </div>
      <p className="note">
        Changes highlighting for all views of this file. Wiring follows the source file type.
      </p>
    </Dialog>
  )
}
