import { usePinch } from './touch'
import { routes } from '../core/graph'
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type MutableRefObject,
} from 'react'
import {
  Minus,
  Maximize2,
  Minimize2,
  X,
  ChevronDown,
  PanelRight,
  MousePointer2,
  Hand,
  Group,
  Plus,
  Scan,
  Magnet,
  Ungroup,
  Folder,
  Cable,
  Link2,
  ArrowLeft,
  Save,
  Braces,
  FileCode2,
  SplitSquareHorizontal,
} from 'lucide-react'
import {
  type Sources,
  type Graph,
  type Link,
  type Query,
  nameOf,
  isScript,
  folderOf,
} from '../core/model'
import {
  bounds,
  clamp,
  fit,
  heightOf,
  level,
  modules,
  type Pane,
  type Board,
  type Point,
} from '../core/workspace'
import { fileDragType, dropPosition, dropView, filePane } from '../core/navigation'
import { Editor, type EditorHandle, type ViewCache } from './Editor'
import { detect } from '../core/syntax'
import { Panel } from './Panels'
import { Glyph } from './Chrome'
import { StudioFolder } from './Projects'
type Props = {
  add: () => void
  browse: () => void
  compact: boolean
  modes: Record<string, string>
  cache: ViewCache
  lift: string
  note: (s: string) => void
  board: Board
  update: (changes: Partial<Board>) => void
  graph: Graph
  files: Sources
  changed: string[]
  dark: boolean
  edit: (path: string, text: string) => void
  save: (path: string) => void
  open: (path: string, line?: number, duplicate?: boolean) => void
  activate: (id: string) => void
  close: (id: string) => void
  focus: string
  setFocus: (id: string) => void
  wire: (from?: string, to?: string) => void
  inspect: (links: Link[]) => void
  editors: MutableRefObject<Map<string, EditorHandle>>
  cursor: (id: string, line: number, col: number, pos: number) => void
  query: <T>(q: Query) => Promise<T>
  navigate: (q: Query) => void
}
function curve(a: Point, b: Point, flip: boolean) {
  const gap = Math.max(65, Math.abs(a.x - b.x) * 0.52) * (flip ? -1 : 1)
  return (
    'M' +
    a.x +
    ' ' +
    a.y +
    ' C' +
    (a.x + gap) +
    ' ' +
    a.y +
    ' ' +
    (b.x - gap) +
    ' ' +
    b.y +
    ' ' +
    b.x +
    ' ' +
    b.y
  )
}
function Surface({
  p,
  props,
  mini,
  patch,
  drag,
  selected,
}: {
  p: Pane
  props: Props
  mini: boolean
  patch: (changes: Partial<Pane>) => void
  drag: (e: ReactPointerEvent, resize: boolean) => void
  selected: boolean
}) {
  const { board, changed, files, dark, graph, edit, open, focus, setFocus, editors, activate } = props
  const language = props.modes[p.path] ?? detect(p.path, files[p.path])
  const symbols = graph.symbols[p.path] ?? []
  const [list, setList] = useState(false)
  const file = nameOf(p.path),
    script = isScript(file)
  const main = symbols.find((s) => s.output) ?? symbols[0]
  const links = graph.links.filter((l) => l.from === p.path || l.to === p.path)
  const errors = graph.issues.filter((i) => i.path === p.path)
  const active = board.active === p.id
  const expand = () => {
    setFocus(focus ? '' : p.id)
    if (p.collapsed) patch({ collapsed: false })
  }
  return (
    <div
      data-id={p.id}
      data-pane={p.path}
      className={
        'pane ' +
        (active ? 'active ' : '') +
        (selected ? 'picked ' : '') +
        (focus ? 'focus ' : '') +
        (mini ? 'mini ' : '')
      }
      style={
        focus
          ? { left: 10, top: 10, width: 'calc(100% - 20px)', height: 'calc(100% - 20px)', zIndex: 4 }
          : { width: p.w, height: heightOf(p, board.zoom), left: p.x, top: p.y, zIndex: active ? 4 : 2 }
      }
      onPointerDown={() => activate(p.id)}
      onFocus={() => activate(p.id)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setList(false)
      }}
    >
      <div
        className="pane-head"
        onPointerDown={(e) => {
          if (!(e.target as Element).closest('button')) drag(e, false)
        }}
        onDoubleClick={(e) => {
          if (!(e.target as Element).closest('button')) expand()
        }}
      >
        <Glyph path={file} size={18} />
        <strong title={p.path}>{file}</strong>
        {changed.includes(p.path) && (
          <button className="dirty-save" onClick={() => props.save(p.path)} title={'Save ' + file}>
            <Save size={14} />
          </button>
        )}
        {p.group && <Group size={14} color="var(--accent)" />}
        <span className="spacer" />
        {focus && (
          <button title="Split view" onClick={() => open(p.path, 1, true)}>
            <SplitSquareHorizontal size={15} />
          </button>
        )}
        {!focus && (
          <button
            title={p.collapsed ? 'Restore' : 'Collapse'}
            onClick={() => patch({ collapsed: !p.collapsed })}
          >
            {p.collapsed ? <ChevronDown size={16} /> : <Minus size={16} />}
          </button>
        )}
        <button title={focus ? 'Exit focus' : 'Focus file'} onClick={expand}>
          {focus ? <Minimize2 size={15} /> : <Maximize2 size={14} />}
        </button>
        <button title={'Close ' + file} onClick={() => props.close(p.id)}>
          <X size={16} />
        </button>
      </div>
      {!p.collapsed &&
        (mini ? (
          <div className="summary">
            <small>{folderOf(p.path) || 'Project'}</small>
            <div>
              {symbols
                .filter((s) => s.output)
                .map((s) => s.name)
                .join(' · ') || files[p.path].split('\n').length + ' lines'}
            </div>
            <button onClick={expand}>
              Focus file <Maximize2 size={16} />
            </button>
          </div>
        ) : (
          <>
            <div className="pane-main">
              <Editor
                mode={language}
                note={props.note}
                cache={props.cache}
                id={p.id}
                ref={(el) => {
                  if (el) editors.current.set(p.id, el)
                  else editors.current.delete(p.id)
                }}
                path={p.path}
                compact={props.compact}
                text={files[p.path]}
                dark={dark}
                line={p.line}
                onChange={(v) => edit(p.path, v)}
                complete={props.query}
                navigate={props.navigate}
                onCursor={(l, c, o) => props.cursor(p.id, l, c, o)}
              />
              {p.panel && (
                <Panel
                  mode={language}
                  graph={graph}
                  path={p.path}
                  files={files}
                  edit={(s) => edit(p.path, s)}
                  open={open}
                />
              )}
            </div>
            <div className="pane-foot">
              {script && main ? (
                <button className="symbol-button" onClick={() => setList(!list)}>
                  <i>ƒ</i>
                  {main.name}
                  <ChevronDown size={13} />
                </button>
              ) : (
                <button onClick={() => patch({ panel: !p.panel })}>
                  <FileCode2 size={13} />
                  {script
                    ? 'Symbols'
                    : file.endsWith('.css')
                      ? 'Styles'
                      : file.endsWith('.json')
                        ? 'Tree'
                        : /\.(md|markdown)$/.test(file)
                          ? 'Preview'
                          : 'Outline'}
                </button>
              )}
              {list && (
                <div className="symbol-list">
                  <div>{p.path}</div>
                  {symbols.map((s) => (
                    <button
                      key={s.offset}
                      onClick={() => {
                        editors.current.get(p.id)?.jump(s.line)
                        setList(false)
                      }}
                    >
                      <Braces size={13} />
                      {s.name}
                      <small>
                        {s.kind} · {s.line}
                      </small>
                    </button>
                  ))}
                  <button
                    onClick={() => {
                      open(p.path, main?.line, true)
                      setList(false)
                    }}
                  >
                    <SplitSquareHorizontal size={14} />
                    Open second view
                  </button>
                </div>
              )}
              <span className="spacer" />
              {errors.length > 0 && (
                <button className="error" onClick={() => patch({ panel: true })}>
                  {errors.length} issues
                </button>
              )}
              {script && (
                <button
                  title="Inspect connections"
                  onClick={() => (links.length ? props.inspect(links) : props.wire(p.path))}
                >
                  <Link2 size={15} />
                  {new Set(links.map((l) => (l.from === p.path ? l.to : l.from))).size}
                </button>
              )}
              <button
                title="Toggle smart panel"
                className={p.panel ? 'accent' : ''}
                onClick={() => patch({ panel: !p.panel })}
              >
                <PanelRight size={14} />
              </button>
            </div>
            {!focus && (
              <div className="resize" title="Drag to resize" onPointerDown={(e) => drag(e, true)} />
            )}
          </>
        ))}
    </div>
  )
}
export function Canvas(props: Props) {
  const { files, board, update, graph, focus, activate } = props
  const { panes, zoom: z, center, active } = board
  const ref = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ w: innerWidth, h: innerHeight - 127 })
  const [hand, setHand] = useState(false),
    [selected, setSelected] = useState<string[]>([])
  const [draft, setDraft] = useState<{ a: Point; b: Point; flip: boolean } | null>(null)
  const [hot, setHot] = useState('')
  useEffect(() => {
    setHot('')
  }, [focus, board.filter])
  const [ghost, setGhost] = useState<Point | null>(null)
  useEffect(() => {
    setGhost(null)
  }, [props.lift])
  const [dragging, setDragging] = useState(false)
  const space = useRef(false)
  const cancelDrag = useRef<(() => void) | null>(null)
  useEffect(() => () => cancelDrag.current?.(), [])
  const pinching = usePinch(ref, focus, { zoom: z, center }, update, () => cancelDrag.current?.())
  const [picked, setPicked] = useState<{ path: string; output: boolean } | null>(null)
  useEffect(() => {
    setPicked(null)
  }, [focus, board.filter])
  function pickEnd(path: string, output: boolean) {
    if (picked && picked.output !== output) {
      props.wire(output ? path : picked.path, output ? picked.path : path)
      setPicked(null)
    } else setPicked(picked?.path === path && picked.output === output ? null : { path, output })
  }
  const { w, h } = size,
    dx = w / 2 - center.x * z,
    dy = h / 2 - center.y * z
  useLayoutEffect(() => {
    const canvas = ref.current!,
      area = canvas.parentElement!
    const spacing = Math.max(12, 20 * z)
    area.style.backgroundSize = spacing + 'px ' + spacing + 'px'
    area.style.backgroundPosition = dx + canvas.offsetLeft + 'px ' + dy + 'px'
  })
  // At phone scale, keep the same world positions but replace tiny editor
  // chrome with draggable file targets. A further zoom out groups by folder.
  const cards = props.compact && z >= 0.205 && z < 0.62
  const mode = cards ? 'modules' : level(z),
    wires = routes(board, graph)
  const linkId = (r: (typeof wires)[number]) => r.a.id + ':' + r.b.id
  const lit = !focus && mode !== 'modules' && wires.find((r) => linkId(r) === hot)
  const groups = cards
    ? panes.map((p) => ({
        name: p.id,
        items: [p],
        x: p.x + p.w / 2,
        y: p.y + (p.collapsed ? 22 : p.h / 2),
      }))
    : mode === 'modules'
      ? modules(panes).map((m) => ({ ...m, x: m.x + m.w / 2, y: m.y + m.h / 2 }))
      : []
  const overviewPaths = new Map<string, { a: Point; b: Point; color: string }>()
  for (const r of groups.length ? wires : []) {
    const source = groups.find((g) => g.items.includes(r.a)),
      target = groups.find((g) => g.items.includes(r.b))
    if (source && target && source !== target)
      overviewPaths.set(JSON.stringify([source.name, target.name]), {
        a: source,
        b: target,
        color: r.color,
      })
  }
  const selectedPane = panes.find((p) => p.id === active)
  const patch = (p: Pane, change: Partial<Pane>) =>
    update({ panes: panes.map((n) => (p.id === n.id ? { ...n, ...change } : n)) })
  const zoom = (to: number, x = w / 2, y = h / 2) => {
    const next = clamp(to, 0.14, 2.1)
    update({
      zoom: next,
      center: {
        x: center.x + (x - w / 2) * (1 / z - 1 / next),
        y: center.y + (y - h / 2) * (1 / z - 1 / next),
      },
    })
  }
  const group = () => {
    const existing = selectedPane?.group
    const group = existing ? undefined : crypto.randomUUID()
    const ids = selected.length > 1 ? selected : panes.map((p) => p.id)
    update({
      panes: panes.map((p) =>
        (existing ? p.group === existing : ids.includes(p.id)) ? { ...p, group } : p,
      ),
    })
    setSelected([])
  }
  useEffect(() => {
    const ob = new ResizeObserver(([entry]) =>
      setSize({ w: entry.contentRect.width, h: entry.contentRect.height }),
    )
    ob.observe(ref.current!)
    const reset = () => (space.current = false)
    const press = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLElement &&
        e.target.closest('input,textarea,select,[contenteditable=true],.dialog,.navigator')
      )
        return
      if (e.code === 'Space') {
        space.current = true
      }
      if (e.key === 'h') setHand(true)
      if (e.key === 'v') setHand(false)
    }
    window.addEventListener('keydown', press)
    window.addEventListener('keyup', reset)
    window.addEventListener('blur', reset)
    return () => {
      ob.disconnect()
      window.removeEventListener('keydown', press)
      window.removeEventListener('keyup', reset)
      window.removeEventListener('blur', reset)
    }
  }, [])
  useEffect(() => {
    const el = ref.current!
    const wheel = (e: WheelEvent) => {
      if (focus || (!e.ctrlKey && !e.metaKey && (e.target as Element).closest('.pane'))) return
      e.preventDefault()
      const r = el.getBoundingClientRect()
      if (e.shiftKey || Math.abs(e.deltaX) > 5)
        update({
          center: {
            x: center.x + (e.deltaX || (e.shiftKey ? e.deltaY : 0)) / z,
            y: center.y + (e.shiftKey ? 0 : e.deltaY) / z,
          },
        })
      else zoom(z * Math.exp(-e.deltaY * 0.0017), e.clientX - r.left, e.clientY - r.top)
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  })
  function track(
    e: ReactPointerEvent,
    move: (x: number, y: number, ev: PointerEvent) => void,
    end?: (ev: PointerEvent) => void,
  ) {
    if (pinching.current || !e.isPrimary) return
    cancelDrag.current?.()
    e.preventDefault()
    e.stopPropagation()
    setDragging(true)
    const change = (ev: PointerEvent) =>
      ev.pointerId === e.pointerId &&
      move((ev.clientX - e.clientX) / z, (ev.clientY - e.clientY) / z, ev)
    const done = (ev: PointerEvent) => {
      if (ev.pointerId !== e.pointerId) return
      cancel()
      if (ev.type === 'pointerup') end?.(ev)
    }
    const cancel = () => {
      cancelDrag.current = null
      window.removeEventListener('blur', cancel)
      setDragging(false)
      setDraft(null)
      window.removeEventListener('pointermove', change)
      window.removeEventListener('pointerup', done)
      window.removeEventListener('pointercancel', done)
    }
    cancelDrag.current = cancel
    window.addEventListener('blur', cancel)
    window.addEventListener('pointermove', change)
    window.addEventListener('pointerup', done)
    window.addEventListener('pointercancel', done)
  }
  function drag(e: ReactPointerEvent, p: Pane, resize = false, tap?: () => void) {
    if (focus) return
    activate(p.id)
    if (e.shiftKey && !resize) {
      setSelected([...new Set([active, ...selected, p.id])])
      return
    }
    if (!selected.includes(p.id)) setSelected([])
    const snap = (n: number) => (board.snap ? Math.round(n / 16) * 16 : n)
    let moved = false
    track(
      e,
      (x, y) => {
        if (tap && !moved && Math.hypot(x, y) * z < 7) return
        moved = true
        update({
          panes: panes.map((n) => {
            if (resize)
              return p.id === n.id
                ? { ...n, w: clamp(snap(p.w + x), 315, 1800), h: clamp(snap(p.h + y), 165, 1700) }
                : n
            if (
              p.id === n.id ||
              (p.group && n.group === p.group) ||
              (selected.includes(p.id) && selected.includes(n.id))
            )
              return { ...n, x: snap(n.x + x), y: snap(n.y + y) }
            return n
          }),
        })
      },
      () => {
        if (!moved) tap?.()
      },
    )
  }
  function port(p: Pane, at: Point, output: boolean, color: string, key: string) {
    const flip = at.x === p.x
    const label = (output ? 'Output' : 'Input') + ' · ' + nameOf(p.path)
    const choose = (q?: string) => (output ? props.wire(p.path, q) : props.wire(q, p.path))
    return (
      <button
        key={key}
        className={
          'port ' +
          (picked?.path === p.path && picked.output === output ? 'port-picked ' : '') +
          (draft || (picked && picked.output !== output)
            ? 'available'
            : lit && key.slice(1) === hot
              ? 'lit'
              : '')
        }
        style={{ left: at.x, top: at.y, color, zIndex: draft || p.id === active ? 5 : 3 }}
        title={label}
        aria-label={label}
        data-end={output ? 'out' : 'in'}
        data-file={p.path}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            choose()
          }
        }}
        onPointerDown={(e) => {
          const rect = ref.current!.getBoundingClientRect()
          track(
            e,
            (_x, _y, ev) =>
              setDraft({
                a: at,
                b: { x: (ev.clientX - rect.left - dx) / z, y: (ev.clientY - rect.top - dy) / z },
                flip,
              }),
            (ev) => {
              const button = document
                .elementFromPoint(ev.clientX, ev.clientY)
                ?.closest('button.port') as HTMLElement | null
              if (Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < 5) {
                if (ev.pointerType === 'touch') pickEnd(p.path, output)
                else choose()
              } else if (button && button.dataset.end !== (output ? 'out' : 'in'))
                choose(button.dataset.file)
              else if (button) props.note('Invalid connection. Join an output to an input.')
            },
          )
        }}
      />
    )
  }
  const ports = panes.flatMap((p) => {
    if (!isScript(p.path) || mode === 'modules') return []
    const activePorts = wires.flatMap((r) =>
      r.a === p
        ? [port(p, r.start, false, r.color, 'i' + linkId(r))]
        : r.b === p
          ? [port(p, r.end, true, r.color, 'o' + linkId(r))]
          : [],
    )
    for (const output of [true, false]) {
      if (output && !graph.symbols[p.path]?.some((s) => s.output)) continue
      if (wires.some((r) => (output ? r.b : r.a) === p)) continue
      const at = { x: output ? p.x : p.x + p.w, y: p.y + heightOf(p, z) * 0.5 }
      const occupied = wires
        .flatMap((r) => (r.a === p ? [r.start] : r.b === p ? [r.end] : []))
        .filter((v) => v.x === at.x)
      if (occupied.some((v) => Math.abs(v.y - at.y) < 20)) {
        // Prefer the other edge of a crowded or collapsed pane.
        const opposite = output ? p.x + p.w : p.x
        if (
          !wires.some(
            (r) => (r.a === p && r.start.x === opposite) || (r.b === p && r.end.x === opposite),
          )
        )
          at.x = opposite
        else at.y = p.y + heightOf(p, z) / (2 * (occupied.length + 1))
      }
      activePorts.push(port(p, at, output, 'var(--port)', p.id + output))
    }
    return activePorts
  })
  const bb = panes.length ? bounds(panes) : { x: 0, y: 0, w: 1, h: 1 }
  const margin = 42 / z
  const x0 = Math.min(bb.x, center.x - w / 2 / z) - margin,
    y0 = Math.min(bb.y, center.y - h / 2 / z) - margin
  const viewBox = [
    x0,
    y0,
    Math.max(bb.x + bb.w, center.x + w / 2 / z) + margin - x0,
    Math.max(bb.y + bb.h, center.y + h / 2 / z) + margin - y0,
  ].join(' ')
  const position = (e: { clientX: number; clientY: number }) => {
    const rect = ref.current!.getBoundingClientRect()
    return dropPosition(board, { x: e.clientX - rect.left, y: e.clientY - rect.top }, w, h)
  }
  const lifted = props.lift && Object.hasOwn(props.files, props.lift) && !focus
  const liftedPane = useMemo(
    () => (lifted ? filePane(props.lift, props.files[props.lift], { x: 0, y: 0 }) : null),
    [lifted, props.files, props.lift],
  )
  const preview = ghost && liftedPane ? { ...liftedPane, ...ghost } : null
  return (
    <div
      ref={ref}
      className={
        'canvas ' + (focus ? 'in-editor ' : '') + (hand ? 'hand ' : '') + (dragging ? 'dragging ' : '')
      }
      onDragOverCapture={(e) => {
        if (!e.dataTransfer.types.includes(fileDragType)) return
        e.preventDefault()
        e.stopPropagation()
        e.dataTransfer.dropEffect = lifted ? 'copy' : 'none'
        if (lifted) setGhost(position(e))
      }}
      onDragLeave={(e) => {
        if (!(e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget)))
          setGhost(null)
      }}
      onDropCapture={(e) => {
        if (!e.dataTransfer.types.includes(fileDragType)) return
        e.preventDefault()
        e.stopPropagation()
        setGhost(null)
        if (!liftedPane || e.dataTransfer.getData(fileDragType) !== props.lift) return
        const pane = { ...liftedPane, ...position(e) }
        update(dropView(board, pane, w, h))
      }}
      onPointerDownCapture={(e) => {
        if (!e.isPrimary) return
        if (
          focus ||
          (e.target as Element).closest('.tools,.map,.port,.wire-label,.module,.pending-port,.empty')
        )
          return
        if (
          (props.compact &&
            e.pointerType === 'touch' &&
            (e.target as Element).closest('.pane-main,.summary') &&
            !(e.target as Element).closest('button')) ||
          hand ||
          space.current ||
          e.button === 1 ||
          !(e.target as Element).closest('.pane')
        ) {
          setSelected([])
          if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
          const tap =
            props.compact && !hand && e.pointerType === 'touch'
              ? (e.target as Element).closest<HTMLElement>('.pane')?.dataset.id
              : undefined
          let moved = false
          track(
            e,
            (x, y) => {
              if (tap && !moved && Math.hypot(x, y) * z < 6) return
              moved = true
              update({ center: { x: center.x - x, y: center.y - y } })
            },
            () => {
              if (tap && !moved) {
                activate(tap)
                props.setFocus(tap)
              }
            },
          )
        }
      }}
    >
      {picked && !focus && (
        <button className="pending-port" onClick={() => setPicked(null)}>
          Select an {picked.output ? 'input' : 'output'} for {nameOf(picked.path)} <X size={15} />
        </button>
      )}
      {!panes.length && (
        <div className="empty">
          <StudioFolder />
          <strong>{Object.keys(files).length ? 'No open views' : 'Create your first file'}</strong>
          <div>
            <button className="primary" onClick={props.add}>
              <Plus size={17} />
              New file
            </button>
            {!!Object.keys(files).length && <button onClick={props.browse}>Browse files</button>}
          </div>
        </div>
      )}
      <div
        className={'world ' + (focus ? 'focused' : '')}
        style={{ transform: focus ? 'none' : 'translate(' + dx + 'px,' + dy + 'px) scale(' + z + ')' }}
      >
        {preview && (
          <div
            className="drop-preview"
            style={{ left: preview.x, top: preview.y, width: preview.w, height: preview.h }}
          >
            <div>
              <Glyph path={preview.path} />
              {nameOf(preview.path)}
              <span className="spacer" />
              <Plus size={14} />
              New view
            </div>
          </div>
        )}
        {!focus && mode !== 'modules' && (
          <>
            <svg className="wires">
              {wires.map((r) => {
                const d = curve(r.start, r.end, r.flip)
                return (
                  <g
                    key={linkId(r)}
                    fill="none"
                    stroke={r.color}
                    className={lit && lit !== r ? 'muted-edge' : ''}
                  >
                    <path className="live-edge" pathLength="1" d={d} strokeWidth={2} />
                    {lit === r && <path className="wire-trace" pathLength="1" d={d} />}
                  </g>
                )
              })}
              {draft && (
                <path
                  className="draft-edge"
                  d={curve(draft.a, draft.b, draft.flip)}
                  stroke="var(--accent)"
                  fill="none"
                  strokeWidth="2"
                  strokeDasharray="6 5"
                />
              )}
            </svg>
            {wires.map((r) => {
              const { links, start, end, color } = r
              const id = linkId(r)
              const l = links.find((l) => l.kind !== 'import') ?? links[0]
              return (
                <button
                  key={id}
                  className={'wire-label ' + (lit === r ? 'lit' : '')}
                  onMouseEnter={() => setHot(id)}
                  onMouseLeave={() => setHot('')}
                  onFocus={() => setHot(id)}
                  onBlur={() => setHot('')}
                  title="Inspect connection"
                  style={{ left: (start.x + end.x) / 2, top: (start.y + end.y) / 2, color }}
                  onClick={() => props.inspect(links)}
                >
                  <ArrowLeft size={13} style={{ transform: start.x < end.x ? '' : 'rotate(180deg)' }} />
                  {l.kind === 'call'
                    ? l.name + '()'
                    : l.kind === 'component'
                      ? '<' + l.name + '>'
                      : 'import'}
                </button>
              )
            })}
            {ports}
          </>
        )}
        {!focus && mode === 'modules' ? (
          <>
            <svg className="wires">
              {Array.from(overviewPaths, ([key, { a, b, color }]) => (
                <path key={key} d={curve(a, b, a.x > b.x)} stroke={color} fill="none" strokeWidth="6" />
              ))}
            </svg>
            {cards
              ? groups.map((m) => {
                  const p = m.items[0]
                  const width = Math.min(p.w + 20, 472)
                  const symbols = graph.symbols[p.path] ?? []
                  const output = symbols.find((s) => s.output) ?? symbols[0]
                  const detail = output
                    ? output.name
                    : folderOf(p.path) || props.modes[p.path] || detect(p.path, files[p.path])
                  const visit = () => {
                    activate(p.id)
                    if (p.collapsed) patch(p, { collapsed: false })
                    props.setFocus(p.id)
                  }
                  return (
                    <button
                      key={m.name}
                      className={'module file-node' + (p.id === active ? ' chosen' : '')}
                      style={{ left: m.x - width / 2, top: m.y - 125, width, height: 250 }}
                      aria-label={'Edit ' + p.path}
                      onPointerDown={(e) => {
                        if (hand) {
                          track(e, (x, y) => update({ center: { x: center.x - x, y: center.y - y } }))
                          return
                        }
                        drag(e, p, false, visit)
                      }}
                      onClick={(e) => {
                        if (!e.detail) visit()
                      }}
                    >
                      <div>
                        <Glyph path={p.path} size={61} />
                        <span className="spacer" />
                        {props.changed.includes(p.path) && <i />}
                      </div>
                      <strong>{nameOf(p.path)}</strong>
                      <small>
                        {output ? 'ƒ  ' : ''}
                        {detail}
                      </small>
                    </button>
                  )
                })
              : groups.map((m) => (
                  <button
                    key={m.name}
                    className="module"
                    style={{ left: m.x - 205, top: m.y - 96, width: 410, height: 192 }}
                    onClick={() => {
                      const framing = fit(m.items, w, h)
                      update({
                        ...framing,
                        zoom: Math.max(props.compact ? 0.36 : 0.5, framing.zoom),
                        autoFit: false,
                      })
                    }}
                  >
                    <Folder size={42} />
                    <span>{props.compact ? nameOf(m.name) : m.name}</span>
                    <small>
                      {m.items.length} {m.items.length === 1 ? 'file' : 'files'}
                    </small>
                  </button>
                ))}
          </>
        ) : (
          panes
            .filter((p) =>
              focus
                ? p.id === focus
                : p.x * z + dx < w + 140 &&
                  p.y * z + dy < h + 140 &&
                  (p.x + p.w) * z + dx > -140 &&
                  (p.y + p.h) * z + dy > -140,
            )
            .map((p) => (
              <Surface
                key={p.id}
                p={p}
                props={props}
                mini={!focus && mode === 'files'}
                patch={(c) => patch(p, c)}
                selected={selected.includes(p.id)}
                drag={(e, r) => drag(e, p, r)}
              />
            ))
        )}
      </div>
      {!focus && !!panes.length && (
        <>
          <div className="tools">
            <button title="Select (V)" className={!hand ? 'on' : ''} onClick={() => setHand(false)}>
              <MousePointer2 size={18} fill="currentColor" fillOpacity=".2" />
            </button>
            <button title="Pan (H)" className={hand ? 'on' : ''} onClick={() => setHand(true)}>
              <Hand size={17} />
            </button>
            <b />
            <button title="Create connection" onClick={() => props.wire()}>
              <Cable size={18} />
            </button>
            <button
              title={selectedPane?.group ? 'Ungroup' : 'Group selection or all (Shift-click titles)'}
              onClick={group}
              className={selectedPane?.group ? 'on' : ''}
            >
              {selectedPane?.group ? <Ungroup size={18} /> : <Group size={18} />}
            </button>
            <button
              title="Snap to grid"
              className={board.snap ? 'on' : ''}
              onClick={() => update({ snap: !board.snap })}
            >
              <Magnet size={17} />
            </button>
            <b />
            <button title="Zoom out" onClick={() => zoom(z / 1.15)}>
              <Minus size={16} />
            </button>
            <button className="percent" title="Reset zoom" onClick={() => zoom(1)}>
              {Math.round(z * 100)}%
            </button>
            <button title="Zoom in" onClick={() => zoom(z * 1.15)}>
              <Plus size={16} />
            </button>
            <button title="Fit to view" onClick={() => update(fit(panes, w, h))}>
              <Scan size={18} />
            </button>
          </div>
          {!!panes.length && (
            <svg
              role="img"
              aria-label="Minimap"
              className="map"
              viewBox={viewBox}
              onPointerDown={(e) => {
                const svg = e.currentTarget,
                  transform = svg.getScreenCTM()!.inverse()
                const pan = (ev: MouseEvent) => {
                  const { x, y } = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(transform)
                  update({ center: { x, y } })
                }
                pan(e.nativeEvent)
                track(e, (_a, _b, ev) => pan(ev))
              }}
            >
              {wires.map((r, i) => (
                <path
                  key={i}
                  d={curve(r.start, r.end, r.flip)}
                  stroke={r.color}
                  strokeWidth={8}
                  fill="none"
                />
              ))}
              {panes.map((p) => (
                <rect
                  key={p.id}
                  x={p.x}
                  y={p.y}
                  width={p.w}
                  height={heightOf(p, z)}
                  rx={16}
                  className={p.id === active ? 'highlight' : ''}
                />
              ))}
              <rect
                x={center.x - w / 2 / z}
                y={center.y - h / 2 / z}
                width={w / z}
                height={h / z}
                strokeWidth="8"
                className="viewport"
              />
            </svg>
          )}
        </>
      )}
    </div>
  )
}
