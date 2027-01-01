import { checkNew } from './creation'
import { type Sources } from './model'
import { filePane } from './navigation'
import type { Layout, Pane } from './workspace'

// File operations apply only to detached copies. Leave source text and imports untouched.
export function editCopy(files: Sources, layout: Layout, from: string | null, to: string | null) {
  const keys = Object.keys(files)
  if (from !== null && !Object.hasOwn(files, from)) throw Error('Unknown file.')
  if (to === null && (from === null || keys.length === 1))
    throw Error('Keep at least one file in this project.')
  if (to !== null) checkNew(files, to, from)
  const result = { ...files }
  if (from !== null) delete result[from]
  if (to !== null) result[to] = from === null ? '' : files[from]
  const views = (list: Pane[]) =>
    list.flatMap((p) => (p.path !== from ? [p] : to ? [{ ...p, path: to }] : []))
  const boards = layout.boards.map((board, index) => {
    const panes = views(board.panes)
    let active = panes.some((p) => p.id === board.active) ? board.active : (panes.at(-1)?.id ?? '')
    const fallback = to === null && board.panes.length && !panes.length ? Object.keys(result)[0] : null
    const target = from === null ? to : fallback
    let center = board.center
    if (target && index === layout.index) {
      const pane = filePane(target, result[target], board.center)
      pane.x -= pane.w / 2
      pane.y -= pane.h / 2
      if (panes.length) {
        pane.x = Math.max(...panes.map((p) => p.x + p.w)) + 144
        pane.y = (panes.find((p) => p.id === active) ?? panes[0]).y
        center = { x: pane.x + pane.w / 2, y: pane.y + pane.h / 2 + 26 }
      }
      panes.push(pane)
      active = pane.id
    }
    return {
      ...board,
      center,
      panes,
      active,
      closed: views(board.closed ?? []),
      recent: board.recent?.filter((id) => panes.some((p) => p.id === id)),
    }
  })
  return { files: result, layout: { ...layout, boards } }
}
