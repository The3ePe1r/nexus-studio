import { useState } from 'react'
import { diffLines } from 'diff'
import { CircleAlert, ArrowRight, Check, FileCode2, ShieldCheck } from 'lucide-react'
import { Dialog } from './Chrome'
import type { Change, Graph, Wire, Sources, Link } from '../core/model'
import { nameOf } from '../core/model'
export function Diff({ before, after }: { before: string; after: string }) {
  const parts = diffLines(before, after, { timeout: 500 }) ?? [
    { value: before, removed: true, added: false },
    { value: after, added: true, removed: false },
  ]
  return (
    <div className="diff">
      {parts ? (
        parts.map((d, i) => (
          <pre key={i} className={d.added ? 'add' : d.removed ? 'remove' : ''}>
            {d.value
              .replace(/\n$/, '')
              .split('\n')
              .map((l) => (d.added ? '+ ' : d.removed ? '− ' : '  ') + l)
              .join('\n')}
          </pre>
        ))
      ) : (
        <p>Diff too large. Compare the files in the editor.</p>
      )}
    </div>
  )
}
type Props = {
  from?: string
  to?: string
  graph: Graph
  files: Sources
  analyze: (w: Wire) => Promise<Change[]>
  apply: (c: Change[]) => void
  close: () => void
}
export function Wiring({ from, to, graph, files, analyze, apply, close }: Props) {
  const outputs = Object.entries(graph.symbols).flatMap(([path, items]) =>
    items.filter((s) => s.output).map((symbol) => ({ path, symbol })),
  )
  const start = outputs.find((o) => o.path === from) ?? outputs.find((o) => o.path !== to) ?? outputs[0]
  const inputs = (source: string) =>
    Object.entries(graph.symbols)
      .filter(([p]) => p !== source)
      .flatMap(([path, items]) => [
        ...items
          .filter((s) => s.input)
          .sort((a, b) => Number(b.kind === 'event') - Number(a.kind === 'event'))
          .map((s) => ({
            path,
            input: s.name,
            label: s.kind === 'event' ? '<button> onClick' : s.name + '()',
          })),
        { path, input: '@import', label: 'Import only' },
      ])
  const [out, setOut] = useState(start)
  const choices = inputs(out?.path)
  const [dest, setDest] = useState(
    choices.find((i) => i.path === to) ?? choices.find((i) => i.input === 'onClick') ?? choices[0],
  )
  const [patch, setPatch] = useState<Change[]>()
  const [snapshot, setSnapshot] = useState<Sources>()
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const reset = () => {
    setPatch(undefined)
    setError('')
  }
  const review = async () => {
    setLoading(true)
    reset()
    try {
      if (out.path === dest.path) throw Error('Choose a different target file.')
      setSnapshot(files)
      setPatch(
        await analyze({ source: out.path, target: dest.path, name: out.symbol.name, input: dest.input }),
      )
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setLoading(false)
    }
  }
  return (
    <Dialog wide title={patch ? 'Review changes' : 'Live Wiring'} close={close}>
      {!out || !dest ? (
        <p className="note">
          Select a project with a named function export and another JS or TS module to connect.
        </p>
      ) : (
        <>
          <div className="pair">
            <label>
              Output
              <select
                aria-label="Output"
                autoFocus
                disabled={loading}
                value={outputs.findIndex(
                  (o) => o.path === out.path && o.symbol.name === out.symbol.name,
                )}
                onChange={(e) => {
                  const value = outputs[+e.target.value]
                  setOut(value)
                  if (dest.path === value.path) setDest(inputs(value.path)[0])
                  reset()
                }}
              >
                {outputs.map((o, i) => (
                  <option key={i} value={i}>
                    {o.symbol.name} · {o.path}
                  </option>
                ))}
              </select>
            </label>
            <ArrowRight size={17} />
            <label>
              Input
              <select
                aria-label="Input"
                disabled={loading}
                value={choices.findIndex((c) => c.path === dest.path && c.input === dest.input)}
                onChange={(e) => {
                  setDest(choices[+e.target.value])
                  reset()
                }}
              >
                {choices.map((o, i) => (
                  <option key={i} value={i}>
                    {o.label} · {o.path}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="signature">
            {out.symbol.name}
            {out.symbol.signature} <span>Line {out.symbol.line}</span>
          </div>
          {patch ? (
            patch.map((c) => (
              <section key={c.path}>
                <div className="diff-file">
                  <FileCode2 size={15} />
                  {c.path}
                  <span className="spacer" />
                  <ShieldCheck size={16} />
                  Checked locally
                </div>
                <Diff before={c.before} after={c.after} />
              </section>
            ))
          ) : (
            <p className="note">
              {dest.input === '@import'
                ? 'Add a named import.'
                : dest.input === 'onClick'
                  ? 'Add a named import if needed and a click handler to a single native button.'
                  : 'Insert a call at the start of the function, matching arguments by name and type.'}{' '}
              Review the diff before applying.
            </p>
          )}
          {error && (
            <div role="alert" className="alert">
              <CircleAlert size={18} />
              <div>
                <strong>Connection rejected</strong>
                <p>{error}</p>
              </div>
            </div>
          )}
          {patch && (
            <p className="note">Apply to the editor. Save separately to write the file to disk.</p>
          )}
          <footer>
            <button onClick={close}>Cancel</button>
            {patch ? (
              <button
                className="primary"
                onClick={() => {
                  if (snapshot !== files) {
                    reset()
                    setError('Files changed. Check this connection again.')
                  } else apply(patch)
                }}
              >
                <Check size={15} />
                Apply changes
              </button>
            ) : (
              <button className="primary" onClick={review} disabled={loading}>
                {loading ? 'Checking…' : 'Review diff'}
                <ArrowRight size={15} />
              </button>
            )}
          </footer>
        </>
      )}
    </Dialog>
  )
}
export function Connections({
  links,
  open,
  close,
}: {
  links: Link[]
  open: (path: string, line: number) => void
  close: () => void
}) {
  return (
    <Dialog title="Connections" close={close}>
      {links.map((l, i) => (
        <div className="connection" key={i}>
          <div>
            <strong>{l.name}</strong> · {l.kind}
            <span className="spacer" />
            <span className={l.error ? 'error' : 'accent'}>
              {l.error ? 'Needs attention' : 'Resolved'}
            </span>
          </div>
          <div>
            <button onClick={() => open(l.to, l.definition)}>
              Definition · {nameOf(l.to)}:{l.definition}
            </button>
            <ArrowRight size={14} />
            <button onClick={() => open(l.from, l.line)}>
              Use · {nameOf(l.from)}:{l.line}
            </button>
          </div>
          {l.error && <p className="error">{l.error}</p>}
        </div>
      ))}
    </Dialog>
  )
}
