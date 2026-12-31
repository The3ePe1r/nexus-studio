import { useState, useEffect } from 'react'
import { syntax, outline, type Entry } from '../core/syntax'
import Markdown from 'react-markdown'
import { CheckCircle2, Braces, ArrowDownLeft, ArrowUpRight } from 'lucide-react'
import { isScript, resolveLocal, type Sources, type Graph } from '../core/model'
import { inspectJSON } from '../core/json'
function Tree({ data, field, depth = 0 }: { data: any; field: string; depth?: number }) {
  if (depth > 30) return <span>…</span>
  if (!data || typeof data !== 'object')
    return (
      <div>
        {field} <b>{JSON.stringify(data)}</b>
      </div>
    )
  const entries = Object.entries(data)
  return (
    <details open={depth < 2}>
      <summary>
        {field} · {entries.length}
      </summary>
      {entries.slice(0, 200).map(([k, v]) => (
        <Tree key={k} data={v} field={k} depth={depth + 1} />
      ))}
    </details>
  )
}
type Props = {
  mode: string
  path: string
  files: Sources
  graph: Graph
  open: (p: string, line?: number) => void
  edit: (t: string) => void
}
function Styles({ text, edit }: { text: string; edit: (s: string) => void }) {
  const sheet = new CSSStyleSheet()
  sheet.replaceSync(text)
  const colors = [...new Set(text.match(/#[a-fA-F0-9]{3,8}\b/g))]
  return (
    <>
      <h4>Colors</h4>
      {colors.map((c) => (
        <div key={c} className="swatch">
          <i style={{ backgroundColor: c }} />
          {c}
        </div>
      ))}
      <h4>Rules</h4>
      {Array.from(sheet.cssRules)
        .filter((r) => r instanceof CSSStyleRule)
        .map((rule, i) => {
          const mode = rule.style.display,
            flex = mode === 'flex'
          return (
            <section key={i}>
              <strong>{rule.selectorText}</strong>
              {Array.from(rule.style)
                .filter((k) => k.startsWith('--') || k.includes('font') || k === 'display')
                .map((k) => (
                  <p key={k}>
                    {k} · {rule.style.getPropertyValue(k)}
                  </p>
                ))}
              {(flex || mode === 'grid') && (
                <>
                  <div
                    className="grid-preview"
                    style={{
                      display: mode,
                      justifyContent: rule.style.justifyContent,
                      gridTemplateColumns: 'repeat(2, 1fr)',
                    }}
                  >
                    <i />
                    <i />
                    <i />
                  </div>
                  <select
                    aria-label="Layout alignment"
                    value={rule.style.justifyContent || ''}
                    onChange={(e) =>
                      edit(
                        text +
                          '\n' +
                          rule.selectorText +
                          ' { justify-content: ' +
                          e.target.value +
                          '; }\n',
                      )
                    }
                  >
                    <option value="" disabled>
                      Justify content
                    </option>
                    {['start', 'center', 'end', 'space-between'].map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </>
              )}
            </section>
          )
        })}
    </>
  )
}
function Outline({ path, mode, open, files }: Pick<Props, 'path' | 'mode' | 'files' | 'open'>) {
  const text = files[path]
  const [items, setItems] = useState<Entry[]>([])
  useEffect(() => {
    let active = true
    setItems([])
    const d = syntax(mode)
    if (!d || text.length > 150000) return
    const timer = setTimeout(
      () =>
        d
          .load()
          .then((s) => {
            if (active) setItems(outline(s, text))
          })
          .catch(() => {}),
      180,
    )
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [text, mode])
  return (
    <div className="panel">
      <h4>{mode}</h4>
      <p>
        {text.split('\n').length} lines · {new TextEncoder().encode(text).byteLength.toLocaleString()}{' '}
        bytes
      </p>
      <h4>Outline</h4>
      {items.length ? (
        items.map((item, i) => (
          <button key={i} title={item.kind} onClick={() => open(path, item.line)}>
            {item.name} <small>L{item.line}</small>
          </button>
        ))
      ) : (
        <p>No outline available for this file.</p>
      )}
      <p>Live Wiring is available for supported JS and TS files.</p>
    </div>
  )
}
export function Panel({ path, files, graph, open, edit, mode }: Props) {
  const text = files[path]
  if (path.endsWith('.json')) {
    const result = inspectJSON(path, files)
    return (
      <div className="panel tree">
        {result.error ? (
          <p className="error">{result.error}</p>
        ) : (
          <>
            <p className="accent">
              <CheckCircle2 size={13} /> {result.status}
            </p>
            <Tree data={result.data} field="root" />
          </>
        )}
      </div>
    )
  }
  if (path.endsWith('.css'))
    return (
      <div className="panel">
        <Styles text={text} edit={edit} />
      </div>
    )
  if (/\.(md|markdown)$/.test(path))
    return (
      <div className="panel markdown">
        <Markdown
          components={{
            img: ({ alt }) => <span>{alt}</span>,
            a: ({ href, children }) => {
              const [spec, anchor] = href?.split('#') ?? []
              const p =
                spec &&
                resolveLocal(
                  path,
                  spec.startsWith('.') ? spec : './' + spec,
                  new Set(Object.keys(files)),
                )
              return p ? (
                <button onClick={() => open(p, Number(anchor?.slice(1)) || 1)}>{children}</button>
              ) : (
                <span>{children}</span>
              )
            },
          }}
        >
          {text}
        </Markdown>
      </div>
    )
  if (!isScript(path)) return <Outline path={path} mode={mode} files={files} open={open} />
  return (
    <div className="panel">
      <h4>Symbols</h4>
      {graph.symbols[path]?.map((s) => (
        <button key={s.offset} onClick={() => open(path, s.line)}>
          <Braces size={13} />
          {s.name} <small>{s.output ? 'export' : s.kind}</small>
        </button>
      ))}
      <h4>Connections</h4>
      {graph.links
        .filter((l) => l.from === path || l.to === path)
        .map((l, i) => (
          <button
            key={i}
            onClick={() =>
              open(l.from === path ? l.to : l.from, l.from === path ? l.definition : l.line)
            }
          >
            {l.from === path ? <ArrowDownLeft size={14} /> : <ArrowUpRight size={14} />}
            {l.name} <small>{l.kind}</small>
          </button>
        ))}
      {graph.issues
        .filter((i) => i.path === path)
        .map((i, n) => (
          <p key={n} className="error">
            {i.message}
          </p>
        ))}
    </div>
  )
}
