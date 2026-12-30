import { useState, type CSSProperties } from 'react'
import {
  ArrowUpRight,
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Layers,
  Workflow,
  CircleAlert,
  CornerDownRight,
} from 'lucide-react'
import { neighbors, type Neighbor, type Neighbors } from '../core/navigation'
import { nameOf, folderOf, type Graph, type Link } from '../core/model'
import { Glyph, Dialog } from './Chrome'
import './trace.css'

type Props = {
  start: string
  graph: Graph
  close: () => void
  open: (path: string, line?: number) => void
  create: (path: string, visible: Neighbors) => void
}
type Side = 'users' | 'dependencies'
const pageSize = 3
function display(link: Link) {
  return link.kind === 'component'
    ? '<' + link.name + '>'
    : link.kind === 'call'
      ? link.name + '()'
      : link.name
}
function label(n: Neighbor) {
  const use = n.links.find((l) => l.kind !== 'import') ?? n.links[0]
  return display(use)
}
function top(index: number, count: number) {
  return 170 + 114 * (index - (count - 1) / 2)
}

export function Trace({ start, graph, close, open, create }: Props) {
  const [trail, setTrail] = useState([start])
  const path = trail.at(-1)!
  const [pages, setPages] = useState({ users: 0, dependencies: 0 })
  const [selected, setSelected] = useState('')
  const related = neighbors(graph, path)
  const page = (side: Side) =>
    Math.min(pages[side], Math.max(0, Math.ceil(related[side].length / pageSize) - 1))
  const visible = (side: Side) => related[side].slice(page(side) * pageSize, (page(side) + 1) * pageSize)
  const shown = { users: visible('users'), dependencies: visible('dependencies') }
  const count = new Set([...shown.users, ...shown.dependencies].map((n) => n.path)).size
  const focus =
    shown.dependencies.find((n) => selected === 'dependencies:' + n.path) ??
    shown.users.find((n) => selected === 'users:' + n.path) ??
    shown.dependencies[0] ??
    shown.users[0]
  const issues = graph.issues.filter((i) => i.path === path)
  const exports = graph.symbols[path]?.filter((s) => s.output) ?? []
  function visit(history: string[]) {
    setSelected('')
    setPages({ users: 0, dependencies: 0 })
    setTrail(history)
  }
  function heading(side: Side) {
    const n = related[side].length
    return (
      <div className={'trace-heading ' + side}>
        {side === 'users' ? 'Used by' : 'Imports'}
        <span>{n}</span>
        {n > pageSize && (
          <div className="trace-pager">
            <button
              disabled={!page(side)}
              title={'Previous ' + side}
              onClick={() => setPages({ ...pages, [side]: page(side) - 1 })}
            >
              <ChevronLeft size={14} />
            </button>
            <button
              disabled={(page(side) + 1) * pageSize >= n}
              title={'Next ' + side}
              onClick={() => setPages({ ...pages, [side]: page(side) + 1 })}
            >
              <ChevronRight size={14} />
            </button>
          </div>
        )}
      </div>
    )
  }
  function side(side: Side) {
    const nodes = shown[side],
      left = side === 'users'
    return (
      <div className={'trace-column ' + side} key={path + side + page(side)}>
        {nodes.length === 0 && (
          <div className="trace-none">{left ? 'No local users' : 'No local imports'}</div>
        )}
        {nodes.map((n, i) => {
          const bad = n.links.some((l) => l.error),
            y = top(i, nodes.length)
          return (
            <button
              key={n.path}
              title={'Trace ' + n.path}
              className={'trace-node ' + (bad ? 'invalid ' : '') + (n === focus ? 'current' : '')}
              style={{ top: y, '--order': i } as CSSProperties}
              aria-keyshortcuts="Space"
              onKeyDown={(e) => {
                if (e.key === ' ') {
                  e.preventDefault()
                  e.currentTarget
                    .closest('.trace')
                    ?.querySelector<HTMLButtonElement>('.trace-events button')
                    ?.focus()
                }
              }}
              onMouseEnter={() => setSelected(side + ':' + n.path)}
              onFocus={() => setSelected(side + ':' + n.path)}
              onClick={() => visit([...trail, n.path])}
            >
              <div>
                <Glyph path={n.path} size={17} />
                <strong>{nameOf(n.path)}</strong>
                <ArrowRight size={13} />
              </div>
              <small>{folderOf(n.path) || 'Project root'}</small>
              <code>
                {bad && <CircleAlert size={12} />}
                {label(n)}
              </code>
            </button>
          )
        })}
      </div>
    )
  }
  function paths(side: Side) {
    const nodes = shown[side],
      left = side === 'users'
    return nodes.map((n, i) => {
      const y = top(i, nodes.length),
        port = 170 + 29 * (i - (nodes.length - 1) / 2)
      const d = left
        ? 'M230 ' + y + ' C286 ' + y + ' 267 ' + port + ' 328 ' + port
        : 'M572 ' + port + ' C633 ' + port + ' 614 ' + y + ' 670 ' + y
      const color = n.links.some((l) => l.error)
        ? 'var(--red)'
        : left
          ? 'var(--violet-wire)'
          : 'var(--accent)'
      return (
        <g key={path + side + n.path} stroke={color} fill="none" opacity={n === focus ? 1 : 0.65}>
          <path d={d} pathLength="1" className="trace-edge" />
          {n === focus && <path d={d} pathLength="1" className="trace-pulse" />}
          <circle cx={left ? 230 : 572} cy={left ? y : port} r="4" fill="var(--pane)" />
          <path d={left ? 'M319 ' + (port - 4) + 'l7 4 -7 4' : 'M661 ' + (y - 4) + 'l7 4 -7 4'} />
        </g>
      )
    })
  }
  return (
    <Dialog wide close={close} title="Dependency trace">
      <div className="trace">
        <div className="trace-nav">
          <button
            title="Back in trace"
            disabled={trail.length < 2}
            onClick={() => visit(trail.slice(0, -1))}
          >
            <ArrowLeft size={16} />
          </button>
          <Workflow size={16} />
          {trail.slice(-4).map((p, i, arr) => (
            <button
              key={i}
              title={p}
              disabled={i === arr.length - 1}
              onClick={() => visit(trail.slice(0, trail.length - arr.length + i + 1))}
            >
              {nameOf(p)}
              {i < arr.length - 1 && <ChevronRight size={14} />}
            </button>
          ))}
          <span className="spacer" />
          <button
            className="primary"
            disabled={!count}
            title="Create a workspace from the visible files"
            onClick={() => create(path, shown)}
          >
            <Layers size={15} />
            Create workspace · {count + 1}
          </button>
        </div>
        <div className="trace-map">
          {heading('users')}
          {heading('dependencies')}
          <div className="trace-web">
            <svg viewBox="0 0 900 340" preserveAspectRatio="none" aria-hidden="true">
              {paths('users')}
              {paths('dependencies')}
            </svg>
            {side('users')}
            <div key={path} className="trace-center">
              <div>
                <Glyph path={path} size={21} />
                <strong title={path}>{nameOf(path)}</strong>
              </div>
              <small>{folderOf(path) || 'Project root'}</small>
              {exports.length > 0 && (
                <code title={exports.map((e) => e.name).join(', ')}>
                  ƒ {exports.map((e) => e.name).join(', ')}
                </code>
              )}
              {issues.length > 0 && <small className="error">{issues.length} local issues</small>}
              <button onClick={() => open(path)}>
                Open in editor <ArrowUpRight size={15} />
              </button>
            </div>
            {side('dependencies')}
          </div>
        </div>
        {focus ? (
          <section className="trace-detail">
            <div>
              <CornerDownRight size={16} />
              <strong>{nameOf(focus.links[0].from)}</strong>
              <ArrowRight size={13} />
              {nameOf(focus.links[0].to)}
              <span className="spacer" />
              <small>Enter to trace · Space for locations</small>
            </div>
            <div className="trace-events" key={focus.links[0].from + ':' + focus.links[0].to}>
              {focus.links.map((link, i) => (
                <div key={i}>
                  <code className={link.error ? 'error' : ''} title={link.error}>
                    {link.kind} · {display(link)}
                  </code>
                  <span className="spacer" />
                  <button onClick={() => open(link.from, link.line)}>Use · L{link.line}</button>
                  <button onClick={() => open(link.to, link.definition)}>
                    Definition · L{link.definition}
                  </button>
                </div>
              ))}
            </div>
          </section>
        ) : (
          <p className="note">No direct local connections found for this file.</p>
        )}
      </div>
    </Dialog>
  )
}
