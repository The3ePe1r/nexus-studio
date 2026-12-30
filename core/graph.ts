import { heightOf, type Board, type Pane, type Point } from './workspace'
import type { Link, Graph } from './model'

// Group resolved uses by source and target. Routes never exist independently of code.
type Route = { a: Pane; b: Pane; links: Link[]; color: string; start: Point; end: Point; flip: boolean }
const colors = ['var(--violet-wire)', 'var(--accent)', 'var(--blue)', 'var(--orange)']
export function routes(board: Board, graph: Graph) {
  const result: Route[] = []
  if (board.filter === 'off') return result
  const { panes, zoom: z } = board
  const edges = new Map<string, Map<string, Link[]>>()
  for (const link of graph.links) {
    if (!edges.has(link.from)) edges.set(link.from, new Map())
    const targets = edges.get(link.from)!
    if (!targets.has(link.to)) targets.set(link.to, [])
    targets.get(link.to)!.push(link)
  }
  for (const a of panes) {
    const byPath = edges.get(a.path)
    if (!byPath) continue
    const targets = panes.filter((b) => byPath.has(b.path)).sort((a, b) => a.y - b.y)
    for (const [i, b] of targets.entries()) {
      if (board.filter === 'selected' && a.id !== board.active && b.id !== board.active) continue
      const flip = a.x + a.w / 2 > b.x + b.w / 2
      const links = byPath.get(b.path)!
      const start = {
        x: flip ? a.x : a.x + a.w,
        y: a.y + (heightOf(a, z) * (i + 1)) / (targets.length + 1),
      }
      const end = { x: flip ? b.x + b.w : b.x, y: b.y + heightOf(b, z) * 0.5 }
      result.push({
        a,
        b,
        links,
        start,
        end,
        flip,
        color: links.some((l) => l.error) ? 'var(--red)' : colors[i % colors.length],
      })
    }
  }
  return result
}
