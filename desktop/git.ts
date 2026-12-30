import type { ProjectRoot } from './project'
// HEAD is the only supported Git metadata. Never use a project supplied Git binary,
// config, filter, hook, include path or worktree indirection.
export async function branch(root: ProjectRoot): Promise<string> {
  const text = (await root.readGitHead()).trim()
  if (/^ref: refs\/heads\/[^\x00-\x20\x7f]+$/.test(text)) return text.slice('ref: refs/heads/'.length)
  if (/^[a-f0-9]{40,64}$/i.test(text)) return 'Detached ' + text.slice(0, 8)
  throw Error('Unsupported HEAD format')
}
