// The cloud boundary is intentionally small. Never spread workspace state into a request.
export type Preferences = { dark: boolean; reduced: boolean; font: number }
export type CloudSettings = Preferences & { revision: number }
export function settings(value: Preferences): Preferences {
  const { dark, reduced, font } = value
  if (
    typeof dark !== 'boolean' ||
    typeof reduced !== 'boolean' ||
    !Number.isInteger(font) ||
    font < 12 ||
    font > 22
  )
    throw Error('Invalid editor preferences.')
  return { dark, reduced, font }
}
export function cloudSettings(value: CloudSettings): CloudSettings {
  if (!Number.isSafeInteger(value?.revision) || value.revision < 1)
    throw Error('Invalid settings revision.')
  return { ...settings(value), revision: value.revision }
}
export function same(a: Preferences, b: Preferences) {
  return a.dark === b.dark && a.reduced === b.reduced && a.font === b.font
}
export function reconcile(local: Preferences, remote: CloudSettings | null, base?: CloudSettings) {
  if (!remote) return base ? 'deleted' : 'push'
  if (same(local, remote)) return 'equal'
  if (!base) return 'choose'
  if (same(local, base)) return 'pull'
  if (same(remote, base)) return 'push'
  return 'choose'
}
