import { type Graph, type Link, nameOf, isScript } from './model'
import { type Board, type Point, type Pane, board, createPane, heightOf, level } from './workspace'

export type Neighbor = { path: string; links: Link[] }
export type Neighbors = { users: Neighbor[]; dependencies: Neighbor[] }

// Imports and calls between the same two modules share one edge, but all source
// locations remain available. A cycle can legitimately populate both sides.
export function neighbors(graph: Graph, path: string): Neighbors {
  const users = new Map<string, Link[]>(),
    dependencies = new Map<string, Link[]>()
  for (const l of graph.links) {
    if (l.to === l.from || (l.from !== path && l.to !== path)) continue
    const map = l.from === path ? dependencies : users,
      key = l.from === path ? l.to : l.from
    if (!map.has(key)) map.set(key, [])
    map.get(key)!.push(l)
  }
  const rank = (map: Map<string, Link[]>) =>
    Array.from(map, ([path, links]) => ({ path, links })).sort(
      (a, b) => b.links.length - a.links.length || a.path.localeCompare(b.path),
    )
  return { users: rank(users), dependencies: rank(dependencies) }
}

export function traceBoard(
  path: string,
  near: Neighbors,
  names: string[],
  width: number,
  height: number,
) {
  const center = createPane(path, 0, 0, 445, 380)
  const nodes = [center],
    seen = new Set([path])
  for (const [side, list] of [
    [-1, near.users],
    [1, near.dependencies],
  ] as const) {
    const unique = list.filter((n) => !seen.has(n.path))
    unique.forEach(({ path }, i) => {
      nodes.push(
        createPane(path, side < 0 ? -552 : 595, 45 + (i - (unique.length - 1) / 2) * 350, 400, 290),
      )
      seen.add(path)
    })
  }
  const base =
    'Trace · ' +
    nameOf(path)
      .replace(/\.[^.]+$/, '')
      .slice(0, 25)
  let name = base
  for (let i = 2; names.includes(name); i++) name = base + ' ' + i
  return board(name, nodes, width, height)
}

// Track the use of views independently from their geometry and drawing order.
export function reviseBoard(current: Board, patch: Partial<Board>): Board {
  const next = {
    ...current,
    ...(patch.zoom || patch.center || patch.panes ? { autoFit: false } : {}),
    ...patch,
  }
  if (patch.active !== undefined) {
    const recent = new Set(current.recent)
    recent.add(current.active)
    recent.delete(next.active)
    next.recent = [...recent].filter((id) => next.panes.some((p) => p.id === id)).slice(-32)
  }
  return next
}

export function closeView(current: Board, id: string): Partial<Board> {
  const closed = current.panes.find((p) => p.id === id)
  if (!closed) return {}
  const panes = current.panes.filter((p) => p.id !== id)
  return {
    panes,
    active:
      id === current.active
        ? (current.recent?.findLast((id) => panes.some((p) => p.id === id)) ?? panes.at(-1)?.id ?? '')
        : current.active,
    closed: [...(current.closed ?? []), closed].slice(-20),
  }
}

export function reopenView(current: Board, width: number, height: number): Partial<Board> {
  const pane = current.closed?.at(-1)
  if (!pane) return {}
  const { center, zoom } = current
  const p = { ...pane, collapsed: false }
  const out =
    Math.abs(p.x + p.w / 2 - center.x) * zoom > width / 2 - 70 ||
    Math.abs(p.y + p.h / 2 - center.y) * zoom > height / 2 - 70 ||
    level(zoom) !== 'code'
  return {
    panes: [...current.panes, p],
    active: p.id,
    closed: current.closed!.slice(0, -1),
    ...(out ? { center: { x: p.x + p.w / 2, y: p.y + p.h / 2 + 24 }, zoom: 1 } : {}),
  }
}

export const fileDragType = 'application/x-nexus-project-file'
export function dropPosition(view: Board, at: Point, width: number, height: number): Point {
  const snap = (n: number) => (view.snap ? Math.round(n / 16) * 16 : Math.round(n))
  return {
    x: snap(view.center.x + (at.x - width / 2) / view.zoom - 36),
    y: snap(view.center.y + (at.y - height / 2) / view.zoom - 21),
  }
}

export function filePane(path: string, text: string, at: Point): Pane {
  const script = isScript(path)
  return createPane(
    path,
    at.x,
    at.y,
    script ? 465 : 670,
    script ? Math.max(275, Math.min(500, text.split('\n').length * 22 + 107)) : 432,
  )
}

// Keep the title accessible even if a drop lands very near the canvas edge.
export function dropView(view: Board, p: Pane, width: number, height: number): Partial<Board> {
  const z = level(view.zoom) === 'code' ? view.zoom : 1
  const right = (p.x + Math.min(p.w, width / z - 30) - view.center.x) * z - width / 2 + 12
  const bottom =
    (p.y + Math.min(heightOf(p, z), (height - 90) / z) - view.center.y) * z - height / 2 + 74
  const center =
    z !== view.zoom
      ? { x: p.x + p.w / 2, y: p.y + p.h / 2 + 20 }
      : {
          x:
            view.center.x +
            (Math.max(0, right) + Math.min(0, (p.x - view.center.x) * z + width / 2 - 12)) / z,
          y:
            view.center.y +
            (Math.max(0, bottom) + Math.min(0, (p.y - view.center.y) * z + height / 2 - 12)) / z,
        }
  return { active: p.id, panes: [...view.panes, p], zoom: z, center }
}

export function sourceOffset(text: string, pos: number) {
  if (!text.includes('\r\n')) return pos
  let offset = pos
  for (let i = text.indexOf('\r\n'); i >= 0 && i < offset; i = text.indexOf('\r\n', i + 2)) offset++
  return offset
}
export function editorOffset(text: string, pos: number) {
  return pos - (text.slice(0, pos).match(/\r\n/g)?.length ?? 0)
}
