import test from 'node:test'
import assert from 'node:assert/strict'
import {
  mkdtemp,
  readFile,
  writeFile,
  mkdir,
  chmod,
  symlink,
  rm,
  rename,
  link,
  stat,
} from 'node:fs/promises'
import { join } from 'node:path'
import { branch } from '../desktop/git'
import { ProjectRoot } from '../desktop/project'
test('disk writes, UTF-8, conflicts, traversal and link escapes', async (t) => {
  const base = await mkdtemp('./.test-')
  t.after(() => rm(base, { recursive: true, force: true }))
  const root = join(base, 'root')
  await mkdir(join(root, 'src'), { recursive: true })
  const file = join(root, 'src/a.ts'),
    outside = join(base, 'a.ts')
  const original = '\uFEFF// سلام\r\n'
  await writeFile(file, original, { mode: 0o640 })
  await chmod(file, 0o640)
  const initialMode = (await stat(file)).mode & 0o777
  if (process.platform !== 'win32') assert.equal(initialMode, 0o640)
  await writeFile(outside, 'secret')
  await symlink('../a.ts', join(root, 'escape.ts'))
  await link(outside, join(root, 'hard.ts'))
  await mkdir(join(root, 'node_modules'))
  await writeFile(join(root, 'node_modules', 'b.ts'), 'hidden')
  await writeFile(join(root, '.env'), 'token')
  const project = await ProjectRoot.select(root)
  const key = 'src/a.ts'
  assert.deepEqual((await project.scan()).files, { [key]: original })
  for (const p of [
    '../a.ts',
    'src/../../a.ts',
    '/etc/passwd',
    'src\\a.ts',
    'escape.ts',
    'hard.ts',
    '.env',
    'node_modules/b.ts',
  ]) {
    await assert.rejects(project.read(p))
    await assert.rejects(project.save(p, '', ''))
  }
  await project.save(key, original, 'new')
  assert.equal(await readFile(file, 'utf8'), 'new')
  assert.equal((await stat(file)).mode & 0o777, initialMode)
  await writeFile(file, 'external')
  await assert.rejects(project.save(key, 'new', 'lost'), /External change/)
  assert.equal(await project.read(key), 'external')
  await rename(join(root, 'src'), join(root, 'old'))
  await symlink('..', join(root, 'src'), 'dir')
  await assert.rejects(project.read(key))
  await assert.rejects(project.save(key, 'secret', 'changed'))
  assert.equal(await readFile(outside, 'utf8'), 'secret')
})

test('Git metadata is read only, explicit and cannot follow a worktree pointer or symlink', async (t) => {
  const base = await mkdtemp('./.test-')
  t.after(() => rm(base, { recursive: true, force: true }))
  const root = join(base, 'root')
  const dir = join(root, '.git')
  await mkdir(dir, { recursive: true })
  const repo = await ProjectRoot.select(root)
  const head = join(dir, 'HEAD')
  await writeFile(head, 'ref: refs/heads/feature/login\n')
  assert.deepEqual((await repo.scan()).files, {})
  assert.equal(await branch(repo), 'feature/login')
  await assert.rejects(repo.save('.git/HEAD', '', ''))
  await rename(dir, join(base, 'metadata'))
  await symlink('../metadata', dir, 'dir')
  await assert.rejects(branch(repo))
})
test('new projects and nested files use exclusive creation with no traversal or symlink escape', async (t) => {
  const base = await mkdtemp('./.test-')
  t.after(() => rm(base, { recursive: true, force: true }))
  const root = await ProjectRoot.createProject(base, 'First project')
  assert.deepEqual((await root.scan()).files, {})
  for (const path of ['../other', 'A/B', 'node_modules', '.git', '..', 'CON'])
    await assert.rejects(ProjectRoot.createProject(base, path))
  await assert.rejects(ProjectRoot.createProject(base, 'First project'), { code: 'EEXIST' })
  for (const path of [
    '/path.js',
    '../out.ts',
    '..\\out.ts',
    'a/../../escape.ts',
    'a/.git/hidden',
    'aux.txt',
    'src/credentials.json',
    'bad//bad.js',
    'src/.env',
    'node_modules/lib.js',
    'file:stream',
    'dist/1',
    '__proto__',
  ])
    await assert.rejects(root.createFile(path))
  const path = 'src/صفحه.ts'
  await root.createFile(path)
  assert.equal(await root.read(path), '')
  await root.save(path, '', 'const answer = 42')
  await assert.rejects(root.createFile(path))
  const fresh = await ProjectRoot.select(root.root)
  await assert.rejects(fresh.createFile(path), { code: 'EEXIST' })
  assert.equal((await fresh.scan()).files[path], 'const answer = 42')
  const attempts = await Promise.allSettled([
    root.createFile('nested/main.py'),
    root.createFile('nested/main.py'),
  ])
  assert.equal(attempts.filter((x) => x.status === 'fulfilled').length, 1)
  await mkdir(join(base, 'other'))
  await symlink('../../other', join(root.root, 'src', 'foreign'), 'dir')
  await assert.rejects(root.createFile('src/foreign/escaped.txt'))
  await assert.rejects(stat(join(base, 'other', 'escaped.txt')), { code: 'ENOENT' })
})
