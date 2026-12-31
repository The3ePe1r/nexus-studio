import { type Sources, type Change, folderOf, nameOf } from './model'
export type Point = { x: number; y: number }
export type Pane = Point & {
  id: string
  path: string
  w: number
  h: number
  collapsed?: boolean
  group?: string
  panel?: boolean
  line?: number
}
export type Board = {
  name: string
  panes: Pane[]
  closed?: Pane[]
  recent?: string[]
  zoom: number
  center: Point
  active: string
  filter: 'all' | 'selected' | 'off'
  snap: boolean
  autoFit?: boolean
  phoneCanvas?: boolean
}
export type Layout = { boards: Board[]; index: number }
export function batch(files: Sources, changes: Change[], undo = false) {
  const copy = { ...files }
  for (const c of changes) {
    if (copy[c.path] !== (undo ? c.after : c.before))
      throw Error('The buffer changed. Review your edits before retrying.')
    copy[c.path] = undo ? c.before : c.after
  }
  return copy
}
export function level(z: number) {
  return z < 0.44 ? 'modules' : z < 0.7 ? 'files' : 'code'
}
export const heightOf = (p: Pane, z: number) =>
  p.collapsed ? 44 : level(z) === 'files' ? Math.min(p.h, 202) : p.h
export function bounds(panes: Pane[]) {
  const minX = Math.min(...panes.map((p) => p.x)),
    minY = Math.min(...panes.map((p) => p.y))
  const w = Math.max(...panes.map((p) => p.x + p.w)) - minX,
    h = Math.max(...panes.map((p) => p.y + (p.collapsed ? 44 : p.h))) - minY
  return { x: minX, y: minY, w, h }
}
export const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(n, max))
export function fit(panes: Pane[], width: number, height: number) {
  if (!panes.length) return { autoFit: true, center: { x: 0, y: 0 }, zoom: 1 }
  const { x, y, w, h } = bounds(panes)
  const zoom = clamp(Math.min((width - 80) / w, (height - (height < 665 ? 110 : 141)) / h), 0.14, 1.15)
  return {
    autoFit: true,
    center: { x: x + w / 2, y: y + h / 2 + (height < 665 ? 32 : 44) / zoom },
    zoom,
  }
}
export function arrange(panes: Pane[]) {
  const n = Math.ceil(Math.sqrt(panes.length)),
    cols = Array(n).fill(0),
    rows = Array(Math.ceil(panes.length / n)).fill(0)
  return panes
    .map((p, i) => {
      cols[i % n] = Math.max(cols[i % n], p.w + 155)
      rows[Math.floor(i / n)] = Math.max(rows[Math.floor(i / n)], p.h + 68)
      return p
    })
    .map((p, i) => ({
      ...p,
      x: cols.slice(0, i % n).reduce((a, b) => a + b, 0),
      y: rows.slice(0, Math.floor(i / n)).reduce((a, b) => a + b, 0),
    }))
}
export function createPane(path: string, x = 0, y = 0, w = 468, h = 396): Pane {
  return { path, x, y, w, h, id: crypto.randomUUID(), panel: /\.(md|css|json|markdown)$/i.test(path) }
}
export function board(name: string, panes: Pane[], width: number, height: number): Board {
  return {
    name,
    panes,
    active: panes[0]?.id ?? '',
    ...fit(panes, width, height),
    filter: 'all',
    snap: false,
  }
}
export function initial(files: Sources, width: number, height: number, sample = false): Layout {
  const paths = Object.keys(files)
  const standard = ['src/components/LoginForm.tsx', 'src/api/auth.ts', 'src/lib/session.ts']
  if (standard.every((p) => paths.includes(p))) {
    const panes = [
      createPane(standard[0], 0, 63, 461, 449),
      createPane(standard[1], 625, 0, 410, 283),
      createPane(standard[2], 661, 337, 410, 240),
    ]
    return {
      index: 0,
      boards: [
        board('Authentication', panes, width, height),
        ...(sample
          ? [
              board(
                'App shell',
                arrange(
                  ['src/App.tsx', 'src/components/Button.tsx', 'src/styles.css']
                    .filter((p) => paths.includes(p))
                    .map((p) => createPane(p)),
                ),
                width,
                height,
              ),
            ]
          : []),
      ],
    }
  }
  const scripts = paths.filter((p) => /\.[jt]sx?$/.test(p) && !p.endsWith('.d.ts'))
  const main = scripts.find((p) => /^(App|index|main)\./.test(nameOf(p))) ?? scripts[0] ?? paths[0]
  return {
    index: 0,
    boards: [board('Overview', main ? [createPane(main, 0, 0, 640, 470)] : [], width, height)],
  }
}
export function restore(raw: string | null, files: Sources): Layout | undefined {
  try {
    const obj: Layout = JSON.parse(raw ?? 'null')
    if (!obj.boards[obj.index]) return
    const used = new Set<string>()
    for (const b of obj.boards) {
      if (!b.name || !(b.zoom >= 0.14 && b.zoom <= 2.1) || !Number.isFinite(b.center.x + b.center.y))
        return
      const valid = (p: Pane) =>
        p &&
        Object.hasOwn(files, p.path) &&
        typeof p.id === 'string' &&
        Number.isFinite(p.x + p.y + p.w + p.h) &&
        p.w > 0 &&
        p.h > 0
      b.panes = b.panes.filter(valid)
      if (b.closed)
        b.closed = b.closed.filter((p) => valid(p) && !b.panes.some((n) => n.id === p.id)).slice(-20)
      // Earlier layout copies could share IDs. Editing history belongs to a single view.
      const current = b.panes.find((p) => p.id === b.active)
      for (const p of [...b.panes, ...(b.closed ?? [])]) {
        if (!p.id || used.has(p.id)) p.id = crypto.randomUUID()
        used.add(p.id)
      }
      if (current) b.active = current.id
      if (b.recent) b.recent = b.recent.filter((id) => b.panes.some((p) => p.id === id)).slice(-32)
      if (!b.panes.some((p) => p.id === b.active)) b.active = b.panes[0]?.id ?? ''
    }
    return obj
  } catch {
    return
  }
}
export function modules(panes: Pane[]) {
  const groups = new Map<string, Pane[]>()
  for (const p of panes) {
    const key = folderOf(p.path) || 'Project'
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key)!.push(p)
  }
  return [...groups].map(([name, items]) => ({ name, items, ...bounds(items) }))
}
