import { folderOf, nameOf } from './model'
import { clamp, type Point } from './workspace'

export const navigatorWidth = 248
export const gutter = 16
export type ExplorerState = {
  stars: string[]
  path: string
  tree: boolean
  collapsed: boolean
  dock: 'left' | 'right' | 'free'
  point: Point
}
export function reserve(state: ExplorerState) {
  return state.collapsed || state.dock === 'free' ? 0 : navigatorWidth + gutter
}

type Directory = { children: string[]; files: string[]; descendants: string[] }
// Build once per project. Both views index the same project-relative paths.
export function indexFolders(paths: string[]) {
  const index = new Map<string, Directory>()
  function ensure(path: string): Directory {
    let dir = index.get(path)
    if (!dir) {
      dir = { children: [], files: [], descendants: [] }
      index.set(path, dir)
      if (path) ensure(folderOf(path)).children.push(path)
    }
    return dir
  }
  ensure('')
  for (const path of paths) {
    let key = folderOf(path)
    ensure(key).files.push(path)
    while (true) {
      ensure(key).descendants.push(path)
      if (!key) break
      key = folderOf(key)
    }
  }
  const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })
  const compare = (a: string, b: string) =>
    collator.compare(nameOf(a), nameOf(b)) || collator.compare(a, b)
  for (const dir of index.values()) {
    dir.children.sort(compare)
    dir.files.sort(compare)
    dir.descendants.sort(compare)
  }
  return index
}

export function readExplorer(
  raw: string | null,
  index: ReturnType<typeof indexFolders>,
  active?: string,
): ExplorerState {
  let pref: Partial<ExplorerState> = {}
  try {
    pref = JSON.parse(raw ?? '{}') ?? {}
  } catch {
    /* Ignore obsolete preferences. */
  }
  const allowed = new Set(index.get('')!.descendants)
  const atSource = active?.startsWith('src/') && index.has('src')
  return {
    stars: Array.isArray(pref.stars) ? [...new Set(pref.stars.filter((p) => allowed.has(p)))] : [],
    path: typeof pref.path === 'string' && index.has(pref.path) ? pref.path : atSource ? 'src' : '',
    tree: pref.tree === true,
    collapsed: pref.collapsed === true,
    dock: pref.dock === 'free' || pref.dock === 'right' ? pref.dock : 'left',
    point:
      pref.point && Number.isFinite(pref.point.x) && Number.isFinite(pref.point.y)
        ? pref.point
        : { x: gutter, y: gutter },
  }
}
export function constrain(point: Point, width: number, height: number, panelHeight: number) {
  return {
    x: clamp(point.x, 0, Math.max(0, width - navigatorWidth)),
    y: clamp(point.y, 0, Math.max(0, height - panelHeight)),
  }
}
export function landing(x: number, width: number): ExplorerState['dock'] {
  if (x <= 36) return 'left'
  if (x + navigatorWidth >= width - 36) return 'right'
  return 'free'
}
